// popup.js — интерфейс v0.0.4
document.addEventListener('DOMContentLoaded', async () => {
  const badgeEl = document.getElementById('badge');
  const accountsListEl = document.getElementById('accounts-list');
  const messagesListEl = document.getElementById('messages-list');
  const searchInputEl = document.getElementById('search-input');
  const filterAccountEl = document.getElementById('filter_account');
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

  // Filter messages based on account and search query
  const filteredMessages = (cache, selectedAccount, query) => {
    const allMessages = Object.values(cache).flat();
    const queryLower = query.toLowerCase();
    
    return allMessages.filter(message => {
      // If "all" selected, no account filter
      if (selectedAccount === 'all' || selectedAccount === message.account) {
        return (
          message.subject.toLowerCase().includes(queryLower) ||
          message.from.toLowerCase().includes(queryLower) ||
          (queryLower === '' && message.account) // Show all if query empty
        );
      }
      return false;
    });
  };

  // Generate HTML for a single message
  function createMessageElement(message) {
    const item = document.createElement('div');
    item.className = 'message-item';
    item.innerHTML = `
      <div class="msg-header">
        <span class="msg-from">${message.from}</span>
        <span class="msg-subject">${message.subject}</span>
      </div>
      <a href="${message.link}" target="_blank" class="msg-link">Открыть</a>
      <button class="msg-mark btn small" data-href="${message.link}">✓</button>
    `;
    return item;
  }

  async function render() {
    try {
      const { accounts = [], cache = {} } = await chrome.runtime.sendMessage({ type: 'getState' });
      
      // Update badge
      let total = 0;
      for (const email in cache) total += cache[email]?.length || 0;
      badgeEl.textContent = total > 999 ? '999+' : total;
      badgeEl.classList.toggle('empty', total === 0);

      // Accounts list
      accountsListEl.innerHTML = '';
      accounts.forEach(acc => {
        const email = typeof acc === 'string' ? acc : acc.email;
        const div = document.createElement('div');
        div.className = 'account-item';
        div.textContent = email;
        accountsListEl.appendChild(div);
      });

      // Determine current selection
      const selectedAccount = filterAccountEl.value;
      const searchQuery = searchInputEl.value.trim().toLowerCase();
      
      // Generate filtered messages
      let messagesToDisplay = [];
      if (selectedAccount === 'all') {
        // Aggregate all messages from all accounts
        messagesToDisplay = Object.values(cache).flat();
      } else {
        // Show messages from selected account
        const selectedEmail = selectedAccount.toLowerCase();
        const accountMessages = Object.entries(cache).find(([email]) => email.toLowerCase() === selectedEmail)?.[1] || [];
        messagesToDisplay = selectedMessages || [];
      }
      
      // Apply search filter
      const filteredMessagesArr = querySearch ? filteredMessages(cache, selectedAccount, searchQuery) : messagesToDisplay;
      
      // If search query is empty and we want all messages, use all messages
      const displayMessages = querySearch ? filteredMessagesArr : messagesToDisplay;

      // Display messages with skeleton loading states
      const displayMessageElements = displayMessages.map(message => {
        const el = document.createElement('div');
        el.className = 'message-item';
        el.innerHTML = `
          <div class="msg-header">
            <span class="msg-from">${message.from}</span>
            <span class="msg-subject">${message.subject}</span>
          </div>
          <a href="${message.link}" target="_blank" class="msg-link">Открыть</a>
          <button class="msg-mark btn small" data-href="${message.link}">✓</button>
        `;
        return el;
      });

      // Clear and append messages
      messagesListEl.innerHTML = querySearch && messagesToDisplay.length === 0 
        ? '<div class="no-results">Ничего не найдено</div>' 
        : '';
      
      messagesListEl.append(...displayMessageElements);

      // Process mark-read buttons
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

  // Initialize event listeners
  searchInputEl?.addEventListener('input', () => render());
  filterAccountEl?.addEventListener('change', () => render());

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