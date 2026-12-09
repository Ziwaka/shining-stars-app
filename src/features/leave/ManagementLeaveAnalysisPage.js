"use client";
import { useState, useMemo, useRef, useCallback } from 'react';
import { useDebounce } from 'use-debounce';
import useLeaveData from '@/hooks/useLeaveData';
import StatCard from '@/features/leave/components/StatCard';
import GradeBreakdown from '@/features/leave/components/GradeBreakdown';
import CompactAdvancedFilter from '@/features/leave/components/CompactAdvancedFilter';
import UserDetailModal from '@/features/leave/components/UserDetailModal';
import PrintableView from '@/features/leave/components/PrintableView';
import DurationBadge from '@/features/leave/components/DurationBadge';
import { displayLeaveDays } from '@/lib/duration';
import { getTodayMM, formatMMDate, formatDateDisplay } from '@/features/leave/components/DateHelpers';
import { normalizeGradeKey } from '@/lib/gradeKey';

// ═══════════════════════════════════════════════════════════
// ★ SEARCH HELPERS — Myanmar + English + ID
// ═══════════════════════════════════════════════════════════
const norm = (s) => {
  if (s === null || s === undefined) return '';
  try { return String(s).normalize('NFC').trim().toLowerCase(); }
  catch (e) { return String(s).trim().toLowerCase(); }
};

const stripMarks = (s) => {
  if (!s) return '';
  try {
    return String(s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u102B-\u103E\u103A-\u103F]/g, '')
      .trim()
      .toLowerCase();
  } catch (e) { return String(s).trim().toLowerCase(); }
};

// ═══════════════════════════════════════════════════════════
// ★ CLASS GROUPING — Analysis only (presentation + join).
// Group key = canonical grade + section. Pure functions; no fetch,
// no totals, no stored-value rewrites. Every item lands in exactly
// one group; within-group order is the input order.
// ═══════════════════════════════════════════════════════════
const CLASS_GROUP_UNKNOWN_KEY = 'UNKNOWN';
const CLASS_GROUP_STAFF_KEY = 'STAFF';
const CLASS_GROUP_UNKNOWN_LABEL = 'အတန်းမသတ်မှတ်ရသေး';
const CLASS_GROUP_STAFF_LABEL = 'ဝန်ထမ်း';

const classSectionOf = (row) => {
  const section = String(row?.Section || row?.section || '').trim().toUpperCase();
  if (section) return section;
  const cls = String(row?.Class || row?.class || '').trim();
  const m = cls.match(/[A-Za-z]+\s*$/);
  return m ? m[0].trim().toUpperCase() : '';
};

const classGroupForRow = (row) => {
  let num = normalizeGradeKey(row?.Grade || row?.grade || '');
  let section = classSectionOf(row);
  if (!num && (row?.Class || row?.class)) {
    num = normalizeGradeKey(row.Class || row.class);
    if (!section) {
      const m2 = String(row.Class || row.class).match(/([A-Za-z])\s*$/);
      section = m2 ? m2[1].toUpperCase() : '';
    }
  }
  if (num && !section) {
    const sm = num.match(/^(\d{1,2})([A-Z])$/);
    if (sm) { num = sm[1]; section = sm[2]; }
  }
  if (!num) return { key: CLASS_GROUP_UNKNOWN_KEY, label: CLASS_GROUP_UNKNOWN_LABEL };
  const key = section ? `${num}-${section}` : num;
  const label = section ? `Grade ${num} · ${section}` : `Grade ${num}`;
  return { key, label };
};

const classGroupRank = (key) => {
  if (key === CLASS_GROUP_STAFF_KEY) return [2, 0, ''];
  if (key === CLASS_GROUP_UNKNOWN_KEY) return [3, 0, ''];
  if (key === 'KG' || key.startsWith('KG-')) return [0, 0, key];
  const m = key.match(/^(\d{1,2})(?:-(.*))?$/);
  if (m) return [1, Number(m[1]), m[2] || ''];
  return [1, 999, key];
};

const compareClassGroups = (a, b) => {
  const ra = classGroupRank(a);
  const rb = classGroupRank(b);
  if (ra[0] !== rb[0]) return ra[0] - rb[0];
  if (ra[1] !== rb[1]) return ra[1] - rb[1];
  if (ra[2] === rb[2]) return 0;
  if (ra[2] === '') return -1;
  if (rb[2] === '') return 1;
  return String(ra[2]).localeCompare(String(rb[2]));
};

const groupByClass = (items, resolveRow) => {
  const byKey = new Map();
  (items || []).forEach((item) => {
    const isStaff = item?.type === 'STAFF' || item?.User_Type === 'STAFF';
    const g = isStaff
      ? { key: CLASS_GROUP_STAFF_KEY, label: CLASS_GROUP_STAFF_LABEL }
      : classGroupForRow(resolveRow ? resolveRow(item) : null || item);
    if (!byKey.has(g.key)) byKey.set(g.key, { key: g.key, label: g.label, users: [] });
    byKey.get(g.key).users.push(item);
  });
  return [...byKey.values()].sort((a, b) => compareClassGroups(a.key, b.key));
};

