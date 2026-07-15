# Mail.ru (inbox.ru / e.mail.ru) — DOM селекторы

> Дата анализа: 2026-07-14
> Аккаунт: `maksimka_kuzmin_2026@inbox.ru`
> URL входящих: `https://e.mail.ru/messages/inbox/` (алиас `https://e.mail.ru/inbox/`)
> Движок UI: **octavius** (Svelte/VKUI + React Virtualized для списка)
> Скриншоты: `analysis/01-inbox-list.png`, `analysis/02-opened-email.png`, `analysis/03-sidebar.png`

## Ключевые выводы по стабильности

- **Стабильные** (High) селекторы — это:
  - `js-` поведенческие хуки: `a.js-letter-list-item`, `a.nav__item.js-shortcut`, `js-tooltip-direction_*`.
  - BEM-блоки с осмысленными именами (не хешированные): `llc*`, `thread__*`, `letter__*`, `button2_*`, `nav__*`, `nav__folder-*`, `badge*`.
  - атрибуты `data-id` (письма), `data-folder-link-id` (папки), `data-test-id` (портал/VKUI), `role="rowgroup"`.
- **Нестабильные** (Low) — хешированные модификаторы вида `_359SIcYIieP9I34ZUv2VE_`, `svelte-xff0mr`, `_13g9TwPADGlVYjejUp8ylL`. **Не используйте их в селекторах** — они меняются при каждой сборке.
- Список писем **виртуализирован** (React Virtualized): в DOM одновременно только видимые строки. Для обхода всех писем нужен скролл/пагинация.
- Список **рендерится на сервере** (HTML уже содержит строки `a.llc`), отдельного публичного XHR для списка нет (см. `mailru-api.md`).
- Перед анализом DOM нужно **закрыть куки-баннер** («Принять все» / consentmanager) — иначе список перекрыт.
- Логин — через **VK ID** (`id.vk.ru`), агрессивная SmartCaptcha при автоматизации.

---

## ШАГ 2 — Список писем (`01-inbox-list.png`)

| Элемент | CSS селектор | XPath | Стабильность | Комментарий |
|---|---|---|---|---|
| Контейнер списка | `div[role="rowgroup"].ReactVirtualized__Grid__innerScrollContainer` | `//div[@role="rowgroup"]` | Med | Виртуализированный контейнер строк. `role="rowgroup"` стабилен; класс Grid может меняться. Родитель — `.ReactVirtualized__Grid`. |
| Отдельное письмо (строка) | `a.js-letter-list-item` (также `a.llc`) | `//a[contains(@class,"js-letter-list-item")]` | **High** | `js-` хук стабилен. `data-id="1:becab6f9f4ea0dfa:0"` — уникальный ID письма; `href="/inbox/1:…:0/?"` — ссылка на письмо. |
| Чекбокс выбора | `a.js-letter-list-item .ll-av__checkbox .checkbox__input` | `//a[contains(@class,"js-letter-list-item")]//input[contains(@class,"checkbox__input")]` | **High** | Внутри аватара строки. Можно брать по `input[type="checkbox"]` внутри `.ll-av__checkbox`. |
| Тема письма | `a.js-letter-list-item .llc__subject` | `//a[contains(@class,"js-letter-list-item")]//*[contains(@class,"llc__subject")]` | **High** | Для непрочитанных — класс `llc__subject_unread`. |
| Отправитель | `a.js-letter-list-item .llc__item_correspondent` | `//a[contains(@class,"js-letter-list-item")]//*[contains(@class,"llc__item_correspondent")]` | **High** | В списке показывается **имя** отправителя (не e-mail). E-mail доступен в аватаре: `filin.mail.ru/pic?email=…` в `background-image` `.ll-av__img`. |
| Дата / время | `a.js-letter-list-item .llc__item_date` | `//a[contains(@class,"js-letter-list-item")]//*[contains(@class,"llc__item_date")]` | **High** | Формат «14:16», «Вчера», «Пн». |
| Превью текста | `a.js-letter-list-item .llc__snippet` | `//a[contains(@class,"js-letter-list-item")]//*[contains(@class,"llc__snippet")]` | **High** | Первые строки тела письма. |
| Индикатор непрочитанного | `a.js-letter-list-item.llc_new` (также `.llc__avatar_unread`, `.llc__subject_unread`, `.llc__item_unread`) | `//a[contains(@class,"js-letter-list-item") and contains(@class,"llc_new")]` | **High** | Непрочитанное = класс `llc_new` на строке + `llc__avatar_unread` на аватаре. |
| Кнопка «Пометить прочитанным» | `a.js-letter-list-item .llc__read-status aside[title="Пометить прочитанным"]` | `//a[contains(@class,"js-letter-list-item")]//aside[@title="Пометить прочитанным"]` | **High** | Только для непрочитанных. |
| Иконка вложения | `a.js-letter-list-item .llc__attach` *(кандидат, не подтверждён — в sample нет вложений)* | `//a[contains(@class,"js-letter-list-item")]//*[contains(@class,"llc__attach")]` | Med | В sample-письме вложений не было; селектор взят из BEM-соглашений. Альтернатива в открытом письме — `[qa:id="attach-list"]`. |

