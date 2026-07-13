// Mail.ru Checker - Settings Page (ES module)
import { validateEmail, SUPPORTED_DOMAINS } from './src/domains.js';
import { t, getLang, setLang } from './src/i18n.js';

async function init() {
  await setLang(getLang());
  console.log(t('loadError'));

  const checkIntervalInput = document.getElementById('checkInterval');
  const showNotificationsCheckbox = document.getElementById('showNotifications');
  const playSoundCheckbox = document.getElementById('playSound');
  const soundSettingsDiv = document.getElementById('soundSettings');
  const notificationSoundSelect = document.getElementById('notificationSound');
  const customSoundSection = document.getElementById('customSoundSection');
  const customSoundFile = document.getElementById('customSoundFile');
  const previewSoundButton = document.getElementById('previewSound');
  const accountsContainer = document.getElementById('accountsContainer');
  const addAccountButton = document.getElementById('addAccount');
  const saveButton = document.getElementById('saveSettings');
  const statusElement = document.getElementById('status');
  const languageSelect = document.getElementById('languageSelect');

  let customSoundData = null;

  function applyI18n() {
    document.querySelector('h1').textContent = 'Mail.ru Checker - ' + t('settings');
    document.querySelector('label[for="checkInterval"]').textContent = t('checkInterval') + ' (минуты)';
    document.querySelector('.help-text').textContent = t('helpInterval');
    document.querySelector('label[for="showNotifications"]').textContent = 'Показывать уведомления о новых письмах';
    document.querySelector('label[for="playSound"]').textContent = 'Включить звуковые уведомления о новых письмах';
    document.querySelector('label[for="notificationSound"]').textContent = t('soundNotifications');
    document.querySelector('label[for="customSoundFile"]').textContent = 'Загрузите файл (MP3, OGG, WAV)';
    document.querySelector('.help-text:nth-of-type(2)') && (document.querySelector('.help-text:nth-of-type(2)').textContent = 'Или выберите один из встроенных звуков выше');
    document.getElementById('previewSound').textContent = 'Воспроизвести звук';
    document.querySelector('.section:nth-of-type(2) h2').textContent = 'Аккаунты Mail.ru';
    document.querySelector('.section:nth-of-type(2) .help-text').textContent = 'Добавьте email адреса для мониторинга';
    document.getElementById('addAccount').textContent = '+ Добавить аккаунт';
    document.getElementById('saveSettings').textContent = t('saveSettings');
    if (languageSelect) {
      languageSelect.value = getLang();
    }
  }

  languageSelect?.addEventListener('change', async () => {
    await setLang(languageSelect.value);
    applyI18n();
  });

  loadSettings();
  applyI18n();

  addAccountButton?.addEventListener('click', () => {
    addAccountField();
  });

  saveButton?.addEventListener('click', async () => {
    await saveSettings();
  });

  playSoundCheckbox?.addEventListener('change', () => {
    if (soundSettingsDiv) {
      soundSettingsDiv.style.display = playSoundCheckbox.checked ? 'block' : 'none';
    }
  });

  notificationSoundSelect?.addEventListener('change', () => {
    if (customSoundSection) {
      customSoundSection.style.display = notificationSoundSelect.value === 'custom' ? 'block' : 'none';
    }
  });

  customSoundFile?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      customSoundData = reader.result;
      showStatus(t('soundLoaded'), 'success');
    };
    reader.onerror = () => {
      showStatus(t('fileReadError'), 'error');
    };
    reader.readAsDataURL(file);
  });

  previewSoundButton?.addEventListener('click', async () => {
    try {
      const { soundSettings, customSound } = await chrome.storage.local.get(['soundSettings', 'customSound']);
      let soundUrl = null;

      if (notificationSoundSelect.value === 'custom') {
        soundUrl = customSound || (soundSettings?.custom || null);
      } else {
        soundUrl = chrome.runtime.getURL(notificationSoundSelect.value);
      }

      if (!soundUrl) {
        showStatus(t('selectSound'), 'error');
        return;
      }

      const existingContexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT']
      });
      if (existingContexts.length === 0) {
        await chrome.offscreen.createDocument({
          url: 'offscreen.html',
          reasons: ['AUDIO_PLAYBACK'],
          justification: 'Playing notification sounds for new mail'
        });
        await new Promise(r => setTimeout(r, 500));
      }

      chrome.runtime.sendMessage({ action: 'previewSound', sound: soundUrl });
      showStatus(t('playing'), 'success');
    } catch (error) {
      console.error('Ошибка воспроизведения:', error);
      showStatus(t('playbackError'), 'error');
    }
  });

  async function loadSettings() {
    try {
      const { settings, soundSettings, customSound } = await chrome.storage.local.get(['settings', 'soundSettings', 'customSound']);

      if (settings) {
        if (checkIntervalInput) {
          checkIntervalInput.value = settings.checkInterval || 5;
        }
        if (showNotificationsCheckbox) {
          showNotificationsCheckbox.checked = settings.showNotifications !== false;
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

      const soundEnabled = soundSettings?.enabled === true;
      const builtIn = soundSettings?.builtIn || 'sound/chime.mp3';

      if (playSoundCheckbox) {
        playSoundCheckbox.checked = soundEnabled;
      }
      if (soundSettingsDiv) {
        soundSettingsDiv.style.display = soundEnabled ? 'block' : 'none';
      }
      if (notificationSoundSelect) {
        notificationSoundSelect.value = builtIn;
        if (customSoundSection) {
          customSoundSection.style.display = builtIn === 'custom' ? 'block' : 'none';
        }
      }
      if (builtIn === 'custom' && customSound) {
        customSoundData = customSound;
      }
    } catch (error) {
      console.error(t('loadError'), error);
      showStatus(t('loadError'), 'error');
    }
  }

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

  async function saveSettings() {
    try {
      saveButton.disabled = true;

      const settings = {
        checkInterval: parseInt(checkIntervalInput.value) || 5,
        showNotifications: showNotificationsCheckbox.checked,
        accounts: []
      };

      if (settings.checkInterval < 1 || settings.checkInterval > 60) {
        showStatus(t('intervalRange', { min: 1, max: 60 }), 'error');
        saveButton.disabled = false;
        return;
      }

      if (playSoundCheckbox.checked && notificationSoundSelect.value === 'custom' && !customSoundData) {
        showStatus(t('uploadSound'), 'error');
        saveButton.disabled = false;
        return;
      }

      const soundSettings = {
        enabled: playSoundCheckbox.checked,
        builtIn: notificationSoundSelect?.value || 'sound/chime.mp3',
        custom: customSoundData
      };

      if (soundSettings.enabled && soundSettings.builtIn === 'custom' && customSoundData) {
        await chrome.storage.local.set({ customSound: customSoundData });
      } else {
        await chrome.storage.local.remove('customSound');
      }

      await chrome.storage.local.set({ soundSettings });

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
        showStatus(t('unsupportedDomain', { domains: SUPPORTED_DOMAINS.join(', ') }), 'error');
        saveButton.disabled = false;
        return;
      }

      await chrome.storage.local.set({ settings });

      const { accounts: existing = [] } = await chrome.storage.local.get('accounts');
      const merged = [...existing];
      settings.accounts.forEach(({ email }) => {
        if (!merged.some(a => (typeof a === 'string' ? a : a.email) === email)) {
          merged.push({ email });
        }
      });
      await chrome.storage.local.set({ accounts: merged });

      showStatus(t('settingsSaved'), 'success');
    } catch (error) {
      console.error(t('saveError'), error);
      showStatus(t('saveError'), 'error');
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
