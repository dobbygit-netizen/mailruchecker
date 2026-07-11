// Mail.ru Checker - Settings Page (ES module)
import { validateEmail, SUPPORTED_DOMAINS } from './src/domains.js';

function init() {
  console.log('Страница настроек загружена');

  // Элементы формы
  const checkIntervalInput = document.getElementById('checkInterval');
  const showNotificationsCheckbox = document.getElementById('showNotifications');
  const playSoundCheckbox = document.getElementById('playSound');
  const accountsContainer = document.getElementById('accountsContainer');
  const addAccountButton = document.getElementById('addAccount');
  const saveButton = document.getElementById('saveSettings');
  const statusElement = document.getElementById('status');

  // Загрузка текущих настроек
  loadSettings();

  // Обработчики событий
  addAccountButton?.addEventListener('click', () => {
    addAccountField();
  });

  saveButton?.addEventListener('click', async () => {
    await saveSettings();
  });

  // Загрузка настроек из storage
  async function loadSettings() {
    try {
      const { settings } = await chrome.storage.local.get('settings');

      if (settings) {
        if (checkIntervalInput) {
          checkIntervalInput.value = settings.checkInterval || 5;
        }
        if (showNotificationsCheckbox) {
          showNotificationsCheckbox.checked = settings.showNotifications !== false;
        }
        if (playSoundCheckbox) {
          playSoundCheckbox.checked = settings.playSound === true;
        }

        if (accountsContainer) {
          accountsContainer.innerHTML = '';
          if (settings.accounts && settings.accounts.length > 0) {
            settings.accounts.forEach(account => {
              addAccountField(account);
            });
          } else {
            addAccountField();
          }
        }
      } else {
        addAccountField();
      }
    } catch (error) {
      console.error('Ошибка загрузки настроек:', error);
      showStatus('Ошибка загрузки настроек', 'error');
    }
  }

  // Добавление поля для аккаунта
  function addAccountField(account = null) {
    const accountDiv = document.createElement('div');
    accountDiv.className = 'account-field';

    const emailInput = document.createElement('input');
    emailInput.type = 'email';
    emailInput.className = 'account-email';
    emailInput.placeholder = 'example@mail.ru';
    emailInput.value = account?.email || '';

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'remove-account';
    removeButton.textContent = '✕';
    removeButton.title = 'Удалить аккаунт';

    removeButton.addEventListener('click', () => {
      accountDiv.remove();
      if (accountsContainer.children.length === 0) {
        addAccountField();
      }
    });

    accountDiv.appendChild(emailInput);
    accountDiv.appendChild(removeButton);
    accountsContainer.appendChild(accountDiv);

    emailInput.focus();
  }

  // Сохранение настроек
  async function saveSettings() {
    try {
      saveButton.disabled = true;

      const settings = {
        checkInterval: parseInt(checkIntervalInput.value) || 5,
        showNotifications: showNotificationsCheckbox.checked,
        playSound: playSoundCheckbox.checked,
        accounts: []
      };

      if (settings.checkInterval < 1 || settings.checkInterval > 60) {
        showStatus('Интервал проверки должен быть от 1 до 60 минут', 'error');
        saveButton.disabled = false;
        return;
      }

      // Сбор и валидация аккаунтов (все домены экосистемы)
      const accountFields = accountsContainer.querySelectorAll('.account-email');
      let hasInvalid = false;
      accountFields.forEach(field => {
        const email = field.value.trim();
        if (!email) return;
        const v = validateEmail(email);
        if (!v.valid) {
          field.style.borderColor = '#ff4444';
          hasInvalid = true;
          return;
        }
        field.style.borderColor = '';
        settings.accounts.push({ email: email.toLowerCase() });
      });

      if (hasInvalid) {
        showStatus('Поддерживаются только домены: ' + SUPPORTED_DOMAINS.join(', '), 'error');
        saveButton.disabled = false;
        return;
      }

      await chrome.storage.local.set({ settings });

      // Синхронизируем с аккаунтами, которые использует service worker
      const { accounts: existing = [] } = await chrome.storage.local.get('accounts');
      const merged = [...existing];
      settings.accounts.forEach(({ email }) => {
        if (!merged.some(a => (typeof a === 'string' ? a : a.email) === email)) {
          merged.push({ email });
        }
      });
      await chrome.storage.local.set({ accounts: merged });

      await chrome.runtime.sendMessage({
        action: 'updateSettings',
        settings
      });

      showStatus('Настройки сохранены', 'success');
    } catch (error) {
      console.error('Ошибка сохранения настроек:', error);
      showStatus('Ошибка сохранения настроек', 'error');
    } finally {
      saveButton.disabled = false;
    }
  }

  function showStatus(message, type = 'info') {
    if (!statusElement) return;
    statusElement.textContent = message;
    statusElement.className = `status ${type}`;
    statusElement.style.display = 'block';
    setTimeout(() => {
      statusElement.style.display = 'none';
    }, 3000);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

console.log('Settings script загружен');