> Важно: строки могут иметь модификаторы `llc_first`/`llc_last`, `llc_reliable` (надёжный отправитель), `llc_selected`. Используйте базовый `a.js-letter-list-item` без них.

---

## ШАГ 3 — Открытое письмо (`02-opened-email.png`)

Открывается кликом по `a.js-letter-list-item`; URL вида `https://e.mail.ru/inbox/1:becab6f9f4ea0dfa:0/`.

| Элемент | CSS селектор | XPath | Стабильность | Комментарий |
|---|---|---|---|---|
| Контейнер письма | `div.thread__letter` (также `.layout__letter-content`) | `//div[contains(@class,"thread__letter")]` | **High** | Блок письма в «нити» (thread). Для одиночного письма — `thread__letter_single`. |
| Заголовок / тема | `.thread__subject-line` | `//*[contains(@class,"thread__subject-line")]` | **High** | Тема письма. Категория — `.thread__category`. |
| Отправитель (имя) | `.letter__author .letter-contact` | `//*[@class="letter__author"]//*[@class="letter-contact"]` | **High** | Имя отправителя — текст элемента. |
| Отправитель (e-mail) | `.letter__author .letter-contact` → атрибут `data-qa-title` / `title` | `//*[@class="letter-contact"]/@data-qa-title` | **High** | E-mail лежит в `data-qa-title="security@id.mail.ru"` и `title`. |
| Получатель (e-mail) | `.letter__recipients .letter-contact` (атрибут `data-qa-title`) | `//*[contains(@class,"letter__recipients")]//*[@class="letter-contact"]` | **High** | «Кому:» — в sample `maksimka_kuzmin_2026@inbox.ru`. |
| Дата отправления | `.letter__date` | `//*[contains(@class,"letter__date")]` | **High** | Формат «Сегодня, 14:16». Индикатор непрочитанности — `.letter-status2_unread`. |
| Тело письма (HTML) | `.letter-body__body-content` (внутри `.letter-body`, `.js-helper`, `.js-readmsg-msg`) | `//*[contains(@class,"letter-body__body-content")]` | **High** | Основной контент. Для части писем тело грузится в **iframe** (`bodyHasIframe`); тогда искать внутри `iframe` (`.js-helper iframe`) или `document.querySelector('.letter-body iframe').contentDocument`. |
| Вложения (список файлов) | `[qa:id="attach-list"]` *(из FEAST-шаблонов; не подтверждён в sample)* | `//*[@qa:id="attach-list"]` | Med | В sample нет вложений. Альтернатива-класс `.letter__attachments` / `.attach-list`. Миниатюры — `[qa:id="thumbs"]`. |
| Кнопка «Ответить» | `button2.button2_reply.js-shortcut` (title="Ответить", shortcut **R**) | `//*[contains(@class,"button2_reply")]` | **High** | Все кнопки — `.button2` с модификатором + `title`. |
| Кнопка «Переслать» | `button2.button2_forward.js-shortcut` (title="Переслать", **F**) | `//*[contains(@class,"button2_forward")]` | **High** | |
| Кнопка «В архив» | `button2.button2_archive.js-shortcut` (title="В архив", **E**) | `//*[contains(@class,"button2_archive")]` | **High** | |
| Кнопка «Удалить» | `button2.button2_delete.js-shortcut` (title="Удалить", **Del**) | `//*[contains(@class,"button2_delete")]` | **High** | |
| Кнопка «Спам» | `button2.button2_spam-on.js-shortcut` (title="Спам", **Shift+J**) | `//*[contains(@class,"button2_spam-on")]` | **High** | |
| Кнопка «Пометить прочитанным» | не имеет отдельного класса — искать по `title="Пометить прочитанным"` | `//*[contains(@title,"Пометить прочитанным")]` | **High** | В открытом письме нет `button2_read`; идентифицируется по `title`. |

