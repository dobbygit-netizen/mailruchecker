// background.js (MV3 service worker) — Mail.ru Checker v0.0.4
// ✔ показывает точное число непрочитанных (бейдж)
// ✔ формирует прямые ссылки на письма (fid/id формат)
// ✔ "точка" помечает письмо прочитанным и обновляет список/бейдж
// ✔ использует тот же рабочий checker-API с токеном
// ✔ если данные успешно получены — ставит активные иконки
// ✔ поддержка всех доменов экосистемы: mail.ru, list.ru, bk.ru, inbox.ru

import { validateEmail } from "./src/domains.js";
import { fetchUnreadList, summarizeAccounts } from "./src/mailru-api.js";
import { getSettings, playSoundFromSettings, previewSound } from "./src/sound.js";

const POLL_PERIOD_MINUTES = 5;
const MIN_INTERVAL = 1;
const MAX_INTERVAL = 60;
const MARK_READ_DELAY_MS = 2000;
const WAIT_LETTERS_MS   = 20000;
const WAIT_PANEL_MS     = 10000;

const ACCOUNTS_KEY = "accounts";
const LAST_MESSAGES_KEY = "lastMessages";
const CACHE_STORAGE_KEY = "cache-messages";
const LAST_ERROR_KEY = "mailru.check.error";
const PREVIOUS_TOTAL_KEY = "previousTotalUnread";

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
  pollAll();
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a?.name === "mailru.check") pollAll();
});

// Создаёт/пересоздаёт будильник проверки с учётом сохранённого интервала.
// Интервал читается из chrome.storage.local (checkInterval), по умолчанию POLL_PERIOD_MINUTES.
async function ensureAlarm() {
  const minutes = await getIntervalMinutes();
  await chrome.alarms.clear("mailru.check");
  chrome.alarms.create("mailru.check", {
    periodInMinutes: minutes,
    delayInMinutes: 0.1,
  });
}

async function getIntervalMinutes() {
  try {
    const { checkInterval } = await chrome.storage.local.get("checkInterval");
    const value = Number(checkInterval);
    if (Number.isFinite(value) && Number.isInteger(value) && value >= MIN_INTERVAL && value <= MAX_INTERVAL) {
      return value;
    }
  } catch {}
  return POLL_PERIOD_MINUTES;
}

// ---------------- CACHE SYSTEM WITH 60-SECOND TTL ----------------
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

function getCacheKey(email) {
  return `cache-messages:${email}`;
}

function isCacheFresh(cacheData) {
  if (!cacheData) return false;
  const age = Date.now() - cacheData.timestamp;
  return age < CACHE_TTL_MS;
}

async function getCachedData(email) {
  try {
    const cache = await chrome.storage.local.get(CACHE_STORAGE_KEY);
    const key = getCacheKey(email);
    const cacheEntry = cache[CACHE_STORAGE_KEY]?.[key];
    
    if (isCacheFresh(cacheEntry)) {
      return { success: true, data: cacheEntry };
    }
    return { success: false };
  } catch (e) {
    console.error('Cache error:', e);
    return { success: false };
  }
}

async function storeCachedData(email, data) {
  try {
    const key = getCacheKey(email);
    const cacheData = {
      data,
      timestamp: Date.now()
    };
    
    const cacheResult = await chrome.storage.local.get(CACHE_STORAGE_KEY);
    const cacheEntry = { ...(cacheResult[CACHE_STORAGE_KEY] || {}), [key]: cacheData };
    
    await chrome.storage.local.set({ [CACHE_STORAGE_KEY]: cacheEntry });
    return true;
  } catch (e) {
    console.error('Cache store error:', e);
    return false;
  }
}

// Load cached data at startup for efficiency
chrome.runtime.onStartup.addListener(async () => {
  try {
    const initialCache = {};
    initialCache[getCacheKey('default_email') || ''] = { 
      data: { count: 0, messages: [] }, 
      timestamp: Date.now() 
    };
    
    await chrome.storage.local.set({
      [LAST_MESSAGES_KEY]: {}
    });
    await chrome.storage.local.set({
      [CACHE_STORAGE_KEY]: initialCache
    });

    await ensureAlarm();
    await pollAll();
  } catch (e) {
    console.error('Failed to initialize/poll on startup', e);
  }
});

