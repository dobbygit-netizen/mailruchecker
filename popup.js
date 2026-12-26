// popup.js — интерфейс v0.0.4
import { validateEmail, SUPPORTED_DOMAINS, DOMAIN_META, extractDomain } from './src/domains.js';
import { t, getLang, load, setLang } from './src/i18n.js';

async function init() {
  console.log('popup init start');
  await load();
  console.log('popup init after load, lang=', getLang());
  console.log('popup init after load, lang=', getLang());
  const badgeEl = document.getElementById('badge');
  const accountsListEl = document.getElementById('accounts-list');
  const messagesListEl = document.getElementById('messages-list');
  const newAccountEmailEl = document.getElementById('new-account-email');
  const btnAddAccount = document.getElementById('btn-add-account');
  const emailErrorEl = document.getElementById('email-error');
  const themeToggle = document.getElementById('theme-toggle');
  const settingsToggle = document.getElementById('settings-toggle');
  const backBtn = document.getElementById('back-btn');
  const mainView = document.getElementById('view-main');
  const settingsView = document.getElementById('view-settings');
  const checkIntervalEl = document.getElementById('check-interval');
  const intervalErrorEl = document.getElementById('interval-error');
  const saveSettingsBtn = document.getElementById('save-settings');
  const soundSelectEl = document.getElementById('popup-sound-select');
  const previewSoundBtn = document.getElementById('popup-preview-sound');
  const previewOverlay = document.getElementById('preview-overlay');
  const previewSubject = document.getElementById('preview-subject');
  const previewBody = document.getElementById('preview-body');
  const previewClose = document.getElementById('preview-close');
  const MIN_INTERVAL = 1;
  const MAX_INTERVAL = 60;

  async function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      await chrome.storage.local.set({ theme });
    } catch {}
  }

  async function initTheme() {
    try {
      const { theme = 'light' } = await chrome.storage.local.get('theme');
      await applyTheme(theme);
    } catch {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  }

  themeToggle?.addEventListener('click', async () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    await applyTheme(next);
  });

  // --- Переключение между видами (главный / настройки) ---
  function showView(view) {
    if (view === 'settings') {
      mainView.classList.add('hidden');
      settingsView.classList.remove('hidden');
      loadInterval();
      applyI18n();
    } else {
      settingsView.classList.add('hidden');
      mainView.classList.remove('hidden');
    }
  }

  settingsToggle?.addEventListener('click', () => showView('settings'));
  backBtn?.addEventListener('click', () => showView('main'));

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
  }

  const SEND_TIMEOUT_MS = 8000;

  async function sendMessageWithTimeout(message) {
    const timeout = new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`Сервис-воркер не ответил за ${SEND_TIMEOUT_MS} мс`)), SEND_TIMEOUT_MS);
    });
    return Promise.race([chrome.runtime.sendMessage(message), timeout]);
  }

  function showGlobalError(message) {
    const el = document.getElementById('api-error');
    if (!el) {
      return;
    }
    el.textContent = message;
    el.style.display = 'block';
    setTimeout(() => {
      el.style.display = 'none';
    }, 5000);
  }

  previewClose?.addEventListener('click', () => {
    previewOverlay.classList.add('hidden');
    previewBody.innerHTML = '';
  });

  async function openPreview(message) {
    if (!message) return;
    if (safeLink && safeLink !== '#') {
      chrome.tabs.create({ url: safeLink });
    }
  }

  // --- Header actions / Refresh ---
  function openMail() {
    const url = 'https://e.mail.ru/';
    try {
      const result = chrome.tabs.create({ url });
      if (result && typeof result.catch === 'function') {
        result.catch((e) => {
          console.error('open mail tabs.create failed:', e);
          window.open(url, '_blank');
        });
      }
    } catch (e) {
      console.error('open mail failed:', e);
      window.open(url, '_blank');
    }
  }

  document.getElementById('compose-btn')?.addEventListener('click', openMail);
  document.getElementById('refresh-btn')?.addEventListener('click', async () => {
    try {
      await sendMessageWithTimeout({ type: 'checkNow' });
      render();
    } catch (e) {
      console.error('Check now failed:', e);
      showGlobalError('Не удалось обновить почту: ' + String(e.message || e));
    }
  });

  // --- Интервал проверки почты ---
  async function loadInterval() {
    try {
      const { checkInterval } = await chrome.storage.local.get('checkInterval');
      const value = Number(checkInterval);
      checkIntervalEl.value = (Number.isFinite(value) && value >= MIN_INTERVAL && value <= MAX_INTERVAL)
        ? value
        : 5;
    } catch {
      checkIntervalEl.value = 5;
    }
    clearIntervalError();
  }

  function showIntervalError(message) {
    intervalErrorEl.textContent = message;
    intervalErrorEl.style.display = 'block';
    checkIntervalEl.style.borderColor = 'var(--error-color)';
  }

  function clearIntervalError() {
    intervalErrorEl.textContent = '';
    intervalErrorEl.style.display = 'none';
    checkIntervalEl.style.borderColor = '';
  }

  checkIntervalEl?.addEventListener('input', clearIntervalError);

  saveSettingsBtn?.addEventListener('click', async () => {
    const raw = Number(checkIntervalEl.value);
    if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < MIN_INTERVAL || raw > MAX_INTERVAL) {
      showIntervalError(t('intervalRange', { min: MIN_INTERVAL, max: MAX_INTERVAL }));
      return;
    }

    saveSettingsBtn.disabled = true;
    const prevText = saveSettingsBtn.textContent;
    saveSettingsBtn.textContent = t('saving');

    try {
      await chrome.storage.local.set({ checkInterval: raw });
      const response = await sendMessageWithTimeout({ type: 'updateInterval', minutes: raw });
      if (response && response.ok) {
        intervalErrorEl.textContent = t('saved');
        intervalErrorEl.style.display = 'block';
        intervalErrorEl.style.color = 'var(--indicator-3)';
        setTimeout(() => {
          intervalErrorEl.textContent = '';
          intervalErrorEl.style.display = 'none';
          intervalErrorEl.style.color = '';
        }, 1500);
      } else {
        showIntervalError(response?.error || t('applyIntervalFailed'));
      }
    } catch (e) {
      showIntervalError(t('saveError'));
    } finally {
      saveSettingsBtn.disabled = false;
      saveSettingsBtn.textContent = prevText;
    }
  });

  previewSoundBtn?.addEventListener('click', async () => {
    const value = soundSelectEl?.value;
    if (!value) return;

    try {
      await sendMessageWithTimeout({ type: 'previewSound', sound: chrome.runtime.getURL(value) });
    } catch (e) {
      console.error(t('previewSoundFailed'), e);
    }
  });

  await initTheme();

  function showError(message) {
    emailErrorEl.textContent = message;
    emailErrorEl.style.display = 'block';
  }

  function clearError() {
    emailErrorEl.textContent = '';
    emailErrorEl.style.display = 'none';
  }

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Generate HTML for a single message with avatar and timestamp
function createMessageElement(message, avatarUrl) {
  const item = document.createElement('div');
  item.className = 'message-item';
  const initials = generateAvatarInitials(message.from);
  const avatarImg = avatarUrl
    ? `<img class="avatar-img" src="${avatarUrl}" alt="" loading="lazy">`
    : '';
  const safeLink = message.link || '#';
  const safeSubject = escapeHtml(message.subject || '');
  const safeFrom = escapeHtml(message.from || '');
  const safeSummary = escapeHtml(message.summary || '');
  console.debug('createMessageElement', safeLink, safeSubject);
  item.innerHTML = `
    <div class="msg-header">
      <span class="msg-from">
        <span class="avatar" aria-label="Avatar for ${safeFrom.replace(/"/g, '&quot;')}">
          ${avatarImg}
          <span class="avatar-initials">${initials}</span>
        </span>
        <span>${safeFrom}</span>
      </span>
      <span class="msg-timestamp" aria-label="Message timestamp">${formatRelativeTime(message.timestamp)}</span>
      <span class="msg-subject">${safeSubject}</span>
    </div>
    <div class="msg-actions">
      <a class="openLink" href="${safeLink}" target="_blank" rel="noopener noreferrer" title="Открыть письмо">${t('open')}</a>
      <button type="button" class="preview-btn" data-id="${message.id}" data-link="${encodeURIComponent(safeLink)}" data-subject="${encodeURIComponent(safeSubject)}">${t('preview')}</button>
      <button type="button" class="reply-btn" data-email="${encodeURIComponent(safeFrom)}" data-subject="${encodeURIComponent(safeSubject)}" data-summary="${encodeURIComponent(safeSummary)}">${t('reply')}</button>
      <button type="button" class="delete-btn" data-id="${message.id}">${t('delete')}</button>
      <button type="button" class="spam-btn" data-id="${message.id}">${t('spam')}</button>
      <button type="button" class="archive-btn" data-id="${message.id}">${t('archive')}</button>
    </div>
  `;

  const openLink = item.querySelector('.openLink');
  console.debug('openLink', openLink);
  openLink?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    console.debug('openLink click', safeLink);
    if (safeLink && safeLink !== '#') {
      chrome.tabs.create({ url: safeLink }).catch((e) => {
        console.error('openLink tabs.create failed:', e);
        window.open(safeLink, '_blank');
      });
    }
  });

  const replyBtn = item.querySelector('.reply-btn');
  console.debug('replyBtn', replyBtn);
  replyBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    e.preventDefault();
    console.debug('reply click', message.id);
    try {
      const response = await sendMessageWithTimeout({ type: 'reply', id: message.id });
      if (response && response.ok) {
        await render();
      } else {
        showGlobalError(response?.error || 'Не удалось отправить ответ');
      }
    } catch (err) {
      console.error('reply failed:', err);
      showGlobalError('Ошибка при ответе: ' + String(err.message || err));
    }
  });

  const deleteBtn = item.querySelector('.delete-btn');
  console.debug('deleteBtn', deleteBtn);
  deleteBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    e.preventDefault();
    console.debug('delete click', message.id);
    try {
      const response = await sendMessageWithTimeout({ type: 'delete', id: message.id });
      if (response && response.ok) {
        await render();
      } else {
        showGlobalError(response?.error || 'Не удалось удалить письмо');
      }
    } catch (err) {
      console.error('delete failed:', err);
      showGlobalError('Ошибка при удалении: ' + String(err.message || err));
    }
  });

  const spamBtn = item.querySelector('.spam-btn');
  console.debug('spamBtn', spamBtn);
  spamBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    e.preventDefault();
    console.debug('spam click', message.id);
    try {
      const response = await sendMessageWithTimeout({ type: 'spam', id: message.id });
      if (response && response.ok) {
        await render();
      } else {
        showGlobalError(response?.error || 'Не удалось пометить как спам');
      }
    } catch (err) {
      console.error('spam failed:', err);
      showGlobalError('Ошибка при пометке как спам: ' + String(err.message || err));
    }
  });

  const archiveBtn = item.querySelector('.archive-btn');
  console.debug('archiveBtn', archiveBtn);
  archiveBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    e.preventDefault();
    console.debug('archive click', message.id);
    try {
      const response = await sendMessageWithTimeout({ type: 'archive', id: message.id });
      if (response && response.ok) {
        await render();
      } else {
        showGlobalError(response?.error || 'Не удалось archive письмо');
      }
    } catch (err) {
      console.error('archive failed:', err);
      showGlobalError('Ошибка при архивации: ' + String(err.message || err));
    }
  });

  const previewBtn = item.querySelector('.preview-btn');
  console.debug('previewBtn', previewBtn);
  previewBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    e.preventDefault();
    console.debug('preview click', message.id);
    try {
      const response = await sendMessageWithTimeout({ type: 'preview', id: message.id });
      if (response && response.ok) {
        await render();
      } else {
        showGlobalError(response?.error || 'Не удалось открыть предпросмотр');
      }
    } catch (err) {
      console.error('preview failed:', err);
      showGlobalError('Ошибка при открытии предпросмотра: ' + String(err.message || err));
    }
  });

  item.addEventListener('click', (e) => {
    if (e.target.closest('.msg-actions')) return;
    if (safeLink && safeLink !== '#') {
      chrome.tabs.create({ url: safeLink });
    }
  });

  const img = item.querySelector('.avatar-img');
  if (img) {
    const hideInitials = () => {
      const initials = img.nextElementSibling;
      if (initials) initials.style.display = 'none';
    };
    img.addEventListener('load', hideInitials);
    img.addEventListener('error', () => img.remove());
    if (img.complete && img.naturalWidth) hideInitials();
  }

  return item;
}

