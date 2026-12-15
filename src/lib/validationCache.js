// 60-second session-validation cache (v1.00.16).
//
// AuthGate used to call validateSession on EVERY navigation: one GAS
// round-trip per tap, with the whole screen held on the fallback
// until it answered. That is the main "data is very slow" cost in
// code. A successful validation is now reused for 60s for the same
// stored identity; the UX gate renders immediately inside that
// window. Safety is unchanged where it matters:
//   - explicit server rejection invalidates at once (AuthGate calls
//     invalidateValidation() before clearing + redirecting);
//   - transient failure is never cached, so the next navigation
//     revalidates (the v1.00.15 keep-session behaviour is kept);
//   - logout / clearStoredUser / identity change invalidate
//     (authStorage), so a different user never inherits the cache;
//   - the window is fixed from the network validation: cache hits
//     never refresh the timestamp (AuthGate only re-stamps on a
//     network outcome), so expiry is at most the TTL after the
//     original validation however often the user navigates;
//   - the proxy session check + GAS still enforce every real call,
//     so a revoked session is refused by the server immediately;
//     only this UX gate can lag, by at most the TTL.
export const VALIDATION_TTL_MS = 60 * 1000;

let entry = null; // { identity, result, at }

export function validationIdentity(user) {
  if (!user) return '';
  const id = user.Staff_ID || user.Student_ID || user['Enrollment No.']
    || user.username || user.Name || user.name || '';
  return String(user.userRole || user.role || '').toLowerCase() + '|' + String(id);
}

export function getCachedValidation(identity, now = Date.now()) {
  if (!entry || !identity || entry.identity !== identity) return null;
  if (now - entry.at >= VALIDATION_TTL_MS) { entry = null; return null; }
  return entry.result;
}

export function setCachedValidation(identity, result, now = Date.now()) {
  if (!identity || !result) return;
  entry = { identity, result, at: now };
}

export function invalidateValidation() {
  entry = null;
}