// ---- Core polling ----
async function pollAll() {
  let hadError = false;

  try {
    const settings = await getSettings();
    const soundEnabled = settings?.enabled === true;

    let previousTotalUnread = 0;
    try {
      const stored = await chrome.storage.local.get(PREVIOUS_TOTAL_KEY);
      previousTotalUnread = typeof stored[PREVIOUS_TOTAL_KEY] === 'number' ? stored[PREVIOUS_TOTAL_KEY] : 0;
    } catch {
      previousTotalUnread = 0;
    }

    const { [ACCOUNTS_KEY]: accounts = [] } = await chrome.storage.local.get(ACCOUNTS_KEY);

    if (!accounts.length) {
      console.error("pollAll error: нет подключенных аккаунтов");
      await chrome.action.setBadgeText({ text: "" });
      await chrome.action.setIcon({ path: "img/48_ico_panel.png" });
      await chrome.storage.local.set({ [LAST_MESSAGES_KEY]: {} });
      await chrome.storage.local.set({ [PREVIOUS_TOTAL_KEY]: 0 });
      return;
    }

    let totalUnread = 0;
    const byEmail = {};
    const resultsByEmail = {};

    for (const acc of accounts) {
      const email = typeof acc === "string" ? acc : acc.email;
      if (!email) continue;

      const tagAccount = (msgs) => (msgs || []).map((m) => ({ ...m, account: email }));

      try {
        const cacheCheck = await getCachedData(email);

        if (cacheCheck.success) {
          const cached = cacheCheck.data;
          const msgs = tagAccount(cached.data?.messages);
          byEmail[email] = msgs;
          totalUnread += cached.data?.count || msgs.length;
          resultsByEmail[email] = {
            count: cached.data?.count || msgs.length,
            messages: msgs,
            error: null,
          };
        } else {
          const res = await fetchUnreadList(email);
          const msgs = tagAccount(res.messages);

          await storeCachedData(email, { count: res.count, messages: msgs });

          byEmail[email] = msgs;
          totalUnread += res.count;
          resultsByEmail[email] = { ...res, messages: msgs };
        }
      } catch (fetchError) {
        console.error("pollAll error для аккаунта", email, ":", fetchError);
        byEmail[email] = [];
        resultsByEmail[email] = { count: 0, messages: [], error: fetchError };
        hadError = true;
      }
    }

    const summary = summarizeAccounts(resultsByEmail);
    hadError = hadError || summary.hadError;

    await chrome.storage.local.set({ [LAST_MESSAGES_KEY]: byEmail });

    if (hadError) {
      const firstErr = Object.values(summary.errors)[0] || "не удалось подключиться к почте";
      await chrome.storage.local.set({
        [LAST_ERROR_KEY]: `Ошибка обновления: ${firstErr}. Проверьте авторизацию в почте.`,
      });
    } else {
      await chrome.storage.local.remove(LAST_ERROR_KEY);
    }

    if (!hadError && soundEnabled && totalUnread > previousTotalUnread) {
      await playSoundFromSettings(settings);
    }

    await chrome.storage.local.set({ [PREVIOUS_TOTAL_KEY]: totalUnread });

    if (hadError) {
      console.error("pollAll error: не удалось подключиться к mail.ru");
      await chrome.action.setBadgeText({ text: "" });
      await chrome.action.setIcon({ path: "img/48_ico_panel.png" });
    } else {
      const badgeText = totalUnread > 999 ? "999+" : String(totalUnread);
      await chrome.action.setBadgeText({ text: badgeText });
      await chrome.action.setBadgeBackgroundColor({ color: "#d33" });
      await chrome.action.setIcon({
        path: {
          16: "img/16.png",
          48: "img/48.png",
          128: "img/128.png",
        },
      });
    }
  } catch (e) {
    console.error("pollAll fatal error:", e);
    try {
      await chrome.action.setBadgeText({ text: "" });
      await chrome.action.setIcon({ path: "img/48_ico_panel.png" });
    } catch {}
  }
}

