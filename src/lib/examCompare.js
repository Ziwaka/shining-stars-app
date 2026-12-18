// Class-wise exam Compare Data (v1.00.20) — pure logic, no fetching.
//
// Input is the raw Exam_Records rows the exam pages already load
// (getData Exam_Records, same read as the Excel import tab), so no
// GAS change is needed. One row per student per subject per exam:
// Academic_Year, Exam_Name/Term, Grade, Section, Student_ID, Name,
// Subject, Score, Max_Score, Percentage, Letter_Grade, Result,
// Distinction, Rank, Absent, Stream, Remark.
//
// Rules that matter:
//  - May is /600 (no Social), July/October /700. Totals are shown as
//    stored, but a change between exams is ALWAYS percentage points,
//    never a raw-total difference across different maxima.
//  - မဖြေ (absent) is never a fail and never a fake score: the subject
//    counts in the maximum (official total basis) but adds no marks,
//    and is counted separately from ကျဘာသာ.
//  - Rank is the ONE shared rule (src/lib/examRanking.js, v1.00.24):
//    this exam + grade + stream, fewer fails first (မဖြေ counts, as
//    the school file's ကျဘာသာ does), total desc, ties share a rank
//    (1,2,2,4). A stored rank that disagrees never wins.
//  - A student missing an exam keeps that exam null ("—" in the UI)
//    and the change against it is skipped, never zero-filled.
//  - Letters follow the school rule A>=80 B>=60 C>=40 D<40
//    (src/lib/examDisplay.js), computed from score/max, so a stale
//    stored letter can never disagree with the mark beside it.
import {
  EXAM_CANONICAL_NAMES,
  canonicalExamName,
  normalizeExamSubject,
  isAbsentExamValue,
  examLetterFromPct,
  ABSENT_LABEL,
} from './examDisplay.js';
import { rankByStream, streamFromSubjects } from './examRanking.js';

export const COMPARE_SUBJECT_ORDER = ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio', 'Eco', 'Social'];

export const SUBJECT_LABEL_MY = {
  Myan: 'မြန်မာ', Eng: 'အင်္ဂလိပ်', Maths: 'သင်္ချာ', Chem: 'ဓာတု',
  Phys: 'ရူပ', Bio: 'ဇီဝ', Eco: 'ဘောဂ', Social: 'လူမှုရေး', History: 'သမိုင်း',
};

export const EXAM_SHORT_MY = {
  'May YKH Summer Classes Test': 'မေ',
  'July Chapter End Test': 'ဇူလိုင်',
  'October Midterm Test': 'အောက်တိုဘာ',
  'December Chapter End Test': 'ဒီဇင်ဘာ',
  'February Year End Test': 'ဖေဖော်ဝါရီ',
};

export const examShort = (name) => EXAM_SHORT_MY[name] || String(name || '');
export const subjectLabel = (s) => (SUBJECT_LABEL_MY[s] ? `${SUBJECT_LABEL_MY[s]} (${s})` : String(s || ''));

// Same distinction thresholds the import and bulk entry already use;
// only a fallback when a row carries no stored Distinction value.
const DISTINCTION_PCT = { Myan: 75, Eng: 75, Bio: 75, Eco: 75, Maths: 80, Phys: 80, Chem: 80, Social: 80, History: 75 };

const round1 = (n) => Math.round(n * 10) / 10;
const str = (v) => String(v ?? '').trim();
export const bareGrade = (g) => str(g).replace(/^Grade\s*/i, '');

function normRow(r) {
  if (!r || typeof r !== 'object') return null;
  const subject = normalizeExamSubject(r.Subject);
  const id = str(r.Student_ID || r['Enrollment No.'] || r['Enrollment Number']);
  const exam = canonicalExamName(r.Exam_Name || r['Exam Name'] || r.Term || '');
  if (!subject || !id || !exam) return null;
  return {
    year: str(r.Academic_Year), exam, grade: bareGrade(r.Grade),
    section: str(r.Section), id, name: str(r.Name), subject,
    stream: str(r.Stream), raw: r,
  };
}

