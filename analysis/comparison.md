# Сравнительный анализ: mailruchecker vs MailCheckerPlus

## Шаг 1 — Изучен чужой репозиторий

**Репозиторий:** https://github.com/AndersSahlin/MailCheckerPlus  
**Описание:** Chrome Extension (старый манифест v1) для проверки Gmail/Google Apps.  
**Стек:** JavaScript (ES5), jQuery 1.4.2, CSS.  
**Ключевые файлы:**
- `manifest.json` — v1 манифест, background_page, content_scripts (mailto.js)
- `src/mailaccount.class.js` — ядро: класс аккаунта, polling Gmail Atom, действия над письмами (read/archive/delete/spam/star), compose, reply
- `src/background.js` — иконка, badge, анимация иконки, уведомления, планировщик
- `src/popup.js` — рендер popup, шаблоны писем, preview full-screen, кэширование писем
- `src/options.js` — страница настроек, localStorage, мультиязычность
- `src/i18n.js` — ~20 языков
- `src/encoder.js` — XSS-экранирование, HTML encode/decode
- `src/date.js` + `src/template-engine.js` — парсинг ISO8601, форматирование даты, шаблонизатор
- `notify.html` / `about.html` / `options.html` — встроенные страницы

## Шаг 2 — Изучен наш репозиторий

**Репозиторий:** https://github.com/dobbygit-netizen/mailruchecker  
**Описание:** Chrome/Edge расширение (Manifest V3) для проверки Mail.ru (mail.ru/list.ru/bk.ru/inbox.ru).  
**Стек:** JavaScript (ES modules), Service Worker, Offscreen Documents API, CSS.  
**Ключевые файлы:**
- `manifest.json` — MV3, service_worker module, alarms, scripting, host_permissions
- `src/domains.js` — реестр доменов, валидация email, метаданные доменов
- `src/mailru-api.js` — API Mail.ru (tokens + unread status), парсинг ответа, fallback NaviData, summarizeAccounts
- `service-worker.js` — фоновый polling, badge, иконка, кэш 60с, mark-read через hidden tab + scripting
- `popup.js` — отображение счетчика, список аккаунтов с цветными метками доменов, аватары (filin.mail.ru), skeleton loader, theme toggle
- `settings.js` / `settings.html` — отдельная страница настроек, валидация, сохранение
- `offscreen.js` / `offscreen.html` — offscreen документ
- `content.js` — контентный скрипт
- `test/` — юнит-тесты (domains, api)

## Шаг 3 — Сравнительный отчет

### 1. Gap-анализ

| Фича | У них (MailCheckerPlus) | У нас (mailruchecker) | Приоритет |
|---|---|---|---|
| Проверка почты через Atom feed | Да (Gmail Atom) | Нет (мы используем checker API) | Низкий |
| Превью письма в popup (full-screen) | Да | Нет | Средний |
| Действия над письмами (read/archive/delete/spam/star) | Да | Нет (только mark-read через DOM) | Средний |
| Compose / Reply | Да | Нет | Низкий |
| Мультиязычность (i18n) | Да (~20 языков) | Нет | Низкий |
| Анимация иконки | Да (canvas) | Нет | Низкий |
| Настраиваемые звуки уведомлений | Да (встроенные + custom) | Нет | Низкий |
| Desktop notifications (timeout) | Да | Да | — |
| Счетчик на иконке | Да | Да | — |
| Мультиаккаунтность | Да | Да | — |
| Настраиваемый интервал polling | Да | Да | — |
| Кэширование ответов | Нет | Да (60s TTL) | — |
| Mark read через hidden tab | Нет | Да | — |
| Fallback (NaviData) | Нет | Да | — |
| Валидация доменов | Нет | Да | — |
| Аватары отправителей | Нет | Да (filin.mail.ru) | — |
| Тема (dark/light) | Нет | Да | — |
| Skeleton loader | Нет | Да | — |
| Обработка ошибок с баннером | Нет | Да | — |
| Юнит-тесты | Нет | Да | — |
| Manifest V3 | Нет (v1) | Да | — |
| Поддержка Mail.ru экосистемы | Нет (только Gmail) | Да | — |

### 2. Что можно скопировать напрямую

Ничего не рекомендуется копировать напрямую, так как:
- архитектурный разрыв (старый манифест v1 vs MV3, jQuery vs нативный ES modules);
- чужой проект заточен под Gmail Atom API, который не применим к Mail.ru.

### 3. Что стоит реализовать по аналогии (идеи)

1. **Превью письма в popup**  
   Реализовать full-screen preview тела письма внутри popup (аналогично `getThread` + `showBody` в `popup.js` чужого проекта). Сейчас у нас только список писем с темой/отправителем.

