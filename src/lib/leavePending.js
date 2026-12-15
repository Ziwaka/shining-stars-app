// Single source of truth for the pending-leave count (v1.00.16).
//
// The REVIEW tab badge and the approval list used to disagree
// (screenshot: badge 11, pending list 18). Root cause: two code
// paths counting two different fetches — the leave layout counted
// getInitialData().leaves once when it first mounted and never
// refreshed, while the approval page counted a fresh
// getData(Leave_Records) on every visit and after every action.
// Both now count the SAME source (getData Leave_Records) with this
// SAME predicate, the layout refreshes on every tab change, and
// useLeaveData broadcasts the fresh count after each fetch so the
// badge updates the moment an approval/submit lands.
export const LEAVE_PENDING_EVENT = 'ssmt:leave-pending';

export function isPendingLeave(leave) {
  return String((leave && leave.Status) || '').trim().toLowerCase() === 'pending';
}

export function countPendingLeaves(leaves) {
  return (Array.isArray(leaves) ? leaves : []).filter(isPendingLeave).length;
}

export function pendingLeaves(leaves) {
  return (Array.isArray(leaves) ? leaves : []).filter(isPendingLeave);
}

export function broadcastPendingCount(count) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent(LEAVE_PENDING_EVENT, { detail: { count } }));
  } catch { /* older engines: badge refreshes on next navigation */ }
}