const normRows = (rows) => (Array.isArray(rows) ? rows : []).map(normRow).filter(Boolean);

function examOrderIndex(name) {
  const i = EXAM_CANONICAL_NAMES.indexOf(name);
  return i === -1 ? EXAM_CANONICAL_NAMES.length : i;
}
export const sortExamNames = (names) =>
  [...names].sort((a, b) => examOrderIndex(a) - examOrderIndex(b) || String(a).localeCompare(String(b)));

const uniqSorted = (vals, cmp) => [...new Set(vals.filter(Boolean))].sort(cmp);
const gradeCmp = (a, b) => {
  const n = (g) => (g === 'KG' ? 0 : Number(g));
  return (Number.isFinite(n(a)) ? n(a) : 99) - (Number.isFinite(n(b)) ? n(b) : 99) || String(a).localeCompare(String(b));
};

export function compareYears(rows) {
  return uniqSorted(normRows(rows).map((r) => r.year)).reverse(); // newest first
}
export function compareGrades(rows, year) {
  return uniqSorted(normRows(rows).filter((r) => !year || r.year === year).map((r) => r.grade), gradeCmp);
}
export function compareSections(rows, year, grade) {
  return uniqSorted(normRows(rows)
    .filter((r) => (!year || r.year === year) && (!grade || r.grade === bareGrade(grade)))
    .map((r) => r.section));
}
export function compareExams(rows, year, grade) {
  return sortExamNames(uniqSorted(normRows(rows)
    .filter((r) => (!year || r.year === year) && (!grade || r.grade === bareGrade(grade)))
    .map((r) => r.exam)));
}
export function compareSubjects(rows, year, grade) {
  const present = new Set(normRows(rows)
    .filter((r) => (!year || r.year === year) && (!grade || r.grade === bareGrade(grade)))
    .map((r) => r.subject));
  return [
    ...COMPARE_SUBJECT_ORDER.filter((s) => present.has(s)),
    ...[...present].filter((s) => !COMPARE_SUBJECT_ORDER.includes(s)).sort(),
  ];
}

// "58/101" -> 58, 58 -> 58, '' -> null. The stored text itself is
// kept beside it for display; this number only drives ▲▼ and sorting.
export function rankNumber(rank) {
  const m = str(rank).match(/\d+/);
  return m ? Number(m[0]) : null;
}

function subjectCell(r) {
  const raw = r.raw;
  const absent = isAbsentExamValue(raw);
  const max = Number(raw.Max_Score) > 0 ? Number(raw.Max_Score) : 100;
  if (absent) {
    return { score: null, max, pct: null, absent: true, letter: '', fail: false, distinction: false };
  }
  const score = Number(raw.Score);
  if (!Number.isFinite(score) || str(raw.Score) === '') {
    // No mark and no absent marker: treat as no data for the subject,
    // never as 0. Caller drops null cells.
    return null;
  }
  const pct = round1((score / max) * 100);
  const stored = raw.Distinction;
  const distinction = stored === undefined || stored === null || stored === ''
    ? (DISTINCTION_PCT[r.subject] !== undefined && pct >= DISTINCTION_PCT[r.subject])
    : (stored === true || str(stored).toUpperCase() === 'TRUE');
  return {
    score, max, pct, absent: false,
    letter: examLetterFromPct(pct), fail: pct < 40, distinction,
  };
}

