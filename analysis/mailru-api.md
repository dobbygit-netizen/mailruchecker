# Mail.ru (e.mail.ru) — API endpoints

> Дата анализа: 2026-07-14. Аккаунт: `maksimka_kuzmin_2026@inbox.ru`.
> Источники: перехват Network (Playwright) + код проекта `src/mailru-api.js`.

## 0. Общая архитектура

- Вход — через **VK ID** (`id.vk.ru/auth`), а не прямой логин Mail.ru. Токен выдаётся через `auth.mail.ru/api/v1/vkid_auth/*`.
- Список писем **не грузится отдельным публичным XHR** — HTML страницы `e.mail.ru/messages/inbox/` **рендерится на сервере** и уже содержит строки (`<a class="llc js-letter-list-item">`). Поэтому для content-script расширения основной источник — **DOM** (см. `mailru-selectors.md`).
- Для получения **счётчика непрочитанных** проект использует собственный обёрточный API `mailru-checker-api.e.mail.ru` (с токеном) и fallback на `portal.mail.ru/NaviData`.

---

## 1. Авторизация (VK ID)

### 1.1 Старт логина
- **URL:** `GET https://auth.mail.ru/api/v1/vkid_auth/start?flow=login&params=from%3Dmain%26locale%3Dru_RU%26page%3D%26rf%3Dauth.mail.ru`
- **Метод:** GET
- **Ответ:** `302` → редирект на `https://id.vk.ru/auth?action=...&redirect_uri=https%3A%2F%2Fe.mail.ru%2Finbox&response_type=silent_token`
- **Headers:** стандартные браузерные; Cookie сессии.

### 1.2 Тихий обмен токеном (silent token)
- **URL:** `GET https://auth.mail.ru/api/v1/vkid_auth/silent/grey_login?state=<state>&from=<id.vk.ru/auth?...>&email=<email>&payload=<JWT>`
- **Метод:** GET (вызывается после прохождения VK ID)
- **Headers:** `Cookie` сессии VK ID, `Referer: https://id.vk.ru/`
- **Структура ответа (JSON):**
```json
{
  "status": 449,            // или 200
  "body": {
    "user": { "id": 1122915156, "first_name": "", "last_name": "", "avatar": "https://...", "phone": null },
    "token": "<silent_token>",
    "ttl": 600,
    "uuid": "get_credentials...",
    "hash": "<hash>"
  }
}
```
- Токен (`body.token`, `ttl≈600s`) используется для последующих запросов к Mail.ru API.

---

## 2. Обёрточный API расширения (`src/mailru-api.js`)

> Используется самим проектом. Работает по одному email для всех доменов (mail.ru/list.ru/bk.ru/inbox.ru).

### 2.1 Получение токена
- **URL:** `GET https://mailru-checker-api.e.mail.ru/api/v1/tokens?email=<email>&x-email=<email>`
- **Метод:** GET
- **Ответ:** `200`, JSON `{ "body": { "token": "<token>" } }` (или `{ "token": "..." }`).
- **Headers:** `Accept: application/json`.

### 2.2 Список непрочитанных
- **URL:** `GET https://mailru-checker-api.e.mail.ru/api/v1/messages/status/unread?email=<email>&x-email=<email>&token=<token>&limit=50`
- **Метод:** GET
- **Ответ:** `200`, JSON:
```json
{ "body": [ { "id": "...", "subject": "...", "from": { "name": "...", "email": "..." },
            "fid": "5", "timestamp": 1234567890 } ] }
```
- Парсинг в `src/mailru-api.js` → `parseUnreadResponse()` (поддерживает `body/data/items/messages`).
- Ссылка на письмо собирается `buildMessageLink()`: `https://e.mail.ru/<fid>/<mid>/`.

### 2.3 Fallback — NaviData (кросс-доменный счётчик)
- **URL:** `GET https://portal.mail.ru/NaviData?mac=1`
- **Метод:** GET (с `credentials: include`)
- **Headers:** `Cookie` экосистемы Mail.ru.
- **Ответ:** текст/JSON вида `... "unread": 4 ...` (проект парсит регуляркой `/"unread":\s*(\d+)/i`).
- Примечание: в сессии 2026-07-14 возвращал `{"status":"noauth","data":{"action":"list","list":[]}}` (нет кук portal.mail.ru) — fallback срабатывает только при наличии соответствующих cookie.

---

## 3. «Сырые» эндпоинты e.mail.ru (перехвачены в Network)

| Назначение | URL | Метод | Ответ |
|---|---|---|---|
| **Загрузка списка писем** | `GET https://e.mail.ru/messages/inbox/` | GET | **HTML** (серверный рендер; содержит строки `a.llc`). Это де-факто источник списка. |
| Статус тредов/непрочитанных | `GET https://e.mail.ru/api/v1/threads/status/smart` | GET | JSON (статусы тредов) |
| Непрочитанные (cleanmaster) | `GET https://e.mail.ru/api/v1/golang/messages/services/cleanmaster/unread` | GET | JSON (счётчики по папкам) |
| Алиасы ящика | `GET https://e.mail.ru/api/v1/aliases` | GET | JSON (список алиасов email) |
| История поиска | `GET https://e.mail.ru/api/v1/messages/search/requests` | GET | JSON |
| Garage / настройки | `POST https://e.mail.ru/api/v1/garage/index` | POST | JSON |
| A/B метрики | `POST https://e.mail.ru/api/v1/checkab/newmetrics` | POST | JSON |
| XRAY-телеметрия | `POST https://e.mail.ru/api/v1/utils/xray/batch` | POST | gif/1x1 (аналитика, игнорировать) |

> Прямые вызовы `e.mail.ru/api/v1/*` требуют **валидный токен сессии** и могут иметь **CORS**-ограничения из постороннего origin — поэтому расширение использует обёрточный `mailru-checker-api.e.mail.ru` и/или DOM.

---

## 4. Действия над письмом (как реализовать в расширении)

Прямых публичных REST-эндпоинтов «mark read / delete / spam» в перехваченном трафике **не обнаружено** — эти действия выполняются через UI (клик по кнопкам `.button2_*`, см. `mailru-selectors.md`, ШАГ 3) и внутренние GraphQL/JSON-RPC вызовы SPA.

Рекомендуемый подход для content-script (уже применён в `service-worker.js` — mark-read через hidden tab + `scripting`):
- **Пометить прочитанным:** клик `a.js-letter-list-item .llc__read-status aside[title="Пометить прочитанным"]` (или `.button2` с `title="Пометить прочитанным"` в открытом письме).
- **Удалить / Спам / Переслать / Ответить:** клик по `button2_delete` / `button2_spam-on` / `button2_forward` / `button2_reply`.

> Внутренний API пометки прочитанным (JSON-RPC, предположительно `https://e.mail.ru/api/v1/messages/.../read` или GraphQL `corsapi.imgsmail.ru`) не задокументирован — полагайтесь на DOM-клики для стабильности.

---

## 5. Прочее (телеметрия, игнорировать)

- `https://ad.mail.ru/static/sync-loader.js`, `https://top-fwz1.mail.ru/js/code.js`, `https://limg.imgsmail.ru/.../px.js` — рекламная/анти-adblock телеметрия.
- `https://imgs2.imgsmail.ru/octavius/.../*.bundle2.js` — JS-бандлы UI (octavius). В них — FEAST-шаблоны с `qa:id="attach-list"`, `qa:id="thumbs"` (стабильные атрибуты вложений).
- `https://corsapi.imgsmail.ru/calendar/graphql` — GraphQL календаря (не относится к почте).