// ---------------- MARK READ SERVICE ----------------

async function openHiddenTab(url) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const style = document.createElement("style");
        style.textContent = `img, picture, video { display: none !important; }`;
        document.documentElement.appendChild(style);
      },
    });
  } catch {}
  return tab.id;
}

function waitForSelector(tabId, selector, timeout = 10000) {
  if (!tabId) return Promise.reject(new Error("tabId is undefined"));
  return chrome.scripting.executeScript({
    target: { tabId },
    func: (selector, timeout) => {
      return new Promise((resolve, reject) => {
        const found = document.querySelector(selector);
        if (found) return resolve(true);
        const obs = new MutationObserver(() => {
          if (document.querySelector(selector)) {
            obs.disconnect();
            resolve(true);
          }
        });
        obs.observe(document.documentElement, { childList: true, subtree: true });
        setTimeout(() => { obs.disconnect(); reject("timeout"); }, timeout);
      });
    },
    args: [selector, timeout],
  });
}

async function exec(tabId, fn) {
  return chrome.scripting.executeScript({ target: { tabId }, func: fn });
}

async function getMessageBody(message) {
  const url = message.link || `https://e.mail.ru/message/${encodeURIComponent(message.id)}/`;
  const tabId = await openHiddenTab(url);

  try {
    await waitForSelector(tabId, ".letter__body, .letter__content, .readarea, [data-testid='letter-body'], .letter-body__body-content", WAIT_LETTERS_MS);

    const results = await exec(tabId, () => {
      const selectors = [
        '.letter__body',
        '.letter__content',
        '.readarea',
        "[data-testid='letter-body']",
        '.letter-body__body-content',
        '.message__body',
        'article.letter'
      ];

      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) {
          const clone = el.cloneNode(true);
          clone.querySelectorAll('script, style, noscript, svg, img, video, iframe, button, input, textarea, select').forEach(n => n.remove());
          return clone.innerHTML.trim();
        }
      }

      const html = document.documentElement.outerHTML;
      const m = html.match(/<article[^>]*class="letter[^"]*"[^>]*>([\s\S]*)<\/article>/i);
      if (m) return m[1].trim();

      return '';
    });

    const body = results?.[0]?.result || '';
    return body;
  } catch (e) {
    console.error('getMessageBody FAILED:', e);
    return '';
  } finally {
    try { await chrome.tabs.remove(tabId); } catch {}
  }
}

async function markOneMessageRead(messageHref) {
  const midMatch = messageHref.match(/(\d+)/);
  if (!midMatch) return;
  const MID = midMatch[1];
  const tabId = await openHiddenTab("https://e.mail.ru/search/?q_read=1");

  try {
    await waitForSelector(tabId, "a.llc", WAIT_LETTERS_MS);
    await chrome.scripting.executeScript({
      target: { tabId },
      args: [MID],
      func: (MID) => {
        function rc(el) {
          ["pointerover","pointerenter","mouseover","mouseenter",
           "pointermove","mousemove","pointerdown","mousedown",
           "pointerup","mouseup","click"].forEach(t =>
            el.dispatchEvent(new MouseEvent(t, {bubbles:true,cancelable:true,view:window}))
          );
        }
        const row = document.querySelector(`a.llc[data-id="${MID}"]`);
        if (!row) return {ok:false, reason:"row not found MID="+MID};
        const dot = row.querySelector('aside[title="Пометить прочитанным"]');
        if (!dot) {
          const titles = Array.from(row.querySelectorAll("aside")).map(a=>a.title||a.className);
          return {ok:false, reason:"aside not found, titles="+JSON.stringify(titles)};
        }
        row.scrollIntoView({block:"center"});
        rc(dot);
        return {ok:true};
      },
    });
    await new Promise(r => setTimeout(r, MARK_READ_DELAY_MS));
  } catch(e) {
    console.error("markOne error:", e);
  } finally {
    try { await chrome.tabs.remove(tabId); } catch {}
  }
}