// Build the whole compare for one year+grade (+ optional section) and
// the selected exams, in canonical exam order whatever order the
// caller picked them in.
export function buildCompare(rows, opts = {}) {
  const year = str(opts.year);
  const grade = bareGrade(opts.grade);
  const section = str(opts.section);
  const exams = sortExamNames((Array.isArray(opts.exams) ? opts.exams : []).map(canonicalExamName).filter(Boolean));
  const inScope = normRows(rows).filter((r) =>
    (!year || r.year === year) && (!grade || r.grade === grade) && exams.includes(r.exam));

  const byStudent = new Map();
  for (const r of inScope) {
    if (!byStudent.has(r.id)) {
      byStudent.set(r.id, { id: r.id, name: r.name, section: '', stream: '', exams: {}, _secByExam: {} });
    }
    const stu = byStudent.get(r.id);
    if (r.name) stu.name = r.name;
    if (r.stream) stu.stream = r.stream;
    if (r.section) stu._secByExam[r.exam] = r.section;
    if (!stu.exams[r.exam]) stu.exams[r.exam] = { subjects: {}, rankRaw: '' };
    const cell = subjectCell(r);
    // First row wins per subject: a duplicated sheet row must never
    // double a total.
    if (cell && !stu.exams[r.exam].subjects[r.subject]) stu.exams[r.exam].subjects[r.subject] = cell;
    const rank = r.raw.Rank ?? r.raw.Class_Rank;
    if (str(rank) && !stu.exams[r.exam].rankRaw) stu.exams[r.exam].rankRaw = str(rank);
  }

  let students = [...byStudent.values()].map((stu) => {
    // Section/stream shown (and filtered) are the latest selected
    // exam's, so a student who moved section sits where they are now.
    for (let i = exams.length - 1; i >= 0; i--) {
      if (stu._secByExam[exams[i]]) { stu.section = stu._secByExam[exams[i]]; break; }
    }
    delete stu._secByExam;
    for (const exam of exams) {
      const e = stu.exams[exam];
      if (!e || !Object.keys(e.subjects).length) { stu.exams[exam] = null; continue; }
      const cells = Object.values(e.subjects);
      e.total = cells.reduce((s, c) => s + (c.score || 0), 0);
      e.max = cells.reduce((s, c) => s + c.max, 0);
      e.pct = e.max > 0 ? round1((e.total / e.max) * 100) : null;
      e.fails = cells.filter((c) => c.fail).length;
      e.absents = cells.filter((c) => c.absent).length;
      e.distinctions = cells.filter((c) => c.distinction).length;
      e.rank = null; // shared rule below, whole cohort
    }
    return stu;
  }).filter((s) => exams.some((e) => s.exams[e]));

  // Shared ranks over the WHOLE grade cohort, before any section
  // filter — a section view must still show grade ranks.
  for (const exam of exams) {
    const entries = students.filter((stu) => stu.exams[exam]).map((stu) => {
      const e = stu.exams[exam];
      const fromSubs = streamFromSubjects(e.subjects);
      return {
        id: stu.id, name: stu.name, total: e.total,
        failCount: e.fails + e.absents,
        stream: fromSubs !== 'General' ? fromSubs : (['Bio', 'Eco'].includes(stu.stream) ? stu.stream : 'General'),
      };
    });
    const byId = new Map(students.map((stu) => [stu.id, stu]));
    Object.values(rankByStream(entries)).forEach((list) => list.forEach((e) => {
      const ex = byId.get(e.id).exams[exam];
      ex.rank = e.rank; ex.cohortSize = list.length; ex.rankRaw = String(e.rank);
    }));
  }
  students.forEach((stu) => {
      // Change vs the PREVIOUS SELECTED exam only. Either side missing
      // -> null (skipped), never compared across a gap silently.
      stu.changes = {};
      exams.forEach((exam, i) => {
        if (i === 0) { stu.changes[exam] = null; return; }
        const cur = stu.exams[exam];
        const prev = stu.exams[exams[i - 1]];
        if (!cur || !prev || cur.pct === null || prev.pct === null) { stu.changes[exam] = null; return; }
        stu.changes[exam] = {
          prevExam: exams[i - 1],
          pctDiff: round1(cur.pct - prev.pct), // percentage points — the only honest May/600 vs /700 change
          // Positive = moved UP the list (rank 10 -> 4 is +6, ▲6).
          rankDiff: cur.rank !== null && prev.rank !== null ? prev.rank - cur.rank : null,
        };
      });
  });

  if (section) students = students.filter((s) => s.section === section);

  const perExam = {};
  for (const exam of exams) {
    const present = students.map((s) => s.exams[exam]).filter(Boolean);
    perExam[exam] = {
      count: present.length,
      avgPct: present.length ? round1(present.reduce((a, e) => a + (e.pct || 0), 0) / present.length) : null,
      passedAll: present.filter((e) => e.fails === 0 && e.absents === 0).length,
      distinctions: present.reduce((a, e) => a + e.distinctions, 0),
      distinctionStudents: present.filter((e) => e.distinctions > 0).length,
    };
  }
  return { exams, students, summary: { count: students.length, perExam } };
}

