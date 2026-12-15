"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { WEB_APP_URL } from "@/lib/api";
import { hasPageAccess } from "@/lib/permissions";
import { AUTH_STORAGE_KEY, clearStoredUser, getDefaultPathForRole, readStoredUser, saveStoredUser } from "./authStorage";
import { getCachedValidation, setCachedValidation, invalidateValidation, validationIdentity } from "@/lib/validationCache";

// One in-flight validation shared by every gate instance, so two
// gates mounting together still make a single GAS call.
let validationInFlight = null;

export default function AuthGate({
  allowedRoles = [],
  children,
  fallback = null,
  redirectTo = "/login",
  checkPagePermission = false,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const allowedRoleKey = allowedRoles.join("|");

  // UX gate only: enforcement lives in the proxy session check plus GAS.
  // The stored user is never trusted on its own: validateSession is called
  // on mount and the SERVER role/permissions decide allowed/pageAllowed.
  // Children render only after validation (fallback while validating),
  // except inside the 60s cache window where the last successful
  // validation for the same identity is reused (validationCache.js).
  useEffect(() => {
    let cancelled = false;
    // One validateSession attempt. Returns { kind: 'ok', result } when
    // the server answered, { kind: 'rejected', result } when it
    // explicitly refused the session, or { kind: 'transient' } when
    // the call itself failed (network drop, proxy/GAS timeout, 5xx,
    // non-JSON). A transient failure must never destroy a live
    // session: revalidating on every navigation otherwise turns one
    // slow GAS response into a bounce back to the login screen
    // (reported 2026-12-15: tapping Leave Hub returned to Log in).
    const attempt = () => {
      if (validationInFlight) return validationInFlight;
      validationInFlight = attemptOnce().finally(() => { validationInFlight = null; });
      return validationInFlight;
    };
    const attemptOnce = async () => {
      try {
        const res = await fetch(WEB_APP_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'validateSession' }),
        });
        if (res.status === 401 || res.status === 403) return { kind: 'rejected', result: null };
        if (!res.ok) return { kind: 'transient', result: null };
        const result = await res.json().catch(() => null);
        if (!result || typeof result !== 'object') return { kind: 'transient', result: null };
        const serverUser = result.user || result.data || null;
        if (!result.success || !serverUser) return { kind: 'rejected', result };
        return { kind: 'ok', result };
      } catch (err) {
        return { kind: 'transient', result: null };
      }
    };
    const validate = async () => {
      const stored = readStoredUser();
      if (!stored) {
        if (!cancelled) router.replace(redirectTo);
        return;
      }
      // 60s validation cache (v1.00.16): a successful validation for
      // this same identity is reused, so page changes render at once
      // instead of waiting on a GAS round-trip per tap. Explicit
      // rejection invalidates below; transient failure is never
      // cached; logout/identity change invalidate in authStorage.
      const identity = validationIdentity(stored);
      const cached = getCachedValidation(identity);
      // Fixed window, never sliding: a cache hit must NOT refresh
      // the timestamp, or navigating at least every 60s would reuse
      // one validation forever and revocation could lag unboundedly
      // in this UX gate. Only a network outcome re-stamps the cache.
      let outcomeFromCache = !!cached;
      let outcome = cached ? { kind: 'ok', result: cached } : await attempt();
      if (outcome.kind !== 'ok') {
        outcomeFromCache = false;
        // One retry: a single slow/failed validation is not proof
        // the session is gone.
        await new Promise((resolve) => setTimeout(resolve, 800));
        if (cancelled) return;
        outcome = await attempt();
      }
      if (cancelled) return;
      if (outcome.kind === 'transient') {
        // Server unreachable twice, but a stored session exists.
        // This gate is UX only (proxy + GAS enforce for real), so
        // keep the user where they are with the stored profile; the
        // next navigation revalidates. Never clear, never bounce.
        const storedRole = String(stored.userRole || stored.role || '').toLowerCase();
        const roles = allowedRoleKey ? allowedRoleKey.split('|') : [];
        if (storedRole && (roles.length === 0 || roles.includes(storedRole))) {
          setUser(stored);
          setReady(true);
          return;
        }
        router.replace(redirectTo);
        return;
      }
      if (outcome.kind === 'rejected') {
        invalidateValidation();
        clearStoredUser();
        router.replace(redirectTo);
        return;
      }
      const result = outcome.result;
      const serverUser = result.user || result.data || null;
      const serverRole = serverUser ? String(serverUser.userRole || serverUser.role || '').toLowerCase() : '';
      if (!serverRole) {
        invalidateValidation();
        clearStoredUser();
        router.replace(redirectTo);
        return;
      }
      if (result.permissions) {
        Object.keys(result.permissions).forEach(function (k) {
          if (k.indexOf('Can_') === 0) serverUser[k] = result.permissions[k];
        });
      }
      if (serverUser.perms) {
        Object.keys(serverUser.perms).forEach(function (k) {
          if (k.indexOf('Can_') === 0) serverUser[k] = serverUser.perms[k];
        });
      }
      const roles = allowedRoleKey ? allowedRoleKey.split('|') : [];
      const allowed = roles.length === 0 || roles.includes(serverRole);
      const pageAllowed = !checkPagePermission || hasPageAccess(serverUser, pathname);
      if (!allowed) {
        invalidateValidation();
        clearStoredUser();
        router.replace(redirectTo);
        return;
      }
      if (!pageAllowed) {
        router.replace(getDefaultPathForRole(serverRole));
        return;
      }
      // Refresh the stored user with validated permissions, keeping the
      // same storage (local vs session) the session was saved in.
      if (!outcomeFromCache) {
        setCachedValidation(validationIdentity(serverUser) || identity, result);
      }
      const wasLocal = typeof window !== 'undefined' && !!window.localStorage.getItem(AUTH_STORAGE_KEY);
      saveStoredUser(serverUser, { remember: wasLocal });
      setUser(serverUser);
      setReady(true);
    };
    setReady(false);
    validate();
    return () => { cancelled = true; };
  }, [allowedRoleKey, checkPagePermission, pathname, redirectTo, router]);

  if (!ready) return fallback;

  return typeof children === "function" ? children(user) : children;
}
