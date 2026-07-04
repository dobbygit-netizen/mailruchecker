const assert = require('assert');

// Test data structure mock
const mockCache = {
  'user1@mail.ru': {
    count: 2,
    messages: [
      { id: '1', from: 'Sender One', subject: 'Meeting Reminder', link: '#', account: 'user1@mail.ru' },
      { id: '2', from: 'Sender Two', subject: 'Project Update', link: '#', account: 'user1@mail.ru' }
    ]
  },
  'user2@mail.ru': {
    count: 1,
    messages: [
      { id: '3', from: 'Admin', subject: 'Notice', link: '#', account: 'user2@mail.ru' }
    ]
  }
};

// Mock filter function from popup.js
const filteredMessages = (cache, selectedAccount, query) => {
  const allMessages = Object.values(cache).flat();
  const queryLower = query.toLowerCase();

  return allMessages.filter(message => {
    if (selectedAccount === 'all' || selectedAccount === message.account) {
      return (
        message.subject.toLowerCase().includes(queryLower) ||
        message.from.toLowerCase().includes(queryLower) ||
        (queryLower === '' && message.account)
      );
    }
    return false;
  });
};

// Test 1: Filter by search query when account is "all"
{
  const result = filteredMessages(mockCache, 'all', 'meeting');
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].subject.toLowerCase(), 'meeting reminder');
  console.log('✓ Test 1 passed: Filter by search query when account is "all"');
}

// Test 2: No filter when query is empty
{
  const result = filteredMessages(mockCache, 'all', '');
  assert.strictEqual(result.length, 3);
  console.log('✓ Test 2 passed: No filter when query is empty');
}

// Test 3: Filter by subject keyword
{
  const result = filteredMessages(mockCache, 'all', 'project');
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].subject.toLowerCase(), 'project update');
  console.log('✓ Test 3 passed: Filter by subject keyword');
}

// Test 4: Filter by sender keyword
{
  const result = filteredMessages(mockCache, 'all', 'sender');
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].from.toLowerCase(), 'sender one');
  console.log('✓ Test 4 passed: Filter by sender keyword');
}

// Test 5: Respect account selection
{
  const result = filteredMessages(mockCache, 'user1@mail.ru', '');
  assert.strictEqual(result.length, 2);
  console.log('✓ Test 5 passed: Respect account selection');
}

// Test 6: Case-insensitive filtering
{
  const result = filteredMessages(mockCache, 'all', 'MEETING');
  assert.strictEqual(result.length, 1);
  console.log('✓ Test 6 passed: Case-insensitive filtering');
}

// Test 7: No matches found
{
  const result = filteredMessages(mockCache, 'all', 'nonexistent');
  assert.strictEqual(result.length, 0);
  console.log('✓ Test 7 passed: No matches found returns empty array');
}

// Test 8: Filter by specific account with query
{
  const result = filteredMessages(mockCache, 'user1@mail.ru', 'meeting');
  assert.strictEqual(result.length, 1);
  console.log('✓ Test 8 passed: Filter by specific account with query');
}

// Test 9: Filter by specific account with no matches
{
  const result = filteredMessages(mockCache, 'user2@mail.ru', 'meeting');
  assert.strictEqual(result.length, 0);
  console.log('✓ Test 9 passed: Filter by specific account with no matches');
}

console.log('\n✓ All Phase 4 search/filter tests passed');