// One subject across the selected exams for one student. Marks change
// only when both sides were actually sat (same /100 basis per subject,
// so a marks difference here is honest, unlike exam totals).
export function subjectTrack(student, exams, subject) {
  return exams.map((exam, i) => {
    const cell = student?.exams?.[exam]?.subjects?.[subject] || null;
    let marksDiff = null;
    if (i > 0 && cell && !cell.absent) {
      const prev = student?.exams?.[exams[i - 1]]?.subjects?.[subject] || null;
      if (prev && !prev.absent) marksDiff = cell.score - prev.score;
    }
    return { exam, cell, marksDiff };
  });
}

export const COMPARE_SORTS = [
  { id: 'rank', label: 'နောက်ဆုံးစာမေးပွဲ အဆင့်အလိုက်' },
  { id: 'up', label: '% အတက်ဆုံး အရင်' },
  { id: 'down', label: '% အကျဆုံး အရင်' },
  { id: 'name', label: 'အမည်အလိုက်' },
  { id: 'enrollment', label: 'Enrollment အလိုက်' },
];

// The change a sort reads: the LAST selected exam's change. A student
// with no such change sorts last in both directions, never as 0.
export function latestChange(student, exams) {
  if (!exams.length) return null;
  return student?.changes?.[exams[exams.length - 1]] || null;
}

export function sortCompare(students, sortId, exams) {
  const list = [...(Array.isArray(students) ? students : [])];
  const last = exams[exams.length - 1];
  const byName = (a, b) => String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id));
  if (sortId === 'name') return list.sort(byName);
  if (sortId === 'enrollment') return list.sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }) || byName(a, b));
  if (sortId === 'up' || sortId === 'down') {
    const dir = sortId === 'up' ? -1 : 1;
    return list.sort((a, b) => {
      const ca = latestChange(a, exams);
      const cb = latestChange(b, exams);
      if (!ca && !cb) return byName(a, b);
      if (!ca) return 1;
      if (!cb) return -1;
      return dir * (ca.pctDiff - cb.pctDiff) || byName(a, b);
    });
  }
  // Default: latest selected exam's official rank; no rank / missing
  // that exam goes last, ordered by that exam's % where there is one.
  return list.sort((a, b) => {
    const ea = last ? a.exams[last] : null;
    const eb = last ? b.exams[last] : null;
    const ra = ea && ea.rank !== null ? ea.rank : null;
    const rb = eb && eb.rank !== null ? eb.rank : null;
    if (ra !== null && rb !== null && ra !== rb) return ra - rb;
    if (ra !== null && rb === null) return -1;
    if (ra === null && rb !== null) return 1;
    const pa = ea && ea.pct !== null ? ea.pct : -1;
    const pb = eb && eb.pct !== null ? eb.pct : -1;
    return pb - pa || byName(a, b);
  });
}

export const fmtSigned = (n, suffix = '') =>
  n === null || n === undefined ? '—' : `${n > 0 ? '+' : ''}${n}${suffix}`;
export const fmtRankDiff = (d) =>
  d === null || d === undefined ? '—' : d > 0 ? `▲${d}` : d < 0 ? `▼${Math.abs(d)}` : '—0';

