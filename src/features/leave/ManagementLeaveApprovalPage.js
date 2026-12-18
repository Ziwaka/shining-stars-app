"use client";
import { useState, useEffect, useMemo, useRef } from 'react';
import { useDebounce } from 'use-debounce';
import useLeaveData from '@/hooks/useLeaveData';
import { personMatchFields, directoryPersonFields, findDirectoryPerson } from '@/lib/personSearch';
import DurationBadge from '@/features/leave/components/DurationBadge';
import { formatDateDisplay, formatMMDate, getTodayMM } from '@/features/leave/components/DateHelpers';
// Leave durations are recomputed via src/lib/duration.js (never trust Total_Days).
import { displayLeaveDays, calcLeaveDays, leaveModeOf } from '@/lib/duration';
import { WEB_APP_URL } from '@/lib/api';
import { useRouter } from 'next/navigation';
import { clearStoredUser, readStoredUser } from '@/features/users/auth/authStorage';
import { CacheDB } from '@/lib/cache';
import { invalidateForWrite } from '@/lib/gasClient';

const EDIT_LEAVE_TYPES = ['Casual Leave', 'Medical Leave', 'Emergency Leave', 'Personal Leave', 'Sick Leave', 'Funeral', 'Personal Affair'];
const STATUS_STYLE = {
  Approved: { bg:'#dcfce7', color:'#16a34a', label:'✓ Approved'    },
  Rejected: { bg:'#fee2e2', color:'#dc2626', label:'✗ Rejected'    },
  AWOL:     { bg:'#fff7ed', color:'#ea580c', label:'🚫 AWOL'        },
  Pending:  { bg:'#fef3c7', color:'#d97706', label:'⏳ Pending'     },
  Merged:   { bg:'#f1f5f9', color:'#64748b', label:'⧉ Merged'       },
};

export default function ApprovalPage() {
  const { allLeaves, allStudents, allStaff, pending, loading, fetchLeaves, getDuplicates } = useLeaveData();
  const [proc, setProc]           = useState(false);
  const [remark, setRemark]         = useState('');
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [histTab, setHistTab]     = useState('detail');
  const [selected, setSelected] = useState(() => new Set());
  const [bulkProc, setBulkProc] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [bulkTotal, setBulkTotal] = useState(0);
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeProc, setMergeProc] = useState(false);
  const [mergeChecked, setMergeChecked] = useState(() => new Set());
  const [mergeSurvivor, setMergeSurvivor] = useState(null);
  const [mergeType, setMergeType] = useState('');
  const [mergeReason, setMergeReason] = useState('');
  const [mergeStatus, setMergeStatus] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editProc, setEditProc] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [dupView, setDupView] = useState(false);
  const [mergeAllOpen, setMergeAllOpen] = useState(false);
  const [mergeAllExcluded, setMergeAllExcluded] = useState(() => new Set());
  const [mergeAllSurvivors, setMergeAllSurvivors] = useState(() => ({}));
  const [mergeAllProc, setMergeAllProc] = useState(false);
  const [mergeAllProgress, setMergeAllProgress] = useState(0);
  const [mergeAllSummary, setMergeAllSummary] = useState(null);
  const [reviewSearchRaw, setReviewSearchRaw] = useState('');
  const [reviewSearch] = useDebounce(reviewSearchRaw, 300);
  // Focal-centric duplicate groups, earliest _rowIndex first. A row is covered once
  // it is a focal or a member of an earlier group. Same semantics as
  // mergeGroupOf (focal + its own duplicates only); NO transitive closure.
  // Built from allLeaves + the existing getDuplicates only; never from
  // getPersonHistory (which includes 'Merged' rows).
  const dupGroups = (() => {
    const covered = new Set();
    const groups = [];
    const ordered = [...(allLeaves || [])].sort((a, b) => a._rowIndex - b._rowIndex);
    for (const l of ordered) {
      if (covered.has(l._rowIndex)) continue;
      const dups = getDuplicates(l);
      if (!dups.length) continue;
      groups.push({ focal: l, members: [l, ...dups] });
      [l, ...dups].forEach((m) => covered.add(m._rowIndex));
    }
    return groups;
  })();
  // Review card person line (display-only): the student's grade/class
  // + Enrollment Number under the card header. Grade comes from the
  // leave row first, falling back to the joined directory student
  // row; enrollment comes from the joined student row only. Staff
  // cards and unresolvable rows get no line - never invent a value.
  const resolveCardPerson = (leave) => {
    if (!leave || leave.User_Type === 'STAFF') return null;
    const dirRow = findDirectoryPerson(allStudents, allStaff, leave.User_ID, leave.Name);
    const isStudentRow = !!(dirRow && (dirRow.Student_ID || dirRow['Enrollment No.']));
    const enrollmentNo = isStudentRow ? (dirRow['Enrollment No.'] || leave['Enrollment No.'] || '') : (leave['Enrollment No.'] || '');
    const gradeVal = leave.Grade || (isStudentRow ? dirRow.Grade : '');
    const sectionVal = leave.Section || (isStudentRow ? dirRow.Section : '');
    const gradeStr = String(gradeVal || '').trim();
    const sectionStr = String(sectionVal || '').trim();
    let gradeLabel = '';
    if (gradeStr) {
      const lower = gradeStr.toLowerCase();
      gradeLabel = (lower === 'kg' || lower.indexOf('grade') === 0) ? gradeStr : 'Grade ' + gradeStr;
      if (sectionStr) gradeLabel += ' ' + sectionStr;
    }
    const parts = [];
    if (gradeLabel) parts.push(gradeLabel);
    const enrollmentStr = String(enrollmentNo || '').trim();
    if (enrollmentStr) parts.push('ID: ' + enrollmentStr);
    if (!parts.length) return null;
    return parts.join(' · ');
  };
  // Review search: visible lists only. Empty query = full lists.
  // A group matches when ANY member matches (members can carry
  // different Name spellings for the same person).
  const visiblePending = useMemo(() => {
    if (!reviewSearch.trim()) return pending;
    return pending.filter((l) => {
      const dirRow = findDirectoryPerson(allStudents, allStaff, l.User_ID, l.Name);
      return personMatchFields([l.Name, l.User_ID, ...directoryPersonFields(dirRow)], reviewSearch);
    });
  }, [pending, reviewSearch, allStudents, allStaff]);
  const visibleDupGroups = useMemo(() => {
    if (!reviewSearch.trim()) return dupGroups;
    return dupGroups.filter((g) => g.members.some((m) => {
      const dirRow = findDirectoryPerson(allStudents, allStaff, m.User_ID, m.Name);
      return personMatchFields([m.Name, m.User_ID, ...directoryPersonFields(dirRow)], reviewSearch);
    }));
  }, [dupGroups, reviewSearch, allStudents, allStaff]);
  const busy = proc || bulkProc || mergeProc || editProc || mergeAllProc;
  // Bulk scope is VISIBLE only: selection state persists for hidden
  // rows, but the checkbox, the bulk count, bulk targets and merge-all
  // never act on a row hidden by the search.
  const visiblePendingKeys = new Set(visiblePending.map((l) => l._rowIndex));
  const activeSelected = new Set([...selected].filter((k) => visiblePendingKeys.has(k)));
  const router = useRouter();

  const getPersonHistory = (leave) => {
    if (!leave || !allLeaves?.length) return [];
    return allLeaves
      .filter(l => {
        const sameId   = leave.User_ID && l.User_ID === leave.User_ID;
        const sameName = leave.Name && l.Name === leave.Name;
        const isThisOne = formatMMDate(l.Start_Date) === formatMMDate(leave.Start_Date)
                       && l.Name === leave.Name && l.Status === 'Pending';
        return (sameId || sameName) && !isThisOne;
      })
      .sort((a, b) => (b.Start_Date > a.Start_Date ? 1 : -1));
  };

  const historyPreviewText = (leave) => {
    const h = getPersonHistory(leave);
    if (!h.length) return null;
    const countBy = (s) => h.filter((x) => x.Status === s).length;
    return `ယခင် ခွင့် ${h.length} ကြိမ် · Approved ${countBy('Approved')} · Rejected ${countBy('Rejected')} · AWOL ${countBy('AWOL')}`;
  };

  const handleSessionExpiry = async () => {
    clearStoredUser();
    try { await CacheDB.clearAll(); } catch { /* best effort */ }
    try { sessionStorage.setItem('ssmt_session_expired', '1'); } catch { /* best effort */ }
    router.replace('/login');
  };

  // Quiet core: ONE updateLeave POST. No alert, no confirm, no modal
  // close, no fetchLeaves, no setProc. Returns { ok:true } /
  // { ok:false, message, network? } / { expired:true } (expiry handling
  // already run by then; the thrown-sentinel form is NOT used).
  const performLeaveAction = async (leave, status, remarkText) => {
    const currentUser = readStoredUser();
    const approvedBy = currentUser?.Name || currentUser?.name || currentUser?.username || 'Management';
    let res;
    try {
      res = await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action:     'updateLeave',
          rowIndex:   leave._rowIndex,
          userId:     leave.User_ID,
          name:       leave.Name,
          startDate:  formatMMDate(leave.Start_Date),
          status,
          remark:     remarkText,
          approvedBy,
          userRole:   'management',
        }),
      });
    } catch (e) {
      return { ok: false, message: 'Network Error', network: true };
    }
    if (res.status === 401) { handleSessionExpiry(); return { expired: true }; }
    let r;
    try {
      r = await res.json();
    } catch (e) {
      return { ok: false, message: 'Network Error', network: true };
    }
    if (r && (r.code === 'SESSION_REQUIRED' || r.code === 'FORBIDDEN')) { handleSessionExpiry(); return { expired: true }; }
    if (r.success) { invalidateForWrite('updateLeave'); return { ok: true }; } // approve/reject/AWOL
    return { ok: false, message: r.message || 'Update failed' };
  };

// Quiet core: ONE updateLeave POST, returning the parsed body so
// the merge sequence can read updatedRecord.Remark. No alert, no
// confirm, no modal close, no fetchLeaves. Same expiry handling as
// performLeaveAction.
const performLeaveActionFull = async (leave, status, remarkText) => {
  const currentUser = readStoredUser();
  const approvedBy = currentUser?.Name || currentUser?.name || currentUser?.username || 'Management';
  let res;
  try {
    res = await fetch(WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action:     'updateLeave',
        rowIndex:   leave._rowIndex,
        userId:     leave.User_ID,
        name:       leave.Name,
        startDate:  formatMMDate(leave.Start_Date),
        status,
        remark:     remarkText,
        approvedBy: '',
        userRole:   'management',
      }),
    });
  } catch (e) {
    return { ok: false, message: 'Network Error', network: true };
  }
  if (res.status === 401) { handleSessionExpiry(); return { expired: true }; }
  let r;
  try {
    r = await res.json();
  } catch (e) {
    return { ok: false, message: 'Network Error', network: true };
  }
  if (r && (r.code === 'SESSION_REQUIRED' || r.code === 'FORBIDDEN')) { handleSessionExpiry(); return { expired: true }; }
  if (r.success) { invalidateForWrite('updateLeave'); return { ok: true, record: r.updatedRecord || null, skippedFields: r.skippedFields || [] }; } // field edit // merge sequence
  return { ok: false, message: r.message || 'Update failed' };
};