// Generate avatar initials from name/email
function generateAvatarInitials(text) {
  if (!text) return '?';
  const nameMatch = text.match(/^(.+?)\s*<.*>$/);
  const namePart = nameMatch ? nameMatch[1].trim() : text;
  const parts = namePart.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = (parts[0][0] || '').toUpperCase();
  const last = parts[1] ? (parts[1][0] || '').toUpperCase() : '';
  return first + (last || '') || first;
}

// Build avatar image URL from mail.ru filin service
function buildAvatarUrl(accountEmail, fromStr, token) {
  if (!accountEmail || !token) return null;
  const senderEmail = extractEmail(fromStr);
  const name = getAvatarName(fromStr);
  return `https://filin.mail.ru/pic?user=${encodeURIComponent(accountEmail)}&email=${encodeURIComponent(senderEmail)}&trust=true&sign=${encodeURIComponent(token)}&width=90&height=90&name=${encodeURIComponent(name)}`;
}

function decodeHtmlEntities(str) {
  return str.replace(/&([^;]+);/g, (_, entity) => {
    if (entity.startsWith('#')) {
      const code = entity.slice(1);
      return String.fromCharCode(
        code.startsWith('x') ? parseInt(code.slice(1), 16) : parseInt(code, 10)
      );
    }
    return '';
  });
}

