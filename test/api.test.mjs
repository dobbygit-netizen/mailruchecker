import assert from "node:assert";
import {
  fetchUnreadList,
  summarizeAccounts,
  parseUnreadResponse,
  buildUnreadUrl,
  isAccountSupported,
} from "../src/mailru-api.js";
import { SUPPORTED_DOMAINS } from "../src/domains.js";

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log("✓ " + name);
}

// --- Мок fetch, возвращающий заданный JSON/статус ---
function makeFetch({ tokenJson = { body: { token: "T0KEN" } }, unreadJson, unreadStatus = 200, naviOk = true } = {}) {
  return async (url) => {
    if (String(url).includes("/tokens")) {
      return { ok: true, json: async () => tokenJson };
    }
    if (String(url).includes("/messages/status/unread")) {
      return {
        ok: unreadStatus === 200,
        status: unreadStatus,
        json: async () => unreadJson,
        text: async () => JSON.stringify(unreadJson),
      };
    }
    return { ok: naviOk, text: async () => (naviOk ? '{"unread":0}' : "") };
  };
}

async function main() {
  // --- parseUnreadResponse нормализует ответ ---
  await check("parseUnreadResponse маппит список писем", () => {
    const msg = parseUnreadResponse({
      body: [
        { id: "1", subject: "Привет", correspondents: { from: [{ name: "Иван", email: "i@x.ru" }] }, fid: "5" },
      ],
    });
    assert.strictEqual(msg.length, 1);
    assert.strictEqual(msg[0].subject, "Привет");
    assert.strictEqual(msg[0].from, "Иван <i@x.ru>");
    assert.strictEqual(msg[0].fid, "5");
  });

  await check("parseUnreadResponse устойчив к некорректному телу", () => {
    assert.deepStrictEqual(parseUnreadResponse({}), []);
    assert.deepStrictEqual(parseUnreadResponse({ body: "nope" }), []);
  });

  // --- Счётчик для каждого домена (мок API) ---
  for (const domain of SUPPORTED_DOMAINS) {
    await check(`fetchUnreadList считает непрочитанные для @${domain}`, async () => {
      const email = `user@${domain}`;
      const fetchFn = makeFetch({
        unreadJson: {
          body: [
            { id: "a", subject: "s1" },
            { id: "b", subject: "s2" },
            { id: "c", subject: "s3" },
          ],
        },
      });
      const res = await fetchUnreadList(email, fetchFn);
      assert.strictEqual(res.error, null, "не должно быть ошибки");
      assert.strictEqual(res.count, 3);
      assert.strictEqual(res.messages.length, 3);
    });
  }

  // --- Fallback через NaviData при пустом списке ---
  await check("fetchUnreadList использует NaviData fallback при 0 письмах", async () => {
    const fetchFn = async (url) => {
      if (String(url).includes("/tokens")) return { ok: true, json: async () => ({ body: { token: "T" } }) };
      if (String(url).includes("/messages/status/unread"))
        return { ok: true, status: 200, json: async () => ({ body: [] }) };
      return { ok: true, text: async () => 'some text "unread": 7 other' };
    };
    const res = await fetchUnreadList("user@list.ru", fetchFn);
    assert.strictEqual(res.count, 7);
    assert.strictEqual(res.messages.length, 1);
    assert.strictEqual(res.messages[0].subject, "7 непрочитанных писем");
  });

  // --- Обработка ошибок: API недоступен / токен протух ---
  await check("fetchUnreadList не падает при ошибке API (возвращает error)", async () => {
    const fetchFn = async (url) => {
      if (String(url).includes("/tokens")) throw new Error("token fetch failed 401");
      return { ok: false, status: 401 };
    };
    const res = await fetchUnreadList("user@mail.ru", fetchFn);
    assert.ok(res.error, "должна быть ошибка");
    assert.strictEqual(res.count, 0);
    assert.deepStrictEqual(res.messages, []);
  });

  await check("fetchUnreadList не падает при статусе 500", async () => {
    const fetchFn = makeFetch({ unreadStatus: 500, unreadJson: {}, naviOk: false });
    const res = await fetchUnreadList("user@bk.ru", fetchFn);
    assert.ok(res.error);
    assert.strictEqual(res.count, 0);
  });

  // --- summarizeAccounts суммирует по нескольким ящикам ---
  await check("summarizeAccounts суммирует счётчики и собирает ошибки", () => {
    const results = {
      "a@mail.ru": { count: 2, messages: [{ id: "1" }], error: null },
      "b@list.ru": { count: 3, messages: [{ id: "2" }, { id: "3" }, { id: "4" }], error: null },
      "c@bk.ru": { count: 0, messages: [], error: new Error("API недоступен (код 500)") },
    };
    const sum = summarizeAccounts(results);
    assert.strictEqual(sum.totalUnread, 5);
    assert.strictEqual(sum.hadError, true);
    assert.strictEqual(Object.keys(sum.errors).length, 1);
    assert.strictEqual(sum.byEmail["b@list.ru"].length, 3);
  });

  // --- isAccountSupported ---
  await check("isAccountSupported true для доменов экосистемы", () => {
    for (const d of SUPPORTED_DOMAINS) assert.strictEqual(isAccountSupported("x@" + d), true);
    assert.strictEqual(isAccountSupported("x@gmail.com"), false);
  });

  // --- URL формируется с email (единый API) ---
  await check("buildUnreadUrl содержит email и токен", () => {
    const url = buildUnreadUrl("user@inbox.ru", "abc");
    assert.ok(url.includes("email=user%40inbox.ru"));
    assert.ok(url.includes("token=abc"));
  });

  console.log(`\n✓ Все API-тесты счётчика пройдены (${passed})`);
}

main().catch((e) => {
  console.error("ТЕСТ УПАЛ:", e);
  process.exit(1);
});