// Quiet core: ONE updateLeaveRecord POST (field edit). No alert, no
// confirm, no modal close, no fetchLeaves. Status is NEVER sent.
const performLeaveRecordEdit = async (payload) => {
  let res;
  try {
    res = await fetch(WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'updateLeaveRecord',
        userRole: 'management',
        ...payload,
      }),
    });
  } catch (e) {
    return { ok: false, message: 'Network Error', network: true };
  }
  if (res.status === 401) { handleSessionExpiry(); return { expired: true }; }
  let r;
  try {
    r = await res.json();
  } catch (e) {
    return { ok: false, message: 'Network Error', network: true };
  }
  if (r && (r.code === 'SESSION_REQUIRED' || r.code === 'FORBIDDEN')) { handleSessionExpiry(); return { expired: true }; }
  if (r.success) { invalidateForWrite('updateLeave'); return { ok: true, record: r.updatedRecord || null, skippedFields: r.skippedFields || [] }; }
  return { ok: false, message: r.message || 'Update failed' };
};

  const handleAction = async (leave, status) => {
    const statusLabel = status === 'Approved' ? 'Approve' : status === 'Rejected' ? 'Decline (Reject)' : 'ခွင့်မဲ့ ပျက်ကွက် (AWOL) မှတ်တမ်းတင်';
    
    let warningMsg = '';
    if (status === 'Approved') {
      const existingApproved = allLeaves.find(l => 
        l.User_ID === leave.User_ID &&
        l.Status === 'Approved' &&
        formatMMDate(l.Start_Date) === formatMMDate(leave.Start_Date) &&
        formatMMDate(l.End_Date || l.Start_Date) === formatMMDate(leave.End_Date || leave.Start_Date) &&
        l._rowIndex !== leave._rowIndex
      );
      if (existingApproved) {
        warningMsg = `⚠️ ဤအသုံးပြုသူအတွက် ဤရက်များတွင် ခွင့် Approved ဖြစ်ပြီးသားရှိသည်။\n\nဆက်လက်လုပ်ဆောင်မည်လား။`;
        if (!confirm(warningMsg)) return;
      }
      
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const recentApproved = allLeaves.filter(l => 
        l.User_ID === leave.User_ID &&
        l.Status === 'Approved' &&
        new Date(l.Start_Date) >= thirtyDaysAgo
      ).length;
      if (recentApproved >= 3) {
        const extraWarning = `\n\n❗ သတိပြုရန် - ဤအသုံးပြုသူသည် လွန်ခဲ့သော ၃၀ ရက်အတွင်း ${recentApproved} ကြိမ် ခွင့် Approved ရှိပြီးဖြစ်သည်။ ဆက်လက်လုပ်ဆောင်မည်လား။`;
        if (!confirm(warningMsg + extraWarning)) return;
      }
    }
    
    setProc(true);
    try {
      const r = await performLeaveAction(leave, status, remark.trim() || '-');
      if (r.expired) return;
      if (r.ok) {
        setRemark('');
        setSelectedLeave(null); setEditMode(false); setMergeMode(false);
        fetchLeaves();
        alert(`Leave ${statusLabel} ပြုလုပ်ပြီးပါပြီ။`);
      } else if (r.network) {
        alert('Network Error — GAS connection စစ်ဆေးပါ');
      } else {
        alert('မအောင်မြင်ပါ: ' + r.message);
      }
    } catch (e) {
      alert('Network Error — GAS connection စစ်ဆေးပါ');
    } finally {
      setProc(false);
    }
  };
  const toggleSelect = (rowIndex) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelected((prev) => {
      const visibleKeys = visiblePending.map((l) => l._rowIndex);
      const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => prev.has(k));
      const next = new Set(prev);
      if (allSelected) visibleKeys.forEach((k) => next.delete(k));
      else visibleKeys.forEach((k) => next.add(k));
      return next;
    });
  };

  const clearSelection = () => setSelected(new Set());

  // Verbatim mirrors of the single-flow trigger tests (ApprovalPage
  // :49-55 and :63-67, D-10) — used ONLY to compute the bulk
  // confirm's e/k counts. Unguarded User_ID equality is replicated
  // deliberately (DIVER-6); do not "fix" it here.
  const hasExactDateApproved = (leave) => !!allLeaves.find((l) =>
    l.User_ID === leave.User_ID &&
    l.Status === 'Approved' &&
    formatMMDate(l.Start_Date) === formatMMDate(leave.Start_Date) &&
    formatMMDate(l.End_Date || l.Start_Date) === formatMMDate(leave.End_Date || leave.Start_Date) &&
    l._rowIndex !== leave._rowIndex
  );

  const recentApprovedCount = (leave, thirtyDaysAgo) => allLeaves.filter((l) =>
    l.User_ID === leave.User_ID &&
    l.Status === 'Approved' &&
    new Date(l.Start_Date) >= thirtyDaysAgo
  ).length;

  const bulkDatesOf = (leave) => {
    const s = formatDateDisplay(leave.Start_Date);
    return leave.End_Date && formatMMDate(leave.End_Date) !== formatMMDate(leave.Start_Date)
      ? `${s} → ${formatDateDisplay(leave.End_Date)}`
      : s;
  };

  const buildBulkConfirmText = (targets) => {
    const n = targets.length;
    const d = targets.filter((l) => getDuplicates(l).length > 0).length;
    const e = targets.filter((l) => hasExactDateApproved(l)).length;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const k = targets.filter((l) => recentApprovedCount(l, thirtyDaysAgo) >= 3).length;
    const lines = [`ခွင့် ${n} ခု အတည်ပြုမည်။`];
    lines.push(d > 0 ? `ထပ်နေသော ခွင့် ${d} ခု ပါဝင်သည်။` : 'ထပ်နေသော ခွင့် မပါဝင်ပါ။');
    if (e > 0) lines.push(`ရက်အတိအကျ တူညီပြီး Approved ဖြစ်ပြီးသား ${e} ခု ပါဝင်သည်။`);
    if (k > 0) lines.push(`ရက် ၃၀ အတွင်း Approved ၃ ကြိမ်နှင့်အထက် ရှိသူ၏ ခွင့် ${k} ခု ပါဝင်သည်။`);
    lines.push('ဆက်လက်လုပ်ဆောင်မည်လား။');
    return lines.join('\n');
  };

  const buildBulkSummaryText = (okCount, failures) => {
    if (failures.length === 0) return `ခွင့် ${okCount} ခု အတည်ပြုပြီးပါပြီ။`;
    const lines = [`အတည်ပြုပြီးပါပြီ: ${okCount} ခု။`, `မအောင်မြင်ပါ: ${failures.length} ခု။`];
    failures.forEach((f) => lines.push(`${f.name} (${f.dates}): ${f.message}`));
    return lines.join('\n');
  };

  // [D-1-BINDING] Quiet per-item core: performLeaveAction in this
  // file (F-A2-CORE, extracted from handleAction). It performs ONE
  // updateLeave POST and returns { ok } / { ok:false, message } /
  // { expired:true } (expiry handling already run). It never alerts,
  // never confirms, never closes the modal, never calls fetchLeaves.
  // The throw-sentinel branch below is defensive only (the core
  // returns { expired:true }); both forms stop the run.
  const approveOne = (leave) => performLeaveAction(leave, 'Approved', '-');

  const isSessionExpiredError = (err) => !!err && (err.message === 'session expired' || err.code === 'SESSION_REQUIRED' || err.code === 'FORBIDDEN');

  const handleBulkApprove = async () => {
    if (bulkProc || proc) return;
    const targets = visiblePending.filter((l) => activeSelected.has(l._rowIndex));
    if (targets.length === 0) return;
    if (!confirm(buildBulkConfirmText(targets))) return;
    setBulkProc(true);
    setBulkTotal(targets.length);
    setBulkProgress(0);
    let okCount = 0;
    const failures = [];
    let stoppedOnExpiry = false;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      try {
        const r = await approveOne(target);
        if (r && r.expired) { stoppedOnExpiry = true; break; }
        if (r && r.ok) okCount++;
        else failures.push({ name: target.Name, dates: bulkDatesOf(target), message: (r && r.message) || 'Unknown error' });
      } catch (err) {
        if (isSessionExpiredError(err)) { stoppedOnExpiry = true; break; }
        failures.push({ name: target.Name, dates: bulkDatesOf(target), message: (err && err.message) || 'Network Error' });
      }
      setBulkProgress(i + 1);
    }
    if (stoppedOnExpiry) {
      setBulkProc(false);
      setBulkProgress(0);
      setBulkTotal(0);
      return;
    }
    try {
      await fetchLeaves();
    } finally {
      setSelected(new Set());
      if (selectedLeave && targets.some((t) => t._rowIndex === selectedLeave._rowIndex)) { setSelectedLeave(null); setEditMode(false); setMergeMode(false); }
      setBulkProc(false);
      setBulkProgress(0);
      setBulkTotal(0);
      alert(buildBulkSummaryText(okCount, failures));
    }
  };

  const editorNameForTrace = () => {
    const u = readStoredUser();
    return u?.Name || u?.name || u?.username || 'Management';
  };

  const composeRemarkWith = (existingRemark, note) => {
    const base = existingRemark && existingRemark !== '-' && existingRemark !== '' ? existingRemark : '';
    return base ? `${base} | ${note}` : note;
  };

  const mergeGroupOf = (focal, dups) => [focal, ...(dups || [])];

  const unionRangeOf = (rows) => {
    let s = null;
    let e = null;
    for (const r of rows) {
      const a = formatMMDate(r.Start_Date);
      const b = formatMMDate(r.End_Date || r.Start_Date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return null;
      if (s === null || a < s) s = a;
      if (e === null || b > e) e = b;
    }
    return s && e ? { start: s, end: e } : null;
  };

  const distinctValues = (rows, key) => {
    const out = [];
    for (const r of rows) {
      const v = r[key];
      if (!out.includes(v)) out.push(v);
    }
    return out;
  };

  const openMerge = () => {
    if (!selectedLeave) return;
    const group = mergeGroupOf(selectedLeave, selectedDups);
    const checked = new Set(group.map((r) => r._rowIndex));
    setMergeChecked(checked);
    setMergeSurvivor(selectedLeave._rowIndex);
    setMergeType(selectedLeave.Leave_Type);
    setMergeReason(selectedLeave.Reason);
    setMergeStatus(selectedLeave.Status);
    setMergeMode(true);
  };

  const changeMergeSurvivor = (rowIndex) => {
    const row = allLeaves.find((l) => l._rowIndex === rowIndex);
    if (!row) return;
    setMergeSurvivor(rowIndex);
    setMergeType(row.Leave_Type);
    setMergeReason(row.Reason);
    setMergeStatus(row.Status);
  };

  // Shared merge engine (single-group merge + merge-all). The EXACT
  // sequence runMerge performed before 1.00.08: absorbed rows become
  // 'Merged' via performLeaveActionFull with a Remark trace naming the
  // survivor row; then the survivor is updated (kept status + trace)
  // and its record edited (union range, kept type/reason, survivor
  // mode verbatim). No new GAS action. `kept` is { type, reason,
  // status } for single-group merge (which lets the admin pick them);
  // null for merge-all (the survivor's own current values are kept).
  // Returns { refused } for pre-check failures (no POST made), or
  // { failures, okCount, absorbedCount, survivorLabel, stoppedOnExpiry? }.
  // A per-group failure inside merge-all stops only that group; the
  // caller decides whether later groups still run.
  const executeMergeGroup = async (currentByIndex, checkedRows, survivorIndex, kept) => {
    if (checkedRows.length < 2) return { refused: 'too-few' };
    if (!survivorIndex || !checkedRows.some((r) => r._rowIndex === survivorIndex)) return { refused: 'no-survivor' };
    if (checkedRows.some((r) => !currentByIndex.has(r._rowIndex))) return { refused: 'changed' };
    if (checkedRows.some((r) => currentByIndex.get(r._rowIndex).Status === 'Merged')) return { refused: 'merged' };
    const union = unionRangeOf(checkedRows);
    if (!union) return { refused: 'bad-dates' };
    const survivorCurrent = currentByIndex.get(survivorIndex);
    const keptType = kept ? kept.type : survivorCurrent.Leave_Type;
    const keptReason = kept ? kept.reason : survivorCurrent.Reason;
    const keptStatus = kept ? kept.status : survivorCurrent.Status;
    const absorbed = checkedRows.filter((r) => r._rowIndex !== survivorIndex).sort((a, b) => a._rowIndex - b._rowIndex);
    const editor = editorNameForTrace();
    const today = getTodayMM();
    const unionLabel = union.start === union.end ? formatDateDisplay(union.start) : `${formatDateDisplay(union.start)} → ${formatDateDisplay(union.end)}`;
    const survivorLabel = `${survivorCurrent.Name} (${unionLabel})`;
    const failures = [];
    let okCount = 0;
    for (const row of absorbed) {
      const cur = currentByIndex.get(row._rowIndex);
      const note = `Merged into row ${survivorIndex} (${unionLabel}) by ${editor} ${today}`;
      const r = await performLeaveActionFull(cur, 'Merged', composeRemarkWith(cur.Remark, note));
      if (r.expired) return { stoppedOnExpiry: true, failures, okCount, absorbedCount: absorbed.length, survivorLabel };
      if (r.ok) okCount++;
      else { failures.push({ name: cur.Name, dates: unionLabel, message: r.message || 'Unknown error' }); break; }
    }
    if (failures.length === 0) {
      const mergedNote = `Merged ${absorbed.map((r) => r._rowIndex).join(', ')} into this record by ${editor} ${today}`;
      const r1 = await performLeaveActionFull(survivorCurrent, keptStatus, composeRemarkWith(survivorCurrent.Remark, mergedNote));
      if (r1.expired) return { stoppedOnExpiry: true, failures, okCount, absorbedCount: absorbed.length, survivorLabel };
      if (r1.ok) {
        okCount++;
        const survivorRow = r1.record || survivorCurrent;
        const r2 = await performLeaveRecordEdit({
          rowIndex: survivorIndex,
          userId: survivorRow.User_ID,
          name: survivorRow.Name,
          startDate: formatMMDate(survivorRow.Start_Date),
          Start_Date: union.start,
          End_Date: union.end,
          Leave_Type: keptType,
          Reason: keptReason,
          Leave_Mode: survivorRow.Leave_Mode,
          Duration_Type: survivorRow.Duration_Type,
          Half_Day_Part: survivorRow.Half_Day_Part,
          Period_Range: survivorRow.Period_Range,
          Leave_Detail: survivorRow.Leave_Detail,
        });
        if (r2.expired) return { stoppedOnExpiry: true, failures, okCount, absorbedCount: absorbed.length, survivorLabel };
        if (r2.ok) okCount++;
        else failures.push({ name: survivorRow.Name, dates: unionLabel, message: r2.message || 'Unknown error' });
      } else {
        failures.push({ name: survivorCurrent.Name, dates: unionLabel, message: r1.message || 'Unknown error' });
      }
    }
    return { failures, okCount, absorbedCount: absorbed.length, survivorLabel };
  };
  const runMerge = async () => {
    if (mergeProc || proc || bulkProc) return;
    const group = mergeGroupOf(selectedLeave, selectedDups);
    const checkedRows = group.filter((r) => mergeChecked.has(r._rowIndex));
    const currentByIndex = new Map(allLeaves.map((l) => [l._rowIndex, l]));
    if (checkedRows.length < 2) { alert('အနည်းဆုံး ခွင့်မှတ်တမ်း ၂ ခု ရွေးပါ။'); return; }
    if (!mergeSurvivor || !mergeChecked.has(mergeSurvivor)) { alert('ထားမည့် မှတ်တမ်း ၁ ခု ရွေးပါ။'); return; }
    if (checkedRows.some((r) => !currentByIndex.has(r._rowIndex))) { alert('မှတ်တမ်းအချို့ ပြောင်းလဲသွားပါပြီ — ပြန်ဖွင့်ပြီး ပြန်စစ်ပါ။'); return; }
    if (checkedRows.some((r) => currentByIndex.get(r._rowIndex).Status === 'Merged')) { alert('ပေါင်းစည်းပြီးသား မှတ်တမ်း ပါဝင်သည် — ပေါင်းစည်း၍ မရပါ။'); return; }
    const union = unionRangeOf(checkedRows);
    if (!union) { alert('ရက်စွဲ မမှန်ပါ။'); return; }
    setMergeProc(true);
    const res = await executeMergeGroup(currentByIndex, checkedRows, mergeSurvivor, { type: mergeType, reason: mergeReason, status: mergeStatus });
    setMergeProc(false);
    if (res.stoppedOnExpiry) return;
    if (res.refused) { alert('မှတ်တမ်းအချို့ ပြောင်းလဲသွားပါပြီ — ပြန်ဖွင့်ပြီး ပြန်စစ်ပါ။'); return; }
    const failures = res.failures;
    const okCount = res.okCount;
    const absorbedCount = res.absorbedCount;
    const survivorLabel = res.survivorLabel;
    try { await fetchLeaves(); } catch { /* best effort */ }
    setMergeMode(false);
    setSelectedLeave(null);
    setMergeChecked(new Set());
    setMergeSurvivor(null);
    if (failures.length === 0) {
      alert(`ပေါင်းစည်းပြီးပါပြီ — ${absorbedCount} ခု ပေါင်းစည်း၍ ${survivorLabel} မှတ်တမ်း ကျန်သည်။`);
    } else {
      const lines = [`ပေါင်းစည်းမှု မပြီးပြတ်ပါ — အောင်မြင်သည်: ${okCount} ခု။ မအောင်မြင်ပါ: ${failures.length} ခု။`];
      failures.forEach((f) => lines.push(`${f.name} (${f.dates}): ${f.message}`));
      alert(lines.join('\n'));
    }
  };

  const openMergeAll = () => {
    setMergeAllExcluded(new Set());
    setMergeAllSurvivors({});
    setMergeAllSummary(null);
    setMergeAllProgress(0);
    setMergeAllOpen(true);
  };

  const closeMergeAll = () => {
    setMergeAllOpen(false);
    setMergeAllExcluded(new Set());
    setMergeAllSurvivors({});
    setMergeAllSummary(null);
    setMergeAllProgress(0);
  };

  // Survivor for one merge-all group: the admin's pick, or the focal
  // (earliest _rowIndex) by default. A pick that is no longer a
  // member of the group falls back to the focal.
  const mergeAllSurvivorOf = (group) => {
    const key = group.focal._rowIndex;
    const chosen = mergeAllSurvivors[key];
    if (chosen !== undefined && group.members.some((m) => m._rowIndex === chosen)) return chosen;
    return group.focal._rowIndex;
  };

  const mergeAllGroupLabel = (group) => {
    const union = unionRangeOf(group.members);
    const range = union ? (union.start === union.end ? formatDateDisplay(union.start) : `${formatDateDisplay(union.start)} → ${formatDateDisplay(union.end)}`) : formatDateDisplay(group.focal.Start_Date);
    return `${group.focal.Name} (${range})`;
  };

  const mergeAllRefusalMessage = (refused) => {
    if (refused === 'merged') return 'ပေါင်းစည်းပြီးသား မှတ်တမ်း ပါဝင်သည်';
    if (refused === 'changed') return 'မှတ်တမ်းအချို့ ပြောင်းလဲသွားပါပြီ';
    if (refused === 'bad-dates') return 'ရက်စွဲ မမှန်ပါ';
    if (refused === 'no-survivor') return 'ထားမည့် မှတ်တမ်း မရွေးရသေးပါ';
    return 'မှတ်တမ်း ၂ ခု မပြည့်ပါ';
  };

  // Merge-all run: every INCLUDED group, SEQUENTIALLY, through the
  // shared executeMergeGroup engine. Deliberate action only (the
  // preview confirm button); never automatic, never on load. A
  // per-group failure is collected and the run CONTINUES with the
  // remaining groups; ONE summary at the end names every failed
  // group + reason. A 401/SESSION_REQUIRED expiry stops the whole
  // run immediately (the login redirect is already running inside
  // the quiet cores); no summary is shown then. ONE data refresh
  // at the end; detection re-runs and the duplicates view updates.
  // Groups are disjoint by construction (dupGroups covers each row
  // once), so no group can invalidate another mid-run.
  const runMergeAll = async () => {
    if (mergeAllProc || proc || bulkProc || mergeProc || editProc) return;
    const included = visibleDupGroups.filter((g) => !mergeAllExcluded.has(g.focal._rowIndex));
    if (included.length === 0) return;
    const currentByIndex = new Map(allLeaves.map((l) => [l._rowIndex, l]));
    setMergeAllProc(true);
    setMergeAllProgress(0);
    const failures = [];
    let okGroups = 0;
    let stoppedOnExpiry = false;
    for (const group of included) {
      const survivorIndex = mergeAllSurvivorOf(group);
      const res = await executeMergeGroup(currentByIndex, group.members, survivorIndex, null);
      if (res.stoppedOnExpiry) { stoppedOnExpiry = true; break; }
      if (res.refused) {
        failures.push({ label: mergeAllGroupLabel(group), message: mergeAllRefusalMessage(res.refused) });
      } else if (res.failures.length > 0) {
        res.failures.forEach((f) => failures.push({ label: mergeAllGroupLabel(group), message: f.message }));
      } else {
        okGroups++;
      }
      setMergeAllProgress((p) => p + 1);
    }
    setMergeAllProc(false);
    if (stoppedOnExpiry) return;
    try { await fetchLeaves(); } catch { /* best effort */ }
    setMergeAllSummary({ okGroups, failed: failures, total: included.length, excluded: mergeAllExcluded.size });
  };
  const openEdit = () => {
    if (!selectedLeave || selectedLeave.Status === 'Merged') return;
    const modeCode = leaveModeOf(selectedLeave);
    const modeWord = modeCode === 'HALF' ? 'Half Day' : modeCode === 'PERIOD' ? 'Period-wise' : 'Full Day';
    const firstDetail = (...vals) => {
      for (const v of vals) { if (v && v !== '-') return v; }
      return '';
    };
    setEditForm({
      Start_Date: formatMMDate(selectedLeave.Start_Date),
      End_Date: formatMMDate(selectedLeave.End_Date || selectedLeave.Start_Date),
      Leave_Type: selectedLeave.Leave_Type || '',
      Reason: selectedLeave.Reason === '-' ? '' : (selectedLeave.Reason || ''),
      Leave_Mode: modeWord,
      Half_Detail: firstDetail(selectedLeave.Half_Day_Part, selectedLeave.Leave_Detail),
      Period_Detail: firstDetail(selectedLeave.Period_Range, selectedLeave.Leave_Detail),
    });
    setEditMode(true);
  };

  const editDerivedSet = (f) => {
    const halfText = (f.Half_Detail || '').trim();
    const periodText = (f.Period_Detail || '').trim();
    if (f.Leave_Mode === 'Half Day') return { Duration_Type: 'HALF', Half_Day_Part: halfText || '-', Period_Range: '-', Leave_Detail: halfText || '-' };
    if (f.Leave_Mode === 'Period-wise') return { Duration_Type: 'PERIOD', Half_Day_Part: '-', Period_Range: periodText || '-', Leave_Detail: periodText || '-' };
    return { Duration_Type: 'FULL', Half_Day_Part: '-', Period_Range: '-', Leave_Detail: '-' };
  };

  const saveEdit = async () => {
    if (editProc || !selectedLeave || !editForm) return;
    const f = editForm;
    if (!f.Start_Date) { alert('Start Date ထည့်ပါ'); return; }
    if (f.Leave_Mode === 'Full Day' && !f.End_Date) { alert('End Date ထည့်ပါ'); return; }
    if (!f.Reason.trim()) { alert('Reason ဖြည့်ပါ'); return; }
    if (!f.Leave_Type) { alert('Leave Type ရွေးပါ'); return; }
    const endForSave = f.Leave_Mode === 'Full Day' ? f.End_Date : f.Start_Date;
    if (calcLeaveDays(f.Start_Date, endForSave, 'Full Day') === null) { alert('End Date မှားနေသည်'); return; }
    const derived = editDerivedSet(f);
    const newFields = {
      Start_Date: formatMMDate(f.Start_Date),
      End_Date: formatMMDate(endForSave),
      Leave_Type: f.Leave_Type,
      Reason: f.Reason.trim(),
      Leave_Mode: f.Leave_Mode,
      ...derived,
    };
    const oldFields = {
      Start_Date: formatMMDate(selectedLeave.Start_Date),
      End_Date: formatMMDate(selectedLeave.End_Date || selectedLeave.Start_Date),
      Leave_Type: selectedLeave.Leave_Type,
      Reason: selectedLeave.Reason,
      Leave_Mode: selectedLeave.Leave_Mode,
      Duration_Type: selectedLeave.Duration_Type,
      Half_Day_Part: selectedLeave.Half_Day_Part,
      Period_Range: selectedLeave.Period_Range,
      Leave_Detail: selectedLeave.Leave_Detail,
    };
    const changedKeys = Object.keys(newFields).filter((k) => String(newFields[k] ?? '') !== String(oldFields[k] ?? ''));
    if (changedKeys.length === 0) { alert('ပြောင်းလဲမှု မရှိပါ။'); return; }
    const labels = { Start_Date: 'စတင်ရက်', End_Date: 'ပြီးဆုံးရက်', Leave_Type: 'အမျိုးအစား', Reason: 'အကြောင်းပြချက်', Leave_Mode: 'ပုံစံ', Duration_Type: 'ပုံစံကုဒ်', Half_Day_Part: 'အချိန်အပိုင်း', Period_Range: 'အချိန်အပိုင်းအခြား', Leave_Detail: 'အသေးစိတ်' };
    const changedLines = changedKeys.map((k) => `${labels[k] || k}: ${oldFields[k] ?? '-'} → ${newFields[k] ?? '-'}`);
    if (!confirm(`ခွင့်မှတ်တမ်း ပြင်ဆင်မည်:\n${changedLines.join('\n')}\nဆက်လက်လုပ်ဆောင်မည်လား။`)) return;
    setEditProc(true);
    try {
      const r = await performLeaveRecordEdit({
        rowIndex: selectedLeave._rowIndex,
        userId: selectedLeave.User_ID,
        name: selectedLeave.Name,
        startDate: formatMMDate(selectedLeave.Start_Date),
        ...newFields,
      });
      if (r.expired) return;
      if (r.ok) {
        setEditMode(false);
        setEditForm(null);
        try { await fetchLeaves(); } catch { /* best effort */ }
        setSelectedLeave(null);
        if (r.skippedFields && r.skippedFields.length > 0) alert(`ပြင်ဆင်ပြီးပါပြီ ✓\nသိမ်းမရသော အကွက်: ${r.skippedFields.join(', ')} — ကော်လံ မရှိပါ။`);
        else alert('ပြင်ဆင်ပြီးပါပြီ ✓');
      } else if (r.network) {
        alert('Network Error — GAS connection စစ်ဆေးပါ');
      } else {
        alert('မအောင်မြင်ပါ: ' + r.message);
      }
    } catch (e) {
      alert('Network Error — GAS connection စစ်ဆေးပါ');
    } finally {
      setEditProc(false);
    }
  };

  const openDetail = (leave) => {
    setSelectedLeave(leave);
    setHistTab('detail');
  };

  // One-shot History -> Review handoff (H-B1). Runs once, after the
  // leave list has loaded: read the key, clear it IMMEDIATELY (so
  // going back never re-opens it), then open the existing detail
  // modal for the matching row. Missing row / stale key: normal list.
  const handoffDoneRef = useRef(false);
  // openDetail is re-created every render; depending on it would make
  // this effect re-fire. The ref keeps openDetail itself untouched.
  const openDetailRef = useRef(openDetail);
  useEffect(() => { openDetailRef.current = openDetail; });
  useEffect(() => {
    if (handoffDoneRef.current) return;
    if (loading) return;
    handoffDoneRef.current = true;
    let raw = null;
    try { raw = sessionStorage.getItem('ssmt_open_leave_row'); } catch { raw = null; }
    try { sessionStorage.removeItem('ssmt_open_leave_row'); } catch { /* best effort */ }
    if (raw == null || raw === '') return;
    const rowIndex = Number(raw);
    if (!Number.isFinite(rowIndex)) return;
    const row = allLeaves.find((l) => l._rowIndex === rowIndex);
    if (row) openDetailRef.current(row);
  }, [loading, allLeaves]);

  if (loading) {
    return (
      <div style={{ minHeight:200, display:'flex', alignItems:'center', justifyContent:'center' }}>
        <span style={{ fontSize:24, color:'#d97706' }}>⌛</span>
        <span style={{ marginLeft:8, color:'#94a3b8', fontSize:13 }}>
          Loading...
        </span>
      </div>
    );
  }

  const history = selectedLeave ? getPersonHistory(selectedLeave) : [];
  const selectedDups = selectedLeave ? getDuplicates(selectedLeave) : [];

  return (
    <div className="ss-has-detail" style={{ paddingBottom:24 }}>

      {selectedLeave && (
        <div className="ss-detail-overlay" style={{
          position:'fixed', inset:0, zIndex:9999,
          background:'rgba(0,0,0,0.55)', backdropFilter:'blur(4px)',
          display:'flex', alignItems:'center', justifyContent:'center', padding:16,
        }} onClick={() => { setSelectedLeave(null); setEditMode(false); setMergeMode(false); }}>
          <div style={{
            background:'#fff', borderRadius:24,
            width:'100%', maxWidth:520,
            maxHeight:'92vh', display:'flex', flexDirection:'column',
            boxShadow:'0 8px 40px rgba(0,0,0,0.25)',
          }} onClick={e => e.stopPropagation()}>

            <div style={{
              padding:'16px 20px 0',
              borderBottom:'1px solid #f1f5f9',
              flexShrink:0,
            }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
                <div>
                  <p style={{ fontSize:11, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.15em', fontWeight:900, margin:'0 0 2px' }}>
                    Leave Request
                  </p>
                  <p style={{ fontSize:17, fontWeight:900, color:'#1a1a2e', margin:0 }}>
                    {selectedLeave.Name}
                  </p>
                  <p style={{ fontSize:12, color:'#64748b', margin:'2px 0 0' }}>
                    {selectedLeave.User_Type} · {selectedLeave.Leave_Type} · {displayLeaveDays(selectedLeave)} day(s)
                  </p>
                  {selectedDups.length > 0 && (
                    <p style={{ margin:'6px 0 0' }}>
                      <span style={{ fontSize:10, fontWeight:900, background:'#fef3c7', color:'#d97706', padding:'3px 8px', borderRadius:20, whiteSpace:'nowrap' }}>⚠️ DUPLICATE</span>
                    </p>
                  )}
                </div>
                <button onClick={() => { setSelectedLeave(null); setEditMode(false); setMergeMode(false); }} style={{
                  background:'#f1f5f9', border:'none', borderRadius:10,
                  width:44, height:44, cursor:'pointer', fontSize:14, color:'#64748b',
                }}>✕</button>
              </div>

              <div style={{ display:'flex', gap:4, paddingBottom:0 }}>
                {[
                  { id:'detail',  label:'📋 အချက်အလက်' },
                  { id:'history', label:`📅 Leave History (${history.length})` },
                ].map(t => (
                  <button key={t.id} onClick={() => { if (t.id === 'history') { setEditMode(false); setEditForm(null); setMergeMode(false); setMergeChecked(new Set()); setMergeSurvivor(null); } setHistTab(t.id); }} style={{
                    border:'none', cursor:'pointer',
                    padding:'8px 14px', borderRadius:'10px 10px 0 0',
                    fontSize:11, fontWeight:900,
                    background: histTab===t.id ? '#fff' : 'transparent',
                    color:      histTab===t.id ? '#1a1a2e' : '#94a3b8',
                    borderBottom: histTab===t.id ? '2px solid #4338ca' : '2px solid transparent',
                  }}>{t.label}</button>
                ))}
              </div>
            </div>

            <div style={{ overflowY:'auto', flex:1, padding:'16px 20px' }}>

              {histTab === 'detail' && (
                <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                {mergeMode ? (() => {
                  const mergeRows = mergeGroupOf(selectedLeave, selectedDups);
                  const checkedRows = mergeRows.filter((r) => mergeChecked.has(r._rowIndex));
                  const union = unionRangeOf(checkedRows);
                  const survivorRow = mergeRows.find((r) => r._rowIndex === mergeSurvivor) || selectedLeave;
                  const typeOptions = distinctValues(checkedRows, 'Leave_Type');
                  const reasonOptions = distinctValues(checkedRows, 'Reason');
                  const statusOptions = distinctValues(checkedRows, 'Status');
                  const idMismatch = (() => {
                    const ids = [...new Set(checkedRows.map((r) => (r.User_ID || '').toString().trim()).filter(Boolean))];
                    return ids.length > 1;
                  })();
                  const previewRecord = { ...survivorRow, Start_Date: union ? union.start : survivorRow.Start_Date, End_Date: union ? union.end : (survivorRow.End_Date || survivorRow.Start_Date), Leave_Type: mergeType, Reason: mergeReason, Status: mergeStatus };
                  const unionLabel = union ? (union.start === union.end ? formatDateDisplay(union.start) : `${formatDateDisplay(union.start)} → ${formatDateDisplay(union.end)}`) : 'ရက်စွဲ မမှန်ပါ';
                  return (
                    <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                      <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:12, padding:'12px 14px' }}>
                        <p style={{ fontSize:12, fontWeight:900, color:'#b45309', margin:'0 0 4px' }}>ထပ်နေသော ခွင့်များ ပေါင်းစည်းခြင်း</p>
                        <p style={{ fontSize:12, color:'#64748b', margin:0 }}>{selectedLeave.Name} · {selectedLeave.User_ID || '-'}</p>
                      </div>
                      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                        {mergeRows.map((row) => {
                          const isChecked = mergeChecked.has(row._rowIndex);
                          const isSurvivor = mergeSurvivor === row._rowIndex;
                          const st = STATUS_STYLE[row.Status] || STATUS_STYLE.Pending;
                          return (
                            <div key={row._rowIndex} style={{ display:'flex', gap:10, alignItems:'flex-start', background:'#f8fafc', borderRadius:12, padding:'10px 12px', borderLeft:`4px solid ${isSurvivor ? '#b45309' : '#e2e8f0'}` }}>
                              <div style={{ display:'flex', flexDirection:'column', gap:8, paddingTop:2 }}>
                                <label style={{ display:'flex', alignItems:'center', minHeight:44, cursor:'pointer' }}>
                                  <input type="checkbox" checked={isChecked} onChange={() => setMergeChecked((prev) => { const next = new Set(prev); if (next.has(row._rowIndex)) next.delete(row._rowIndex); else next.add(row._rowIndex); return next; })} style={{ width:22, height:22, accentColor:'#b45309', cursor:'pointer', margin:0 }} aria-label="ပေါင်းစည်းရန် ရွေးရန်" />
                                </label>
                                <label style={{ display:'flex', alignItems:'center', minHeight:44, cursor: isChecked ? 'pointer' : 'default', opacity: isChecked ? 1 : 0.4 }}>
                                  <input type="radio" name="merge-survivor" checked={isSurvivor} disabled={!isChecked} onChange={() => changeMergeSurvivor(row._rowIndex)} style={{ width:22, height:22, accentColor:'#b45309', cursor:'pointer', margin:0 }} aria-label="ထားမည့် မှတ်တမ်း" />
                                </label>
                              </div>
                              <div style={{ minWidth:0, flex:1 }}>
                                <p style={{ fontSize:12, fontWeight:900, color:'#1a1a2e', margin:0 }}>{row.Name} · {row.Leave_Type || 'Leave'}{isSurvivor ? ' · ထားမည့် မှတ်တမ်း' : ''}</p>
                                <p style={{ fontSize:11, color:'#64748b', margin:'2px 0 0' }}>📅 {formatDateDisplay(row.Start_Date)}{row.End_Date && formatMMDate(row.End_Date) !== formatMMDate(row.Start_Date) ? ` → ${formatDateDisplay(row.End_Date)}` : ''} · ID: {row.User_ID || '-'}</p>
                                <p style={{ fontSize:11, fontStyle:'italic', color:'#475569', margin:'2px 0 0', overflowWrap:'break-word', wordBreak:'break-word' }}>&quot;{row.Reason || '—'}&quot;</p>
                                <div style={{ display:'flex', gap:6, marginTop:6, flexWrap:'wrap', alignItems:'center' }}>
                                  <span style={{ fontSize:10, fontWeight:900, background:st.bg, color:st.color, padding:'2px 8px', borderRadius:20, whiteSpace:'nowrap' }}>{st.label}</span>
                                  <DurationBadge leave={row} />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {idMismatch && (
                        <p style={{ fontSize:12, fontWeight:700, color:'#dc2626', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:10, padding:'10px 12px', margin:0 }}>ID မတူပါ — လူတစ်ဦးတည်းဖြစ်ကြောင်း သေချာမှ ဆက်လုပ်ပါ။</p>
                      )}
                      <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:12, padding:'12px 14px' }}>
                        <p style={{ fontSize:11, fontWeight:900, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 10px' }}>ပေါင်းစည်းပြီးနောက် ရလဒ်</p>
                        <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>ရက်အပိုင်းအခြား: </span><span style={{ fontWeight:700 }}>{unionLabel}</span></p>
                        <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>ရက်ရေ: </span><span style={{ fontWeight:700 }}>{union ? `${displayLeaveDays(previewRecord)} ရက်` : '—'}</span></p>
                        <div style={{ marginBottom:8 }}>
                          <p style={{ fontSize:11, color:'#94a3b8', margin:'0 0 4px' }}>အမျိုးအစား{typeOptions.length <= 1 ? ' (အားလုံး တူညီသည်)' : ''}</p>
                          {typeOptions.length <= 1 ? (
                            <p style={{ fontSize:12, fontWeight:700, margin:0 }}>{typeOptions[0] || '-'}</p>
                          ) : typeOptions.map((v) => (
                            <label key={v} style={{ display:'flex', alignItems:'center', gap:8, minHeight:44, cursor:'pointer', fontSize:12 }}>
                              <input type="radio" name="merge-type" checked={mergeType === v} onChange={() => setMergeType(v)} style={{ width:20, height:20, accentColor:'#b45309' }} /> {v}
                            </label>
                          ))}
                        </div>
                        <div style={{ marginBottom:8 }}>
                          <p style={{ fontSize:11, color:'#94a3b8', margin:'0 0 4px' }}>အကြောင်းပြချက်{reasonOptions.length <= 1 ? ' (အားလုံး တူညီသည်)' : ''}</p>
                          {reasonOptions.length <= 1 ? (
                            <p style={{ fontSize:12, fontStyle:'italic', margin:0, overflowWrap:'break-word', wordBreak:'break-word' }}>&quot;{reasonOptions[0] || '—'}&quot;</p>
                          ) : reasonOptions.map((v) => (
                            <label key={v} style={{ display:'flex', alignItems:'flex-start', gap:8, minHeight:44, cursor:'pointer', fontSize:12, paddingTop:12 }}>
                              <input type="radio" name="merge-reason" checked={mergeReason === v} onChange={() => setMergeReason(v)} style={{ width:20, height:20, accentColor:'#b45309', flexShrink:0 }} /> <span style={{ overflowWrap:'break-word', wordBreak:'break-word' }}>&quot;{v}&quot;</span>
                            </label>
                          ))}
                        </div>
                        <div style={{ marginBottom:8 }}>
                          <p style={{ fontSize:11, color:'#94a3b8', margin:'0 0 4px' }}>အခြေအနေ{statusOptions.length <= 1 ? ' (အားလုံး တူညီသည်)' : ''}</p>
                          {statusOptions.length <= 1 ? (
                            <p style={{ fontSize:12, fontWeight:700, margin:0 }}>{statusOptions[0] || '-'}</p>
                          ) : statusOptions.map((v) => (
                            <label key={v} style={{ display:'flex', alignItems:'center', gap:8, minHeight:44, cursor:'pointer', fontSize:12 }}>
                              <input type="radio" name="merge-status" checked={mergeStatus === v} onChange={() => setMergeStatus(v)} style={{ width:20, height:20, accentColor:'#b45309' }} /> {v}
                            </label>
                          ))}
                        </div>
                        <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>ပုံစံ: </span><span style={{ fontWeight:700 }}>{survivorRow.Leave_Mode || survivorRow.Duration_Type || '-'}</span> <span style={{ color:'#64748b' }}>— ထားမည့် မှတ်တမ်း၏ ပုံစံအတိုင်း ထားသည်</span></p>
                        <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>သတင်းပို့သူ: </span><span style={{ fontWeight:700 }}>{survivorRow.Reporter_Name || '-'}{survivorRow.Relationship && survivorRow.Relationship !== '-' ? ` (${survivorRow.Relationship})` : ''}</span></p>
                        <p style={{ fontSize:12, margin:0 }}><span style={{ color:'#94a3b8', fontSize:11 }}>ပေါင်းစည်းမည့် မှတ်တမ်းများ: </span><span style={{ fontWeight:700 }}>{checkedRows.length} ခု ပေါင်းစည်းမည် · {Math.max(0, checkedRows.length - 1)} ခု ဖယ်ရှားမည်</span></p>
                      </div>
                      <div style={{ display:'flex', gap:8 }}>
                        <button onClick={runMerge} disabled={busy || checkedRows.length < 2 || !union} style={{ flex:1, padding:'14px 8px', background:'#b45309', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', opacity: (busy || checkedRows.length < 2 || !union) ? 0.55 : 1 }}>⧉ ပေါင်းစည်းမည်</button>
                        <button onClick={() => { setMergeMode(false); setMergeChecked(new Set()); setMergeSurvivor(null); }} disabled={busy} style={{ flex:1, padding:'14px 8px', background:'#f1f5f9', color:'#334155', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', opacity: busy ? 0.55 : 1 }}>မလုပ်တော့ပါ</button>
                      </div>
                    </div>
                  );
                })() : (
                  <>

                  <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:12, padding:'10px 12px' }}>
                    <p style={{ fontSize:11, fontWeight:900, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 8px' }}>
                      📅 တင်ထားသူ၏ ခွင့် History ({history.length})
                    </p>
                    {history.length > 0 && (
                      <p style={{ fontSize:12, color:'#64748b', margin:'0 0 8px' }}>
                        Approved: {history.filter(h=>h.Status==='Approved').length} ·
                        Rejected: {history.filter(h=>h.Status==='Rejected').length} ·
                        AWOL: {history.filter(h=>h.Status==='AWOL').length} ·
                        Pending: {history.filter(h=>h.Status==='Pending').length}
                        &nbsp;— History tab တွင် အသေးစိတ် ကြည့်ပါ
                      </p>
                    )}
                    {history.length === 0 ? (
                      <p style={{ fontSize:12, color:'#94a3b8', margin:0 }}>ယခင် leave record မရှိပါ</p>
                    ) : (
                      <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                        {history.map((h, i) => {
                          const st = STATUS_STYLE[h.Status] || STATUS_STYLE.Pending;
                          return (
                            <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, background:'#f8fafc', borderRadius:10, padding:'8px 10px', borderLeft:`4px solid ${st.color}` }}>
                              <div style={{ minWidth:0 }}>
                                <p style={{ fontSize:11, fontWeight:900, color:'#1a1a2e', margin:0, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{h.Leave_Type || 'Leave'}</p>
                                <p style={{ fontSize:11, color:'#64748b', margin:'2px 0 0' }}>📅 {formatDateDisplay(h.Start_Date)}{h.End_Date && formatMMDate(h.End_Date) !== formatMMDate(h.Start_Date) ? ` → ${formatDateDisplay(h.End_Date)}` : ''}</p>
                                {h.Reason && h.Reason !== '-' && (
                                  <p style={{ fontSize:11, fontStyle:'italic', color:'#64748b', margin:'2px 0 0', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>&quot;{h.Reason}&quot;</p>
                                )}
                              </div>
                              <div style={{ textAlign:'right', flexShrink:0 }}>
                                <span style={{ fontSize:11, fontWeight:900, color:'#1a1a2e' }}>{displayLeaveDays(h)}d</span>
                                <span style={{ fontSize:10, fontWeight:900, background:st.bg, color:st.color, padding:'2px 8px', borderRadius:20, marginLeft:6, whiteSpace:'nowrap' }}>{st.label}</span>
                                {getDuplicates(h).length > 0 && (
                                  <span style={{ fontSize:10, fontWeight:900, background:'#fef3c7', color:'#d97706', padding:'2px 8px', borderRadius:20, marginLeft:4, whiteSpace:'nowrap' }}>⚠️ DUPLICATE</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {selectedDups.length > 0 && (
                    <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:12, padding:'10px 14px' }}>
                      <p style={{ fontSize:11, fontWeight:900, color:'#b45309', margin:'0 0 8px' }}>
                        {`⚠️ ရက်ထပ်နေသော ခွင့်များ (${selectedDups.length} ခု)`}
                      </p>
                      {selectedLeave.Status !== 'Merged' && (
                        <button
                          onClick={openMerge}
                          disabled={busy}
                          style={{ margin:'0 0 10px', padding:'10px 14px', background:'#b45309', color:'#fff', border:'none', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', opacity: busy ? 0.55 : 1, minHeight:44 }}
                        >
                          ⧉ ပေါင်းစည်းရန်
                        </button>
                      )}
                      <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                        {selectedDups.map((o, i) => {
                          const ost = STATUS_STYLE[o.Status] || STATUS_STYLE.Pending;
                          return (
                            <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, background:'#fff', borderRadius:10, padding:'8px 10px' }}>
                              <div style={{ minWidth:0 }}>
                                <p style={{ fontSize:11, fontWeight:900, color:'#1a1a2e', margin:0 }}>{o.Name} · {o.Leave_Type || 'Leave'}</p>
                                <p style={{ fontSize:11, color:'#64748b', margin:'2px 0 0' }}>📅 {formatDateDisplay(o.Start_Date)}{o.End_Date && formatMMDate(o.End_Date) !== formatMMDate(o.Start_Date) ? ` → ${formatDateDisplay(o.End_Date)}` : ''}</p>
                              </div>
                              <span style={{ fontSize:10, fontWeight:900, background:ost.bg, color:ost.color, padding:'2px 8px', borderRadius:20, whiteSpace:'nowrap', flexShrink:0 }}>{ost.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div style={{ background:'#f8fafc', borderRadius:16, padding:'14px 16px' }}>
                    <p style={{ fontSize:11, fontWeight:900, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>
                      တိုင်ကြားသူ
                    </p>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, fontSize:12 }}>
                      <div>
                        <p style={{ fontSize:11, color:'#94a3b8' }}>ID</p>
                        <p style={{ fontWeight:700 }}>{selectedLeave.User_ID || '-'}</p>
                      </div>
                      {selectedLeave.User_Type === 'STUDENT' ? (
                        <div>
                          <p style={{ fontSize:11, color:'#94a3b8' }}>Grade / Section</p>
                          <p style={{ fontWeight:700 }}>{selectedLeave.Grade || '-'} {selectedLeave.Section || ''}</p>
                        </div>
                      ) : (
                        <div>
                          <p style={{ fontSize:11, color:'#94a3b8' }}>ရာထူး</p>
                          <p style={{ fontWeight:700 }}>{selectedLeave.Position || 'Staff'}</p>
                        </div>
                      )}
                      {selectedLeave.Phone && (
                        <div>
                          <p style={{ fontSize:11, color:'#94a3b8' }}>ဖုန်း</p>
                          <p style={{ fontWeight:700 }}>📞 {selectedLeave.Phone}</p>
                        </div>
                      )}
                      {selectedLeave.Reporter_Name && selectedLeave.Reporter_Name !== '-' && (
                        <div>
                          <p style={{ fontSize:11, color:'#94a3b8' }}>သတင်းပို့သူ</p>
                          <p style={{ fontWeight:700 }}>{selectedLeave.Reporter_Name} ({selectedLeave.Relationship || ''})</p>
                        </div>
                      )}
                    </div>
                  </div>

                {editMode && editForm ? (
                  <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:12, padding:'12px 14px' }}>
                    <p style={{ fontSize:11, fontWeight:900, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 10px' }}>ခွင့်မှတ်တမ်း ပြင်ဆင်ခြင်း</p>
                    <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                      <div>
                        <label style={{ fontSize:11, color:'#94a3b8', display:'block', marginBottom:4 }}>စတင်ရက်</label>
                        <input type="date" value={editForm.Start_Date} onChange={(e) => setEditForm({ ...editForm, Start_Date: e.target.value })} disabled={editProc} style={{ width:'100%', padding:'12px', border:'1px solid #e2e8f0', borderRadius:10, fontSize:14, boxSizing:'border-box' }} />
                      </div>
                      {editForm.Leave_Mode === 'Full Day' && (
                        <div>
                          <label style={{ fontSize:11, color:'#94a3b8', display:'block', marginBottom:4 }}>ပြီးဆုံးရက်</label>
                          <input type="date" value={editForm.End_Date} onChange={(e) => setEditForm({ ...editForm, End_Date: e.target.value })} disabled={editProc} style={{ width:'100%', padding:'12px', border:'1px solid #e2e8f0', borderRadius:10, fontSize:14, boxSizing:'border-box' }} />
                        </div>
                      )}
                      <div>
                        <label style={{ fontSize:11, color:'#94a3b8', display:'block', marginBottom:4 }}>အမျိုးအစား</label>
                        <select value={editForm.Leave_Type} onChange={(e) => setEditForm({ ...editForm, Leave_Type: e.target.value })} disabled={editProc} style={{ width:'100%', padding:'12px', border:'1px solid #e2e8f0', borderRadius:10, fontSize:14, boxSizing:'border-box', background:'#fff' }}>
                          <option value="">-- ရွေးပါ --</option>
                          {[...new Set([selectedLeave.Leave_Type, ...EDIT_LEAVE_TYPES].filter(Boolean))].map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize:11, color:'#94a3b8', display:'block', marginBottom:4 }}>အကြောင်းပြချက်</label>
                        <textarea value={editForm.Reason} onChange={(e) => setEditForm({ ...editForm, Reason: e.target.value })} disabled={editProc} rows={3} style={{ width:'100%', padding:'12px', border:'1px solid #e2e8f0', borderRadius:10, fontSize:14, boxSizing:'border-box', resize:'vertical' }} />
                      </div>
                      <div>
                        <label style={{ fontSize:11, color:'#94a3b8', display:'block', marginBottom:4 }}>ပုံစံ</label>
                        <div style={{ display:'flex', gap:8 }}>
                          {['Full Day', 'Half Day', 'Period-wise'].map((m) => (
                            <button key={m} type="button" onClick={() => setEditForm({ ...editForm, Leave_Mode: m })} disabled={editProc} style={{ flex:1, padding:'12px 4px', background: editForm.Leave_Mode === m ? '#1a1a2e' : '#f1f5f9', color: editForm.Leave_Mode === m ? '#fff' : '#64748b', border:'none', borderRadius:10, fontSize:12, fontWeight:700, cursor:'pointer', minHeight:44 }}>{m}</button>
                          ))}
                        </div>
                      </div>
                      {editForm.Leave_Mode === 'Half Day' && (
                        <div>
                          <label style={{ fontSize:11, color:'#94a3b8', display:'block', marginBottom:4 }}>အချိန်အပိုင်း (AM / PM)</label>
                          <input type="text" value={editForm.Half_Detail} onChange={(e) => setEditForm({ ...editForm, Half_Detail: e.target.value })} disabled={editProc} placeholder="AM / PM" style={{ width:'100%', padding:'12px', border:'1px solid #e2e8f0', borderRadius:10, fontSize:14, boxSizing:'border-box' }} />
                        </div>
                      )}
                      {editForm.Leave_Mode === 'Period-wise' && (
                        <div>
                          <label style={{ fontSize:11, color:'#94a3b8', display:'block', marginBottom:4 }}>အချိန်အပိုင်းအခြား</label>
                          <input type="text" value={editForm.Period_Detail} onChange={(e) => setEditForm({ ...editForm, Period_Detail: e.target.value })} disabled={editProc} placeholder="ဥပမာ 3rd–4th period / 08:00 - 09:00" style={{ width:'100%', padding:'12px', border:'1px solid #e2e8f0', borderRadius:10, fontSize:14, boxSizing:'border-box' }} />
                        </div>
                      )}
                      <p style={{ fontSize:12, margin:0 }}><span style={{ color:'#94a3b8', fontSize:11 }}>အခြေအနေ: </span><span style={{ fontSize:10, fontWeight:900, background:(STATUS_STYLE[selectedLeave.Status] || STATUS_STYLE.Pending).bg, color:(STATUS_STYLE[selectedLeave.Status] || STATUS_STYLE.Pending).color, padding:'2px 8px', borderRadius:20 }}>{(STATUS_STYLE[selectedLeave.Status] || STATUS_STYLE.Pending).label}</span> <span style={{ color:'#64748b' }}>— ပြင်ဆင်၍ မရပါ</span></p>
                      <div style={{ display:'flex', gap:8 }}>
                        <button onClick={saveEdit} disabled={editProc || busy} style={{ flex:1, padding:'14px 8px', background:'#1a1a2e', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', opacity: (editProc || busy) ? 0.55 : 1 }}>✓ သိမ်းဆည်းမည်</button>
                        <button onClick={() => { setEditMode(false); setEditForm(null); }} disabled={editProc} style={{ flex:1, padding:'14px 8px', background:'#f1f5f9', color:'#334155', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', opacity: editProc ? 0.55 : 1 }}>မလုပ်တော့ပါ</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ background:'#f8fafc', borderRadius:16, padding:'14px 16px' }}>
                    <p style={{ fontSize:11, fontWeight:900, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>
                      ခွင့်အချက်အလက်
                    </p>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, fontSize:12, marginBottom:10 }}>
                      <div>
                        <p style={{ fontSize:11, color:'#94a3b8' }}>ခွင့်အမျိုးအစား</p>
                        <p style={{ fontWeight:700 }}>{selectedLeave.Leave_Type || '-'}</p>
                      </div>
                      <div>
                        <p style={{ fontSize:11, color:'#94a3b8' }}>ရက်ရေ</p>
                        <p style={{ fontWeight:700 }}>{displayLeaveDays(selectedLeave)} ရက်</p>
                      </div>
                      <div>
                        <p style={{ fontSize:11, color:'#94a3b8' }}>စတင်ရက်</p>
                        <p style={{ fontWeight:700 }}>{formatDateDisplay(selectedLeave.Start_Date)}</p>
                      </div>
                      <div>
                        <p style={{ fontSize:11, color:'#94a3b8' }}>ပြီးဆုံးရက်</p>
                        <p style={{ fontWeight:700 }}>{formatDateDisplay(selectedLeave.End_Date || selectedLeave.Start_Date)}</p>
                      </div>
                    </div>
                    <div>
                      <p style={{ fontSize:11, color:'#94a3b8', marginBottom:4 }}>အကြောင်းပြချက်</p>
                      <p style={{ fontSize:12, fontStyle:'italic', background:'#fff', padding:'10px 12px', borderRadius:10, border:'1px solid #e2e8f0', color:'#334155' }}>
                        &quot;{selectedLeave.Reason || '—'}&quot;
                      </p>
                    </div>
                    {selectedLeave.Remark && selectedLeave.Remark !== '-' && selectedLeave.Remark !== '' && (
                      <div style={{ marginTop:8 }}>
                        <p style={{ fontSize:11, color:'#94a3b8', marginBottom:4 }}>မှတ်ချက်</p>
                        <p style={{ fontSize:12, background:'#fffbeb', padding:'10px 12px', borderRadius:10, border:'1px solid #fde68a' }}>
                          ✏️ {selectedLeave.Remark}
                        </p>
                      </div>
                    )}
                  {selectedLeave.Status !== 'Merged' && !editMode && !mergeMode && (
                    <button
                      onClick={openEdit}
                      disabled={busy}
                      style={{ marginTop:10, padding:'10px 14px', background:'#1a1a2e', color:'#fff', border:'none', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', opacity: busy ? 0.55 : 1, minHeight:44 }}
                    >
                      ✏️ ပြင်ဆင်ရန်
                    </button>
                  )}
                  </div>
                  )}


                  </>
                )}
                </div>
              )}

              {histTab === 'history' && (
                <div>
                  {history.length === 0 ? (
                    <div style={{ textAlign:'center', padding:'30px 0', color:'#94a3b8', fontSize:13 }}>
                      ယခင် leave record မရှိပါ
                    </div>
                  ) : (
                    <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                      {history.map((h, i) => {
                        const st = STATUS_STYLE[h.Status] || STATUS_STYLE.Pending;
                        return (
                          <div key={i} onClick={() => openDetail(h)} style={{
                            background: h.Status==='AWOL' ? '#fff7ed' : '#f8fafc',
                            borderRadius:14,
                            padding:'12px 14px',
                            borderLeft: `4px solid ${st.color}`,
                            cursor:'pointer',
                          }}>
                            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:6 }}>
                              <div>
                                <span style={{ fontSize:11, fontWeight:900, color:'#1a1a2e' }}>
                                  {h.Leave_Type || 'Leave'}
                                </span>
                                <span style={{
                                  fontSize:11, fontWeight:900,
                                  background: st.bg, color: st.color,
                                  padding:'2px 8px', borderRadius:20,
                                  marginLeft:6,
                                }}>{st.label}</span>
                                {getDuplicates(h).length > 0 && (
                                  <span style={{ fontSize:10, fontWeight:900, background:'#fef3c7', color:'#d97706', padding:'2px 8px', borderRadius:20, marginLeft:4, whiteSpace:'nowrap' }}>⚠️ DUPLICATE</span>
                                )}
                              </div>
                              <span style={{ fontSize:12, color:'#94a3b8', fontWeight:600 }}>
                                {displayLeaveDays(h)} day(s)
                              </span>
                            </div>
                            <p style={{ fontSize:12, color:'#64748b', margin:'0 0 4px' }}>
                              📅 {formatDateDisplay(h.Start_Date)}
                              {h.End_Date && formatMMDate(h.End_Date) !== formatMMDate(h.Start_Date)
                                ? ` → ${formatDateDisplay(h.End_Date)}`
                                : ''}
                            </p>
                            {h.Reason && h.Reason !== '-' && (
                              <p style={{ fontSize:11, color:'#475569', fontStyle:'italic', margin:'0 0 4px' }}>
                                &quot;{h.Reason}&quot;
                              </p>
                            )}
                            {h.Remark && h.Remark !== '-' && h.Remark !== '' && (
                              <p style={{ fontSize:12, color:'#b45309', background:'#fffbeb', borderRadius:6, padding:'3px 8px', display:'inline-block', margin:'0 0 4px' }}>
                                ✏️ {h.Remark}
                              </p>
                            )}
                            {h.Approved_By && h.Approved_By !== '-' && h.Status === 'Approved' && (
                              <p style={{ fontSize:11, color:'#94a3b8', margin:'4px 0 0' }}>
                                ✓ Approved by {h.Approved_By}
                              </p>
                            )}
                            {h.Status === 'AWOL' && (
                              <div style={{ marginTop:8, paddingTop:8, borderTop:'1px solid rgba(234,88,12,0.15)' }}>
                                <p style={{ fontSize:11, color:'#ea580c', fontWeight:700, margin:'0 0 6px' }}>
                                  ⚠️ ခွင့်မဲ့ ပျက်ကွက် — ပြန်တိုင်ခွင့် ပေးမည်လား?
                                </p>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const el = document.querySelector('[data-submit-tab]');
                                    if (el) el.click();
                                    else alert('Submit tab သို့ သွားပြီး Back Date mode ဖွင့်ကာ\n' + (selectedLeave?.Name||'') + ' ၏ ' + h.Start_Date + ' မှ ' + (h.End_Date||h.Start_Date) + ' အတွက် ပြန်တိုင်ပေးပါ');
                                  }}
                                  style={{
                                    fontSize:11, fontWeight:900, color:'#ea580c',
                                    background:'rgba(234,88,12,0.08)',
                                    border:'1px solid rgba(234,88,12,0.25)',
                                    borderRadius:20, padding:'4px 12px', cursor:'pointer',
                                  }}>
                                  🕐 Back Date ခွင့်တိုင် →
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {selectedLeave.Status === 'Pending' && !editMode && !mergeMode && (
              <div style={{ padding:'14px 20px', borderTop:'1px solid #f1f5f9', flexShrink:0 }}>
                <div style={{ marginBottom:10 }}>
                  <label style={{ display:'block', fontSize:'11px', fontWeight:900, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:'5px' }}>
                    ✏️ Remark (optional) — Approve/Decline မတိုင်မီ မှတ်ချက်ရေးနိုင်သည်
                  </label>
                  <input
                    value={remark}
                    onChange={e => setRemark(e.target.value)}
                    placeholder="ဥပမာ: ဆရာဝန်ထောက်ခံစာ တင်ရန် — leave approved conditionally"
                    style={{ width:'100%', background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:10, padding:'9px 12px', fontSize:12, outline:'none', boxSizing:'border-box', color:'#334155' }}
                  />
                </div>
                <div style={{ display:'flex', gap:8 }}>
                  <button
                    onClick={() => handleAction(selectedLeave, 'Approved')}
                    disabled={busy}
                    style={{ flex:1, padding:'14px 8px', background:'#22c55e', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.03em', opacity: busy ? 0.55 : 1 }}>
                    ✓ Approve
                  </button>
                  <button
                    onClick={() => handleAction(selectedLeave, 'Rejected')}
                    disabled={busy}
                    style={{ flex:1, padding:'14px 8px', background:'#ef4444', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.03em', opacity: busy ? 0.55 : 1 }}>
                    ✗ Decline
                  </button>
                  <button
                    onClick={() => handleAction(selectedLeave, 'AWOL')}
                    disabled={busy}
                    style={{ flex:1, padding:'14px 8px', background:'#ea580c', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.03em', opacity: busy ? 0.55 : 1 }}>
                    🚫 AWOL
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {mergeAllOpen && (
        <div style={{
          position:'fixed', inset:0, zIndex:9999,
          background:'rgba(0,0,0,0.55)', backdropFilter:'blur(4px)',
          display:'flex', alignItems:'center', justifyContent:'center', padding:16,
        }}>
          <div style={{
            background:'#fff', borderRadius:24,
            width:'100%', maxWidth:520,
            maxHeight:'92vh', display:'flex', flexDirection:'column',
            boxShadow:'0 8px 40px rgba(0,0,0,0.25)',
          }}>
            <div style={{
              padding:'16px 20px 0',
              borderBottom:'1px solid #f1f5f9',
              flexShrink:0,
            }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
                <div>
                  <p style={{ fontSize:11, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.15em', fontWeight:900, margin:'0 0 2px' }}>
                    Merge All Duplicates
                  </p>
                  <p style={{ fontSize:17, fontWeight:900, color:'#1a1a2e', margin:0 }}>
                    ထပ်နေသော ခွင့်အဖွဲ့အားလုံး ပေါင်းစည်းခြင်း
                  </p>
                  <p style={{ fontSize:12, color:'#64748b', margin:'2px 0 0' }}>
                    {`အဖွဲ့ ${visibleDupGroups.length} ခု · ပေါင်းစည်းမည့် အဖွဲ့ ${visibleDupGroups.filter((g) => !mergeAllExcluded.has(g.focal._rowIndex)).length} ခု`}
                  </p>
                </div>
                <button onClick={closeMergeAll} disabled={mergeAllProc} style={{
                  background:'#f1f5f9', border:'none', borderRadius:10,
                  width:44, height:44, cursor:'pointer', fontSize:14, color:'#64748b',
                }}>✕</button>
              </div>
              <p style={{ fontSize:12, color:'#64748b', margin:'0 0 12px' }}>အမျိုးအစား၊ အကြောင်းပြချက်နှင့် အခြေအနေကို တစ်ခုချင်းရွေး၍ မရပါ — ထားမည့် မှတ်တမ်း၏ တန်ဖိုးအတိုင်း ထားသည်။ တစ်ခုချင်း ပြင်လိုလျှင် တစ်ဖွဲ့ချင်း ပေါင်းစည်းခြင်းကို သုံးပါ။</p>
            </div>

            <div style={{ overflowY:'auto', flex:1, padding:'16px 20px' }}>
              {mergeAllSummary ? (
                <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                  <div style={{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:12, padding:'12px 14px' }}>
                    <p style={{ fontSize:12, fontWeight:900, color:'#b45309', margin:'0 0 4px' }}>အားလုံးပေါင်းစည်းမှု ရလဒ်</p>
                    <p style={{ fontSize:12, color:'#64748b', margin:0 }}>{`အောင်မြင်သော အဖွဲ့: ${mergeAllSummary.okGroups} ခု။ မအောင်မြင်သော အဖွဲ့: ${mergeAllSummary.failed.length} ခု။`}</p>
                    {mergeAllSummary.excluded > 0 && (
                      <p style={{ fontSize:12, color:'#64748b', margin:'4px 0 0' }}>{`မပေါင်းစည်းခဲ့သော အဖွဲ့: ${mergeAllSummary.excluded} ခု။`}</p>
                    )}
                  </div>
                  {mergeAllSummary.failed.length > 0 && (
                    <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                      {mergeAllSummary.failed.map((f, i) => (
                        <p key={i} style={{ fontSize:12, color:'#dc2626', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:10, padding:'10px 12px', margin:0 }}>{`${f.label}: ${f.message}`}</p>
                      ))}
                    </div>
                  )}
                  {mergeAllSummary.failed.length === 0 && (
                    <p style={{ fontSize:12, color:'#64748b', margin:0 }}>ရွေးထားသော အဖွဲ့အားလုံး ပေါင်းစည်းပြီးပါပြီ။</p>
                  )}
                  <button onClick={closeMergeAll} style={{ padding:'14px 8px', background:'#1a1a2e', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer' }}>ပိတ်မည်</button>
                </div>
              ) : (
                <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                  {mergeAllProc && (
                    <p style={{ fontSize:12, fontWeight:700, color:'#b45309', margin:0 }}>{`လုပ်ဆောင်နေသည် ${mergeAllProgress}/${visibleDupGroups.filter((g) => !mergeAllExcluded.has(g.focal._rowIndex)).length} အဖွဲ့…`}</p>
                  )}
                  {visibleDupGroups.map((group) => {
                    const excluded = mergeAllExcluded.has(group.focal._rowIndex);
                    const union = unionRangeOf(group.members);
                    const unionLabel = union ? (union.start === union.end ? formatDateDisplay(union.start) : `${formatDateDisplay(union.start)} → ${formatDateDisplay(union.end)}`) : 'ရက်စွဲ မမှန်ပါ';
                    const survivorIndex = mergeAllSurvivorOf(group);
                    const survivorRow = group.members.find((m) => m._rowIndex === survivorIndex) || group.focal;
                    const idMismatch = (() => {
                      const ids = [...new Set(group.members.map((r) => (r.User_ID || '').toString().trim()).filter(Boolean))];
                      return ids.length > 1;
                    })();
                    const previewRecord = { ...survivorRow, Start_Date: union ? union.start : survivorRow.Start_Date, End_Date: union ? union.end : (survivorRow.End_Date || survivorRow.Start_Date) };
                    const survivorStyle = STATUS_STYLE[survivorRow.Status] || STATUS_STYLE.Pending;
                    return (
                      <div key={group.focal._rowIndex} style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:16, padding:'12px 14px', borderLeft:'6px solid #b45309', opacity: excluded ? 0.55 : 1 }}>
                        <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', minHeight:44, marginBottom:8 }}>
                          <input type="checkbox" checked={excluded} disabled={mergeAllProc} onChange={() => setMergeAllExcluded((prev) => { const next = new Set(prev); if (next.has(group.focal._rowIndex)) next.delete(group.focal._rowIndex); else next.add(group.focal._rowIndex); return next; })} style={{ width:22, height:22, accentColor:'#b45309', cursor:'pointer', margin:0 }} aria-label="ဤအဖွဲ့ကို မပေါင်းစည်းပါ" />
                          <span style={{ fontSize:12, fontWeight:900, color:'#1a1a2e' }}>ဤအဖွဲ့ကို မပေါင်းစည်းပါ</span>
                        </label>
                        <p style={{ fontSize:14, fontWeight:900, color:'#1a1a2e', margin:'0 0 2px' }}>{group.focal.Name}</p>
                        <p style={{ fontSize:12, color:'#64748b', margin:'0 0 6px' }}>{group.focal.User_Type} · ID: {group.focal.User_ID || '-'}</p>
                        <p style={{ fontSize:12, color:'#64748b', margin:'0 0 6px' }}>📅 {unionLabel}</p>
                        <p style={{ fontSize:11, color:'#94a3b8', margin:'0 0 8px' }}>{`မှတ်တမ်း ${group.members.length} ခု`}</p>
                        {idMismatch && (
                          <p style={{ fontSize:12, fontWeight:700, color:'#dc2626', background:'#fef2f2', border:'1px solid #fecaca', borderRadius:10, padding:'10px 12px', margin:'0 0 8px' }}>ID မတူပါ — လူတစ်ဦးတည်းဖြစ်ကြောင်း သေချာမှ ဆက်လုပ်ပါ။</p>
                        )}
                        <div style={{ display:'flex', flexDirection:'column', gap:8, marginBottom:10 }}>
                          {group.members.map((row) => {
                            const isSurvivor = survivorIndex === row._rowIndex;
                            const st = STATUS_STYLE[row.Status] || STATUS_STYLE.Pending;
                            return (
                              <div key={row._rowIndex} style={{ display:'flex', gap:10, alignItems:'flex-start', background:'#f8fafc', borderRadius:12, padding:'10px 12px', borderLeft:`4px solid ${isSurvivor ? '#b45309' : '#e2e8f0'}` }}>
                                <label style={{ display:'flex', alignItems:'center', minHeight:44, cursor: excluded ? 'default' : 'pointer', opacity: excluded ? 0.4 : 1 }}>
                                  <input type="radio" name={`merge-all-survivor-${group.focal._rowIndex}`} checked={isSurvivor} disabled={excluded || mergeAllProc} onChange={() => setMergeAllSurvivors((prev) => ({ ...prev, [group.focal._rowIndex]: row._rowIndex }))} style={{ width:22, height:22, accentColor:'#b45309', cursor:'pointer', margin:0 }} aria-label="ထားမည့် မှတ်တမ်း" />
                                </label>
                                <div style={{ minWidth:0, flex:1 }}>
                                  <p style={{ fontSize:12, fontWeight:900, color:'#1a1a2e', margin:0 }}>{row.Name} · {row.Leave_Type || 'Leave'}{isSurvivor ? ' · ထားမည့် မှတ်တမ်း' : ''}</p>
                                  <p style={{ fontSize:11, color:'#64748b', margin:'2px 0 0' }}>📅 {formatDateDisplay(row.Start_Date)}{row.End_Date && formatMMDate(row.End_Date) !== formatMMDate(row.Start_Date) ? ` → ${formatDateDisplay(row.End_Date)}` : ''} · ID: {row.User_ID || '-'}</p>
                                  <p style={{ fontSize:11, fontStyle:'italic', color:'#475569', margin:'2px 0 0', overflowWrap:'break-word', wordBreak:'break-word' }}>&quot;{row.Reason || '—'}&quot;</p>
                                  <div style={{ display:'flex', gap:6, marginTop:6, flexWrap:'wrap', alignItems:'center' }}>
                                    <span style={{ fontSize:10, fontWeight:900, background:st.bg, color:st.color, padding:'2px 8px', borderRadius:20, whiteSpace:'nowrap' }}>{st.label}</span>
                                    <DurationBadge leave={row} />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div style={{ background:'#fff', border:'1px solid #e2e8f0', borderRadius:12, padding:'12px 14px' }}>
                          <p style={{ fontSize:11, fontWeight:900, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 10px' }}>ပေါင်းစည်းပြီးနောက် ရလဒ်</p>
                          <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>ရက်အပိုင်းအခြား: </span><span style={{ fontWeight:700 }}>{unionLabel}</span></p>
                          <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>ရက်ရေ: </span><span style={{ fontWeight:700 }}>{union ? `${displayLeaveDays(previewRecord)} ရက်` : '—'}</span></p>
                          <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>အမျိုးအစား: </span><span style={{ fontWeight:700 }}>{survivorRow.Leave_Type || '-'}</span></p>
                          <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>အကြောင်းပြချက်: </span><span style={{ fontStyle:'italic', overflowWrap:'break-word', wordBreak:'break-word' }}>&quot;{survivorRow.Reason || '—'}&quot;</span></p>
                          <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>အခြေအနေ: </span><span style={{ fontSize:10, fontWeight:900, background:survivorStyle.bg, color:survivorStyle.color, padding:'2px 8px', borderRadius:20 }}>{survivorStyle.label}</span></p>
                          <p style={{ fontSize:12, margin:'0 0 6px' }}><span style={{ color:'#94a3b8', fontSize:11 }}>ပုံစံ: </span><span style={{ fontWeight:700 }}>{survivorRow.Leave_Mode || survivorRow.Duration_Type || '-'}</span> <span style={{ color:'#64748b' }}>— ထားမည့် မှတ်တမ်း၏ ပုံစံအတိုင်း ထားသည်</span></p>
                          <p style={{ fontSize:12, margin:0 }}><span style={{ color:'#94a3b8', fontSize:11 }}>ပေါင်းစည်းမည့် မှတ်တမ်းများ: </span><span style={{ fontWeight:700 }}>{group.members.length} ခု ပေါင်းစည်းမည် · {Math.max(0, group.members.length - 1)} ခု ဖယ်ရှားမည်</span></p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {!mergeAllSummary && (
              <div style={{ padding:'14px 20px', borderTop:'1px solid #f1f5f9', flexShrink:0 }}>
                <div style={{ display:'flex', gap:8 }}>
                  <button onClick={runMergeAll} disabled={mergeAllProc || busy || visibleDupGroups.filter((g) => !mergeAllExcluded.has(g.focal._rowIndex)).length === 0} style={{ flex:1, padding:'14px 8px', background:'#b45309', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', opacity: (mergeAllProc || busy || visibleDupGroups.filter((g) => !mergeAllExcluded.has(g.focal._rowIndex)).length === 0) ? 0.55 : 1 }}>⧉ ပေါင်းစည်းမည်</button>
                  <button onClick={closeMergeAll} disabled={mergeAllProc} style={{ flex:1, padding:'14px 8px', background:'#f1f5f9', color:'#334155', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', opacity: mergeAllProc ? 0.55 : 1 }}>မလုပ်တော့ပါ</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <input
        value={reviewSearchRaw}
        onChange={e => setReviewSearchRaw(e.target.value)}
        placeholder="ဘာအချက်အလက်ရိုက်ရိုက် ရှာပါ — အမည်၊ မိဘ၊ ဖုန်း၊ ကျောင်း၊ ID..."
        style={{ width:'100%', minHeight:44, fontSize:14, padding:'12px 16px', background:'#fff', border:'1px solid #e2e8f0', borderRadius:20, fontWeight:700, color:'#1a1a2e', outline:'none', boxSizing:'border-box', marginBottom:12 }}
      />
      <div style={{ display:'flex', gap:8, marginBottom:12 }}>
        <button onClick={() => setDupView(false)} style={{ flex:1, padding:'12px 8px', background: !dupView ? '#1a1a2e' : '#fff', color: !dupView ? '#fff' : '#64748b', border:'1px solid #e2e8f0', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', minHeight:44 }}>{`စောင့်ဆိုင်းနေသော (${pending.length})`}</button>
        <button onClick={() => setDupView(true)} style={{ flex:1, padding:'12px 8px', background: dupView ? '#1a1a2e' : '#fff', color: dupView ? '#fff' : '#64748b', border:'1px solid #e2e8f0', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', minHeight:44 }}>{`ထပ်နေသော (${dupGroups.length})`}</button>
      </div>
      {dupGroups.length >= 1 && (
        <button onClick={() => { setDupView(true); openMergeAll(); }} disabled={busy} style={{ width:'100%', padding:'14px 8px', background:'#b45309', color:'#fff', border:'none', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', minHeight:44, marginBottom:12, opacity: busy ? 0.55 : 1 }}>{`⧉ အားလုံးပေါင်းစည်းမည် (${dupGroups.length} groups)`}</button>
      )}
      {pending.length > 0 && (
        <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:16, padding:'12px 14px', marginBottom:12 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
            <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', minHeight:44, opacity: busy ? 0.55 : 1 }}>
              <input
                type="checkbox"
                aria-label="အားလုံးရွေးရန်"
                checked={visiblePending.length > 0 && activeSelected.size === visiblePending.length}
                ref={(el) => { if (el) el.indeterminate = activeSelected.size > 0 && activeSelected.size < visiblePending.length; }}
                disabled={busy}
                onChange={toggleSelectAll}
                style={{ width:22, height:22, accentColor:'#16a34a', cursor:'pointer', margin:0 }}
              />
              <span style={{ fontSize:12, fontWeight:900, color:'#1a1a2e' }}>အားလုံးရွေးရန်</span>
            </label>
            <span style={{ fontSize:12, color:'#64748b' }}>
              {bulkProc ? `လုပ်ဆောင်နေသည် ${bulkProgress}/${bulkTotal}…` : proc ? 'လုပ်ဆောင်နေသည်…' : `${activeSelected.size} ခု ရွေးထားသည်`}
            </span>
          </div>
          <div style={{ display:'flex', gap:8, marginTop:8 }}>
            <button
              onClick={handleBulkApprove}
              disabled={busy || activeSelected.size === 0}
              style={{ flex:1, padding:'14px 8px', background:'#22c55e', color:'#fff', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.03em', opacity: (busy || activeSelected.size === 0) ? 0.55 : 1 }}>
              {`✓ အတည်ပြုမည် (${activeSelected.size})`}
            </button>
            <button
              onClick={clearSelection}
              disabled={busy}
              style={{ padding:'14px 14px', background:'#f1f5f9', color:'#334155', border:'none', borderRadius:12, fontSize:12, fontWeight:900, cursor:'pointer', opacity: busy ? 0.55 : 1 }}>
              မရွေးတော့ပါ
            </button>
          </div>
        </div>
      )}

      {dupView ? (
        <div className="ss-card-grid" data-leave-review-grid="dup">
          {dupGroups.length === 0 && (
            <p className="ss-card-grid-wide" style={{ fontSize:14, color:'#64748b', textAlign:'center', padding:'40px 20px', background:'#fff', borderRadius:20, border:'2px dashed #e2e8f0', margin:0 }}>ထပ်နေသော ခွင့် မရှိပါ</p>
          )}
          {reviewSearch.trim() && visibleDupGroups.length === 0 && dupGroups.length > 0 && (
            <p className="ss-card-grid-wide" style={{ fontSize:14, color:'#64748b', textAlign:'center', padding:'40px 20px', background:'#fff', borderRadius:20, border:'2px dashed #e2e8f0', margin:0 }}>မတွေ့ပါ</p>
          )}
          {visibleDupGroups.map((group) => {
            const union = unionRangeOf(group.members);
            const cardPerson = resolveCardPerson(group.focal);
            return (
              <div
                key={group.focal._rowIndex}
                onClick={() => openDetail(group.focal)}
                style={{
                  background:'#fff', borderRadius:20,
                  borderLeft:'6px solid #b45309',
                  boxShadow:'0 2px 12px rgba(0,0,0,0.07)',
                  padding:'14px 16px', cursor:'pointer',
                  transition:'box-shadow 0.15s',
                }}
              >
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                  <div>
                    <p style={{ fontSize:14, fontWeight:900, color:'#1a1a2e', margin:'0 0 2px' }}>{group.focal.Name}</p>
                    <p style={{ fontSize:12, color:'#64748b', margin:0 }}>{group.focal.User_Type} · {group.focal.Leave_Type}</p>
                    {cardPerson && (<p style={{ fontSize:12, color:'#64748b', margin:'4px 0 0' }}>{cardPerson}</p>)}
                  </div>
                  <span style={{ fontSize:10, fontWeight:900, background:'#fef3c7', color:'#d97706', padding:'3px 8px', borderRadius:20, whiteSpace:'nowrap' }}>⚠️ DUPLICATE</span>
                </div>
                <p style={{ fontSize:12, color:'#64748b', marginBottom:6 }}>📅 {union ? formatDateDisplay(union.start) : formatDateDisplay(group.focal.Start_Date)}{union && union.end !== union.start ? ` → ${formatDateDisplay(union.end)}` : ''}</p>
                <p style={{ fontSize:11, color:'#94a3b8', margin:'0 0 8px' }}>{`မှတ်တမ်း ${group.members.length} ခု`}</p>
                <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                  {group.members.map((m) => {
                    const mst = STATUS_STYLE[m.Status] || STATUS_STYLE.Pending;
                    return (
                      <div key={m._rowIndex} style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', background:'#f8fafc', padding:'8px 10px', borderRadius:10 }}>
                        <span style={{ fontSize:12, fontWeight:700, color:'#1a1a2e' }}>{m.Leave_Type || 'Leave'}</span>
                        <span style={{ fontSize:11, color:'#64748b' }}>{formatDateDisplay(m.Start_Date)}{m.End_Date && formatMMDate(m.End_Date) !== formatMMDate(m.Start_Date) ? ` → ${formatDateDisplay(m.End_Date)}` : ''}</span>
                        <span style={{ fontSize:10, fontWeight:900, background:mst.bg, color:mst.color, padding:'2px 8px', borderRadius:20, whiteSpace:'nowrap' }}>{mst.label}</span>
                        <DurationBadge leave={m} />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : pending.length === 0 ? (
        <div style={{
          padding:'60px 20px', textAlign:'center',
          background:'#fff', borderRadius:20,
          border:'2px dashed #e2e8f0',
        }}>
          <p style={{ fontSize:40, marginBottom:8 }}>🥂</p>
          <p style={{ fontSize:18, fontWeight:900, color:'#94a3b8' }}>All Caught Up!</p>
          <p style={{ fontSize:12, color:'#cbd5e1', marginTop:4 }}>Pending leave မရှိပါ</p>
        </div>
      ) : (
        <div className="ss-card-grid" data-leave-review-grid="pending">
          {reviewSearch.trim() && visiblePending.length === 0 && pending.length > 0 && (
            <p className="ss-card-grid-wide" style={{ fontSize:14, color:'#64748b', textAlign:'center', padding:'40px 20px', background:'#fff', borderRadius:20, border:'2px dashed #e2e8f0', margin:0 }}>မတွေ့ပါ</p>
          )}
          {visiblePending.map((l, i) => {
            const isChecked = selected.has(l._rowIndex);
            const cardDups = getDuplicates(l);
            const cardPerson = resolveCardPerson(l);
            return (
            <div
              key={i}
              onClick={() => openDetail(l)}
              style={{
                background: isChecked ? '#f0fdf4' : '#fff', borderRadius:20,
                borderLeft: isChecked ? '6px solid #22c55e' : '6px solid #f59e0b',
                boxShadow:'0 2px 12px rgba(0,0,0,0.07)',
                padding:'14px 16px', cursor:'pointer',
                transition:'box-shadow 0.15s',
              }}
            >
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                <div>
                  <p style={{ fontSize:14, fontWeight:900, color:'#1a1a2e', margin:'0 0 2px' }}>{l.Name}</p>
                  <p style={{ fontSize:12, color:'#64748b', margin:0 }}>
                    {l.User_Type} · {l.Leave_Type}
                  </p>
                  {cardPerson && (<p style={{ fontSize:12, color:'#64748b', margin:'4px 0 0' }}>{cardPerson}</p>)}
                  {cardDups.length > 0 && (
                    <p style={{ fontSize:10, color:'#b45309', margin:'4px 0 0' }}>
                      {`ရက်ထပ်နေသည်: ${cardDups[0].Leave_Type} ${formatDateDisplay(cardDups[0].Start_Date)}${cardDups[0].End_Date && formatMMDate(cardDups[0].End_Date) !== formatMMDate(cardDups[0].Start_Date) ? ` → ${formatDateDisplay(cardDups[0].End_Date)}` : ''} (${cardDups[0].Status})${cardDups.length > 1 ? ` +${cardDups.length - 1} ခု` : ''}`}
                    </p>
                  )}
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                  {cardDups.length > 0 && (
                    <span style={{ fontSize:10, fontWeight:900, background:'#fef3c7', color:'#d97706', padding:'3px 8px', borderRadius:20, whiteSpace:'nowrap' }}>⚠️ DUPLICATE</span>
                  )}
                  <div style={{ textAlign:'right' }}>
                    <p style={{ fontSize:18, fontWeight:900, color:'#1a1a2e', margin:0 }}>{displayLeaveDays(l)}d</p>
                    <p style={{ fontSize:11, color:'#94a3b8', margin:0 }}>days</p>
                  </div>
                  <label onClick={(e) => e.stopPropagation()} style={{ display:'flex', alignItems:'center', justifyContent:'center', width:44, height:44, cursor:'pointer', flexShrink:0, opacity: busy ? 0.55 : 1 }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={busy}
                      aria-label={`${l.Name}, ${formatDateDisplay(l.Start_Date)}${l.End_Date && formatMMDate(l.End_Date) !== formatMMDate(l.Start_Date) ? ` → ${formatDateDisplay(l.End_Date)}` : ''}`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleSelect(l._rowIndex)}
                      style={{ width:22, height:22, accentColor:'#16a34a', cursor:'pointer', margin:0 }}
                    />
                  </label>
                </div>
              </div>

              <p style={{ fontSize:12, color:'#64748b', marginBottom:6 }}>
                📅 {formatDateDisplay(l.Start_Date)}
                {l.End_Date && formatMMDate(l.End_Date) !== formatMMDate(l.Start_Date)
                  ? ` → ${formatDateDisplay(l.End_Date)}`
                  : ''}
              </p>

              {l.Reporter_Name && l.Reporter_Name !== '-' && (
                <p style={{ fontSize:11, color:'#94a3b8', marginBottom:6 }}>
                  သတင်းပို့သူ: {l.Reporter_Name}{l.Relationship && l.Relationship !== '-' ? ` (${l.Relationship})` : ''}
                </p>
              )}

              <p style={{
                fontSize:11, fontStyle:'italic', color:'#475569',
                background:'#f8fafc', padding:'8px 10px', borderRadius:10,
                marginBottom:8,
                overflowWrap:'break-word', wordBreak:'break-word',
              }}>
                &quot;{l.Reason || '—'}&quot;
              </p>

              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
                {historyPreviewText(l) ? (
                  <p style={{ fontSize:11, color:'#94a3b8', margin:0 }}>{historyPreviewText(l)}</p>
                ) : (
                  <span />
                )}
                <span style={{ fontSize:11, fontWeight:700, color:'#4338ca', whiteSpace:'nowrap', flexShrink:0 }}>အသေးစိတ် ›</span>
              </div>

              <div style={{ display:'flex', gap:6, justifyContent:'flex-end', flexWrap:'wrap' }}>
                <button
                  onClick={e => { e.stopPropagation(); handleAction(l, 'Approved'); }}
                  disabled={busy}
                  style={{ padding:'14px 14px', background:'#22c55e', color:'#fff', border:'none', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', textTransform:'uppercase', opacity: busy ? 0.55 : 1 }}>
                  ✓ Approve
                </button>
                <button
                  onClick={e => { e.stopPropagation(); handleAction(l, 'Rejected'); }}
                  disabled={busy}
                  style={{ padding:'14px 14px', background:'#ef4444', color:'#fff', border:'none', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', textTransform:'uppercase', opacity: busy ? 0.55 : 1 }}>
                  ✗ Decline
                </button>
                <button
                  onClick={e => { e.stopPropagation(); handleAction(l, 'AWOL'); }}
                  disabled={busy}
                  style={{ padding:'14px 14px', background:'#ea580c', color:'#fff', border:'none', borderRadius:20, fontSize:12, fontWeight:900, cursor:'pointer', textTransform:'uppercase', opacity: busy ? 0.55 : 1 }}>
                  🚫 AWOL
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}