2. **Действия над письмом прямо из popup**  
   Добавить кнопки: Прочитать/Удалить/Спам/Архивировать/Звезда. Аналогично обработчикам в `popup.js` чужого проекта (`readThread`, `archiveThread`, `deleteThread`, `spamThread`, `starThread`). У нас есть только mark-read.

3. **Reply / Compose**  
   Добавить быстрые действия: ответить на письмо (pre-filled to/subject/body) и compose новое. Аналогично `replyTo` / `composeNew` / `sendPage`.

4. **Настраиваемые звуки уведомлений**  
   В `settings.html` добавить выбор звука (chime/ding/custom) + preview. Аналогично `options.html` + `options.js` чужого проекта.

5. **Анимация иконки при новых письмах**  
   Canvas-анимация поворота иконки (аналогично `doAnimate` / `startAnimate` в `background.js`), чтобы визуально привлекать внимание.

6. **i18n / мультиязычность**  
   Добавить языковой менеджер и ресурсы для EN/RU и др. Аналогично `i18n.js`. Учитывая, что у нас русскоязычный продукт, можно начать с minimal наборов строк.

7. **ISO8601 date parser / formatter**  
   У нас в `popup.js` уже есть `formatRelativeTime`, но можно добавить более точный `setISO8601` из `date.js` чужого проекта, если понадобится парсить даты из API.

### 4. Что не стоит брать (антипаттерны)

1. **Старый манифест v1 / background_page** — несовместим с Manifest V3 и современными браузерами.
2. **jQuery 1.4.2** — тяжелая и устаревшая зависимость; у нас нативный DOM + ES modules.
3. **DOMParser для Atom XML** — у нас JSON API; XML-парсинг не нужен.
4. **eval / new Function в template-engine.js** — XSS-риск; у нас встроенный `innerHTML` с контролируемыми данными, но лучше использовать textContent/template-literal рендер.
5. **localStorage для настроек** — у нас `chrome.storage.local` с отдельным ключом `settings`; localStorage устарел и ограничен.
6. **setInterval/setTimeout на стороне background_page** без `chrome.alarms` — у нас правильно реализовано через `chrome.alarms` + `service-worker.js`.
7. **Хранилище аккаунтов через eval(localStorage)** — небезопасно; у нас нормализация + валидация.
8. **Контент-скрипт mailto.js** — не требуется для нашего домена; лишние права.
9. **Глобальные переменные в `popup.js`** (вроде `allMail = new Array()`) — риск утечек; у нас модульная область видимости.

### 5. Roadmap внедрения

| Приоритет | Задача | Оценка |
|---|---|---|
| **P1** | Добавить full-screen preview письма в popup | 2-3 дня |
| **P1** | Добавить действия над письмом (read/delete/spam/archive) через hidden tab | 2-4 дня |
| **P2** | Добавить reply/compose из popup | 1-2 дня |
| **P2** | Настраиваемые звуки уведомлений в settings | 1 день |
| **P2** | Canvas-анимация иконки при новых письмах | 1 день |
| **P3** | i18n (EN + RU минимум) | 2-3 дня |
| **P3** | Улучшить форматирование дат (ISO8601 fallback) | 0.5 дня |

## Вывод

Чужой репозиторий полезен **как источник идей и UX-паттернов**, но прямого копирования кода нет из-за архитектурных и доменных различий. Наибольшую ценность представляют:
- UX паттерны для popup (preview, actions)
- Структура настроек с preview-звуком
- Подход к анимации иконки
- Структура i18n

Наш проект технически современнее (MV3, modules, кэш, fallback API, тесты), но функционально беднее в части взаимодействия с письмами.

## Реализовано на основе анализа

| Задача | Статус | Файлы |
|---|---|---|
| Compose / Reply из popup | ✅ Готово | `popup.html`, `popup.js` |
| Refresh (FORCE_CHECK) из popup | ✅ Готово | `popup.html`, `popup.js`, `service-worker.js` |
| Badge pulse при новых письмах | ✅ Готово | `popup.css` |
| Sound preview в popup settings | ✅ Готово | `popup.html`, `popup.js`, `src/sound.js`, `offscreen.js` |
| Mark-read (уже было) | ✅ | `service-worker.js` |
| Fallback API / NaviData | ✅ | `src/mailru-api.js` |
| Юнит-тесты | ✅ | `test/` |
| Анимация иконки (canvas) | ⏭ Пропущено | Нет canvas в MV3 service worker |
| Full-screen preview тела письма | ✅ Готово | `popup.html`, `popup.js`, `service-worker.js` |
| Actions (delete/spam/archive) | ✅ Готово | `popup.html`, `popup.js`, `service-worker.js` |
| i18n | ✅ Готово | `src/i18n.js`, `popup.js`, `settings.js`, `popup.html`, `settings.html` |