function extractEmail(fromStr) {
  if (!fromStr) return '';
  const decoded = decodeHtmlEntities(fromStr);
  const match = decoded.match(/<([^>]+)>/);
  if (match) return match[1].trim();
  if (decoded.includes('@')) return decoded.trim();
  return '';
}

function getAvatarName(fromStr) {
  if (!fromStr) return '';
  const decoded = decodeHtmlEntities(fromStr);
  const nameMatch = decoded.match(/^(.+?)\s*<.*>$/);
  if (nameMatch) return nameMatch[1].trim();
  if (decoded.includes('@')) {
    const localPart = decoded.split('@')[0];
    return localPart.replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
  return decoded;
}

async function fetchToken(email) {
  const url = `https://mailru-checker-api.e.mail.ru/api/v1/tokens?email=${encodeURIComponent(email)}&x-email=${encodeURIComponent(email)}`;
  const r = await fetch(url, { method: "GET" });
  if (!r.ok) throw new Error("token fetch failed " + r.status);
  const j = await r.json().catch(() => ({}));
  return j?.body?.token || j?.token || null;
}

// Format timestamp relative to now
function formatRelativeTime(timestamp) {
  const then = new Date(timestamp);
  const now = new Date();
  const diffMs = now - then;
  const diffSec = Math.round(diffMs / 1000);
  
  if (diffSec < 60) return 'только что';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} мин. назад`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs} час. назад`;
  const diffDays = Math.round(diffHrs / 24);
  return `${diffDays} дн. назад`;
}

  async function render() {
    try {
      const { accounts = [], cache = {} } = await chrome.runtime.sendMessage({ type: 'getState' });
      const { 'mailru.check.error': apiError } = await chrome.storage.local.get('mailru.check.error');
      const tokenMap = {};
      for (const accountEmail of accounts) {
        try {
          tokenMap[accountEmail] = await fetchToken(accountEmail);
        } catch {
          tokenMap[accountEmail] = null;
        }
      }
      const messagesToDisplay = Object.values(cache).flat();

        const skeletonGroup = document.querySelector('.skeleton-group');
        if (skeletonGroup) {
          skeletonGroup.style.display = 'none';
        }
        
        const displayMessageElements = messagesToDisplay.map(msg => {
          const accountEmail = msg.account || '';
          const token = tokenMap[accountEmail] || null;
          const avatarUrl = buildAvatarUrl(accountEmail, msg.from, token);
          return createMessageElement(msg, avatarUrl);
        });
        
        messagesListEl.innerHTML = '';
        messagesListEl.append(...displayMessageElements);
        if (badgeEl) {
          const totalUnread = messagesToDisplay.length;
          badgeEl.textContent = totalUnread > 999 ? '999+' : String(totalUnread);
        }

    } catch (e) {
      console.warn('Popup render error:', e);
    }
  }

  // Initialize event listeners

  // Initial render
  render();

  // Account management handlers
  btnAddAccount?.addEventListener('click', async () => {
    const email = newAccountEmailEl.value.trim().toLowerCase();
    clearError();

    const validation = validateEmail(email);
    if (!validation.valid) {
      showError(validation.error);
      return;
    }

    btnAddAccount.disabled = true;
    btnAddAccount.textContent = t('adding');

    try {
      const response = await sendMessageWithTimeout({ type: 'addAccount', email });
      if (response.ok) {
        newAccountEmailEl.value = '';
        render();
      } else {
        showError(response.error || t('addAccountError'));
      }
    } catch (e) {
      showError(t('addAccountError'));
    }

    btnAddAccount.disabled = false;
    btnAddAccount.textContent = t('addAccount');
  });

  // Enter key support in input
  newAccountEmailEl?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      btnAddAccount.click();
    }
  });

  render();
}

// <script type="module"> выполняется отложенно (defer), поэтому
// DOMContentLoaded к моменту запуска может уже сработать.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

window.addEventListener('error', (e) => {
  console.error('GLOBAL ERROR', e.message, e.filename, e.lineno);
});

window.addEventListener('unhandledrejection', (e) => {
  console.error('UNHANDLED REJECTION', e.reason);
});