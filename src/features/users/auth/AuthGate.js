"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { WEB_APP_URL } from "@/lib/api";
import { hasPageAccess } from "@/lib/permissions";
import { AUTH_STORAGE_KEY, clearStoredUser, getDefaultPathForRole, readStoredUser, saveStoredUser } from "./authStorage";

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
  // Children render only after validation (fallback while validating).
  useEffect(() => {
    let cancelled = false;
    const validate = async () => {
      const stored = readStoredUser();
      if (!stored) {
        if (!cancelled) router.replace(redirectTo);
        return;
      }
      try {
        const res = await fetch(WEB_APP_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'validateSession' }),
        });
        const result = await res.json();
        const serverUser = result && (result.user || result.data || null);
        const serverRole = serverUser ? String(serverUser.userRole || serverUser.role || '').toLowerCase() : '';
        if (cancelled) return;
        if (!result || !result.success || !serverUser || !serverRole) {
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
        if (result.mustChangePassword === true || serverUser.mustChangePassword === true) {
          router.replace('/login/change-password');
          return;
        }
        const roles = allowedRoleKey ? allowedRoleKey.split('|') : [];
        const allowed = roles.length === 0 || roles.includes(serverRole);
        const pageAllowed = !checkPagePermission || hasPageAccess(serverUser, pathname);
        if (!allowed) {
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
        const wasLocal = typeof window !== 'undefined' && !!window.localStorage.getItem(AUTH_STORAGE_KEY);
        saveStoredUser(serverUser, { remember: wasLocal });
        setUser(serverUser);
        setReady(true);
      } catch (err) {
        if (cancelled) return;
        clearStoredUser();
        router.replace(redirectTo);
      }
    };
    setReady(false);
    validate();
    return () => { cancelled = true; };
  }, [allowedRoleKey, checkPagePermission, pathname, redirectTo, router]);

  if (!ready) return fallback;

  return typeof children === "function" ? children(user) : children;
}
