import assert from "node:assert";
import { validateEmail } from "../src/domains.js";
import { fetchUnreadList, summarizeAccounts } from "../src/mailru-api.js";

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log("✓ " + name);
}

// --- Имитация storage + обработчика addAccount из service-worker.js ---
function makeStore() {
  const data = { accounts: [] };
  return {
    async get(key) { return { [key]: data[key] ?? [] }; },
    async set(obj) { Object.assign(data, obj); },
    _data: data,
  };
}

// Точная копия ветки addAccount: валидация домена + дедуп
async function addAccount(store, email) {
  const normalized = (email || "").trim().toLowerCase();
  const v = validateEmail(normalized);
  if (!v.valid) return { ok: false, error: v.error };
  const { accounts } = await store.get("accounts");
  if (accounts.some(a => (typeof a === "string" ? a : a.email) === normalized)) {
    return { ok: false, error: "already exists" };
  }
  accounts.push({ email: normalized });
  await store.set({ accounts });
  return { ok: true };
}

// Точная копия ядра pollAll: fetch по каждому аккаунту + summarize (badge)
async function pollAll(store, fetchFn) {
  const { accounts } = await store.get("accounts");
  const resultsByEmail = {};
  for (const acc of accounts) {
    const email = typeof acc === "string" ? acc : acc.email;
    resultsByEmail[email] = await fetchUnreadList(email, fetchFn);
  }
  const summary = summarizeAccounts(resultsByEmail);
  // service-worker при ошибке кладёт текст в mailru.check.error
  let error = null;
  if (summary.hadError) {
    error = "Ошибка обновления: " + (Object.values(summary.errors)[0] || "") + ". Проверьте авторизацию в почте.";
  }
  return { badge: summary.totalUnread, hadError: summary.hadError, error };
}

// Мок fetch: возвращает заданное число непрочитанных по email
function makeCounterFetch(countByEmail) {
  return async (url) => {
    if (String(url).includes("/tokens")) return { ok: true, json: async () => ({ body: { token: "T" } }) };
    if (String(url).includes("/messages/status/unread")) {
      const email = decodeURIComponent(String(url).match(/email=([^&]+)/)[1]);
      const n = countByEmail[email] ?? 0;
      const body = Array.from({ length: n }, (_, i) => ({ id: "m" + i, subject: "s" + i }));
      return { ok: true, status: 200, json: async () => ({ body }) };
    }
    return { ok: true, text: async () => '{"unread":0}' };
  };
}

async function main() {
  // ===== Сценарий 2/3: добавление ящиков на 4 доменах + суммарный badge =====
  await check("E2E: добавляем ящики на всех 4 доменах и badge = сумма", async () => {
    const store = makeStore();
    for (const d of ["mail.ru", "list.ru", "bk.ru", "inbox.ru"]) {
      const r = await addAccount(store, `user@${d}`);
      assert.strictEqual(r.ok, true, `не добавился @${d}`);
    }
    assert.strictEqual(store._data.accounts.length, 4);

    const fetchFn = makeCounterFetch({
      "user@mail.ru": 3,
      "user@list.ru": 2,
      "user@bk.ru": 5,
      "user@inbox.ru": 4,
    });
    const res = await pollAll(store, fetchFn);
    // badge должен быть суммой: 3+2+5+4 = 14
    assert.strictEqual(res.badge, 14, "суммарный badge должен быть 14");
    assert.strictEqual(res.hadError, false);
  });

  // ===== Сценарий 2: метки доменов (DOMAIN_META) доступны для UI =====
  await check("E2E: каждому домену сопоставляется метка для popup", async () => {
    const { DOMAIN_META } = await import("../src/domains.js");
    for (const d of ["mail.ru", "list.ru", "bk.ru", "inbox.ru"]) {
      assert.ok(DOMAIN_META[d] && DOMAIN_META[d].label && DOMAIN_META[d].color, `нет метки для ${d}`);
    }
  });

  // ===== Сценарий 6 (негатив): чужой домен не добавляется =====
  await check("E2E: gmail.com / mail.com отклоняются (не добавляются)", async () => {
    const store = makeStore();
    for (const bad of ["user@gmail.com", "user@mail.com", "user@inbox.com"]) {
      const r = await addAccount(store, bad);
      assert.strictEqual(r.ok, false, `${bad} не должен добавиться`);
    }
    assert.strictEqual(store._data.accounts.length, 0);
  });

  // ===== Сценарий 7: протухший токен/нет сети → не падает, кладёт ошибку =====
  await check("E2E: при ошибке API badge не падает, формируется понятное сообщение", async () => {
    const store = makeStore();
    await addAccount(store, "user@inbox.ru");
    const fetchFn = async (url) => {
      if (String(url).includes("/tokens")) throw new Error("token fetch failed 401");
      return { ok: false, status: 401 };
    };
    const res = await pollAll(store, fetchFn);
    assert.strictEqual(res.badge, 0);
    assert.strictEqual(res.hadError, true);
    assert.ok(res.error.includes("Ошибка обновления"), "должно быть понятное сообщение");
    assert.ok(res.error.includes("Проверьте авторизацию"), "должна быть подсказка про авторизацию");
  });

  // ===== Сценарий 8 (обратная совместимость): только @mail.ru работает =====
  await check("E2E: обратная совместимость — только @mail.ru считается корректно", async () => {
    const store = makeStore();
    const r = await addAccount(store, "user@mail.ru");
    assert.strictEqual(r.ok, true);
    const fetchFn = makeCounterFetch({ "user@mail.ru": 7 });
    const res = await pollAll(store, fetchFn);
    assert.strictEqual(res.badge, 7);
  });

  console.log(`\n✓ Логическая E2E-симуляция пройдена (${passed})`);
}

main().catch(e => { console.error("E2E УПАЛ:", e); process.exit(1); });
