"use client";
import { useState, useMemo, useRef } from 'react';
import { useDebounce } from 'use-debounce';
import useLeaveData from '@/hooks/useLeaveData';
import { getDisplayName, getTodayMM, formatMMDate } from '@/features/leave/components/DateHelpers';
import { WEB_APP_URL } from '@/lib/api';
import { invalidateForWrite } from '@/lib/gasClient';
import InfoTip from '@/components/common/InfoTip';
import { calcLeaveDays, displayLeaveDays } from '@/lib/duration';
import { readStoredUser } from '@/features/users/auth/authStorage';

const LEAVE_DEFAULTS = ['Casual Leave', 'Medical Leave', 'Emergency Leave', 'Personal Leave', 'Sick Leave', 'Funeral', 'Personal Affair'];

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

// ★ Student/Staff ရဲ့ ရှာလို့ရတဲ့ field အားလုံး စု
const buildSearchFields = (s) => {
  return [
    s['အမည်'],                    // ← ★ Myanmar name (Student_Directory)
    s['Name (ALL CAPITAL)'],       // English
    s['Name'],
    s['name'],
    s['Staff_Name'],
    s['Name_MM'],
    s['Name (MM)'],
    s['မြန်မာအမည်'],
    s['Myanmar Name'],
    s['Enrollment No.'],
    s['Enrollment Number'],
    s['Student_ID'],
    s['Student ID'],
    s['Staff_ID'],
    s['ID'],
  ].filter(Boolean);
};

// ★ Myan + Eng name ကို ပြဖို့ — display helper
const getMyanName = (s) => s['အမည်'] || s['Name_MM'] || s['Name (MM)'] || s['မြန်မာအမည်'] || '';
const getEngName = (s) => s['Name (ALL CAPITAL)'] || s['Name'] || s['name'] || s['Staff_Name'] || '';

