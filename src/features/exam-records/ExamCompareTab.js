"use client";
// Class-wise Compare Data (v1.00.20): every student of a grade across
// the selected exams, plus an .xlsx of exactly the shown compare.
// Logic lives in src/lib/examCompare.js (pure, tested). Data is the
// same read-only getData Exam_Records the Excel import tab already
// makes — no GAS change, no new permission: this tab only appears on
// pages whose existing gate (management or Can_Record_Exam) already
// gives the same exam data. No horizontal scroll anywhere: dropdowns,
// wrapping exam chips tapped themselves, compact student cards; only
// the exported file is wide.
import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { WEB_APP_URL } from '@/lib/api';
import { personMatchRow } from '@/lib/personSearch';
import {
  buildCompare, subjectTrack, sortCompare, buildExportRows, compareFilename,
  compareYears, compareGrades, compareSections, compareExams, compareSubjects,
  examShort, subjectLabel, fmtSigned, fmtRankDiff, COMPARE_SORTS,
} from '@/lib/examCompare';

const PAGE = 60;
const S = {
  card: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '12px', minWidth: 0 },
  label: { display: 'block', fontSize: '11px', color: 'rgba(255,255,255,0.45)', marginBottom: '5px' },
  select: { width: '100%', maxWidth: '100%', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '9px 12px', color: '#fff', fontSize: '13px', outline: 'none', boxSizing: 'border-box', cursor: 'pointer' },
  input: { width: '100%', maxWidth: '100%', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '9px 12px', color: '#fff', fontSize: '13px', outline: 'none', boxSizing: 'border-box' },
  muted: { fontSize: '11px', color: 'rgba(255,255,255,0.45)', margin: 0, lineHeight: 1.6, wordBreak: 'break-word' },
};
const opt = { background: '#0a0f1e' };
const diffColor = (n) => (n === null || n === undefined || n === 0 ? 'rgba(255,255,255,0.45)' : n > 0 ? '#34d399' : '#f87171');

