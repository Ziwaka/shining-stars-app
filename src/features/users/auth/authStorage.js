"use client";
import { CacheDB } from '@/lib/cache';
import { WEB_APP_URL } from '@/lib/api';
import { invalidateValidation, validationIdentity } from '@/lib/validationCache';
import { clearGasCache } from '@/lib/gasClient';

// The proxy-held session cookie is HttpOnly and is set/cleared ONLY by
// the /api/gas proxy. Nothing in this file reads or writes it. The role
// cookie below is a UX hint only (document.cookie cannot set HttpOnly).
export const AUTH_STORAGE_KEY = "user";
export const AUTH_ROLE_COOKIE = "ssmt_role";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 12;

export function readStoredUser() {
  if (typeof window === "undefined") return null;

  const raw =
    window.localStorage.getItem(AUTH_STORAGE_KEY) ||
    window.sessionStorage.getItem(AUTH_STORAGE_KEY);

  if (!raw || raw === "undefined") return null;

  try {
    return JSON.parse(raw);
  } catch {
    clearStoredUser();
    return null;
  }
}

export function saveStoredUser(user, { remember = true } = {}) {
  if (typeof window === "undefined") return;

  // Identity change (fresh login as someone else) must never inherit
  // the previous user's validation cache or cached GAS payloads.
  // Same-identity refresh (AuthGate) keeps both.
  const previous = readStoredUser();
  if (previous && validationIdentity(previous) !== validationIdentity(normalizeUser(user))) {
    invalidateValidation();
    clearGasCache();
  }

  const normalized = normalizeUser(user);
  const serialized = JSON.stringify(normalized);
  const storage = remember ? window.localStorage : window.sessionStorage;
  const otherStorage = remember ? window.sessionStorage : window.localStorage;

  storage.setItem(AUTH_STORAGE_KEY, serialized);
  otherStorage.removeItem(AUTH_STORAGE_KEY);
  setRoleCookie(normalized.userRole);
}

// clearStoredUser removes the local user + role cookie only. It does NOT
// clear the HttpOnly session cookie; only the proxy logout call in
// logoutEverywhere() can clear that. Call logoutEverywhere() on logout.
export function clearStoredUser() {
  if (typeof window === "undefined") return; // session cookie untouched here
  invalidateValidation();
  clearGasCache();

  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  document.cookie = `${AUTH_ROLE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

const PASSWORD_LIKE_KEYS = ['Password', 'password', 'Pass', 'pass', 'PIN', 'sessionToken', 'token', 'mustChangePassword'];

function toExpiryMs(value) {
  if (typeof value === 'number' && isFinite(value)) return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    if (!isNaN(ms)) return ms;
    const asNum = Number(value);
    if (isFinite(asNum)) return asNum;
  }
  return null;
}

export function normalizeUser(user = {}) {
  const cleaned = {};
  Object.keys(user || {}).forEach(function (k) {
    if (PASSWORD_LIKE_KEYS.indexOf(k) !== -1) return;
    cleaned[k] = user[k];
  });
  // tokenExpiresAt (GAS login/validate shape) becomes the informational
  // sessionExpiresAt only. It is UX only; the server is authoritative and
  // no access decision in this app may read it. sessionToken is never stored.
  if (cleaned.tokenExpiresAt !== undefined) {
    const exp = cleaned.tokenExpiresAt;
    delete cleaned.tokenExpiresAt;
    cleaned.sessionExpiresAt = toExpiryMs(exp);
  }
  if (cleaned.sessionExpiresAt !== undefined && cleaned.sessionExpiresAt !== null) {
    cleaned.sessionExpiresAt = toExpiryMs(cleaned.sessionExpiresAt);
  }
  if (!cleaned.Name && cleaned.name) {
    cleaned.Name = cleaned.name;
  }
  cleaned.userRole = String(cleaned.userRole || cleaned.role || "").toLowerCase();
  return cleaned;
}

export function getDefaultPathForRole(role) {
  switch (String(role || "").toLowerCase()) {
    case "management":
      return "/management/mgt-dashboard";
    case "staff":
      return "/staff";
    case "student":
      return "/student";
    default:
      return "/login";
  }
}

// logoutEverywhere: proxy logout (clears the HttpOnly session cookie),
// then local user clear, then IndexedDB + named caches clear, then /login.
// Cache clearing is awaited before navigation so a signed-out user never
// lands on /login with another user's cached data still present.
export async function logoutEverywhere() {
  try {
    await fetch(WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'logout' }),
    });
  } catch (err) { /* proxy logout is best-effort; local clear below still runs */ }
  clearStoredUser();
  try { await CacheDB.clearAll(); } catch (err) { /* best effort */ }
  try {
    window.sessionStorage.removeItem('hostel_students_cache');
    window.sessionStorage.removeItem('hostel_inv_cache');
    window.sessionStorage.removeItem('inv_items_cache');
    window.localStorage.removeItem('cached_announcements');
  } catch (err) { /* best effort */ }
  if (typeof window !== 'undefined') window.location.href = '/login';
}

function setRoleCookie(role) {
  // Role cookie stays a plain UX hint: document.cookie cannot set HttpOnly.
  const safeRole = encodeURIComponent(String(role || "").toLowerCase());
  document.cookie = `${AUTH_ROLE_COOKIE}=${safeRole}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
}