// ── Export ──────────────────────────────────────────────────────────
// Array-of-arrays for XLSX.utils.aoa_to_sheet: title rows, a two-row
// header (exam name over its fields), then exactly the students given
// (the caller passes the filtered + sorted list, so the file is the
// shown compare). The file may be wide; the app screen never is.
export function buildExportRows(students, exams, opts = {}) {
  const subject = str(opts.subject);
  const title = [
    `Shining Stars — စာမေးပွဲ နှိုင်းယှဉ်စာရင်း (Compare Data)`,
    [
      opts.year ? `ပညာသင်နှစ် ${opts.year}` : '',
      opts.grade ? `Grade ${bareGrade(opts.grade)}` : '',
      opts.section ? `အခန်း ${opts.section}` : 'အခန်းအားလုံး',
      subject ? `ဘာသာရပ် ${subjectLabel(subject)}` : 'ဘာသာရပ်အားလုံး အကျဉ်းချုပ်',
      `စာမေးပွဲ ${exams.map(examShort).join(' · ')}`,
      `ကျောင်းသား ${(students || []).length} ဦး`,
    ].filter(Boolean).join(' · '),
    'ပြောင်းလဲမှုကို % ဖြင့်သာ နှိုင်းထားပါသည် (မေ /600 နှင့် ကျန်လ /700 စုစုပေါင်း မတူသောကြောင့်)။ မဖြေ = ထိုဘာသာ မဖြေဆိုခဲ့ပါ။ — = ထိုစာမေးပွဲ မှတ်တမ်း မရှိပါ။',
  ];
  const base = ['စဉ်', 'အမည်', 'Enrollment', 'အခန်း', 'ဘာသာတွဲ'];
  const fieldsFor = (i) => subject
    ? ['အမှတ်', 'Grade', ...(i > 0 ? ['အမှတ် ပြောင်းလဲမှု'] : [])]
    : ['စုစုပေါင်း', 'အမှတ်ပြည့်', '%', 'အဆင့်', 'ကျဘာသာ', 'မဖြေ', 'ဂုဏ်ထူး',
       ...(i > 0 ? ['% ပြောင်းလဲမှု', 'အဆင့် ပြောင်းလဲမှု'] : [])];
  const headerTop = [...base.map(() => '')];
  const header = [...base];
  exams.forEach((exam, i) => {
    const fields = fieldsFor(i);
    headerTop.push(`${examShort(exam)} — ${exam}`, ...fields.slice(1).map(() => ''));
    header.push(...fields);
  });

  const body = (Array.isArray(students) ? students : []).map((s, idx) => {
    const row = [idx + 1, s.name, s.id, s.section || '—', s.stream || '—'];
    exams.forEach((exam, i) => {
      if (subject) {
        const track = subjectTrack(s, exams, subject)[i];
        if (!track.cell) row.push('—', '—');
        else if (track.cell.absent) row.push(ABSENT_LABEL, '—');
        else row.push(track.cell.score, track.cell.letter);
        if (i > 0) row.push(track.marksDiff === null ? '—' : track.marksDiff);
        return;
      }
      const e = s.exams[exam];
      if (!e) row.push('—', '—', '—', '—', '—', '—', '—');
      else row.push(e.total, e.max, e.pct ?? '—', e.rankRaw || '—', e.fails, e.absents, e.distinctions);
      if (i > 0) {
        const c = s.changes[exam];
        row.push(c ? c.pctDiff : '—', c ? fmtRankDiff(c.rankDiff) : '—');
      }
    });
    return row;
  });
  return { title, headerTop, header, body, aoa: [[title[0]], [title[1]], [title[2]], [], headerTop, header, ...body] };
}

export function compareFilename(opts = {}) {
  const exams = (Array.isArray(opts.exams) ? opts.exams : []).map((e) => String(e).split(' ')[0]);
  const parts = [
    'Compare', opts.grade ? `Grade${bareGrade(opts.grade)}` : '',
    opts.section ? `Section${opts.section}` : 'AllSections',
    opts.subject ? String(opts.subject) : '',
    exams.join('-'), str(opts.year),
  ].filter(Boolean);
  return `${parts.join('_').replace(/[\\/:*?"<>|\s]+/g, '_')}.xlsx`;
}
