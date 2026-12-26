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

  // --- Compose / Reply / Refresh ---
  function openCompose(replyTo) {
    let url = 'https://e.mail.ru/?view=cm&fs=1&tf=1';
    if (replyTo) {
      const rawFrom = (replyTo.from || '').trim();
      let to = extractEmail(rawFrom) || '';
      if (!to && rawFrom) {
        to = rawFrom;
      }
      const subject = (replyTo.subject || '').trim();
      const su = subject.startsWith('Re: ') ? subject : `Re: ${subject}`;
      const body = `\n\n${new Date().toISOString()} <${to}>:\n${replyTo.summary || ''}`;
      url = `https://e.mail.ru/?view=cm&tf=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`;
      console.debug('openCompose url', url);
    }
    try {
      chrome.tabs.create({ url });
    } catch (e) {
      console.error('openCompose failed:', e);
      window.open(url, '_blank');
    }
  }

  document.getElementById('compose-btn')?.addEventListener('click', () => openCompose());
  document.getElementById('refresh-btn')?.addEventListener('click', async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'FORCE_CHECK' });
      render();
    } catch (e) {
      console.error('Force check failed:', e);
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
      const response = await chrome.runtime.sendMessage({ type: 'updateInterval', minutes: raw });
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
      await chrome.runtime.sendMessage({ type: 'previewSound', sound: chrome.runtime.getURL(value) });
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
      <button type="button" class="delete-btn">${t('delete')}</button>
      <button type="button" class="spam-btn">${t('spam')}</button>
      <button type="button" class="archive-btn">${t('archive')}</button>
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
  replyBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    try {
      const replyPayload = {
        from: safeFrom,
        subject: safeSubject,
        summary: safeSummary,
      };
      console.debug('reply click', replyPayload);
      openCompose(replyPayload);
    } catch (err) {
      console.error(t('replyFailed'), err);
    }
  });

  const deleteBtn = item.querySelector('.delete-btn');
  console.debug('deleteBtn', deleteBtn);
  deleteBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    console.debug('delete click', safeLink);
    if (safeLink && safeLink !== '#') {
      chrome.tabs.create({ url: safeLink }).catch((e) => {
        console.error('delete tabs.create failed:', e);
        window.open(safeLink, '_blank');
      });
    }
  });

  const spamBtn = item.querySelector('.spam-btn');
  console.debug('spamBtn', spamBtn);
  spamBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    console.debug('spam click', safeLink);
    if (safeLink && safeLink !== '#') {
      chrome.tabs.create({ url: safeLink }).catch((e) => {
        console.error('spam tabs.create failed:', e);
        window.open(safeLink, '_blank');
      });
    }
  });

  const archiveBtn = item.querySelector('.archive-btn');
  console.debug('archiveBtn', archiveBtn);
  archiveBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    console.debug('archive click', safeLink);
    if (safeLink && safeLink !== '#') {
      chrome.tabs.create({ url: safeLink }).catch((e) => {
        console.error('archive tabs.create failed:', e);
        window.open(safeLink, '_blank');
      });
    }
  });

  const previewBtn = item.querySelector('.preview-btn');
  console.debug('previewBtn', previewBtn);
  previewBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    console.debug('preview click', safeLink);
    if (safeLink && safeLink !== '#') {
      chrome.tabs.create({ url: safeLink }).catch((e) => {
        console.error('preview tabs.create failed:', e);
        window.open(safeLink, '_blank');
      });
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
      console.log('render start');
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
      console.log('render messages count', messagesToDisplay.length);
      messagesToDisplay.forEach((m, i) => console.log('render msg', i, 'link=', m.link, 'subject=', m.subject));
      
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
      const response = await chrome.runtime.sendMessage({ type: 'addAccount', email });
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