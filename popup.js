// popup.js — интерфейс v0.0.4
document.addEventListener('DOMContentLoaded', async () => {
  const badgeEl = document.getElementById('badge');
  const accountsListEl = document.getElementById('accounts-list');
  const messagesListEl = document.getElementById('messages-list');
  const newAccountEmailEl = document.getElementById('new-account-email');
  const btnAddAccount = document.getElementById('btn-add-account');
  const btnRefresh = document.getElementById('btn-refresh');
  const btnMarkAll = document.getElementById('btn-mark-all');
  const emailErrorEl = document.getElementById('email-error');

  // Allowed Mail.ru domains
  const ALLOWED_DOMAINS = ['mail.ru', 'list.ru', 'bk.ru', 'inbox.ru', 'mail.ua'];

  function validateEmail(email) {
    // Basic email format
    if (!email || !email.includes('@')) {
      return { valid: false, error: 'Введите корректный email' };
    }
    const domain = email.split('@')[1].toLowerCase();
    if (!ALLOWED_DOMAINS.includes(domain)) {
      return { valid: false, error: 'Поддерживаются только домены: ' + ALLOWED_DOMAINS.join(', ') };
    }
    return { valid: true };
  }

  function showError(message) {
    emailErrorEl.textContent = message;
    emailErrorEl.style.display = 'block';
  }

  function clearError() {
    emailErrorEl.textContent = '';
    emailErrorEl.style.display = 'none';
  }

  async function render() {
    try {
      const { accounts = [], cache = {} } = await chrome.runtime.sendMessage({ type: 'getState' });

      // Бейдж
      let total = 0;
      for (const email in cache) total += cache[email]?.length || 0;
      badgeEl.textContent = total > 999 ? '999+' : total;
      badgeEl.classList.toggle('empty', total === 0);

      // Аккаунты
      accountsListEl.innerHTML = '';
      accounts.forEach(acc => {
        const email = typeof acc === 'string' ? acc : acc.email;
        const div = document.createElement('div');
        div.className = 'account-item';
        div.textContent = email;
        accountsListEl.appendChild(div);
      });

      // Сообщения (последний аккаунт или все)
      messagesListEl.innerHTML = '';
      const lastEmail = accounts[accounts.length - 1]?.email || Object.keys(cache)[0];
      const msgs = cache[lastEmail] || [];

      if (msgs.length === 0) {
        messagesListEl.innerHTML = '<div class="empty">Нет непрочитанных</div>';
        return;
      }

      msgs.slice(0, 10).forEach(m => {
        const item = document.createElement('div');
        item.className = 'message-item';
        item.innerHTML = `
          <div class="msg-header">
            <span class="msg-from">${m.from}</span>
            <span class="msg-subject">${m.subject}</span>
          </div>
          <a href="${m.link}" target="_blank" class="msg-link">Открыть</a>
          <button class="msg-mark btn small" data-href="${m.link}">✓</button>
        `;
        messagesListEl.appendChild(item);
      });

      // Обработчики пометки одного письма
      document.querySelectorAll('.msg-mark').forEach(btn => {
        btn.onclick = async (e) => {
          e.preventDefault();
          btn.disabled = true;
          await chrome.runtime.sendMessage({ type: 'markRead', href: btn.dataset.href });
          render();
        };
      });

    } catch (e) {
      console.warn('Popup render error:', e);
    }
  }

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

    const response = await chrome.runtime.sendMessage({ type: 'addAccount', email });

    if (response.ok) {
      newAccountEmailEl.value = '';
      render();
    } else {
      showError(response.error || 'Ошибка при добавлении аккаунта');
    }

    btnAddAccount.disabled = false;
    btnAddAccount.textContent = 'Добавить аккаунт';
  });

  btnRefresh?.addEventListener('click', async () => {
    btnRefresh.disabled = true;
    await chrome.runtime.sendMessage({ type: 'FORCE_CHECK' });
    btnRefresh.disabled = false;
    render();
  });

  btnMarkAll?.addEventListener('click', async () => {
    btnMarkAll.disabled = true;
    btnMarkAll.textContent = 'Обработка...';
    await chrome.runtime.sendMessage({ type: 'markRead' });
    btnMarkAll.disabled = false;
    btnMarkAll.textContent = 'Прочитать всё';
    render();
  });

  // Enter key support in input
  newAccountEmailEl?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      btnAddAccount.click();
    }
  });

  render();
});