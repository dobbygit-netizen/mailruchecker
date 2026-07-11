// src/domains.js — Единый реестр доменов экосистемы Mail.ru
//
// Все домены (mail.ru, list.ru, bk.ru, inbox.ru) принадлежат одной
// экосистеме, используют общий API (mailru-checker-api.e.mail.ru) и
// механизм авторизации. Поэтому провайдер один, а список поддерживаемых
// доменов вынесен в единую константу SUPPORTED_DOMAINS.
//
// Это единственное место, где определяется «наш ли это домен».
// Чтобы добавить новый домен экосистемы — достаточно дописать его сюда.

export const SUPPORTED_DOMAINS = [
  "mail.ru",
  "list.ru",
  "bk.ru",
  "inbox.ru",
];

// Лейблы и цвета для визуального различения доменов в UI.
export const DOMAIN_META = {
  "mail.ru":  { label: "Mail.ru",  color: "#005ff9" },
  "list.ru":  { label: "List.ru",  color: "#2bb24c" },
  "bk.ru":    { label: "bk.ru",    color: "#f5921b" },
  "inbox.ru": { label: "Inbox.ru", color: "#8e44ad" },
};

export function normalizeDomain(domain) {
  if (!domain) return "";
  return String(domain).trim().toLowerCase();
}

export function isSupportedDomain(domain) {
  return SUPPORTED_DOMAINS.includes(normalizeDomain(domain));
}

export function extractDomain(email) {
  if (!email || typeof email !== "string" || !email.includes("@")) return "";
  const parts = email.split("@");
  return normalizeDomain(parts[parts.length - 1]);
}

// Возвращает { valid, domain?, error? }
export function validateEmail(email) {
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return { valid: false, error: "Введите корректный email" };
  }
  const local = email.split("@")[0];
  if (!local || local.trim() === "") {
    return { valid: false, error: "Введите корректный email" };
  }
  const domain = extractDomain(email);
  if (!domain) {
    return { valid: false, error: "Введите корректный email" };
  }
  if (!isSupportedDomain(domain)) {
    return {
      valid: false,
      domain,
      error: "Поддерживаются только домены: " + SUPPORTED_DOMAINS.join(", "),
    };
  }
  return { valid: true, domain };
}