async function replyToMessage(message) {
  const url = message.link || `https://e.mail.ru/message/${encodeURIComponent(message.id)}/`;
  const tab = await chrome.tabs.create({ url, active: true });
  const tabId = tab.id;

  try {
    await waitForSelector(tabId, ".button2_reply, [title='Ответить'], .portal-menu-element_reply", WAIT_LETTERS_MS);
    await exec(tabId, () => {
      function rc(el) {
        ["pointerover","pointerenter","mouseover","mouseenter",
         "pointermove","mousemove","pointerdown","mousedown",
         "pointerup","mouseup","click"].forEach(t =>
          el.dispatchEvent(new MouseEvent(t, {bubbles:true,cancelable:true,view:window}))
        );
      }
      const btn = document.querySelector('.button2_reply, [title="Ответить"], .portal-menu-element_reply');
      if (!btn) return {ok:false, reason:"reply button not found"};
      rc(btn);
      return {ok:true};
    });
    await new Promise(r => setTimeout(r, MARK_READ_DELAY_MS));
  } catch(e) {
    console.error("replyToMessage error:", e);
  }
}

async function performAction(message, action) {
  const url = message.link || `https://e.mail.ru/message/${encodeURIComponent(message.id)}/`;
  const tabId = await openHiddenTab(url);

  try {
    const selectors = {
      delete: ".button2_delete, [title*='Удалить'], .portal-menu-element_delete",
      spam: ".button2_spam, [title*='Спам'], .portal-menu-element_spam",
      archive: ".button2_archive, [title*='Архив'], .portal-menu-element_archive"
    };
    const selector = selectors[action];
    if (!selector) throw new Error(`Unknown action: ${action}`);

    await waitForSelector(tabId, selector, WAIT_LETTERS_MS);
    await exec(tabId, () => {
      function rc(el) {
        ["pointerover","pointerenter","mouseover","mouseenter",
         "pointermove","mousemove","pointerdown","mousedown",
         "pointerup","mouseup","click"].forEach(t =>
          el.dispatchEvent(new MouseEvent(t, {bubbles:true,cancelable:true,view:window}))
        );
      }
      const btn = document.querySelector(selector);
      if (!btn) return {ok:false, reason:`${action} button not found`};
      rc(btn);
      return {ok:true};
    });
    await new Promise(r => setTimeout(r, MARK_READ_DELAY_MS));
  } catch(e) {
    console.error(`performAction ${action} error:`, e);
  } finally {
    try { await chrome.tabs.remove(tabId); } catch {}
  }
}

async function markAllReadInList(url) {
  const tabId = await openHiddenTab(url);
  try {
    function rc(el) {
      ["pointerover","pointerenter","mouseover","mouseenter",
       "pointermove","mousemove","pointerdown","mousedown",
       "pointerup","mouseup","click"].forEach(t =>
        el.dispatchEvent(new MouseEvent(t, {bubbles:true,cancelable:true,view:window}))
      );
    }
    await waitForSelector(tabId, "a.llc", WAIT_LETTERS_MS);
    await waitForSelector(tabId, "[title*='Выделить все']", WAIT_PANEL_MS);

    await exec(tabId, () => {
      function rc(el) {
        ["pointerover","pointerenter","mouseover","mouseenter",
         "pointermove","mousemove","pointerdown","mousedown",
         "pointerup","mouseup","click"].forEach(t =>
          el.dispatchEvent(new MouseEvent(t, {bubbles:true,cancelable:true,view:window}))
        );
      }
      const btn = document.querySelector("[title*='Выделить все']");
      if (btn) rc(btn);
    });

    await waitForSelector(tabId, ".button2_status_read", WAIT_PANEL_MS);
    await exec(tabId, () => {
      function rc(el) {
        ["pointerover","pointerenter","mouseover","mouseenter",
         "pointermove","mousemove","pointerdown","mousedown",
         "pointerup","mouseup","click"].forEach(t =>
          el.dispatchEvent(new MouseEvent(t, {bubbles:true,cancelable:true,view:window}))
        );
      }
      const btn = document.querySelector(".button2_status_read");
      if (btn) rc(btn);
    });

    await new Promise(r => setTimeout(r, MARK_READ_DELAY_MS));
  } catch (e) {
    console.error("markAllReadInList FAILED:", e);
  } finally {
    try { await chrome.tabs.remove(tabId); } catch {}
  }
}

