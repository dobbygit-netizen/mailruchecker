const SOUND_STORAGE_KEY = 'soundSettings';

const DEFAULT_SETTINGS = {
  enabled: false,
  builtIn: 'sound/chime.mp3',
  custom: null
};

async function getSettings() {
  try {
    const result = await chrome.storage.local.get([SOUND_STORAGE_KEY, 'customSound']);
    const stored = result[SOUND_STORAGE_KEY] || {};
    return {
      enabled: stored.enabled ?? DEFAULT_SETTINGS.enabled,
      builtIn: stored.builtIn ?? DEFAULT_SETTINGS.builtIn,
      custom: result.customSound || stored.custom || DEFAULT_SETTINGS.custom
    };
  } catch (e) {
    console.error('Failed to load sound settings:', e);
    return DEFAULT_SETTINGS;
  }
}

async function saveSettings(settings) {
  try {
    await chrome.storage.local.set({
      [SOUND_STORAGE_KEY]: {
        enabled: settings.enabled,
        builtIn: settings.builtIn,
        custom: settings.custom
      }
    });
  } catch (e) {
    console.error('Failed to save sound settings:', e);
  }
}

function isCustomSound(value) {
  return value === 'custom';
}

function resolveSoundUrl(settings) {
  if (!settings) return null;
  if (settings.enabled && settings.builtIn && !isCustomSound(settings.builtIn)) {
    return chrome.runtime.getURL(settings.builtIn);
  }
  if (settings.enabled && isCustomSound(settings.builtIn) && settings.custom) {
    return settings.custom;
  }
  return null;
}

let offscreenCreated = false;

async function ensureOffscreenDocument() {
  if (offscreenCreated) return;
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT']
  });
  if (contexts.length === 0) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Playing notification sounds for new mail'
    });
  }
  offscreenCreated = true;
}

async function playSoundFromSettings(settings) {
  const url = resolveSoundUrl(settings);
  if (!url) return;

  try {
    await ensureOffscreenDocument();
    chrome.runtime.sendMessage({
      action: 'playNotificationSound',
      sound: url
    });
  } catch (e) {
    console.error('Sound playback failed:', e);
  }
}

async function previewSound(settings, directUrl = null) {
  const url = directUrl || resolveSoundUrl(settings);
  if (!url) return;

  try {
    await ensureOffscreenDocument();
    chrome.runtime.sendMessage({
      action: 'previewSound',
      sound: url
    });
  } catch (e) {
    console.error('Sound preview failed:', e);
  }
}

export {
  getSettings,
  saveSettings,
  isCustomSound,
  playSoundFromSettings,
  previewSound
};
