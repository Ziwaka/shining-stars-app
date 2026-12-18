"use client";
// Exam Excel import — preview first, write only on explicit confirm.
// Parsing/matching/payload live in src/lib/examImport.js (pure); this tab
// only reads files client-side, shows the full preview, lets a person
// resolve ambiguous names, and sends confirmed rows in chunks.
// Rules carried here: never auto-create a student, never silently skip
// (unmatched/ambiguous are listed and counted), no horizontal scroll
// (cards + dropdown filters + wrapping chips at phone width), and no
// fake success — if the GAS action is not deployed yet, the tab says so.
import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { WEB_APP_URL } from '@/lib/api';
import InfoTip from '@/components/common/InfoTip';
import {
  parseExamWorkbooks,
  matchExamRecords,
  buildImportPayload,
  buildImportChunks,
  buildDryRunChunks,
  EXAM_IMPORT_EXAMS,
  subjectGradeLetter,
  overallGradeLetter,
  importDirectory,
  resolveUnmatchedRecords,
} from '@/lib/examImport';
import { canonicalExamName, normalizeExamSubject } from '@/lib/examDisplay';

const PAGE = 60;

const S = {
  card: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '14px', minWidth: 0 },
  label: { display: 'block', fontSize: '11px', color: 'rgba(255,255,255,0.45)', marginBottom: '5px' },
  select: { width: '100%', maxWidth: '100%', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '9px 12px', color: '#fff', fontSize: '13px', outline: 'none', boxSizing: 'border-box', cursor: 'pointer' },
  chip: { fontSize: '11px', padding: '3px 9px', borderRadius: '99px', background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.75)', whiteSpace: 'normal', wordBreak: 'break-word' },
  btn: { border: 'none', borderRadius: '12px', padding: '11px 14px', fontSize: '13px', fontWeight: 900, cursor: 'pointer', width: '100%' },
  muted: { fontSize: '11px', color: 'rgba(255,255,255,0.4)', margin: 0, lineHeight: 1.6, wordBreak: 'break-word' },
};

const STATUS_MY = { matched: 'ကိုက်ညီ', ambiguous: 'သံသယရှိ', unmatched: 'မကိုက်ညီ' };
const STATUS_COLOR = { matched: '#34d399', ambiguous: '#fbbf24', unmatched: '#f87171' };

// Flag names come from the parser; known ones get a Burmese label, an
// unknown flag is shown as-is rather than hidden.
const FLAG_MY = {
  // Exact parser flags (src/lib/examImport.js)
  scoreoutofrange: 'အမှတ် ပုံမှန်မဟုတ်', missingsubjectscore: 'ဘာသာအမှတ် ပျောက်',
  checksummismatch: 'စုစုပေါင်း မကိုက်', allzeroabsent: 'အားလုံးမဖြေ',
  partialzeroabsent: 'တစ်စိတ်တစ်ပိုင်း မဖြေ',
  rankcomputedsupplement: 'အဆင့် တွက်ချက်ထား', rankcomputedmissingofficial: 'တရားဝင် အဆင့် မရှိ၍ တွက်ချက်ထား',
  basesheetnogradesheet: 'Grade sheet မရှိ', supplementbaseallzero: 'ဖြည့်စွက်မှတ်တမ်း (အားလုံး ၀)',
  supplementcomparison: 'ဖြည့်စွက်မှတ်တမ်း', duplicatename: 'အမည်ထပ်နေ',
};
const flagLabel = (f) => FLAG_MY[String(f).toLowerCase().replace(/[^a-z]/g, '')] || String(f);
const recordFlags = (r) => {
  if (Array.isArray(r.flags)) return r.flags.filter(Boolean);
  if (r.flags && typeof r.flags === 'object') return Object.keys(r.flags).filter((k) => r.flags[k]);
  return [];
};
const candId = (c) => String(c?.studentId ?? c?.Student_ID ?? c?.id ?? c?.['Enrollment No.'] ?? '');
const candName = (c) => c?.studentName ?? c?.name ?? c?.Name ?? c?.['အမည်'] ?? c?.['Name (ALL CAPITAL)'] ?? '';
const candExtra = (c) => [c?.grade ?? c?.Grade, c?.classSection ?? c?.section ?? c?.Section ?? c?.Class, c?.previousSchool ?? c?.['Transferred from'], c?.schoolHostel ?? c?.['School/Hostel']]
  .filter((v) => v !== undefined && v !== null && String(v).trim() !== '').join(' · ');