---

## ШАГ 4 — Боковая панель / папки (`03-sidebar.png`)

| Элемент | CSS селектор | XPath | Стабильность | Комментарий |
|---|---|---|---|---|
| Контейнер папок | `.nav__item.js-shortcut` (родитель — `.sidebar-folders`) | `//a[contains(@class,"nav__item") and contains(@class,"js-shortcut")]` | **High** | Каждая папка — `a` с `data-folder-link-id`. |
| Входящие | `a.nav__item.js-shortcut[href="/"], a.nav__item.js-shortcut[data-folder-link-id="0"]` | `//a[contains(@class,"js-shortcut") and (@href="/" or @data-folder-link-id="0")]` | **High** | `data-folder-link-id="0"`. |
| Отправленные | `a.nav__item.js-shortcut[href="/sent/?"]` | `//a[contains(@class,"js-shortcut") and @href="/sent/?"]` | **High** | `data-folder-link-id="500000"`. |
| Черновики | `a.nav__item.js-shortcut[href="/drafts/?"]` | `//a[contains(@class,"js-shortcut") and @href="/drafts/?"]` | **High** | `data-folder-link-id="500001"`. |
| Спам | `a.nav__item.js-shortcut[href="/spam/?"]` | `//a[contains(@class,"js-shortcut") and @href="/spam/?"]` | **High** | `data-folder-link-id="950"`. |
| Корзина | `a.nav__item.js-shortcut[href="/trash/?"]` | `//a[contains(@class,"js-shortcut") and @href="/trash/?"]` | **High** | `data-folder-link-id="500002"`. |
| Счётчик непрочитанных (папка) | `.nav__folder-badge .badge__text` (для входящих — `.nav__folder-badge[data-folder-id="0"] .badge__text`) | `//*[contains(@class,"nav__folder-badge")]//*[contains(@class,"badge__text")]` | **High** | Число внутри `.badge__text`. `data-folder-id` совпадает с `data-folder-link-id`. |
| Счётчик непрочитанных (глобально, портал) | `.ph-project__counter .ph-notify` | `//*[contains(@class,"ph-project__counter")]` | **High** | Верхний счётчик «Почта» в портале. |
| Счётчик непрочитанных (сайдбар VKUI) | `#sidebar-navigation-item-mail .item-count` (атрибут `data-test-id="sidebar-navigation-item-mail"`) | `//*[@data-test-id="sidebar-navigation-item-mail"]//*[@class="item-count"]` | **High** | Сайдбар портала (Svelte). |

> Стабильные `data-test-id` сайдбара: `sidebar`, `sidebar-nav`, `sidebar-nav-ul`, `sidebar-navigation-item-mail`, `sidebar-navigation-item-main`, `whiteline`.

---

## Рекомендованные первичные селекторы (для content-script)

```js
const ROW          = 'a.js-letter-list-item';
const ROW_SUBJECT  = '.llc__subject';
const ROW_FROM     = '.llc__item_correspondent';
const ROW_DATE     = '.llc__item_date';
const ROW_SNIPPET  = '.llc__snippet';
const ROW_UNREAD   = 'a.js-letter-list-item.llc_new';
const ROW_CHECK    = '.ll-av__checkbox .checkbox__input';
const FOLDER_LINKS = 'a.nav__item.js-shortcut';           // data-folder-link-id
const UNREAD_BADGE = '.nav__folder-badge .badge__text';
const OPEN_SUBJECT = '.thread__subject-line';
const OPEN_FROM    = '.letter__author .letter-contact';     // e-mail в data-qa-title
const OPEN_DATE    = '.letter__date';
const OPEN_BODY    = '.letter-body__body-content';
const BTN_REPLY    = '.button2_reply';
const BTN_FORWARD  = '.button2_forward';
const BTN_DELETE   = '.button2_delete';
const BTN_SPAM     = '.button2_spam-on';
const BTN_ARCHIVE  = '.button2_archive';
```

> Все селекторы валидированы на живом аккаунте 2026-07-14. Контейнер списка виртуализирован — для полного обхода скролльте и перечитывайте `a.js-letter-list-item`.
