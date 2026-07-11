import assert from "node:assert";
import { SUPPORTED_DOMAINS, isSupportedDomain, validateEmail, extractDomain } from "../src/domains.js";

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log("✓ " + name);
}

async function main() {
  // --- Реестр доменов ---
  await check("SUPPORTED_DOMAINS содержит все 4 домена экосистемы", () => {
    assert.deepStrictEqual(
      [...SUPPORTED_DOMAINS].sort(),
      ["bk.ru", "inbox.ru", "list.ru", "mail.ru"].sort()
    );
  });

  await check("isSupportedDomain регистронезависим", () => {
    assert.strictEqual(isSupportedDomain("MAIL.RU"), true);
    assert.strictEqual(isSupportedDomain("List.Ru"), true);
    assert.strictEqual(isSupportedDomain("BK.RU"), true);
    assert.strictEqual(isSupportedDomain("Inbox.ru"), true);
  });

  await check("isSupportedDomain отклоняет чужие домены", () => {
    assert.strictEqual(isSupportedDomain("gmail.com"), false);
    assert.strictEqual(isSupportedDomain("mail.com"), false);
    assert.strictEqual(isSupportedDomain(""), false);
    assert.strictEqual(isSupportedDomain(null), false);
  });

  // --- Позитивные: валидация email по каждому домену ---
  for (const domain of SUPPORTED_DOMAINS) {
    await check(`validateEmail принимает user@${domain}`, () => {
      const r = validateEmail(`user@${domain}`);
      assert.strictEqual(r.valid, true, `ожидали valid для @${domain}`);
      assert.strictEqual(r.domain, domain);
    });
  }

  await check("validateEmail регистронезависим для домена", () => {
    assert.strictEqual(validateEmail("User@MAIL.RU").valid, true);
    assert.strictEqual(validateEmail("user@LIST.RU").valid, true);
  });

  // --- Негативные: вне списка ---
  const rejected = ["user@gmail.com", "user@mail.com", "user@gmail.ru", "user@yandex.ru", "user@bk.com"];
  for (const email of rejected) {
    await check(`validateEmail отклоняет ${email}`, () => {
      const r = validateEmail(email);
      assert.strictEqual(r.valid, false);
      assert.ok(r.error.includes("домен"), "должно быть сообщение про домены");
    });
  }

  await check("validateEmail отклоняет email без @", () => {
    assert.strictEqual(validateEmail("invalid-email").valid, false);
    assert.strictEqual(validateEmail("").valid, false);
    assert.strictEqual(validateEmail(null).valid, false);
  });

  await check("validateEmail отклоняет пустую локальную часть", () => {
    assert.strictEqual(validateEmail("@mail.ru").valid, false);
  });

  // --- extractDomain ---
  await check("extractDomain извлекает домен независимо от регистра", () => {
    assert.strictEqual(extractDomain("a@Bk.Ru"), "bk.ru");
    assert.strictEqual(extractDomain("no-at-sign"), "");
  });

  console.log(`\n✓ Все тесты валидации доменов пройдены (${passed})`);
}

main().catch((e) => {
  console.error("ТЕСТ УПАЛ:", e);
  process.exit(1);
});