const sourceText = (r) => {
  if (!r.source) return '';
  if (typeof r.source === 'string') return r.source;
  return [r.source.fileName, r.source.sheet ?? r.source.sheetName, r.source.row ? `row ${r.source.row}` : ''].filter(Boolean).join(' · ');
};
const corroborationText = (m) => {
  const c = m?.corroboration;
  if (!c) return '';
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.join(' · ');
  const MY = { grade: 'အတန်း', section: 'အခန်း', previousSchool: 'ယခင်ကျောင်း', schoolHostel: 'ကျောင်း/အဆောင်', stream: 'ဘာသာတွဲ' };
  return Object.entries(c).filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${MY[k] || k} ${v === true ? 'ကိုက်' : v === false ? 'မကိုက်' : v}`).join(' · ');
};

export default function ExamImportTab({ students }) { // actor comes from the GAS session, never the client
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileNames, setFileNames] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [records, setRecords] = useState(null); // matched records, or null before parse
  const [existingKeys, setExistingKeys] = useState(null); // null = unknown (read failed / not read)
  const [existingNote, setExistingNote] = useState('');
  const [resolutions, setResolutions] = useState({}); // record.key -> studentId | 'skip'
  const [manualChoices, setManualChoices] = useState({}); // grade|normalised name -> studentId
  const [fGrade, setFGrade] = useState('');
  const [fExam, setFExam] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [chunkResults, setChunkResults] = useState(null); // [{index, ok, text}]
  const [importId, setImportId] = useState('');
  const chunksRef = useRef(null); // exact bodies first sent; retries reuse them
  const [dryRun, setDryRun] = useState(null); // {state:'checking'|'ok'|'error', rows:[{grade,examName,wouldDelete}], text}
  const [backupSheet, setBackupSheet] = useState('');

  // Read-only: which Exam_Records rows already exist, so the preview can
  // say new vs update. Any failure leaves it unknown — never guessed.
  const fetchExistingKeys = async () => {
    try {
      const res = await fetch(WEB_APP_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'getData', sheetName: 'Exam_Records' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !Array.isArray(json.data)) throw new Error('read failed');
      const keys = new Set();
      json.data.forEach((r) => {
        const grade = String(r.Grade ?? '').trim();
        const bare = grade.replace(/^Grade\s*/i, '');
        // Idempotency key per the import design: year|exam|grade|student|subject
        // (section excluded). Both grade spellings are added so a sheet that
        // stores "Grade 10" still matches a parsed "10".
        [grade, bare].forEach((g) => keys.add([
          // Canonical exam/subject: old 'May Chapter End Test' +
          // 'Myanmar' rows count as the same row being replaced,
          // never as brand-new rows beside invisible duplicates.
          String(r.Academic_Year ?? '').trim(), canonicalExamName(r.Exam_Name || r.Term || ''),
          g, String(r.Student_ID ?? '').trim(), normalizeExamSubject(r.Subject),
        ].join('|')));
      });
      setExistingKeys(keys);
      setExistingNote('');
    } catch {
      setExistingKeys(null);
      setExistingNote('ရှိပြီးသား မှတ်တမ်းများကို ဖတ်မရသဖြင့် အသစ်/ပြင်မည့် အရေအတွက်ကို မသိရသေးပါ။');
    }
  };

  const handleFiles = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    if (!students?.length) { setError('ကျောင်းသားစာရင်း မရရှိသေးပါ — စာမျက်နှာကို ပြန်ဖွင့်ပြီးမှ ထပ်ကြိုးစားပါ။'); return; }
    setBusy(true); setError(''); setConfirming(false); setChunkResults(null); chunksRef.current = null; setImportId(''); setDryRun(null); setBackupSheet(''); setResolutions({}); setManualChoices({}); setShown(PAGE);
    try {
      const workbooks = [];
      for (const f of files) {
        const buf = await f.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
        const sheets = {};
        wb.SheetNames.forEach((name) => {
          sheets[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null });
        });
        workbooks.push({ fileName: f.name, sheets });
      }
      const parsed = parseExamWorkbooks(workbooks);
      setFileNames(files.map((f) => f.name));
      setWarnings(parsed.warnings || []);
      setRecords(matchExamRecords(parsed.records || [], students));
      await fetchExistingKeys();
    } catch (err) {
      setRecords(null);
      setError(`ဖိုင်ဖတ်၍ မရပါ — ${err?.message || 'မသိသော အမှား'}`);
    }
    setBusy(false);
  };

  // A person-resolved ambiguous record becomes matched to the chosen
  // student; unresolved or skipped ones stay ambiguous and are not sent.
  const directory = useMemo(() => importDirectory(students), [students]);
  const effective = useMemo(() => resolveUnmatchedRecords((records || []).map((r) => {
    const choice = resolutions[r.key];
    if (r.match?.status !== 'ambiguous' || !choice || choice === 'skip') return r;
    const cand = (r.match.candidates || []).find((c) => candId(c) === choice);
    if (!cand) return r;
    return { ...r, match: { ...r.match, status: 'matched', studentId: choice, studentName: candName(cand), resolvedByPerson: true } };
  }), manualChoices, directory), [records, resolutions, manualChoices, directory]);

  const payload = useMemo(() => {
    if (!records) return null;
    // existingKeys null = unknown; the payload keeps new/update null.
    try { return buildImportPayload(effective, { existingKeys }); }
    catch { return null; }
  }, [records, effective, existingKeys]);
  const counts = payload?.counts || {};

  const groups = useMemo(() => {
    const map = new Map();
    effective.forEach((r) => {
      const k = `${r.grade}|${r.examName}`;
      if (!map.has(k)) map.set(k, { grade: r.grade, examName: r.examName, total: 0, matched: 0, ambiguous: 0, unmatched: 0, absent: 0 });
      const g = map.get(k);
      g.total += 1;
      if (g[r.match?.status] !== undefined) g[r.match.status] += 1;
      g.absent += Object.values(r.subjects || {}).filter((v) => v?.absent).length;
    });
    return [...map.values()].sort((a, b) => String(a.grade).localeCompare(String(b.grade)) || String(a.examName).localeCompare(String(b.examName)));
  }, [effective]);

  const grades = useMemo(() => [...new Set(effective.map((r) => String(r.grade)))].sort(), [effective]);
  const exams = useMemo(() => [...new Set(effective.map((r) => r.examName).filter(Boolean))], [effective]);
  const filtered = effective.filter((r) =>
    (!fGrade || String(r.grade) === fGrade) &&
    (!fExam || r.examName === fExam) &&
    (!fStatus || (fStatus === 'flagged' ? recordFlags(r).length > 0 : r.match?.status === fStatus)));

  // GAS contract: one Academic_Year+Exam_Name+Grade per chunk, <=400
  // records, replaceScope on EVERY chunk (GAS marker skips re-delete),
  // chunkIndex/totalChunks (buildImportChunks, pure+tested). Built once
  // per preview; dry run, real run and every retry reuse the identical
  // bodies under the same importId, so landed rows come back unchanged,
  // never duplicated. Any resolution change throws the bodies away.
  const ensureChunks = () => {
    if (!chunksRef.current) {
      const id = importId || (window.crypto?.randomUUID ? window.crypto.randomUUID() : `imp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      setImportId(id);
      chunksRef.current = buildImportChunks(payload?.rows || [], { importId: id, fileName: fileNames.join(', '), replaceScope: true });
    }
    return chunksRef.current;
  };

  // Before any write: one dryRun call per exam+grade group. GAS writes
  // nothing and answers wouldDelete for the whole scope, so the person
  // sees exactly how many old rows each scope will lose. Any error (or
  // GAS not deployed yet) blocks the confirm button — no blind delete.
  const runDryRun = async () => {
    setConfirming(true);
    setDryRun({ state: 'checking', rows: [], text: '' });
    const rowsOut = [];
    for (const body of buildDryRunChunks(ensureChunks())) {
      try {
        const res = await fetch(WEB_APP_URL, {
          method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(body),
        });
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch { /* non-JSON = not a success */ }
        if (!(res.ok && json?.success && Number.isFinite(Number(json.wouldDelete)))) {
          const raw = String(json?.error || json?.message || text || res.status);
          const notReady = /unknown action|not allowed|allowlist|importExamRecords/i.test(raw) || res.status === 400 || res.status === 404;
          setDryRun({ state: 'error', rows: rowsOut, text: notReady
            ? 'နောက်ကွယ် (GAS) တွင် သွင်းယူမှု စနစ် မတင်ရသေးပါ — ဘာမျှ မသွင်းရသေးပါ။'
            : `အကြိုစစ်ဆေးမှု မအောင်မြင်ပါ — ${raw.slice(0, 200)}။ ဘာမျှ မသွင်းရသေးပါ။` });
          return;
        }
        rowsOut.push({ grade: body.Grade, examName: body.Exam_Name, wouldDelete: Number(json.wouldDelete) });
        setDryRun({ state: 'checking', rows: [...rowsOut], text: '' });
      } catch (err) {
        setDryRun({ state: 'error', rows: rowsOut, text: `ချိတ်ဆက်မှု မအောင်မြင်ပါ — ${err?.message || ''}။ ဘာမျှ မသွင်းရသေးပါ။` });
        return;
      }
    }
    setDryRun({ state: 'ok', rows: rowsOut, text: '' });
  };

  const sendChunks = async (onlyIndexes) => {
    if ((!(payload?.rows || []).length && !chunksRef.current) || sending) return;
    const chunks = ensureChunks();
    setSending(true);
    const results = chunkResults ? [...chunkResults] : chunks.map((_, i) => ({ index: i, state: 'pending', text: 'မပို့ရသေး' }));
    const todo = onlyIndexes || chunks.map((_, i) => i);
    for (const i of todo) {
      try {
        const res = await fetch(WEB_APP_URL, {
          method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(chunks[i]),
        });
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch { /* non-JSON = not a success */ }
        if (res.ok && json?.success) {
          if (json.backupSheet) setBackupSheet(String(json.backupSheet));
          const detail = ['replaced', 'inserted', 'updated', 'unchanged'].filter((k) => json[k] !== undefined)
            .map((k) => `${k} ${json[k]}`).join(' · ');
          const rejected = Array.isArray(json.rejected) && json.rejected.length ? ` · ပယ်ချခံရ ${json.rejected.length}` : '';
          results[i] = { index: i, state: 'ok', text: `အောင်မြင် — အတန်း ${chunks[i].Grade} · ${chunks[i].Exam_Name} (${chunks[i].records.length} ကြောင်း)${detail ? ` · ${detail}` : ''}${rejected}` };
        } else {
          const raw = String(json?.error || json?.message || text || res.status);
          const notReady = /unknown action|not allowed|allowlist|importExamRecords/i.test(raw) || res.status === 400 || res.status === 404;
          results[i] = {
            index: i, state: 'error',
            text: notReady
              ? 'နောက်ကွယ် (GAS) တွင် သွင်းယူမှု စနစ် မတင်ရသေးပါ — ဘာမျှ မသွင်းရသေးပါ။'
              : `မအောင်မြင်ပါ — ${raw.slice(0, 200)}`,
          };
          setChunkResults([...results]);
          break; // stop: later chunks stay visibly unsent, no silent partial run
        }
      } catch (err) {
        results[i] = { index: i, state: 'error', text: `ချိတ်ဆက်မှု မအောင်မြင်ပါ — ${err?.message || ''}` };
        setChunkResults([...results]);
        break;
      }
      setChunkResults([...results]);
    }
    setSending(false);
  };

  const unsent = (chunkResults || []).filter((c) => c.state !== 'ok').map((c) => c.index);
  const allOk = chunkResults?.length > 0 && unsent.length === 0;

  return (
    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
      <div style={{ ...S.card, border: '1px dashed rgba(251,191,36,0.3)' }}>
        <p style={{ fontWeight: 900, fontSize: '13px', margin: '0 0 4px' }}>
          စာမေးပွဲ Excel ဖိုင်များ သွင်းရန်
          <InfoTip text="အတန်း/စာမေးပွဲ ဖိုင်များကို တစ်ပြိုင်နက် ရွေးနိုင်သည်။ အရင် အကြိုကြည့်ရှုမှု ပြမည် — အတည်ပြုမှသာ သွင်းမည်။ ကျောင်းသားအသစ် အလိုအလျောက် မဆောက်ပါ၊ မကိုက်သူများကို စာရင်းပြပြီး ချန်ထားမည်။" />
        </p>
        {fileNames.length > 0 && <p style={S.muted}>{fileNames.join(' · ')}</p>}
        <input ref={fileRef} type="file" accept=".xlsx" multiple onChange={handleFiles} style={{ display: 'none' }} />
        <button onClick={() => fileRef.current?.click()} disabled={busy}
          style={{ ...S.btn, marginTop: '10px', background: '#fbbf24', color: '#0a0f1e', opacity: busy ? 0.5 : 1 }}>
          {busy ? 'ဖတ်နေသည်…' : 'Excel ဖိုင် ရွေးရန်'}
        </button>
        {error && <p style={{ ...S.muted, color: '#f87171', marginTop: '8px' }}>{error}</p>}
      </div>

      {records && (
        <>
          {warnings.length > 0 && (
            <div style={{ ...S.card, border: '1px solid rgba(251,191,36,0.3)' }}>
              <p style={{ fontWeight: 900, fontSize: '12px', color: '#fbbf24', margin: '0 0 6px' }}>သတိပေးချက်များ ({warnings.length})</p>
              {warnings.map((w, i) => <p key={i} style={S.muted}>• {typeof w === 'string' ? w : (w.message || JSON.stringify(w))}</p>)}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: '8px' }}>
            {groups.map((g) => (
              <div key={`${g.grade}|${g.examName}`} style={S.card}>
                <p style={{ fontWeight: 900, fontSize: '12px', margin: '0 0 2px', wordBreak: 'break-word' }}>အတန်း {g.grade}</p>
                <p style={{ ...S.muted, marginBottom: '6px' }}>{g.examName}</p>
                <p style={{ fontWeight: 900, fontSize: '18px', margin: 0 }}>{g.total} <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)' }}>ဦး</span></p>
                <p style={S.muted}>ကိုက်ညီ {g.matched} · သံသယ {g.ambiguous} · မကိုက်ညီ {g.unmatched}{g.absent ? ` · မဖြေ ${g.absent} ဘာသာ` : ''}</p>
              </div>
            ))}
          </div>

          <div style={S.card}>
            <p style={{ fontWeight: 900, fontSize: '12px', margin: '0 0 8px' }}>စုစုပေါင်း အရေအတွက်</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <span style={S.chip}>မှတ်တမ်း {counts.records ?? effective.length}</span>
              <span style={S.chip}>သွင်းမည့် ကြောင်း {counts.rows ?? payload?.rows?.length ?? 0}</span>
              <span style={{ ...S.chip, color: STATUS_COLOR.matched }}>ကိုက်ညီ {counts.matched ?? 0}</span>
              <span style={{ ...S.chip, color: STATUS_COLOR.ambiguous }}>သံသယရှိ {counts.ambiguous ?? 0}</span>
              <span style={{ ...S.chip, color: STATUS_COLOR.unmatched }}>မကိုက်ညီ {counts.unmatched ?? 0}</span>
              <span style={S.chip}>ထပ်နေ {counts.duplicate ?? 0}</span>
              <span style={S.chip}>စုစုပေါင်း မကိုက် {counts.checksumMismatch ?? 0}</span>
              {(counts.blocked ?? 0) > 0 && <span style={{ ...S.chip, color: '#f87171', fontWeight: 900 }}>ပိတ်ထားသည် (မသွင်းပါ) {counts.blocked} ဦး</span>}
              <span style={S.chip}>မဖြေ ဘာသာ {counts.absentSubjects ?? 0}</span>
              {existingKeys
                ? <><span style={S.chip}>အသစ် {counts.newRows ?? 0} ကြောင်း</span><span style={S.chip}>ပြင်မည် {counts.updateRows ?? 0} ကြောင်း</span></>
                : <span style={{ ...S.chip, color: '#fbbf24' }}>အသစ်/ပြင်မည် — မသိရသေး</span>}
            </div>
            {existingNote && <p style={{ ...S.muted, color: '#fbbf24', marginTop: '8px' }}>{existingNote}</p>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: '8px' }}>
            <div><label style={S.label}>အတန်း</label>
              <select value={fGrade} onChange={(e) => { setFGrade(e.target.value); setShown(PAGE); }} style={S.select}>
                <option value="" style={{ background: '#0a0f1e' }}>အားလုံး</option>
                {grades.map((g) => <option key={g} value={g} style={{ background: '#0a0f1e' }}>အတန်း {g}</option>)}
              </select></div>
            <div><label style={S.label}>စာမေးပွဲ</label>
              <select value={fExam} onChange={(e) => { setFExam(e.target.value); setShown(PAGE); }} style={S.select}>
                <option value="" style={{ background: '#0a0f1e' }}>အားလုံး</option>
                {exams.map((x) => <option key={x} value={x} style={{ background: '#0a0f1e' }}>{x}</option>)}
              </select></div>
            <div><label style={S.label}>အခြေအနေ</label>
              <select value={fStatus} onChange={(e) => { setFStatus(e.target.value); setShown(PAGE); }} style={S.select}>
                <option value="" style={{ background: '#0a0f1e' }}>အားလုံး</option>
                <option value="matched" style={{ background: '#0a0f1e' }}>ကိုက်ညီ</option>
                <option value="ambiguous" style={{ background: '#0a0f1e' }}>သံသယရှိ</option>
                <option value="unmatched" style={{ background: '#0a0f1e' }}>မကိုက်ညီ</option>
                <option value="flagged" style={{ background: '#0a0f1e' }}>အလံတပ်ထား</option>
              </select></div>
          </div>

          <p style={S.muted}>{filtered.length} ဦး ပြထားသည်</p>
          {filtered.slice(0, shown).map((r) => {
            const status = r.match?.status || 'unmatched';
            const flags = recordFlags(r);
            return (
              <div key={r.key} style={{ ...S.card, padding: '11px 12px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <span style={{ fontWeight: 900, fontSize: '13px', wordBreak: 'break-word', minWidth: 0 }}>{r.name}</span>
                  <span style={{ ...S.chip, color: STATUS_COLOR[status], fontWeight: 900 }}>{STATUS_MY[status] || status}</span>
                  {flags.map((f) => <span key={String(f)} style={{ ...S.chip, color: '#fbbf24' }}>{flagLabel(f)}</span>)}
                </div>
                <p style={{ ...S.muted, marginTop: '4px' }}>
                  အတန်း {r.grade}{r.classSection ? ` · ${r.classSection}` : ''} · {r.examName}
                  {r.stream ? ` · ${r.stream}` : ''}{r.seatNo ? ` · ခုံ ${r.seatNo}` : ''}
                  {r.schoolHostel ? ` · ${r.schoolHostel}` : ''}{r.previousSchool ? ` · ${r.previousSchool}` : ''}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                  {Object.entries(r.subjects || {}).map(([sub, v]) => (
                    <span key={sub} style={{ ...S.chip, ...(v?.absent ? { color: '#f87171', fontWeight: 900 } : {}) }}>
                      {sub} {v?.absent ? 'မဖြေ' : `${v?.score ?? '—'} ${subjectGradeLetter(v?.score, v?.max) || ''}`}
                    </span>
                  ))}
                  <span style={{ ...S.chip, fontWeight: 900, color: '#60a5fa' }}>
                    စုစုပေါင်း {r.total}/{r.maxTotal} {overallGradeLetter(r.total, r.maxTotal) || ''}
                  </span>
                  {r.failCount > 0 && <span style={{ ...S.chip, color: '#f87171' }}>ကျ {r.failCount} ဘာသာ</span>}
                  {r.rank !== undefined && r.rank !== null && r.rank !== '' && <span style={{ ...S.chip, color: '#fbbf24' }}>အဆင့် {r.rank}</span>}
                </div>
                {r.match?.studentId && <p style={{ ...S.muted, marginTop: '5px' }}>{r.match.studentName || ''} · {r.match.studentId}{corroborationText(r.match) ? ` · ${corroborationText(r.match)}` : ''}</p>}
                {status === 'ambiguous' && (
                  <div style={{ marginTop: '8px' }}>
                    <label style={S.label}>မည်သူ့ မှတ်တမ်း ဖြစ်သနည်း</label>
                    <select value={resolutions[r.key] || ''} style={S.select}
                      onChange={(e) => { setResolutions((p) => ({ ...p, [r.key]: e.target.value })); setConfirming(false); setDryRun(null); chunksRef.current = null; setImportId(''); }}>
                      <option value="" style={{ background: '#0a0f1e' }}>— မရွေးရသေး (ချန်ထားမည်) —</option>
                      {(r.match?.candidates || []).map((c) => (
                        <option key={candId(c)} value={candId(c)} style={{ background: '#0a0f1e' }}>
                          {candName(c)} · {candId(c)}{candExtra(c) ? ` · ${candExtra(c)}` : ''}
                        </option>
                      ))}
                      <option value="skip" style={{ background: '#0a0f1e' }}>ချန်ထားမည်</option>
                    </select>
                  </div>
                )}
                {(status === 'unmatched' || r.match?.manual) && r.manualKey && (
                  <div style={{ marginTop: '8px' }}>
                    <label style={S.label}>အမည်စာလုံးပေါင်း ကွဲနေပါက ကျောင်းသားစာရင်းမှ ရွေးပါ (အမည်တူ မှတ်တမ်းအားလုံးသို့ သက်ရောက်မည်)</label>
                    <select value={manualChoices[r.manualKey] || ''} style={S.select}
                      onChange={(e) => { setManualChoices((p) => ({ ...p, [r.manualKey]: e.target.value })); setConfirming(false); setDryRun(null); chunksRef.current = null; setImportId(''); }}>
                      <option value="" style={{ background: '#0a0f1e' }}>— မရွေးရသေး (ချန်ထားမည်) —</option>
                      {directory.filter((x) => String(x.grade) === String(r.grade)).map((x) => (
                        <option key={x.studentId} value={x.studentId} style={{ background: '#0a0f1e' }}>
                          {x.name} · {x.studentId}{x.section ? ` · ${x.section}` : ''}{x.inactive ? ' · Inactive' : ''}
                        </option>
                      ))}
                    </select>
                    {r.manualDuplicate && <p style={{ ...S.muted, color: '#f87171', fontWeight: 900, marginTop: '5px' }}>⚠ ရွေးထားသူ ({r.manualChoiceName}) သည် ဤစာမေးပွဲတွင် ကိုက်ညီပြီး ဖြစ်သောကြောင့် ဤမှတ်တမ်းကို မသွင်းပါ — နှစ်ခါ မသွင်းမိစေရန် ပိတ်ထားသည်။</p>}
                    {r.match?.manual && <p style={{ ...S.muted, color: '#34d399', marginTop: '5px' }}>ကိုယ်တိုင် ချိတ်ထားသည် — အမည်တူ မှတ်တမ်းအားလုံး ကိုက်ညီသွားပါပြီ။ ပြန်ဖြုတ်လိုပါက အပေါ်ဆုံး ရွေးချယ်မှုကို ရွေးပါ။</p>}
                  </div>
                )}
                {sourceText(r) && <p style={{ ...S.muted, marginTop: '5px', fontSize: '10px' }}>{sourceText(r)}</p>}
              </div>
            );
          })}
          {filtered.length > shown && (
            <button onClick={() => setShown((n) => n + PAGE)} style={{ ...S.btn, background: 'rgba(255,255,255,0.06)', color: '#fff' }}>
              နောက်ထပ် ပြရန် ({filtered.length - shown} ဦး ကျန်)
            </button>
          )}

          {!confirming && !chunkResults && (
            <button onClick={runDryRun} disabled={!payload?.rows?.length}
              style={{ ...S.btn, background: '#34d399', color: '#0a0f1e', opacity: payload?.rows?.length ? 1 : 0.4 }}>
              သွင်းရန် အတည်ပြုမည်
            </button>
          )}

          {confirming && !chunkResults && (
            <div style={{ ...S.card, border: '1px solid rgba(52,211,153,0.4)' }}>
              <p style={{ fontWeight: 900, fontSize: '13px', margin: '0 0 6px' }}>အတည်ပြုချက်</p>
              <p style={{ ...S.muted, fontSize: '12px', color: 'rgba(255,255,255,0.7)' }}>
                ကိုက်ညီသူ {(counts.matched ?? 0) - (counts.blocked ?? 0)} ဦး၏ {counts.rows ?? payload?.rows?.length ?? 0} ကြောင်းကို သွင်းမည်
                {existingKeys ? ` (အသစ် ${counts.newRows ?? 0} · ပြင်မည် ${counts.updateRows ?? 0})` : ' (အသစ်/ပြင်မည့် အရေအတွက် မသိရသေး)'}။
                သံသယရှိ {counts.ambiguous ?? 0} ဦးနှင့် မကိုက်ညီ {counts.unmatched ?? 0} ဦးကို ချန်ထားမည် — ကျောင်းသားအသစ် မဆောက်ပါ။{(counts.blocked ?? 0) > 0 ? ` စုစုပေါင်း မကိုက်သူ/အမှတ် ပုံမှန်မဟုတ်သူ ${counts.blocked} ဦးကို လုံးဝ မသွင်းပါ — ဖိုင်ပြင်ပြီး ပြန်ဖတ်ပါ။` : ''}
                သွင်းပြီးသည်နှင့် ကျောင်းသားများ ချက်ချင်း မြင်ရမည် (သီးခြား ထုတ်ပြန်မှု အဆင့် မရှိပါ)။
              </p>
              <p style={{ ...S.muted, fontSize: '12px', color: '#fbbf24', marginTop: '6px' }}>
                ⚠ အစားထိုး ပြင်ဆင်မှု — ဤဖိုင်များပါ ပညာသင်နှစ်/စာမေးပွဲ/အတန်း အလိုက် ရှိပြီးသား မှတ်တမ်းအဟောင်းများကို အရင် အရန်သိမ်းပြီး (backup) ဖျက်ကာ အသစ်ဖြင့် အစားထိုးမည်။ မေလ/ဇူလိုင်လ အဟောင်းများလည်း ပါဝင်သည်။ မကိုက်ညီ၍ ချန်ထားသူများ၏ အဟောင်းမှတ်တမ်းများလည်း ဤအတိုင်းအတာအတွင်း ဖယ်ရှားခံရမည် (backup တွင်သာ ကျန်မည်)။ ဤဖိုင်များ မပါသော အတန်း/စာမေးပွဲများကို မထိပါ။
              </p>
              {(() => {
                const have = new Set(groups.map((g) => `${g.grade}|${g.examName}`));
                const missing = ['10', '11', '12'].flatMap((g) => EXAM_IMPORT_EXAMS
                  .filter((e) => !have.has(`${g}|${e.examName}`)).map((e) => `အတန်း ${g} ${e.examName}`));
                return missing.length > 0 && (
                  <p style={{ ...S.muted, fontSize: '12px', color: '#fbbf24', marginTop: '6px' }}>
                    ⚠ ဤဖိုင်များတွင် မပါသော အတန်း/စာမေးပွဲ {missing.length} ခု ရှိသည် ({missing.join(' · ')}) — ၎င်းတို့၏ မှတ်တမ်းအဟောင်းများကို မထိပါ။
                  </p>
                );
              })()}
              <div style={{ marginTop: '8px' }}>
                <p style={{ fontWeight: 900, fontSize: '12px', margin: '0 0 5px' }}>အကြိုစစ်ဆေးမှု — ဖယ်ရှားခံရမည့် မှတ်တမ်းအဟောင်း</p>
                {(dryRun?.rows || []).map((d) => (
                  <p key={`${d.grade}|${d.examName}`} style={{ ...S.muted, fontSize: '12px', color: 'rgba(255,255,255,0.75)' }}>
                    အတန်း {d.grade} · {d.examName} — အဟောင်း {d.wouldDelete} ကြောင်း ဖယ်ရှားမည်
                  </p>
                ))}
                {dryRun?.state === 'checking' && <p style={{ ...S.muted, fontSize: '12px' }}>စစ်ဆေးနေသည်…</p>}
                {dryRun?.state === 'error' && <p style={{ ...S.muted, fontSize: '12px', color: '#f87171', fontWeight: 900 }}>{dryRun.text}</p>}
                {dryRun?.state === 'ok' && (
                  <p style={{ ...S.muted, fontSize: '12px', color: '#fbbf24' }}>
                    စုစုပေါင်း အဟောင်း {(dryRun.rows || []).reduce((a, d) => a + d.wouldDelete, 0)} ကြောင်း ဖယ်ရှားမည် (backup အရင် သိမ်းမည်)။ အရေအတွက် မမျှော်လင့်ထားပါက မသွင်းပါနှင့်။
                  </p>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
                <button onClick={() => setConfirming(false)} style={{ ...S.btn, background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.6)' }}>မသွင်းသေးပါ</button>
                <button onClick={() => sendChunks()} disabled={sending || dryRun?.state !== 'ok'} style={{ ...S.btn, background: '#34d399', color: '#0a0f1e', opacity: sending || dryRun?.state !== 'ok' ? 0.4 : 1 }}>
                  {sending ? 'သွင်းနေသည်…' : 'အတည်ပြုပြီး သွင်းမည်'}
                </button>
              </div>
            </div>
          )}

          {chunkResults && (
            <div style={{ ...S.card, border: `1px solid ${allOk ? 'rgba(52,211,153,0.4)' : 'rgba(248,113,113,0.4)'}` }}>
              <p style={{ fontWeight: 900, fontSize: '13px', margin: '0 0 6px' }}>
                {allOk ? 'သွင်းယူမှု ပြီးပါပြီ' : 'သွင်းယူမှု မပြီးသေးပါ'}
              </p>
              {importId && <p style={{ ...S.muted, fontSize: '11px' }}>Import ID — {importId}{backupSheet ? ` · Backup — ${backupSheet}` : ''}</p>}
              {chunkResults.map((c) => (
                <p key={c.index} style={{ ...S.muted, color: c.state === 'ok' ? '#34d399' : c.state === 'error' ? '#f87171' : 'rgba(255,255,255,0.45)' }}>
                  အပိုင်း {c.index + 1}/{chunkResults.length} — {c.text}
                </p>
              ))}
              {!allOk && (
                <button onClick={() => sendChunks(unsent)} disabled={sending}
                  style={{ ...S.btn, marginTop: '10px', background: '#fbbf24', color: '#0a0f1e', opacity: sending ? 0.5 : 1 }}>
                  {sending ? 'သွင်းနေသည်…' : 'ကျန်သော အပိုင်းများ ထပ်ပို့ရန်'}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
