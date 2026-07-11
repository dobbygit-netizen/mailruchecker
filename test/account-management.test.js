const assert = require("assert");

// Используем единый реестр доменов из src/domains.js (через динамический import,
// т.к. файл — ES-модуль, а этот тест запускается как CommonJS).
(async () => {
  const { validateEmail, SUPPORTED_DOMAINS } = await import("../src/domains.js");

  // Account duplicate detection
  function isDuplicateAccount(accounts, email) {
    return accounts.some(a => (typeof a === "string" ? a : a.email) === email);
  }

  // Test 1: Valid Mail.ru email
  {
    const result = validateEmail("user@mail.ru");
    assert.strictEqual(result.valid, true, "Test 1 failed: user@mail.ru should be valid");
    console.log("✓ Test 1 passed: Valid Mail.ru email accepted");
  }

  // Test 2: Invalid email (no @)
  {
    const result = validateEmail("invalid-email");
    assert.strictEqual(result.valid, false, "Test 2 failed: invalid-email should be rejected");
    assert.strictEqual(result.error, "Введите корректный email", "Test 2 failed: wrong error message");
    console.log("✓ Test 2 passed: Invalid email (no @) rejected");
  }

  // Test 3: Invalid domain
  {
    const result = validateEmail("user@gmail.com");
    assert.strictEqual(result.valid, false, "Test 3 failed: user@gmail.com should be rejected");
    assert(result.error.includes("mail.ru"), "Test 3 failed: error should mention mail.ru");
    console.log("✓ Test 3 passed: Invalid domain rejected");
  }

  // Test 4: Empty email
  {
    const result = validateEmail("");
    assert.strictEqual(result.valid, false, "Test 4 failed: empty email should be rejected");
    console.log("✓ Test 4 passed: Empty email rejected");
  }

  // Test 5: Case-insensitive domain
  {
    const result = validateEmail("user@MAIL.RU");
    assert.strictEqual(result.valid, true, "Test 5 failed: uppercase domain should be accepted");
    console.log("✓ Test 5 passed: Case-insensitive domain accepted");
  }

  // Test 6: Other supported domains (from shared registry)
  {
    SUPPORTED_DOMAINS.forEach(domain => {
      const result = validateEmail(`user@${domain}`);
      assert.strictEqual(result.valid, true, `Test 6 failed: ${domain} should be accepted`);
    });
    console.log("✓ Test 6 passed: All supported Mail.ru ecosystem domains accepted");
  }

  // Test 7: Duplicate account detection (string format)
  {
    const accounts = ["user@mail.ru", "test@mail.ru"];
    assert.strictEqual(isDuplicateAccount(accounts, "user@mail.ru"), true, "Test 7 failed: should detect duplicate");
    assert.strictEqual(isDuplicateAccount(accounts, "new@mail.ru"), false, "Test 7 failed: should not detect non-duplicate");
    console.log("✓ Test 7 passed: Duplicate detection works for string accounts");
  }

  // Test 8: Duplicate account detection (object format)
  {
    const accounts = [{ email: "user@mail.ru" }, { email: "test@mail.ru" }];
    assert.strictEqual(isDuplicateAccount(accounts, "user@mail.ru"), true, "Test 8 failed: should detect duplicate object");
    assert.strictEqual(isDuplicateAccount(accounts, "new@mail.ru"), false, "Test 8 failed: should not detect non-duplicate object");
    console.log("✓ Test 8 passed: Duplicate detection works for object accounts");
  }

  // Test 9: Mixed account formats
  {
    const accounts = ["user@mail.ru", { email: "test@mail.ru" }];
    assert.strictEqual(isDuplicateAccount(accounts, "user@mail.ru"), true, "Test 9 failed: should detect duplicate mixed");
    assert.strictEqual(isDuplicateAccount(accounts, "new@mail.ru"), false, "Test 9 failed: should not detect non-duplicate mixed");
    console.log("✓ Test 9 passed: Duplicate detection works for mixed account formats");
  }

  console.log("\n✓ All account management tests passed");
})().catch(e => { console.error(e); process.exit(1); });