// Watchlist Group Component
const EnhancedWatchlistGroup = ({ title, users, icon, color, onViewDetails, getMyanmarName, resolveClassRow }) => {
  const groups = groupByClass(users, resolveClassRow);
  return (
  <div className="bg-white border border-slate-200 p-6 rounded-3xl flex flex-col max-h-[600px] shadow-xl">
    <div className="flex justify-between items-center mb-5 border-b border-slate-100 pb-4 shrink-0">
      <p className={`text-sm font-black uppercase tracking-widest leading-tight ${color}`}>
        {icon} {title} <span className="ml-2 text-xs bg-slate-100 px-2 py-1 rounded-lg">{users.length}</span>
      </p>
    </div>
    
    <div className="space-y-4 overflow-y-auto pr-2 flex-1 scrollbar-thin">
      {users.length === 0 ? (
        <p className="text-xs text-slate-400 italic text-center py-10">No records found</p>
      ) : groups.map((group) => (
        <div key={group.key} className="space-y-4">
          <div className="flex items-center gap-3 pt-1">
            <p className="text-sm font-black uppercase tracking-widest text-slate-900">{group.label}</p>
            <span className="text-xs bg-slate-100 px-2 py-1 rounded-lg font-black">{group.users.length}</span>
          </div>
          {group.users.map((u, i) => {
        const mmName = getMyanmarName ? getMyanmarName(u.id, u.name) : '';
        return (
        <div key={i} className="bg-slate-50 rounded-xl p-4 border border-slate-100 hover:bg-white hover:shadow-md transition-all cursor-pointer" onClick={() => onViewDetails(u)}>
          <div className="flex justify-between items-start mb-3">
            <div>
              <p className="font-black text-slate-900 text-base">{mmName || u.name}</p>
              {mmName && <p className="text-[10px] font-bold text-slate-500 -mt-0.5">{u.name}</p>}
              <div className="flex gap-2 mt-2 flex-wrap">
                <span className="text-[11px] px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-600 font-black">{u.id}</span>
                <span className={`text-[11px] px-2 py-1 rounded-md font-black uppercase ${u.type === 'STUDENT' ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-700'}`}>
                  {u.type}
                </span>
                {u.grade && (
                  <span className="text-[11px] px-2 py-1 rounded-md bg-sky-100 text-sky-700 font-black">G-{u.grade}</span>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-xl font-black text-amber-600">{u.totalDays}d</p>
              <p className="text-[10px] text-slate-400 uppercase">total</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-3">
            <div className="bg-white p-2 rounded-lg text-center">
              <p className="text-sm font-black text-rose-600">{u.consecutiveMax || 0}</p>
              <p className="text-[10px] text-slate-400 uppercase">Max Consec</p>
            </div>
            <div className="bg-white p-2 rounded-lg text-center">
              <p className="text-sm font-black text-amber-600">{u.weekCount || 0}</p>
              <p className="text-[10px] text-slate-400 uppercase">This Week</p>
            </div>
            <div className="bg-white p-2 rounded-lg text-center">
              <p className="text-sm font-black text-emerald-600">{u.monthCount || 0}</p>
              <p className="text-[10px] text-slate-400 uppercase">This Month</p>
            </div>
          </div>

          {u.reasons && u.reasons.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-200">
              <p className="text-[10px] text-slate-400 font-black uppercase mb-2">Recent:</p>
              <div className="space-y-2">
                {u.reasons.slice(0, 2).map((r, ri) => (
                  <div key={ri} className="bg-white p-2 rounded-lg text-[10px]">
                    <span className="text-slate-500 block mb-1">📅 {formatDateDisplay(r.start)}</span>
                    <span className="text-slate-700 italic">&quot;{(r.text||'').substring(0, 50)}{(r.text||'').length>50?'...':''}&quot;</span>
                    {r.remark && r.remark !== '-' && r.remark !== '' && (
                      <span className="text-amber-600 block text-[11px] font-bold mt-0.5">✏️ {r.remark.substring(0,40)}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        );
          })}
        </div>
      ))}
    </div>
  </div>
  );
};

export default function AnalysisPage() {
  const { 
    allLeaves, 
    allStudents, 
    allStaff, 
    statsList, 
    pending, 
    loading,
    getTodayAbsentUsers,
    getTodayAbsentCount,
    highRiskUsers,
    topAbsentees,
    getDuplicates
  } = useLeaveData();
  
  const [selectedUser, setSelectedUser] = useState(null);
  const [printView, setPrintView] = useState(null);
  const [watchFilter, setWatchFilter] = useState("CONSECUTIVE_3");
  
  // ── Debounced search for individual ─────────────────────────────────
  const [historySearchRaw, setHistorySearchRaw] = useState("");
  const [historySearchQuery] = useDebounce(historySearchRaw, 300);
  
  const [advancedFilters, setAdvancedFilters] = useState({
    userType: 'ALL',
    minDays: '',
    maxDays: '',
    minConsecutive: '',
    timePeriod: 'ALL',
    leaveType: 'ALL',
    sortBy: 'grade',
    sortOrder: 'asc'
  });

  // Calendar state
  const [calDate, setCalDate] = useState(new Date());
  const [selectedCalDate, setSelectedCalDate] = useState(null);

  const printRef = useRef();

  // ── Helper: Myanmar name ကို ID/Name နဲ့ ရှာ ──────────────────────
  const getMyanmarName = useCallback((userId, userName) => {
    if (!userId && !userName) return '';
    // Student ထဲ ရှာ
    const student = allStudents?.find(s => 
      s.Student_ID === userId || 
      s['Enrollment No.'] === userId || 
      String(s['Enrollment No.'] || '') === String(userId || '') ||
      s['Name (ALL CAPITAL)'] === userName || 
      s.Name === userName ||
      s['အမည်'] === userName
    );
    if (student) return student['အမည်'] || '';
    // Staff ထဲ ရှာ
    const staff = allStaff?.find(s =>
      s.Staff_ID === userId ||
      s.Name === userName ||
      s['Name (ALL CAPITAL)'] === userName
    );
    if (staff) return staff['အမည်'] || staff.Name_MM || '';
    return '';
  }, [allStudents, allStaff]);

  // Helper: get student grade from allStudents by ID or name
  const getStudentGrade = useCallback((userId, userName) => {
    if (!userId && !userName) return null;
    const student = allStudents?.find(s => 
      s.Student_ID === userId || 
      s['Enrollment No.'] === userId || 
      s['Name (ALL CAPITAL)'] === userName || 
      s.Name === userName ||
      s['အမည်'] === userName
    );
    return student?.Grade || null;
  }, [allStudents]);

  // Directory row for class grouping: same ID/name predicates as
  // getMyanmarName above (ID first, then name). Returns null when no
  // directory row matches; the caller then falls back to the item's
  // own Grade/Section/Class fields.
  const findClassDirectoryRow = useCallback((userId, userName) => {
    if (!userId && !userName) return null;
    const student = allStudents?.find(s =>
      s.Student_ID === userId ||
      s['Enrollment No.'] === userId ||
      String(s['Enrollment No.'] || '') === String(userId || '') ||
      s['Name (ALL CAPITAL)'] === userName ||
      s.Name === userName ||
      s['အမည်'] === userName
    );
    if (student) return student;
    const staff = allStaff?.find(s =>
      s.Staff_ID === userId ||
      s.Name === userName ||
      s['Name (ALL CAPITAL)'] === userName
    );
    return staff || null;
  }, [allStudents, allStaff]);

  const resolveClassRow = useCallback((item) => findClassDirectoryRow(item?.id || item?.User_ID, item?.name || item?.Name), [findClassDirectoryRow]);

  // Grade-wise breakdowns (using student lookup for accurate grade)
  const getTodayAbsentByGrade = useMemo(() => {
    return groupByClass(getTodayAbsentUsers.filter(u => u.type === 'STUDENT'), resolveClassRow);
  }, [getTodayAbsentUsers, resolveClassRow]);
  const todayAbsentByClass = useMemo(() => groupByClass(getTodayAbsentUsers, resolveClassRow), [getTodayAbsentUsers, resolveClassRow]);

  const pendingByGrade = useMemo(() => {
    const mapped = pending.filter(l => l.User_Type === 'STUDENT').map(l => ({
      ...l,
      id: l.User_ID,
      name: l.Name,
      totalDays: displayLeaveDays(l),
      reason: l.Reason,
      remark: l.Remark,
      studentGrade: getStudentGrade(l.User_ID, l.Name),
      studentSection: null
    }));
    return groupByClass(mapped, resolveClassRow);
  }, [pending, getStudentGrade, resolveClassRow]);

  const highRiskByGrade = useMemo(() => {
    return groupByClass(highRiskUsers.filter(u => u.type === 'STUDENT'), resolveClassRow);
  }, [highRiskUsers, resolveClassRow]);

  const topAbsenteesByGrade = useMemo(() => {
    return groupByClass(topAbsentees.filter(u => u.type === 'STUDENT'), resolveClassRow);
  }, [topAbsentees, resolveClassRow]);

  // Filtered stats
  const filteredStats = useMemo(() => {
    return statsList.filter(u => {
      if (advancedFilters.userType !== 'ALL' && u.type !== advancedFilters.userType) return false;
      if (advancedFilters.minDays && u.totalDays < Number(advancedFilters.minDays)) return false;
      if (advancedFilters.maxDays && u.totalDays > Number(advancedFilters.maxDays)) return false;
      if (advancedFilters.minConsecutive && u.consecutiveMax < Number(advancedFilters.minConsecutive)) return false;
      if (advancedFilters.timePeriod !== 'ALL') {
        if (advancedFilters.timePeriod === 'WEEK' && u.weekCount === 0) return false;
        if (advancedFilters.timePeriod === 'MONTH' && u.monthCount === 0) return false;
        if (advancedFilters.timePeriod === 'QUARTER' && u.quarterCount === 0) return false;
        if (advancedFilters.timePeriod === 'YEAR' && u.yearCount === 0) return false;
      }
      if (advancedFilters.leaveType !== 'ALL') {
        if (!u.leaveTypes[advancedFilters.leaveType]) return false;
      }
      return true;
    }).sort((a, b) => {
      let aVal, bVal;
      switch (advancedFilters.sortBy) {
        case 'totalDays':
          aVal = a.totalDays;
          bVal = b.totalDays;
          return advancedFilters.sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
        case 'consecutiveDays':
          aVal = a.consecutiveMax;
          bVal = b.consecutiveMax;
          return advancedFilters.sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
        case 'grade':
          if (a.type !== b.type) return a.type === 'STUDENT' ? -1 : 1;
          if (a.type === 'STUDENT') {
            const gradeA = parseInt(a.grade) || 0;
            const gradeB = parseInt(b.grade) || 0;
            if (gradeA !== gradeB) return gradeA - gradeB;
            return (a.enrollmentNo || a.id).localeCompare(b.enrollmentNo || b.id);
          }
          return (a.id || '').localeCompare(b.id || '');
        case 'recent':
          aVal = a.reasons[0]?.start || '';
          bVal = b.reasons[0]?.start || '';
          return advancedFilters.sortOrder === 'asc'
            ? new Date(aVal) - new Date(bVal)
            : new Date(bVal) - new Date(aVal);
        default:
          aVal = a.totalDays;
          bVal = b.totalDays;
          return advancedFilters.sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
      }
    });
  }, [statsList, advancedFilters]);

  // watchGroups with useMemo
  const watchGroups = useMemo(() => ({
    'CONSECUTIVE_2': { title: '၂ ရက်ဆက်တိုက် ပျက်သူများ', users: filteredStats.filter(u => u.consecutiveMax >= 2), icon: '⚠️', color: 'text-amber-600' },
    'CONSECUTIVE_3': { title: '၃ ရက်ဆက်တိုက် ပျက်သူများ', users: filteredStats.filter(u => u.consecutiveMax >= 3), icon: '🔥', color: 'text-orange-600' },
    'CONSECUTIVE_4': { title: '၄ ရက်ဆက်တိုက် ပျက်သူများ', users: filteredStats.filter(u => u.consecutiveMax >= 4), icon: '⚡', color: 'text-red-600' },
    'CONSECUTIVE_5': { title: '၅ ရက်ဆက်တိုက် ပျက်သူများ', users: filteredStats.filter(u => u.consecutiveMax >= 5), icon: '🚨', color: 'text-rose-600' },
    'WEEK_2PLUS': { title: '၁ ပတ်အတွင်း ၂ ရက်နှင့်အထက်', users: filteredStats.filter(u => u.weekCount >= 2), icon: '📊', color: 'text-emerald-600' },
    'MONTH_3PLUS': { title: '၁ လအတွင်း ၃ ရက်နှင့်အထက်', users: filteredStats.filter(u => u.monthCount >= 3), icon: '📈', color: 'text-blue-600' },
    'QUARTER_5PLUS': { title: '၃ လအတွင်း ၅ ရက်နှင့်အထက်', users: filteredStats.filter(u => u.quarterCount >= 5), icon: '🎯', color: 'text-purple-600' }
  }), [filteredStats]);

  const watchTabs = [
    { id: 'CONSECUTIVE_2', label: '၂ ရက်ဆက်' },
    { id: 'CONSECUTIVE_3', label: '၃ ရက်ဆက်' },
    { id: 'CONSECUTIVE_4', label: '၄ ရက်ဆက်' },
    { id: 'CONSECUTIVE_5', label: '၅ ရက်ဆက်' },
    { id: 'WEEK_2PLUS', label: '၁ ပတ် ≥၂' },
    { id: 'MONTH_3PLUS', label: '၁ လ ≥၃' },
    { id: 'QUARTER_5PLUS', label: '၃ လ ≥၅' }
  ];

  // Resolve a grade-card / watchlist entry to the full stats user for
  // the detail modal. Grade groups hold rows (today/pending) as well
  // as stats users (high-risk/top); the modal needs the stats shape.
  // Fallback: a person with no Approved/AWOL history gets a modal
  // user built from allLeaves (their Pending/Rejected history), with
  // an honest 0 approved-days total.
  const resolveUserForModal = (u) => {
    if (!u) return u;
    const key = u.id || u.User_ID;
    const nm = u.name || u.Name;
    const full = statsList.find(s => (key && s.id === key) || (nm && s.name === nm));
    if (full) return full;
    const rows = allLeaves.filter(l => l.Status !== 'Merged' && ((key && l.User_ID === key) || (nm && l.Name === nm)));
    if (!rows.length) return u;
    const reasons = rows.map(l => ({
      start: l.Start_Date, end: l.End_Date, text: l.Reason,
      type: l.Leave_Type, status: l.Status || 'Pending',
      remark: l.Remark || '', notes: l.Notes || '',
      attachment: l.Attachment_Link
    }));
    reasons.sort((a, b) => (b.start > a.start ? 1 : -1));
    return {
      ...u,
      id: key, name: nm,
      type: u.type || u.User_Type || 'STUDENT',
      grade: u.grade || getStudentGrade(key, nm) || '',
      totalDays: 0, consecutiveMax: 0,
      weekCount: 0, monthCount: 0, quarterCount: 0,
      leaveTypes: {}, reasons, allReasons: reasons
    };
  };

  // ── Calendar cells – useMemo (critical) ───────────────────────────
  const calCells = useMemo(() => {
    const cYear = calDate.getFullYear();
    const cMonth = calDate.getMonth();
    const daysInMonth = new Date(cYear, cMonth + 1, 0).getDate();
    const firstDay = new Date(cYear, cMonth, 1).getDay();
    const cells = [];
    for(let i=0; i<firstDay; i++) cells.push(null);
    for(let i=1; i<=daysInMonth; i++) {
      const dStr = `${cYear}-${String(cMonth+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
      const count = allLeaves.filter(l => l.Status === 'Approved' && formatMMDate(l.Start_Date) <= dStr && formatMMDate(l.End_Date || l.Start_Date) >= dStr).length;
      cells.push({ day: i, dateStr: dStr, total: count });
    }
    return cells;
  }, [calDate, allLeaves]);

  // ── Debounced individual search — Myanmar + English + ID ──────────
  const searchedUsers = useMemo(() => {
    const q = historySearchQuery.trim();
    if (q.length < 1) return [];

    const qNorm = norm(q);
    const qStripped = stripMarks(q);

    return statsList.filter(u => {
      // 1. English / direct name
      const nameNorm = norm(u.name || '');
      if (nameNorm.includes(qNorm)) return true;
      if (stripMarks(u.name || '').includes(qStripped)) return true;

      // 2. ID
      const idStr = String(u.id || '');
      if (norm(idStr).includes(qNorm)) return true;
      if (stripMarks(idStr).includes(qStripped)) return true;

      // 3. ★ Myanmar name — allStudents/allStaff ကနေ ရှာ
      const myanName = getMyanmarName(u.id, u.name);
      if (myanName) {
        if (norm(myanName).includes(qNorm)) return true;
        if (stripMarks(myanName).includes(qStripped)) return true;
      }

      return false;
    });
  }, [statsList, historySearchQuery, getMyanmarName]);

  const handlePrint = (title, data) => {
    setPrintView({ title, data });
    setTimeout(() => {
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(`
          <html>
            <head>
              <title>${title}</title>
              <style>
                @media print {
                  body { margin: 0; padding: 20px; }
                  table { page-break-inside: avoid; }
                  tr { page-break-inside: avoid; page-break-after: auto; }
                }
              </style>
            </head>
            <body>
              ${document.getElementById('print-content').innerHTML}
            </body>
          </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
      }
      setPrintView(null);
    }, 100);
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <div className="text-4xl text-amber-500 animate-pulse">⌛ Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-700 pb-10">
      {printView && (
        <div id="print-content" className="hidden">
          <PrintableView
            ref={printRef}
            data={printView.data}
            title={printView.title}
            date={getTodayMM()}
          />
        </div>
      )}

      {selectedUser && (
        <UserDetailModal user={selectedUser} onClose={() => setSelectedUser(null)} />
      )}

      {selectedCalDate && (
        <div className="fixed inset-0 z-[99] bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setSelectedCalDate(null)}>
          <div className="bg-white w-full max-w-[550px] rounded-[2.5rem] p-8 shadow-3xl flex flex-col max-h-[85vh] border-t-8 border-sky-500" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-5">
              <div>
                <h3 className="text-2xl font-black text-slate-900 leading-none mb-2">Absent Details</h3>
                <p className="text-[11px] uppercase tracking-[0.2em] text-sky-500 font-bold">{formatDateDisplay(selectedCalDate)}</p>
              </div>
              <button onClick={() => setSelectedCalDate(null)} className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 font-black text-xl flex items-center justify-center hover:bg-rose-100 hover:text-rose-500 transition-all">✕</button>
            </div>
            <div className="overflow-y-auto space-y-4 pr-3 scrollbar-thin">
              {allLeaves.filter(l => l.Status === 'Approved' && formatMMDate(l.Start_Date) <= selectedCalDate && (formatMMDate(l.End_Date) || formatMMDate(l.Start_Date)) >= selectedCalDate).length === 0 ? (
                <div className="py-20 text-center text-slate-300 italic font-black uppercase tracking-widest">No absentees for this day.</div>
              ) : groupByClass(allLeaves.filter(l => l.Status === 'Approved' && formatMMDate(l.Start_Date) <= selectedCalDate && (formatMMDate(l.End_Date) || formatMMDate(l.Start_Date)) >= selectedCalDate), resolveClassRow).map((group) => (
                <div key={group.key} className="space-y-4">
                  <div className="flex items-center gap-3">
                    <p className="text-sm font-black uppercase tracking-widest text-slate-900">{group.label}</p>
                    <span className="text-xs bg-slate-100 px-2 py-1 rounded-lg font-black">{group.users.length}</span>
                  </div>
                  {group.users.map((l, i) => {
                const userStat = statsList.find(s => s.id === l.User_ID || s.name === l.Name);
                const userForModal = userStat ? { ...userStat, id: l.User_ID, name: l.Name } : null;
                const mmName = getMyanmarName(l.User_ID, l.Name);
                const dups = getDuplicates(l);
                return (
                  <div 
                    key={i} 
                    className="bg-slate-50 border border-slate-100 p-5 rounded-[1.8rem] shadow-sm hover:shadow-md transition-all cursor-pointer"
                    onClick={() => { if(userForModal) { const full = statsList.find(s => s.id === l.User_ID || s.name === l.Name); setSelectedUser(full || userForModal); } }}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <p className="font-black text-slate-900 text-[16px] italic uppercase tracking-tighter">{mmName || l.Name}</p>
                        {mmName && <p className="text-[10px] font-bold text-slate-500">{l.Name}</p>}
                      </div>
                      <span className="text-[11px] uppercase font-black bg-white px-3 py-1.5 rounded-xl text-sky-600 border border-sky-100 shadow-sm">{l.Leave_Type}</span>
                    </div>
                    <div className="flex gap-2 mb-4 flex-wrap">
                      <span className="text-[10px] bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-black tracking-widest">ID: {l.User_ID}</span>
                      <span className={`text-[10px] px-2.5 py-1 rounded-lg font-black uppercase tracking-widest ${l.User_Type==='STUDENT'?'bg-indigo-100 text-indigo-700':'bg-amber-100 text-amber-700'}`}>{l.User_Type}</span>
                      {dups.length > 0 && (
                        <span className="text-[10px] px-2.5 py-1 rounded-lg font-black uppercase tracking-widest bg-amber-100 text-amber-700">⚠️ DUPLICATE</span>
                      )}
                    </div>
                    {dups.length > 0 && (
                      <p className="text-[10px] font-bold text-amber-700 mb-3">{`ရက်ထပ်နေသည်: ${dups[0].Leave_Type} ${formatDateDisplay(dups[0].Start_Date)}${dups[0].End_Date && formatMMDate(dups[0].End_Date) !== formatMMDate(dups[0].Start_Date) ? ` → ${formatDateDisplay(dups[0].End_Date)}` : ''} (${dups[0].Status})${dups.length > 1 ? ` +${dups.length - 1} ခု` : ''}`}</p>
                    )}
                    <div className="bg-white p-4 rounded-2xl border border-slate-100">
                      <p className="text-[13px] text-slate-600 italic leading-relaxed font-medium">&quot;{l.Reason || "No reason specified"}&quot;</p>
                      {l.Remark && l.Remark !== '-' && l.Remark !== '' && (
                        <div className="mt-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 text-[11px] text-amber-700 font-bold flex items-center gap-1.5">
                          <span>✏️</span><span>{l.Remark}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="ယနေ့ ပျက်ကွက်"
          value={getTodayAbsentCount}
          subtitle="ကျောင်းသား/ဝန်ထမ်း"
          icon="📍"
          color="rose"
          trend="Now"
          onClick={() => {
            document.getElementById('today-absent-section')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
        <StatCard
          title="စောင့်ဆိုင်း"
          value={pending.length}
          subtitle="စောင့်ဆိုင်းနေသော ခွင့်မှတ်တမ်း"
          icon="⏳"
          color="amber"
          trend="Action Needed"
          onClick={() => {
            document.getElementById('grade-breakdowns')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
        <StatCard
          title="စောင့်ကြည့်ရန်"
          value={highRiskUsers.length}
          subtitle="၃ရက်ဆက်တိုက်ပျက်သူ"
          icon="⚠️"
          color="orange"
          trend="High Risk"
          onClick={() => {
            document.getElementById('watchlist-tabs')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
        <StatCard
          title="အပျက်များသူ"
          value={topAbsentees.length}
          subtitle="ထိပ်ဆုံး ၂၀"
          icon="🔥"
          color="purple"
          trend="Top Absentees"
          onClick={() => {
            document.getElementById('grade-breakdowns')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
      </div>

      {/* Individual Deep Dive */}
      <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-xl">
        <p className="text-xs font-black text-sky-600 uppercase tracking-[0.4em] mb-4 flex items-center gap-2">🔍 တစ်ဦးချင်း ရှာဖွေရန်</p>
        <input
          value={historySearchRaw}
          onChange={e => setHistorySearchRaw(e.target.value)}
          placeholder="မြန်မာ / English / ID နဲ့ ရှာပါ..."
          className="w-full bg-slate-50 border border-slate-200 rounded-full px-5 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-sky-200 transition-all mb-4"
        />

        {historySearchQuery.trim().length >= 1 && (
          <div className="max-h-[400px] overflow-y-auto flex flex-col gap-3 pr-2 scrollbar-thin">
            {searchedUsers.length === 0 ? (
              <p className="py-10 text-center italic text-slate-300 font-black">မတွေ့ပါ။</p>
            ) : (
              searchedUsers.map((u, i) => {
                const mmName = getMyanmarName(u.id, u.name);
                return (
                <div
                  key={i}
                  className="bg-slate-50 p-4 rounded-xl border border-slate-100 hover:bg-white hover:shadow cursor-pointer transition-all"
                  onClick={() => setSelectedUser(u)}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-black text-slate-900">{mmName || u.name}</p>
                      {mmName && <p className="text-[10px] font-bold text-slate-500 -mt-0.5">{u.name}</p>}
                      <div className="flex gap-2 mt-1">
                        <span className="text-[10px] bg-white border border-slate-200 px-2 py-0.5 rounded-full font-black">ID: {u.id}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-black ${u.type === 'STUDENT' ? 'bg-indigo-100' : 'bg-amber-100'}`}>{u.type}</span>
                      </div>
                    </div>
                    <span className="text-sm font-black text-amber-600">{u.totalDays}d</span>
                  </div>
                </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between bg-white p-3 rounded-2xl shadow-sm border border-slate-100">
        <CompactAdvancedFilter
          filters={advancedFilters}
          onFilterChange={setAdvancedFilters}
        />
        <div className="text-xs text-slate-400 font-black">
          {filteredStats.length} items filtered
        </div>
      </div>

      {/* TODAY'S ABSENT SECTION */}
      {getTodayAbsentUsers.length > 0 && (
        <div id="today-absent-section" className="bg-gradient-to-br from-rose-50 to-amber-50 rounded-[2.5rem] p-6 border-2 border-rose-200 shadow-xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-2 h-8 bg-rose-500 rounded-full"></div>
            <h2 className="text-xl font-black uppercase tracking-tighter text-slate-900">ယနေ့ ပျက်ကွက်သူများ</h2>
            <span className="text-sm bg-rose-500 text-white px-3 py-1 rounded-full font-black">{getTodayAbsentCount} ဦး</span>
          </div>
          {todayAbsentByClass.map((group) => (
            <div key={group.key} className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-2 h-8 bg-rose-500 rounded-full"></div>
                <h3 className="text-base font-black uppercase tracking-tighter text-slate-900">{group.label}</h3>
                <span className="text-sm bg-rose-500 text-white px-3 py-1 rounded-full font-black">{group.users.length} ဦး</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {group.users.map((user, idx) => {
              const mmName = getMyanmarName(user.id, user.name);
              return (
              <div
                key={idx}
                className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-rose-200 shadow-md hover:shadow-lg transition-all cursor-pointer"
                onClick={() => {
                  const fullStats = statsList.find(s => s.id === user.id || s.name === user.name);
                  setSelectedUser(fullStats || user);
                }}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="font-black text-slate-900 text-base">{mmName || user.name}</p>
                    {mmName && <p className="text-[10px] font-bold text-slate-500">{user.name}</p>}
                    <div className="flex gap-1 mt-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase ${user.type === 'STUDENT' ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-700'}`}>
                        {user.type}
                      </span>
                      {user.grade && <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 font-black">G-{user.grade}</span>}
                    </div>
                  </div>
                  <span className="text-xs bg-rose-100 text-rose-600 px-2 py-1 rounded-lg font-black">{user.totalDays}d</span>
                </div>
                {user.todayReason && (
                  <div className="mt-2 pt-2 border-t border-rose-200">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-black text-rose-500 uppercase">{user.todayReason.type}</span>
                      <DurationBadge leave={user.todayReason} />
                    </div>
                    <p className="text-xs text-slate-700 italic line-clamp-2">&quot;{user.todayReason.text}&quot;</p>
                    {user.todayReason.attachment && user.todayReason.attachment !== '-' && (
                      <a href={user.todayReason.attachment} target="_blank" className="text-[10px] text-sky-500 underline font-black mt-1 inline-block">📎</a>
                    )}
                  </div>
                )}
                <div className="mt-2 text-[10px] text-slate-400 flex justify-end">
                  <span>Click for full history →</span>
                </div>
              </div>
              );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Attendance Watchlist Tabs */}
      <div id="watchlist-tabs" className="bg-white border border-slate-200 rounded-[2rem] p-6 shadow-xl">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-2 h-8 bg-amber-500 rounded-full shadow-lg" />
          <h3 className="text-2xl font-black uppercase tracking-tighter text-slate-900">Attendance Watchlist</h3>
          <span className="text-xs bg-slate-100 px-3 py-1 rounded-full font-black">
            {filteredStats.length} filtered
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-6 mb-4 no-scrollbar">
          {watchTabs.map(f => (
            <button
              key={f.id}
              onClick={() => setWatchFilter(f.id)}
              className={`flex-shrink-0 px-4 py-3.5 rounded-xl font-black text-[11px] uppercase tracking-widest transition-all flex items-center gap-2 border-b-4 ${
                watchFilter === f.id
                  ? 'bg-slate-950 text-white border-slate-800 shadow-lg'
                  : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {f.label}
              <span className={`px-1.5 py-0.5 rounded-lg text-[10px] ${
                watchFilter === f.id ? 'bg-[#fbbf24] text-slate-950' : 'bg-slate-200 text-slate-500'
              }`}>
                {watchGroups[f.id]?.users.length || 0}
              </span>
            </button>
          ))}
        </div>

        {watchGroups[watchFilter] && (
          <EnhancedWatchlistGroup
            {...watchGroups[watchFilter]}
            onViewDetails={resolveUserForModal}
            getMyanmarName={getMyanmarName}
            resolveClassRow={resolveClassRow}
          />
        )}
      </div>

      {/* Calendar View */}
      <div className="bg-white border border-slate-200 rounded-[2rem] p-6 shadow-xl">
        <div className="flex justify-between items-center mb-6">
          <button onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth() - 1, 1))} className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center font-bold text-slate-500 hover:bg-sky-100 hover:text-sky-600 transition-all">‹</button>
          <div className="text-center">
            <h3 className="text-xl font-black uppercase tracking-[0.2em] text-slate-900">{new Date(calDate.getFullYear(), calDate.getMonth()).toLocaleString('default', { month: 'long' })}</h3>
            <p className="text-[11px] font-black text-sky-500 mt-1 uppercase tracking-widest">{calDate.getFullYear()}</p>
          </div>
          <button onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1))} className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center font-bold text-slate-500 hover:bg-sky-100 hover:text-sky-600 transition-all">›</button>
        </div>
        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1 mb-3 text-center">
          {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => <div key={d} className="text-[11px] font-black text-slate-400">{d}</div>)}
        </div>
        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1">
          {calCells.map((cell, idx) => {
            if (!cell) return <div key={idx} className="aspect-square bg-slate-50/50 rounded-xl opacity-30"/>;
            const isToday = cell.dateStr === getTodayMM();
            return (
              <button
                key={idx}
                onClick={() => cell.total > 0 && setSelectedCalDate(cell.dateStr)}
                className={`aspect-square rounded-xl p-1 flex flex-col items-center justify-center text-xs transition-all border ${
                  isToday ? 'bg-sky-600 text-white border-sky-800 shadow-md scale-105 z-10' :
                  cell.total > 0 ? 'bg-rose-50 border-rose-200 hover:bg-rose-100' : 'bg-slate-50 border-slate-100 hover:bg-white'
                }`}
              >
                <span className={`font-black text-[10px] ${isToday ? 'text-white' : cell.total > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{cell.day}</span>
                {cell.total > 0 && <span className={`text-[10px] font-black ${isToday ? 'text-white/80' : 'text-rose-500'}`}>{cell.total}</span>}
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-slate-400 font-bold mt-4 text-center">နံပါတ် = ထိုနေ့၏ အတည်ပြု ခွင့်မှတ်တမ်း အရေအတွက် · နံပါတ်ပါသောနေ့ကို နှိပ်ပါ</p>
      </div>

      {/* Grade-wise Breakdowns */}
      <div id="grade-breakdowns" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {getTodayAbsentByGrade.length > 0 && (
          <GradeBreakdown
            data={getTodayAbsentByGrade}
            title="📌 ယနေ့ပျက်ကွက်သူများ (အတန်းအလိုက်)"
            onPrint={() => handlePrint('ယနေ့ပျက်ကွက်သူများ', getTodayAbsentByGrade)}
            onViewDetails={resolveUserForModal}
          />
        )}

        {pendingByGrade.length > 0 && (
          <GradeBreakdown
            data={pendingByGrade}
            unitLabel="မှတ်တမ်း"
            title="⏳ ခွင့်တင်ထားသူများ (အတန်းအလိုက်)"
            onPrint={() => handlePrint('ခွင့်တင်ထားသူများ', pendingByGrade)}
            onViewDetails={resolveUserForModal}
          />
        )}

        {highRiskByGrade.length > 0 && (
          <GradeBreakdown
            data={highRiskByGrade}
            title="⚠️ ၃ရက်ဆက်တိုက်ပျက်သူများ (အတန်းအလိုက်)"
            onPrint={() => handlePrint('၃ရက်ဆက်တိုက်ပျက်သူများ', highRiskByGrade)}
            onViewDetails={resolveUserForModal}
          />
        )}

        {topAbsenteesByGrade.length > 0 && (
          <GradeBreakdown
            data={topAbsenteesByGrade}
            title="🔥 အပျက်အများဆုံး ကျောင်းသားများ (အတန်းအလိုက်)"
            onPrint={() => handlePrint('အပျက်အများဆုံးကျောင်းသားများ', topAbsenteesByGrade)}
            onViewDetails={resolveUserForModal}
          />
        )}
      </div>
    </div>
  );
}