// ---------------- messaging ----------------
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
if (msg.type === "getState") {
         const { [ACCOUNTS_KEY]: accounts = [] } = await chrome.storage.local.get(ACCOUNTS_KEY);
         const { [LAST_MESSAGES_KEY]: cache = {} } = await chrome.storage.local.get(LAST_MESSAGES_KEY);
         sendResponse({ accounts, cache });
       } else if (msg.type === "FORCE_CHECK") {
         await pollAll();
         sendResponse({ ok: true });
       } else if (msg.type === "markRead") {
        try {
          if (msg.href) {
            await markOneMessageRead(msg.href);
          } else {
            await markAllReadInList("https://e.mail.ru/search/?q_read=1");
          }
          await pollAll();
          sendResponse({ ok: true });
        } catch (e) {
          console.error("markRead FAILED:", e);
          sendResponse({ ok: false, error: String(e) });
        }
      } else if (msg.type === "addAccount") {
        const email = msg.email?.trim().toLowerCase();
        const validation = validateEmail(email);
        if (!validation.valid) {
          sendResponse({ ok: false, error: validation.error });
          return;
        }
        const { [ACCOUNTS_KEY]: accounts = [] } = await chrome.storage.local.get(ACCOUNTS_KEY);
        if (!accounts.some((a) => (typeof a === "string" ? a : a.email) === email)) {
          accounts.push({ email });
        }
        await chrome.storage.local.set({ [ACCOUNTS_KEY]: accounts });
        await pollAll();
        sendResponse({ ok: true });
      } else if (msg.type === "updateInterval") {
        const minutes = Number(msg.minutes);
        if (!Number.isFinite(minutes) || !Number.isInteger(minutes) || minutes < MIN_INTERVAL || minutes > MAX_INTERVAL) {
          sendResponse({ ok: false, error: `Интервал должен быть от ${MIN_INTERVAL} до ${MAX_INTERVAL} минут` });
          return;
        }
        await chrome.storage.local.set({ checkInterval: minutes });
        await ensureAlarm();
        sendResponse({ ok: true });
      } else if (msg.type === "previewSound") {
        await previewSound(null, msg.sound);
        sendResponse({ ok: true });
      } else if (msg.type === "getMessageBody") {
        try {
          const body = await getMessageBody(msg.message);
          sendResponse({ ok: true, body });
        } catch (e) {
          console.error("getMessageBody FAILED:", e);
          sendResponse({ ok: false, error: String(e), body: '' });
        }
      } else if (msg.type === "replyToMessage") {
        try {
          await replyToMessage(msg.message);
          sendResponse({ ok: true });
        } catch (e) {
          console.error("replyToMessage FAILED:", e);
          sendResponse({ ok: false, error: String(e) });
        }
      } else if (msg.type === "deleteMessage") {
        try {
          await performAction(msg.message, 'delete');
          sendResponse({ ok: true });
        } catch (e) {
          console.error("deleteMessage FAILED:", e);
          sendResponse({ ok: false, error: String(e) });
        }
      } else if (msg.type === "spamMessage") {
        try {
          await performAction(msg.message, 'spam');
          sendResponse({ ok: true });
        } catch (e) {
          console.error("spamMessage FAILED:", e);
          sendResponse({ ok: false, error: String(e) });
        }
      } else if (msg.type === "archiveMessage") {
        try {
          await performAction(msg.message, 'archive');
          sendResponse({ ok: true });
        } catch (e) {
          console.error("archiveMessage FAILED:", e);
          sendResponse({ ok: false, error: String(e) });
        }
      }
    } catch (e) {
      console.error("Message handler error:", e);
      sendResponse({ ok: false, error: String(e) });
    }
  })();
  return true;
});