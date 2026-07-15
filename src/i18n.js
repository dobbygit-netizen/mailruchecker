const STORAGE_KEY = 'i18n';

const DEFAULTS = {
  lang: 'ru',
  messages: {
    ru: {
      extensionName: 'MailRU Checker',
      settings: 'Настройки',
      theme: 'Сменить тему',
      back: 'Назад',
      addAccount: 'Добавить аккаунт',
      saveSettings: 'Сохранить настройки',
      checkInterval: 'Интервал проверки почты',
      minutes: 'мин.',
      helpInterval: 'Допустимо от 1 до 60 минут',
      emailPlaceholder: 'user@mail.ru, user@list.ru, …',
      soundNotifications: 'Звуковые уведомления',
      previewSound: 'Прослушать',
      compose: 'Новое письмо',
      refresh: 'Обновить',
      open: 'Открыть',
      preview: 'Превью',
      reply: 'Ответить',
      noMessages: 'Нет писем',
      apiError: 'Ошибка обновления: {error}. Проверьте авторизацию в почте.',
      saved: 'Сохранено ✓',
      unsupportedDomain: 'Поддерживаются только домены: {domains}',
      invalidEmail: 'Введите корректный email',
      intervalRange: 'Интервал должен быть целым числом от {min} до {max} минут',
      loadError: 'Ошибка загрузки настроек',
      saveError: 'Ошибка сохранения настроек',
      previewFailed: 'Не удалось загрузить тело письма',
      previewError: 'Ошибка при загрузке preview',
      previewSubject: 'Превью письма',
      replyFailed: 'Reply failed',
      forceCheckFailed: 'Force check failed',
      previewSoundFailed: 'Preview sound failed',
      saving: 'Сохранение...',
      applyIntervalFailed: 'Не удалось применить интервал',
      adding: 'Добавление...',
      addAccountError: 'Ошибка при добавлении аккаунта',
      soundLoaded: 'Звук загружен',
      fileReadError: 'Ошибка чтения файла',
      selectSound: 'Выберите звук или загрузите свой',
      playing: 'Воспроизведение...',
      playbackError: 'Ошибка воспроизведения звука',
      uploadSound: 'Загрузите звуковой файл для использования',
      settingsSaved: 'Настройки сохранены',
    },
    en: {
      extensionName: 'MailRU Checker',
      settings: 'Settings',
      theme: 'Toggle theme',
      back: 'Back',
      addAccount: 'Add account',
      saveSettings: 'Save settings',
      checkInterval: 'Mail check interval',
      minutes: 'min',
      helpInterval: 'Allowed from 1 to 60 minutes',
      emailPlaceholder: 'user@mail.ru, user@list.ru, …',
      soundNotifications: 'Sound notifications',
      previewSound: 'Preview',
      compose: 'New mail',
      refresh: 'Refresh',
      open: 'Open',
      preview: 'Preview',
      reply: 'Reply',
      noMessages: 'No messages',
      apiError: 'Update error: {error}. Check mail authorization.',
      saved: 'Saved ✓',
      unsupportedDomain: 'Supported domains: {domains}',
      invalidEmail: 'Enter a valid email',
      intervalRange: 'Interval must be between {min} and {max} minutes',
      loadError: 'Failed to load settings',
      saveError: 'Failed to save settings',
      previewFailed: 'Failed to load message body',
      previewError: 'Error loading preview',
      previewSubject: 'Message preview',
      replyFailed: 'Reply failed',
      forceCheckFailed: 'Force check failed',
      previewSoundFailed: 'Preview sound failed',
      saving: 'Saving...',
      applyIntervalFailed: 'Failed to apply interval',
      adding: 'Adding...',
      addAccountError: 'Failed to add account',
      soundLoaded: 'Sound loaded',
      fileReadError: 'Error reading file',
      selectSound: 'Select a sound or upload your own',
      playing: 'Playing...',
      playbackError: 'Playback error',
      uploadSound: 'Upload a sound file to use',
      settingsSaved: 'Настройки сохранены',
      delete: 'Удалить',
      spam: 'Спам',
      archive: 'Архив',
      actionFailed: 'Действие не выполнено',
    },
    en: {
      extensionName: 'MailRU Checker',
      settings: 'Settings',
      theme: 'Toggle theme',
      back: 'Back',
      addAccount: 'Add account',
      saveSettings: 'Save settings',
      checkInterval: 'Mail check interval',
      minutes: 'min',
      helpInterval: 'Allowed from 1 to 60 minutes',
      emailPlaceholder: 'user@mail.ru, user@list.ru, …',
      soundNotifications: 'Sound notifications',
      previewSound: 'Preview',
      compose: 'New mail',
      refresh: 'Refresh',
      open: 'Open',
      preview: 'Preview',
      reply: 'Reply',
      noMessages: 'No messages',
      apiError: 'Update error: {error}. Check mail authorization.',
      saved: 'Saved ✓',
      unsupportedDomain: 'Supported domains: {domains}',
      invalidEmail: 'Enter a valid email',
      intervalRange: 'Interval must be between {min} and {max} minutes',
      loadError: 'Failed to load settings',
      saveError: 'Failed to save settings',
      previewFailed: 'Failed to load message body',
      previewError: 'Error loading preview',
      previewSubject: 'Message preview',
      replyFailed: 'Reply failed',
      forceCheckFailed: 'Force check failed',
      previewSoundFailed: 'Preview sound failed',
      saving: 'Saving...',
      applyIntervalFailed: 'Failed to apply interval',
      adding: 'Adding...',
      addAccountError: 'Failed to add account',
      soundLoaded: 'Sound loaded',
      fileReadError: 'Error reading file',
      selectSound: 'Select a sound or upload your own',
      playing: 'Playing...',
      playbackError: 'Playback error',
      uploadSound: 'Upload a sound file to use',
      settingsSaved: 'Settings saved',
      delete: 'Delete',
      spam: 'Spam',
      archive: 'Archive',
      actionFailed: 'Action failed',
    }
  }
};

let currentLang = DEFAULTS.lang;

function getMessages() {
  return DEFAULTS.messages[currentLang] || DEFAULTS.messages['en'];
}

function t(key, vars = {}) {
  let text = getMessages()[key];
  if (!text) text = DEFAULTS.messages['en'][key] || key;
  if (vars && typeof text === 'string') {
    Object.keys(vars).forEach((k) => {
      text = text.replace(`{${k}}`, String(vars[k]));
    });
  }
  return text;
}

function getLang() {
  return currentLang;
}

async function load() {
  try {
    const result = await Promise.race([
      chrome.storage.local.get(STORAGE_KEY),
      new Promise((_, reject) => setTimeout(() => reject(new Error('i18n load timeout')), 3000))
    ]);
    if (result?.[STORAGE_KEY]?.lang) {
      currentLang = String(result[STORAGE_KEY].lang);
    }
  } catch {
    currentLang = DEFAULTS.lang;
  }
}

async function setLang(lang) {
  currentLang = String(lang);
  try {
    await chrome.storage.local.set({ [STORAGE_KEY]: { lang: currentLang } });
  } catch {}
}

export {
  t,
  getLang,
  load,
  setLang,
  DEFAULTS
};