export default function ExamCompareTab({ students }) {
  const [rows, setRows] = useState(null); // null = loading
  const [error, setError] = useState('');
  const [year, setYear] = useState('');
  const [grade, setGrade] = useState('');
  const [section, setSection] = useState('');
  const [picked, setPicked] = useState(null); // null = all available
  const [subject, setSubject] = useState('');
  const [sortId, setSortId] = useState('rank');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(WEB_APP_URL, {
          method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'getData', sheetName: 'Exam_Records' }),
        });
        const json = await res.json();
        if (!res.ok || !json.success || !Array.isArray(json.data)) throw new Error('read failed');
        if (alive) setRows(json.data);
      } catch {
        if (alive) { setRows([]); setError('စာမေးပွဲမှတ်တမ်းများကို ဖတ်မရပါ — စာမျက်နှာကို ပြန်ဖွင့်ပြီး ထပ်ကြိုးစားပါ။'); }
      }
    })();
    return () => { alive = false; };
  }, []);

  const years = useMemo(() => compareYears(rows || []), [rows]);
  const effYear = year || years[0] || '';
  const grades = useMemo(() => compareGrades(rows || [], effYear), [rows, effYear]);
  const effGrade = grades.includes(grade) ? grade : (grades.includes('12') ? '12' : grades[grades.length - 1] || '');
  const sections = useMemo(() => compareSections(rows || [], effYear, effGrade), [rows, effYear, effGrade]);
  const effSection = sections.includes(section) ? section : '';
  const available = useMemo(() => compareExams(rows || [], effYear, effGrade), [rows, effYear, effGrade]);
  const exams = useMemo(
    () => (picked === null ? available : available.filter((e) => picked.includes(e))),
    [picked, available],
  );
  const subjects = useMemo(() => compareSubjects(rows || [], effYear, effGrade), [rows, effYear, effGrade]);
  const effSubject = subjects.includes(subject) ? subject : '';

  const cmp = useMemo(
    () => buildCompare(rows || [], { year: effYear, grade: effGrade, section: effSection, exams }),
    [rows, effYear, effGrade, effSection, exams],
  );

  // Universal search over the directory row already loaded by the page
  // (father/mother/phone/town/…), plus the exam row's own identity.
  const directory = useMemo(() => {
    const m = new Map();
    (students || []).forEach((s) => {
      [s['Enrollment No.'], s['Enrollment Number'], s.Student_ID].forEach((k) => {
        if (k) m.set(String(k).trim(), s);
      });
    });
    return m;
  }, [students]);

  const visible = useMemo(() => {
    const q = query.trim();
    const filtered = !q ? cmp.students : cmp.students.filter((s) =>
      personMatchRow(directory.get(s.id) || {}, q, { extraFields: [s.name, s.id, s.section, s.stream] }));
    return sortCompare(filtered, sortId, cmp.exams);
  }, [cmp, query, sortId, directory]);

  useEffect(() => { setShown(PAGE); }, [effYear, effGrade, effSection, effSubject, sortId, query, exams.length]);

  const toggleExam = (exam) => {
    const cur = picked === null ? available : picked;
    setPicked(cur.includes(exam) ? cur.filter((e) => e !== exam) : [...cur, exam]);
  };

  const exportXlsx = () => {
    const meta = { year: effYear, grade: effGrade, section: effSection, subject: effSubject, exams: cmp.exams };
    const { aoa, header } = buildExportRows(visible, cmp.exams, meta);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = header.map((h, i) => ({ wch: i === 1 ? 24 : i === 2 ? 16 : Math.max(10, String(h).length + 4) }));
    ws['!freeze'] = { xSplit: 5, ySplit: 6 };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Compare');
    XLSX.writeFile(wb, compareFilename(meta));
  };

  if (rows === null) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: '50px 0' }}><div style={{ width: '30px', height: '30px', border: '3px solid rgba(255,255,255,0.1)', borderTop: '3px solid #fbbf24', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /></div>;
  }
  if (error) return <div style={{ ...S.card, marginTop: '10px', color: '#f87171', fontSize: '13px' }}>{error}</div>;
  if (!years.length) return <div style={{ ...S.card, marginTop: '10px', textAlign: 'center', color: 'rgba(255,255,255,0.4)', fontSize: '13px' }}>စာမေးပွဲ မှတ်တမ်း မရှိသေးပါ — အမှတ်များ သွင်းပြီးမှ နှိုင်းယှဉ်နိုင်ပါမည်။</div>;

  return (
    <div style={{ marginTop: '10px', minWidth: 0 }}>
      <style>{`.ss-cmp-filters{display:grid;grid-template-columns:1fr 1fr;gap:8px}
        .ss-cmp-cards{display:grid;grid-template-columns:1fr;gap:8px}
        .ss-cmp-exams{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:6px}
        @media(min-width:900px){.ss-cmp-filters{grid-template-columns:repeat(4,1fr)}.ss-cmp-cards{grid-template-columns:1fr 1fr}}
        @media(min-width:1400px){.ss-cmp-cards{grid-template-columns:1fr 1fr 1fr}}`}</style>

      <div className="ss-cmp-filters">
        <div><label style={S.label}>ပညာသင်နှစ်</label>
          <select aria-label="ပညာသင်နှစ်" value={effYear} onChange={(e) => { setYear(e.target.value); setPicked(null); }} style={S.select}>
            {years.map((y) => <option key={y} value={y} style={opt}>{y}</option>)}
          </select></div>
        <div><label style={S.label}>အတန်း</label>
          <select aria-label="အတန်း" value={effGrade} onChange={(e) => { setGrade(e.target.value); setSection(''); setPicked(null); }} style={S.select}>
            {grades.map((g) => <option key={g} value={g} style={opt}>Grade {g}</option>)}
          </select></div>
        <div><label style={S.label}>အခန်း</label>
          <select aria-label="အခန်း" value={effSection} onChange={(e) => setSection(e.target.value)} style={S.select}>
            <option value="" style={opt}>အခန်းအားလုံး</option>
            {sections.map((s) => <option key={s} value={s} style={opt}>{s}</option>)}
          </select></div>
        <div><label style={S.label}>ဘာသာရပ်</label>
          <select aria-label="ဘာသာရပ်" value={effSubject} onChange={(e) => setSubject(e.target.value)} style={S.select}>
            <option value="" style={opt}>အားလုံး အကျဉ်းချုပ်</option>
            {subjects.map((s) => <option key={s} value={s} style={opt}>{subjectLabel(s)}</option>)}
          </select></div>
        <div><label style={S.label}>စဉ်ပုံ</label>
          <select aria-label="စဉ်ပုံ" value={sortId} onChange={(e) => setSortId(e.target.value)} style={S.select}>
            {COMPARE_SORTS.map((s) => <option key={s.id} value={s.id} style={opt}>{s.label}</option>)}
          </select></div>
        <div><label style={S.label}>ရှာရန်</label>
          <input aria-label="ရှာရန်" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="အမည် / Enrollment / မိဘ / မြို့ …" style={S.input} /></div>
      </div>

      <label style={{ ...S.label, marginTop: '10px' }}>နှိုင်းမည့် စာမေးပွဲများ (နှိပ်၍ ရွေး/ဖြုတ်)</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {available.map((exam) => {
          const on = exams.includes(exam);
          return (
            <button key={exam} onClick={() => toggleExam(exam)} aria-pressed={on}
              style={{ border: `1px solid ${on ? '#fbbf24' : 'rgba(255,255,255,0.15)'}`, background: on ? '#fbbf24' : 'rgba(255,255,255,0.05)', color: on ? '#0a0f1e' : 'rgba(255,255,255,0.55)', borderRadius: '99px', padding: '7px 14px', fontSize: '12px', fontWeight: 900, cursor: 'pointer' }}>
              {examShort(exam)}
            </button>
          );
        })}
        {!available.length && <p style={S.muted}>ဤအတန်းအတွက် စာမေးပွဲ မှတ်တမ်း မရှိသေးပါ။</p>}
      </div>

      {!exams.length ? (
        <div style={{ ...S.card, marginTop: '12px', textAlign: 'center', color: 'rgba(255,255,255,0.4)', fontSize: '13px' }}>နှိုင်းရန် စာမေးပွဲ အနည်းဆုံး တစ်ခု ရွေးပါ။</div>
      ) : (
        <>
          <div style={{ ...S.card, marginTop: '12px', marginBottom: '8px' }}>
            <p style={{ fontWeight: 900, fontSize: '13px', margin: '0 0 8px' }}>
              Grade {effGrade}{effSection ? ` · အခန်း ${effSection}` : ''} — ကျောင်းသား {cmp.summary.count} ဦး
              {query.trim() ? ` · ရှာတွေ့ ${visible.length} ဦး` : ''}
            </p>
            <div className="ss-cmp-exams">
              {cmp.exams.map((exam) => {
                const p = cmp.summary.perExam[exam];
                return (
                  <div key={exam} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '8px', minWidth: 0 }}>
                    <p style={{ fontWeight: 900, fontSize: '12px', color: '#fbbf24', margin: '0 0 3px' }}>{examShort(exam)}</p>
                    <p style={S.muted}>ဖြေဆိုသူ {p.count} · ပျမ်းမျှ {p.avgPct ?? '—'}%</p>
                    <p style={S.muted}>ဘာသာစုံ အောင် {p.passedAll} ဦး</p>
                    <p style={S.muted}>ဂုဏ်ထူး {p.distinctions} ဘာသာ ({p.distinctionStudents} ဦး)</p>
                  </div>
                );
              })}
            </div>
            <p style={{ ...S.muted, marginTop: '8px' }}>ပြောင်းလဲမှုကို % ဖြင့်သာ နှိုင်းထားပါသည် — မေ /600 နှင့် ကျန်လ /700 စုစုပေါင်း မတူသောကြောင့် ဖြစ်ပါသည်။</p>
          </div>

          <button onClick={exportXlsx} disabled={!visible.length}
            style={{ width: '100%', border: 'none', borderRadius: '12px', padding: '12px', fontSize: '13px', fontWeight: 900, background: '#34d399', color: '#0a0f1e', cursor: visible.length ? 'pointer' : 'default', opacity: visible.length ? 1 : 0.4, marginBottom: '10px' }}>
            📥 Excel ထုတ်ရန် (.xlsx) — ပြထားသည့်အတိုင်း {visible.length} ဦး
          </button>

          {!visible.length ? (
            <div style={{ ...S.card, textAlign: 'center', color: 'rgba(255,255,255,0.4)', fontSize: '13px' }}>
              {query.trim() ? 'ရှာသည်နှင့် ကိုက်ညီသူ မရှိပါ။' : 'ဤရွေးချယ်မှုအတွက် မှတ်တမ်း မရှိပါ။'}
            </div>
          ) : (
            <div className="ss-cmp-cards">
              {visible.slice(0, shown).map((s) => (
                <div key={s.id} style={S.card} data-cmp-student={s.id}>
                  <p style={{ fontWeight: 900, fontSize: '13px', margin: 0, wordBreak: 'break-word' }}>{s.name || '—'}</p>
                  <p style={{ ...S.muted, marginBottom: '8px' }}>
                    {s.id}{s.section ? ` · အခန်း ${s.section}` : ''}{s.stream ? ` · ${s.stream}` : ''}
                  </p>
                  <div className="ss-cmp-exams">
                    {effSubject
                      ? subjectTrack(s, cmp.exams, effSubject).map(({ exam, cell, marksDiff }) => (
                        <div key={exam} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '8px', minWidth: 0 }}>
                          <p style={{ fontWeight: 900, fontSize: '11px', color: '#fbbf24', margin: '0 0 3px' }}>{examShort(exam)}</p>
                          {!cell ? <p style={S.muted}>—</p> : cell.absent ? (
                            <p style={{ fontWeight: 900, fontSize: '14px', color: '#f87171', margin: 0 }}>မဖြေ</p>
                          ) : (
                            <>
                              <p style={{ fontWeight: 900, fontSize: '15px', margin: 0 }}>{cell.score}<span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.45)' }}>/{cell.max} · {cell.letter}</span></p>
                              {marksDiff !== null && <p style={{ fontSize: '11px', fontWeight: 900, color: diffColor(marksDiff), margin: '2px 0 0' }}>{fmtSigned(marksDiff)} မှတ်</p>}
                            </>
                          )}
                        </div>
                      ))
                      : cmp.exams.map((exam) => {
                        const e = s.exams[exam];
                        const c = s.changes[exam];
                        return (
                          <div key={exam} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '8px', minWidth: 0 }}>
                            <p style={{ fontWeight: 900, fontSize: '11px', color: '#fbbf24', margin: '0 0 3px' }}>{examShort(exam)}</p>
                            {!e ? <p style={S.muted}>—</p> : (
                              <>
                                <p style={{ fontWeight: 900, fontSize: '15px', margin: 0 }}>{e.total}<span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.45)' }}>/{e.max} · {e.pct}%</span></p>
                                <p style={S.muted}>အဆင့် {e.rankRaw || '—'}{e.fails ? ` · ကျ ${e.fails}` : ''}{e.absents ? ` · မဖြေ ${e.absents}` : ''}{e.distinctions ? ` · ⭐${e.distinctions}` : ''}</p>
                                {c && (
                                  <p style={{ fontSize: '11px', fontWeight: 900, margin: '2px 0 0' }}>
                                    <span style={{ color: diffColor(c.pctDiff) }}>{fmtSigned(c.pctDiff)}%</span>
                                    {c.rankDiff !== null && <span style={{ color: diffColor(c.rankDiff) }}> · {fmtRankDiff(c.rankDiff)}</span>}
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          )}
          {visible.length > shown && (
            <button onClick={() => setShown((n) => n + PAGE)}
              style={{ width: '100%', marginTop: '10px', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', padding: '11px', fontSize: '13px', fontWeight: 900, background: 'rgba(255,255,255,0.05)', color: '#fff', cursor: 'pointer' }}>
              နောက်ထပ် ပြရန် ({shown} / {visible.length})
            </button>
          )}
        </>
      )}
    </div>
  );
}
