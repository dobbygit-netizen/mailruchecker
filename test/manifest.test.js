const assert = require('assert');

// Manifest validation
const manifest = require('../manifest.json');
assert.strictEqual(manifest.background?.type, 'module', 'Background type must be module');
assert.strictEqual(manifest.background?.service_worker, 'service-worker.js', 'Service worker path must be service-worker.js');
assert(manifest.permissions.includes('alarms'), 'Missing alarms permission');
assert(manifest.permissions.includes('cookies'), 'Missing cookies permission');
assert(manifest.permissions.includes('storage'), 'Missing storage permission');
assert(manifest.permissions.includes('tabs'), 'Missing tabs permission');
assert(manifest.permissions.includes('scripting'), 'scripting permission is required (markRead uses chrome.scripting)');

// Все 4 домена экосистемы должны быть в host_permissions (cross-domain cookie/NaviData + общий API)
const expectedHost = [
  'https://*.mail.ru/*',
  'https://*.list.ru/*',
  'https://*.bk.ru/*',
  'https://*.inbox.ru/*',
];
assert.deepStrictEqual(
  [...manifest.host_permissions].sort(),
  [...expectedHost].sort(),
  'Host permissions must cover all ecosystem domains'
);
console.log('All manifest checks passed');
