const assert = require('assert');

// Cache implementation for testing
class CacheManager {
  constructor() {
    this.storage = {};
    this.ttl = 60 * 1000;
  }

  getKey = (email) => `cache-messages:${email}`;

  isFresh = (timestamp) => {
    const age = Date.now() - timestamp;
    return age < this.ttl;
  };

  get = (email) => {
    const key = this.getKey(email);
    const item = this.storage[key];
    
    if (!item) {
      return null;
    }
    
    if (!this.isFresh(item.timestamp)) {
      delete this.storage[key];
      return null;
    }
    
    return item.data;
  };

  set = (email, data) => {
    const key = this.getKey(email);
    this.storage[key] = {
      data,
      timestamp: Date.now()
    };
  };

  getTTLStatus = (email) => {
    const key = this.getKey(email);
    const item = this.storage[key];
    
    if (!item) {
      return { inCache: false, expired: false };
    }
    
    if (!this.isFresh(item.timestamp)) {
      delete this.storage[key];
      return { inCache: true, expired: true };
    }
    
    return { inCache: true, expired: false };
  };
}

// Run tests
const cache = new CacheManager();

// Test 1: Store and retrieve fresh data
cache.storage = {};
const testData = { count: 5, messages: [{ id: '123' }] };
cache.set('user@example.com', testData);
const cached = cache.get('user@example.com');
assert.deepEqual(cached, testData);
console.log('✓ Test 1 passed: Store and retrieve fresh data');

// Test 2: Return null for expired cache
cache.storage = {
  'cache-messages:user@example.com': {
    data: { count: 5, messages: [{ id: '123' }] },
    timestamp: Date.now() - 70000
  }
};
const expiredCache = cache.get('user@example.com');
assert.equal(expiredCache, null);
console.log('✓ Test 2 passed: Return null for expired cache');

// Test 3: Handle non-existent cache
cache.storage = {};
const noCache = cache.get('nonexistent@example.com');
assert.equal(noCache, null);
console.log('✓ Test 3 passed: Handle non-existent cache');

// Test 4: Correct TTL status
cache.storage = {};
cache.set('user@example.com', { cacheResult: 'fresh' });
const status = cache.getTTLStatus('user@example.com');
assert.strictEqual(status.expired, false);
assert.strictEqual(status.inCache, true);
console.log('✓ Test 4 passed: Correct TTL status');

console.log('\n✓ All cache tests passed');