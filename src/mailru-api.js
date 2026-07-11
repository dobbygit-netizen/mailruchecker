// src/mailru-api.js — Чистая, тестируемая логика получения счётчика
// непрочитанных писем для экосистемы Mail.ru.
//
// Один API для всех доменов: почта передаётся параметром email, поэтому
// отдельные провайдеры для list.ru/bk.ru/inbox.ru не нужны.

import { isSupportedDomain, extractDomain } from "./domains.js";

const CHECKER_API_BASE = "https://mailru-checker-api.e.mail.ru/api/v1";
const NAVIDATA_URL = "https://portal.mail.ru/NaviData?mac=1";

export function buildTokenUrl(email) {
  return `${CHECKER_API_BASE}/tokens?email=${encodeURIComponent(email)}&x-email=${encodeURIComponent(email)}`;
}

export function buildUnreadUrl(email, token) {
  return `${CHECKER_API_BASE}/messages/status/unread?email=${encodeURIComponent(email)}&x-email=${encodeURIComponent(email)}&token=${encodeURIComponent(token || "")}&limit=50`;
}

export function normalizeFrom(m) {
  const f = m.correspondents?.from?.[0] || m.from || m.sender;
  if (!f) return "";
  if (typeof f === "string") return f;
  const name = f.name || f.display_name || "";
  const mail = f.email || f.address || "";
  if (name && mail) return `${name} <${mail}>`;
  return mail || name || "";
}

export function buildMessageLink(m) {
  const fid = String(m.fid ?? m.folder_id ?? m.folder ?? "5");
  const mid = m.id || m.mid || m.message_id || m.msgid || "";
  const direct = m.link || m.url || "";
  if (direct) return direct;
  if (mid && /:/.test(mid))
    return `https://e.mail.ru/${encodeURIComponent(fid)}/${encodeURIComponent(mid)}/`;
  if (mid) return `https://e.mail.ru/message/${encodeURIComponent(mid)}/`;
  return "https://e.mail.ru/messages/inbox/";
}

// Нормализует сырой JSON ответа API в список сообщений.
export function parseUnreadResponse(json) {
  const arr = json?.body || json?.data || json?.items || json?.messages || [];
  if (!Array.isArray(arr)) return [];
  return arr.map((m) => ({
    id: m.id || m.mid || m.message_id || m.msgid || "",
    subject: m.subject || m.subj || "(без темы)",
    from: normalizeFrom(m),
    link: buildMessageLink(m),
    fid: String(m.fid ?? m.folder_id ?? m.folder ?? "5"),
    timestamp: m.timestamp || Date.now(),
  }));
}

async function fetchToken(email, fetchFn) {
  const r = await fetchFn(buildTokenUrl(email), { method: "GET" });
  if (!r.ok) throw new Error("token fetch failed " + r.status);
  const j = await r.json().catch(() => ({}));
  return j?.body?.token || j?.token || null;
}

// Основная функция. fetchFn инжектируется для тестов.
// Возвращает { count, messages, error } — падать не должно.
export async function fetchUnreadList(email, fetchFn = fetch) {
  let count = 0;
  let list = [];
  let error = null;

  try {
    const token = await fetchToken(email, fetchFn);
    const r = await fetchFn(buildUnreadUrl(email, token), { method: "GET" });
    if (!r.ok) {
      error = new Error(`API недоступен (код ${r.status})`);
    } else {
      const j = await r.json().catch(() => ({}));
      list = parseUnreadResponse(j);
      count = list.length;
    }
  } catch (e) {
    // Протухший токен / сеть / CORS — ловим, не падаем.
    error = e instanceof Error ? e : new Error(String(e));
  }

  // Fallback: NaviData (cross-domain cookies экосистемы)
  if (!count) {
    try {
      const nav = await fetchFn(NAVIDATA_URL, { method: "GET", credentials: "include" });
      if (nav.ok) {
        const text = await nav.text();
        const m = text.match(/"unread":\s*(\d+)/i);
        if (m) {
          count = parseInt(m[1], 10) || 0;
          error = null; // NaviData дал валидный ответ
        }
      }
    } catch {
      // игнорируем — оставляем исходную ошибку
    }
  }

  if (count > 0 && list.length === 0) {
    list = [{
      id: "placeholder",
      subject: `${count} непрочитанных писем`,
      from: "",
      link: "https://e.mail.ru/messages/inbox/",
      fid: "5",
      timestamp: Date.now(),
    }];
  }

  return { count, messages: list, error };
}

// Суммирует счётчики по нескольким ящикам и собирает сообщения.
// Возвращает { totalUnread, byEmail, hadError, errors }.
export function summarizeAccounts(resultsByEmail) {
  let totalUnread = 0;
  let hadError = false;
  const byEmail = {};
  const errors = {};

  for (const [email, res] of Object.entries(resultsByEmail)) {
    const messages = res.messages || [];
    byEmail[email] = messages;
    totalUnread += res.count || messages.length;
    if (res.error) {
      hadError = true;
      errors[email] = res.error.message || String(res.error);
    }
  }

  return { totalUnread, byEmail, hadError, errors };
}

// Валидирует, что email относится к экосистеме, перед вызовом API.
export function isAccountSupported(email) {
  return isSupportedDomain(extractDomain(email));
}
