// popup.js — интерфейс v0.0.4
import { validateEmail, SUPPORTED_DOMAINS, DOMAIN_META, extractDomain } from './src/domains.js';

async function init() {
  const badgeEl = document.getElementById('badge');
  const accountsListEl = document.getElementById('accounts-list');
  const messagesListEl = document.getElementById('messages-list');
  const newAccountEmailEl = document.getElementById('new-account-email');
  const btnAddAccount = document.getElementById('btn-add-account');
  const emailErrorEl = document.getElementById('email-error');
  const themeToggle = document.getElementById('theme-toggle');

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

  await initTheme();

  function showError(message) {
    emailErrorEl.textContent = message;
    emailErrorEl.style.display = 'block';
  }

  function clearError() {
    emailErrorEl.textContent = '';
    emailErrorEl.style.display = 'none';
  }

// Generate HTML for a single message with avatar and timestamp
function createMessageElement(message, avatarUrl) {
  const item = document.createElement('div');
  item.className = 'message-item';
  const initials = generateAvatarInitials(message.from);
  const avatarImg = avatarUrl
    ? `<img class="avatar-img" src="${avatarUrl}" alt="" loading="lazy">`
    : '';
  item.innerHTML = `
    <div class="msg-header">
      <span class="msg-from">
        <span class="avatar" aria-label="Avatar for ${message.from}">
          ${avatarImg}
          <span class="avatar-initials">${initials}</span>
        </span>
        <span>${message.from}</span>
      </span>
      <span class="msg-timestamp" aria-label="Message timestamp">${formatRelativeTime(message.timestamp)}</span>
      <span class="msg-subject">${message.subject}</span>
    </div>
  `;

  item.addEventListener('click', () => {
    window.open(message.link, '_blank');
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
      const errorBanner = document.getElementById('api-error');
      if (errorBanner) {
        if (apiError) {
          errorBanner.textContent = apiError;
          errorBanner.style.display = 'block';
        } else {
          errorBanner.style.display = 'none';
        }
      }
      
      // Update badge
      let total = 0;
      for (const email in cache) total += cache[email]?.length || 0;
      badgeEl.textContent = total > 999 ? '999+' : total;
      badgeEl.classList.toggle('empty', total === 0);

      // Fetch tokens for all accounts to build avatar URLs
      const accountEmails = accounts.map(acc => typeof acc === 'string' ? acc : acc.email);
      const tokenPromises = accountEmails.map(async email => {
        try {
          return [email, await fetchToken(email)];
        } catch {
          return [email, null];
        }
      });
      const tokenEntries = await Promise.all(tokenPromises);
      const tokenMap = Object.fromEntries(tokenEntries);

      accountsListEl.innerHTML = '';
      accounts.forEach(acc => {
        const email = typeof acc === 'string' ? acc : acc.email;
        const domain = extractDomain(email);
        const meta = DOMAIN_META[domain] || { label: domain, color: '#888' };

        const div = document.createElement('div');
        div.className = 'account-item';

        const label = document.createElement('span');
        label.className = 'domain-label';
        label.textContent = meta.label;
        label.style.backgroundColor = meta.color;

        const text = document.createElement('span');
        text.className = 'account-email-text';
        text.textContent = email;

        div.appendChild(label);
        div.appendChild(text);
        accountsListEl.appendChild(div);
      });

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
    btnAddAccount.textContent = 'Добавление...';

    try {
      const response = await chrome.runtime.sendMessage({ type: 'addAccount', email });
      if (response.ok) {
        newAccountEmailEl.value = '';
        render();
      } else {
        showError(response.error || 'Ошибка при добавлении аккаунта');
      }
    } catch (e) {
      showError('Ошибка при добавлении аккаунта');
    }

    btnAddAccount.disabled = false;
    btnAddAccount.textContent = 'Добавить аккаунт';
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