export default function SubmitPage() {
  // C1: configs defaults to {} - useLeaveData() never returns configs (no config source exists); without this, selecting a staff member throws reading configs['Staff_Leave_Allowance']. The existing || 12 fallback then applies.
  const { allStaff, allStudents, configs = {}, allLeaves, fetchLeaves, staffDenied } = useLeaveData();
  const [user, setUser] = useState(() => (typeof window !== 'undefined' ? readStoredUser() : null));

  const [otherTarget, setOtherTarget] = useState('STAFF');
  const [otherSearchRaw, setOtherSearchRaw] = useState('');
  const [otherSearch] = useDebounce(otherSearchRaw, 300);
  const [otherSel, setOtherSel] = useState(null);
  const [saving, setSaving] = useState(false);
  const [isBackDate, setIsBackDate] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [otherForm, setOtherForm] = useState({
    Category: 'School',
    Leave_Type: 'Casual Leave',
    Start_Date: getTodayMM(),
    End_Date: getTodayMM(),
    Reason: '',
    Leave_Mode: 'Full Day',
    Time_Detail: '',
    periodStartTime: '',
    periodEndTime: '',
    subject: '',
    Attachment_Link: '',
    Reporter_Name: '',
    Relationship: '',
    Phone: '',
    Method: 'Phone Call',
    Status: 'Approved'
  });

  const fileInputRef = useRef();
  const cameraInputRef = useRef();

  // ★ ပြင်ထားတဲ့ filter — Myanmar + English + ID
  const filteredOther = useMemo(() => {
    const list = otherTarget === 'STAFF' ? allStaff : allStudents;
    if (!otherSearch.trim()) return [];

    const qNorm = norm(otherSearch);
    const qStripped = stripMarks(otherSearch);

    const results = [];
    for (const s of list) {
      const fields = buildSearchFields(s);
      const combined = fields.map(norm).join(' ');
      const combinedStripped = fields.map(stripMarks).join(' ');

      if (combined.includes(qNorm) || combinedStripped.includes(qStripped)) {
        results.push(s);
        if (results.length >= 20) break;  // performance limit
      }
    }
    return results;
  }, [otherTarget, allStaff, allStudents, otherSearch]);

  const staffAllowance = useMemo(() => {
    if (!otherSel || otherTarget !== 'STAFF') return null;
    const sid = otherSel.Staff_ID || otherSel.ID || '';
    const used = allLeaves
      .filter(l => (l.User_ID || '').toString() === sid.toString() && l.Status === 'Approved')
      .reduce((sum, l) => sum + displayLeaveDays(l), 0);

    const total = Number(configs['Staff_Leave_Allowance']) || 12;
    return { total, used, remaining: Math.max(0, total - used) };
  }, [otherSel, otherTarget, allLeaves, configs]);

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    for (const file of files) {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const base64 = ev.target.result;
        setUploading(true);
        try {
          const res = await fetch(WEB_APP_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'uploadPhoto', userRole:'management', base64, filename: file.name, mimeType: file.type, folder: 'documents' })
          }).then(r => r.json());
          if (res.success) {
            setAttachments(prev => [...prev, res.photoUrl]);
            alert(`File ${file.name} uploaded ✓`);
          } else alert(`Upload failed for ${file.name}`);
        } catch (e) { alert('Upload error'); }
        setUploading(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCameraCapture = (e) => {
    handleFileUpload(e);
  };

  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const calcDays = () => {
    const d = calcLeaveDays(otherForm.Start_Date, otherForm.End_Date, otherForm.Leave_Mode);
    return d === null ? 0 : d;
  };

  const handleOtherSubmit = async () => {
    if (!otherSel) return alert('တစ်ဦး ရွေးပါ');
    if (!otherForm.Start_Date) return alert('Start Date ထည့်ပါ');
    if (otherForm.Leave_Mode === 'Full Day' && !otherForm.End_Date) return alert('End Date ထည့်ပါ');
    if (!otherForm.Reason.trim()) return alert('Reason ဖြည့်ပါ');
    if (otherTarget === 'STUDENT' && !otherForm.Reporter_Name.trim()) return alert('Reporter Name ဖြည့်ပါ');
    const resolvedName = getDisplayName(otherSel);
    const selectedId = otherSel['Enrollment No.'] || otherSel.Student_ID || otherSel.Staff_ID || '';
    if (!resolvedName || !String(resolvedName).trim()) return alert(`နာမည် ရှာမတွေ့ပါ (ID: ${selectedId})`);

    if (otherForm.Leave_Mode === 'Full Day' && otherForm.Start_Date && otherForm.End_Date && calcLeaveDays(otherForm.Start_Date, otherForm.End_Date, 'Full Day') === null) return alert('End Date မှားနေသည်');
    const days = calcDays();
    setSaving(true);
    const endD = otherForm.Leave_Mode === 'Full Day' ? otherForm.End_Date : otherForm.Start_Date;

    let periodRange = '-';
    if (otherForm.Leave_Mode === 'Period-wise') {
      const start = otherForm.periodStartTime || '';
      const end = otherForm.periodEndTime || '';
      periodRange = start && end ? `${start} - ${end}` : '-';
    }

    try {
      const isStaff = otherTarget === 'STAFF';
      const entry = [{
        Date_Applied: getTodayMM(),
        Category: otherForm.Category,
        User_Type: otherTarget,
        User_ID: otherSel['Enrollment No.'] || otherSel.Student_ID || otherSel.Staff_ID || '',
        Name: resolvedName,
        Leave_Type: otherForm.Leave_Type,
        Start_Date: formatMMDate(otherForm.Start_Date),
        End_Date: formatMMDate(endD),
        Total_Days: days,
        Reason: otherForm.Reason.trim(),
        Remark: otherForm.Remark || '-',
        Leave_Mode: otherForm.Leave_Mode,
        Duration_Type: otherForm.Leave_Mode === 'Half Day' ? 'HALF' : otherForm.Leave_Mode === 'Period-wise' ? 'PERIOD' : 'FULL',
        Half_Day_Part: otherForm.Leave_Mode === 'Half Day' ? (otherForm.Time_Detail || '-') : '-',
        Period_Range: periodRange,
        Leave_Detail: otherForm.Leave_Mode === 'Half Day' ? (otherForm.Time_Detail || '-') : otherForm.Leave_Mode === 'Period-wise' ? periodRange : '-',
        Attachment_Link: attachments.length > 0 ? attachments.join(',') : '-',
        Reporter_Name: isStaff ? (user?.Name || user?.name || user?.username || 'Management') : otherForm.Reporter_Name,
        Relationship: isStaff ? 'Management' : otherForm.Relationship,
        Phone: isStaff ? '-' : otherForm.Phone,
        Method: isStaff ? 'Direct' : otherForm.Method,
        Status: otherForm.Status,
        Approved_By: otherForm.Status === 'Approved' ? (user?.Name || user?.name || user?.username || 'Management') : '-'
      }];
      const res = await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'recordNote', sheetName: 'Leave_Records', userRole:'management', data: entry })
      });
      const r = await res.json();
      if (r.success) {
        invalidateForWrite('recordNote', { sheetName: 'Leave_Records' });
        alert('Submitted ✓');
        setOtherSel(null);
        setOtherSearchRaw('');
        setAttachments([]);
        setOtherForm(f => ({ ...f, Start_Date: getTodayMM(), End_Date: getTodayMM(), Reason: '', Attachment_Link: '', periodStartTime: '', periodEndTime: '' }));
        fetchLeaves();
      }
    } catch { alert('Network Error'); }
    setSaving(false);
  };

  return (
    <div className="space-y-4 pb-4">
      <div className="grid grid-cols-2 gap-2">
        {[{ id: 'STAFF', icon: '👔', label: 'Staff' }, { id: 'STUDENT', icon: '🎓', label: 'Student' }].map(t => (
          <button
            key={t.id}
            onClick={() => { setOtherTarget(t.id); setOtherSel(null); setOtherSearchRaw(''); }}
            className={`py-3 rounded-xl font-black uppercase text-xs transition-all flex items-center justify-center gap-2 border-b-4 ${
              otherTarget === t.id ? 'bg-[#fbbf24] text-slate-950 border-amber-600 shadow-md' : 'bg-white text-slate-400 border-slate-200'
            }`}
          >
            <span>{t.icon}</span>{t.label}
          </button>
        ))}
      </div>

      {staffDenied && otherTarget === 'STAFF' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <p className="text-[11px] text-amber-900 text-center font-bold">ဝန်ထမ်းစာရင်း ရယူ၍ မရပါ — ခွင့်ပြုချက် မရှိပါ။ ရုံးခန်းသို့ ဆက်သွယ်ပါ</p>
        </div>
      )}

      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
        <label className="text-[11px] font-black uppercase text-slate-400 tracking-wider mb-2 block">
          Select {otherTarget === 'STAFF' ? 'Staff' : 'Student'}
        </label>
        {otherSel ? (
          <div className="flex items-center justify-between bg-amber-50 rounded-xl p-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 bg-amber-200 rounded-lg flex items-center justify-center text-lg shrink-0">👤</div>
              <div className="min-w-0">
                <p className="font-black text-sm text-amber-900 truncate">{getMyanName(otherSel) || getDisplayName(otherSel) || (otherSel['Enrollment No.'] || otherSel.Staff_ID || '')}</p>
                <p className="text-[11px] text-amber-700 font-bold truncate">{getEngName(otherSel)}</p>
                <p className="text-[10px] text-amber-600">ID: {otherSel['Enrollment No.'] || otherSel.Staff_ID}</p>
              </div>
            </div>
            <button onClick={() => { setOtherSel(null); setOtherSearchRaw(''); }} className="w-11 h-11 rounded-full bg-amber-200 text-amber-800 text-xs shrink-0 ml-2 flex items-center justify-center">✕</button>
          </div>
        ) : (
          <div className="relative">
            <input
              value={otherSearchRaw}
              onChange={e => setOtherSearchRaw(e.target.value)}
              placeholder="မြန်မာ / English / ID နဲ့ ရှာပါ..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-200"
            />
            {filteredOther.length > 0 && (
              <div className="absolute top-full left-0 right-0 z-30 bg-white border border-slate-200 rounded-xl mt-1 shadow-lg max-h-48 overflow-y-auto p-1">
                {filteredOther.slice(0, 5).map((s, i) => (
                  <button
                    key={i}
                    onClick={() => { setOtherSel(s); setOtherSearchRaw(''); }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 rounded-lg"
                  >
                    <p className="font-bold text-sm text-slate-900">{getMyanName(s) || getDisplayName(s) || (s['Enrollment No.'] || s.Staff_ID || '')}</p>
                    <p className="text-[10px] text-slate-500 font-bold">{getEngName(s)}</p>
                    <p className="text-[11px] text-slate-400">ID: {s['Enrollment No.'] || s.Staff_ID}</p>
                  </button>
                ))}
                {filteredOther.length > 5 && (
                  <p className="text-[11px] text-slate-400 text-center py-1">+{filteredOther.length - 5} more</p>
                )}
              </div>
            )}
            {otherSearchRaw.trim().length >= 1 && filteredOther.length === 0 && (
              <div className="absolute top-full left-0 right-0 z-30 bg-white border border-slate-200 rounded-xl mt-1 shadow-lg px-4 py-3">
                <p className="text-[10px] text-slate-400 text-center font-bold">မတွေ့ပါ — တခြားစာလုံးနဲ့ ရှာကြည့်ပါ</p>
              </div>
            )}
          </div>
        )}

        {staffAllowance && (
          <div className="grid grid-cols-3 gap-2 mt-3">
            <div className="bg-slate-900 p-2 rounded-lg text-center">
              <p className="text-[10px] text-slate-400">Total</p>
              <p className="text-sm font-black text-white">{staffAllowance.total}d</p>
            </div>
            <div className="bg-rose-50 p-2 rounded-lg text-center">
              <p className="text-[10px] text-rose-400">Used</p>
              <p className="text-sm font-black text-rose-600">{staffAllowance.used}d</p>
            </div>
            <div className="bg-emerald-50 p-2 rounded-lg text-center">
              <p className="text-[10px] text-emerald-500">Left</p>
              <p className="text-sm font-black text-emerald-600">{staffAllowance.remaining}d</p>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Category</label>
            <select
              value={otherForm.Category}
              onChange={e => setOtherForm(f => ({ ...f, Category: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-3.5 text-xs font-bold"
            >
              <option>School</option>
              <option>Guide</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Type</label>
            <select
              value={otherForm.Leave_Type}
              onChange={e => setOtherForm(f => ({ ...f, Leave_Type: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-3.5 text-xs font-bold"
            >
              {LEAVE_DEFAULTS.map(lt => <option key={lt}>{lt}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Mode</label>
          <div className="flex gap-1">
            {['Full Day', 'Half Day', 'Period-wise'].map(m => (
              <button
                key={m}
                onClick={() => setOtherForm(f => ({ ...f, Leave_Mode: m }))}
                className={`flex-1 py-3.5 rounded-lg text-[11px] font-black uppercase transition-all ${
                  otherForm.Leave_Mode === m ? 'bg-slate-900 text-white shadow' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {m === 'Full Day' ? 'Full' : m === 'Half Day' ? '½ Day' : 'Period'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 p-2 border rounded-lg cursor-pointer" onClick={() => setIsBackDate(p => !p)}>
          <span className="text-xl">{isBackDate ? '🕐' : '📅'}</span>
          <div className="flex-1">
            <p className="text-xs font-bold" style={{color: isBackDate ? '#ea580c' : '#64748b'}}>
              {isBackDate ? 'Back Date Mode — ဖွင့်ထားသည်' : 'Back Date Mode — ပိတ်ထားသည်'}<InfoTip text="ခွင့်မဲ့ ဖြစ်ပြီးမှ ပြန်တိုင်ရန် — ယခင်ရက်ကို ရွေးနိုင်သည်" />
            </p>
          </div>
          <div className="relative w-8 h-5 rounded-full transition-colors" style={{background: isBackDate ? '#ea580c' : '#e2e8f0'}}>
            <div className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all shadow" style={{left: isBackDate ? '14px' : '2px'}} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-black text-slate-400 uppercase">Start</label>
              {isBackDate && <span className="text-[11px] text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">🕐 Back Date Mode</span>}
            </div>
            <input
              type="date"
              value={otherForm.Start_Date}
              max={isBackDate ? getTodayMM() : undefined}
              onChange={e => setOtherForm(f => ({ ...f, Start_Date: e.target.value, End_Date: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-3.5 text-xs font-bold"
            />
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">
              {otherForm.Leave_Mode === 'Full Day' ? 'End' : otherForm.Leave_Mode === 'Half Day' ? 'Session' : 'Time Range'}
            </label>
            {otherForm.Leave_Mode === 'Full Day' ? (
              <input
                type="date"
                value={otherForm.End_Date}
                min={otherForm.Start_Date}
                onChange={e => setOtherForm(f => ({ ...f, End_Date: e.target.value }))}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-3.5 text-xs font-bold"
              />
            ) : otherForm.Leave_Mode === 'Half Day' ? (
              <input
                value={otherForm.Time_Detail}
                onChange={e => setOtherForm(f => ({ ...f, Time_Detail: e.target.value }))}
                placeholder="AM / PM"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-3.5 text-xs font-bold"
              />
            ) : (
              <div className="flex flex-col gap-2">
                <input
                  type="time"
                  value={otherForm.periodStartTime}
                  onChange={e => setOtherForm(f => ({ ...f, periodStartTime: e.target.value }))}
                  placeholder="Start time"
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-3.5 text-xs font-bold"
                />
                <span className="text-slate-400">–</span>
                <input
                  type="time"
                  value={otherForm.periodEndTime}
                  onChange={e => setOtherForm(f => ({ ...f, periodEndTime: e.target.value }))}
                  placeholder="End time"
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-3.5 text-xs font-bold"
                />
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">
            Reason {isBackDate && <span className="text-orange-600 ml-1">— ခွင့်မဲ့ ပြန်တိုင်ရသည့် အကြောင်းအရင်း</span>}
          </label>
          <textarea
            value={otherForm.Reason}
            onChange={e => setOtherForm(f => ({ ...f, Reason: e.target.value }))}
            rows={2}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-xs font-bold resize-none"
          />
        </div>

        <div>
          <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Documents</label>
          <div className="flex gap-2">
            <button
              onClick={() => cameraInputRef.current?.click()}
              className="flex-1 bg-gradient-to-r from-purple-500 to-indigo-500 text-white py-3.5 rounded-lg text-xs font-black flex items-center justify-center gap-1"
            >
              📸 Camera
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 bg-gradient-to-r from-emerald-500 to-teal-500 text-white py-3.5 rounded-lg text-xs font-black flex items-center justify-center gap-1"
            >
              🖼️ Gallery
            </button>
          </div>
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleCameraCapture} className="hidden" multiple />
          <input ref={fileInputRef} type="file" accept="image/*,application/pdf" onChange={handleFileUpload} className="hidden" multiple />
          {uploading && <p className="text-amber-600 text-xs mt-1">Uploading...</p>}
          {attachments.length > 0 && (
            <div className="mt-2 space-y-1">
              {attachments.map((url, idx) => (
                <div key={idx} className="flex items-center justify-between bg-slate-50 p-2 rounded-lg">
                  <a href={url} target="_blank" className="text-sky-600 underline text-xs truncate">📎 File {idx + 1}</a>
                  <button onClick={() => removeAttachment(idx)} className="text-rose-500 text-xs">✕</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {otherTarget === 'STUDENT' && (
          <div className="bg-indigo-50 p-3 rounded-xl space-y-2">
            <p className="text-[10px] font-black text-indigo-400 uppercase">Reporter</p>
            <div className="grid grid-cols-3 gap-1">
              <input value={otherForm.Reporter_Name} onChange={e => setOtherForm(f => ({ ...f, Reporter_Name: e.target.value }))} placeholder="Name" className="bg-white border border-slate-200 rounded-lg px-2 py-3.5 text-[11px] font-bold" />
              <input value={otherForm.Relationship} onChange={e => setOtherForm(f => ({ ...f, Relationship: e.target.value }))} placeholder="Relation" className="bg-white border border-slate-200 rounded-lg px-2 py-3.5 text-[11px] font-bold" />
              <input value={otherForm.Phone} onChange={e => setOtherForm(f => ({ ...f, Phone: e.target.value }))} placeholder="Phone" className="bg-white border border-slate-200 rounded-lg px-2 py-3.5 text-[11px] font-bold" />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-2">
          <div className="flex-1">
            <div className="flex gap-1">
              <button onClick={() => setOtherForm(f => ({ ...f, Status: 'Approved' }))} className={`flex-1 py-3.5 rounded-lg text-[11px] font-black uppercase ${otherForm.Status === 'Approved' ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400'}`}>Approve</button>
              <button onClick={() => setOtherForm(f => ({ ...f, Status: 'Pending' }))} className={`flex-1 py-3.5 rounded-lg text-[11px] font-black uppercase ${otherForm.Status === 'Pending' ? 'bg-amber-400 text-slate-900' : 'bg-slate-100 text-slate-400'}`}>Pending</button>
            </div>
          </div>
          <button
            onClick={handleOtherSubmit}
            disabled={saving}
            className="px-6 py-3.5 bg-slate-900 text-[#fbbf24] rounded-xl text-xs font-black uppercase shadow-md disabled:bg-slate-300"
          >
            {saving ? '...' : 'Submit'}
          </button>
        </div>
      </div>
    </div>
  );
}
