import assert from "node:assert";
import { validateEmail, SUPPORTED_DOMAINS } from "../src/domains.js";

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log("✓ " + name);
}

// Имитирует логику обработчика addAccount из service-worker.js:
// 1) валидируем email (домен из SUPPORTED_DOMAINS)
// 2) не добавляем дубликаты (строка или объект)
function tryAddAccount(accounts, email) {
  const normalized = (email || "").trim().toLowerCase();
  const v = validateEmail(normalized);
  if (!v.valid) return { ok: false, error: v.error, accounts };
  const exists = accounts.some(a => (typeof a === "string" ? a : a.email) === normalized);
  if (exists) return { ok: false, error: "already exists", accounts };
  return { ok: true, accounts: [...accounts, { email: normalized }] };
}

async function main() {
  // --- Добавление @inbox.ru в пустой список ---
  await check("email @inbox.ru успешно добавляется в пустой список", () => {
    const res = tryAddAccount([], "user@inbox.ru");
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.accounts.length, 1);
    assert.strictEqual(res.accounts[0].email, "user@inbox.ru");
  });

  // --- Регистронезависимое добавление @inbox.ru ---
  await check("@inbox.ru добавляется независимо от регистра (User@Inbox.Ru)", () => {
    const res = tryAddAccount([], "User@Inbox.Ru");
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.accounts[0].email, "user@inbox.ru");
  });

  // --- Добавление @inbox.ru рядом с другими доменами экосистемы ---
  await check("@inbox.ru добавляется вместе с @mail.ru / @list.ru / @bk.ru", () => {
    let accounts = [];
    for (const d of ["mail.ru", "list.ru", "bk.ru", "inbox.ru"]) {
      const res = tryAddAccount(accounts, `user@${d}`);
      assert.strictEqual(res.ok, true, `не добавился @${d}`);
      accounts = res.accounts;
    }
    assert.strictEqual(accounts.length, 4);
    assert.deepStrictEqual(
      accounts.map(a => a.email),
      ["user@mail.ru", "user@list.ru", "user@bk.ru", "user@inbox.ru"]
    );
  });

  // --- Дубликат @inbox.ru не добавляется ---
  await check("повторный @inbox.ru не добавляется (дедуп работает)", () => {
    const res = tryAddAccount([{ email: "user@inbox.ru" }], "user@inbox.ru");
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.accounts.length, 1);
  });

  // --- Чужой домен (вне SUPPORTED_DOMAINS) НЕ добавляется ---
  await check("@inbox.com / @gmail.com отклоняются и не добавляются", () => {
    for (const bad of ["user@inbox.com", "user@gmail.com", "user@mail.com"]) {
      const res = tryAddAccount([], bad);
      assert.strictEqual(res.ok, false, `${bad} не должен добавиться`);
      assert.strictEqual(res.accounts.length, 0);
    }
  });

  // --- Убеждаемся, что inbox.ru действительно в реестре ---
  await check("inbox.ru присутствует в SUPPORTED_DOMAINS", () => {
    assert.ok(SUPPORTED_DOMAINS.includes("inbox.ru"), "inbox.ru должен быть в реестре");
  });

  console.log(`\n✓ Тест добавления @inbox.ru пройден (${passed})`);
}

main().catch(e => { console.error("ТЕСТ УПАЛ:", e); process.exit(1); });
