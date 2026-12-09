"use client";
import { useState } from 'react';
import useLeaveData from '@/hooks/useLeaveData';
import DurationBadge from '@/features/leave/components/DurationBadge';
import { formatDateDisplay, formatMMDate } from '@/features/leave/components/DateHelpers';
// Leave durations are recomputed via src/lib/duration.js (never trust Total_Days).
import { displayLeaveDays } from '@/lib/duration';
import { WEB_APP_URL } from '@/lib/api';
import { useRouter } from 'next/navigation';
import { clearStoredUser, readStoredUser } from '@/features/users/auth/authStorage';
import { CacheDB } from '@/lib/cache';

const STATUS_STYLE = {
  Approved: { bg:'#dcfce7', color:'#16a34a', label:'✓ Approved'    },
  Rejected: { bg:'#fee2e2', color:'#dc2626', label:'✗ Rejected'    },
  AWOL:     { bg:'#fff7ed', color:'#ea580c', label:'🚫 AWOL'        },
  Pending:  { bg:'#fef3c7', color:'#d97706', label:'⏳ Pending'     },
};

export default function ApprovalPage() {
  const { allLeaves, pending, loading, fetchLeaves, getDuplicates } = useLeaveData();
  const [proc, setProc]           = useState(false);
  const [remark, setRemark]         = useState('');
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [histTab, setHistTab]     = useState('detail');
  const [selected, setSelected] = useState(() => new Set());
  const [bulkProc, setBulkProc] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [bulkTotal, setBulkTotal] = useState(0);
  const busy = proc || bulkProc;
  const pendingKeys = new Set(pending.map((l) => l._rowIndex));
  const activeSelected = new Set([...selected].filter((k) => pendingKeys.has(k)));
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
    if (r.success) return { ok: true };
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
        setSelectedLeave(null);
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
      const allKeys = pending.map((l) => l._rowIndex);
      const allSelected = allKeys.length > 0 && allKeys.every((k) => prev.has(k));
      return allSelected ? new Set() : new Set(allKeys);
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
    const targets = pending.filter((l) => activeSelected.has(l._rowIndex));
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
      if (selectedLeave && targets.some((t) => t._rowIndex === selectedLeave._rowIndex)) setSelectedLeave(null);
      setBulkProc(false);
      setBulkProgress(0);
      setBulkTotal(0);
      alert(buildBulkSummaryText(okCount, failures));
    }
  };

  const openDetail = (leave) => {
    setSelectedLeave(leave);
    setHistTab('detail');
  };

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
    <div style={{ paddingBottom:24 }}>

      {selectedLeave && (
        <div style={{
          position:'fixed', inset:0, zIndex:9999,
          background:'rgba(0,0,0,0.55)', backdropFilter:'blur(4px)',
          display:'flex', alignItems:'center', justifyContent:'center', padding:16,
        }} onClick={() => setSelectedLeave(null)}>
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
                <button onClick={() => setSelectedLeave(null)} style={{
                  background:'#f1f5f9', border:'none', borderRadius:10,
                  width:44, height:44, cursor:'pointer', fontSize:14, color:'#64748b',
                }}>✕</button>
              </div>

              <div style={{ display:'flex', gap:4, paddingBottom:0 }}>
                {[
                  { id:'detail',  label:'📋 အချက်အလက်' },
                  { id:'history', label:`📅 Leave History (${history.length})` },
                ].map(t => (
                  <button key={t.id} onClick={() => setHistTab(t.id)} style={{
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
                  </div>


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
                          <div key={i} style={{
                            background: h.Status==='AWOL' ? '#fff7ed' : '#f8fafc',
                            borderRadius:14,
                            padding:'12px 14px',
                            borderLeft: `4px solid ${st.color}`,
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
                                  onClick={() => {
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

            {selectedLeave.Status === 'Pending' && (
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

      {pending.length > 0 && (
        <div style={{ background:'#f8fafc', border:'1px solid #e2e8f0', borderRadius:16, padding:'12px 14px', marginBottom:12 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
            <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', minHeight:44, opacity: busy ? 0.55 : 1 }}>
              <input
                type="checkbox"
                aria-label="အားလုံးရွေးရန်"
                checked={pending.length > 0 && activeSelected.size === pending.length}
                ref={(el) => { if (el) el.indeterminate = activeSelected.size > 0 && activeSelected.size < pending.length; }}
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

      {pending.length === 0 ? (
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
        <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
          {pending.map((l, i) => {
            const isChecked = selected.has(l._rowIndex);
            const cardDups = getDuplicates(l);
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