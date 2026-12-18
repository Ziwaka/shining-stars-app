// Shared exam display rules (v1.00.18).
//
// School thresholds, approved 2026-12-18 and proven from the school's own
// exam workbooks: A >= 80, B >= 60, C >= 40, D < 40. There is no F.
//
// Config interaction, honestly: getExamConfig still returns the old
// gradeA/gradeB/gradeC/gradeD values (80/65/50/40) on every call — the
// deployed GAS fills them in even when System_Config has no rows — so a
// `cfg?.gradeB || 60` default would NEVER take effect and the school rule
// would silently not apply. The letter is therefore computed from the
// school rule alone and the config thresholds are deliberately NOT
// consulted here. If the school ever wants configurable thresholds again,
// GAS must first stop returning the stale 65/50 values; until then this
// file (and src/lib/examImport.js, which carries the same rule for import)
// is the single frontend source of truth.
export function examLetterFromPct(pct) {
  // Blank stored Percentage (absent row) is no letter, never D:
  // Number('') is 0, so this guard must come first.
  if (pct === '' || pct === null || pct === undefined) return '';
  const p = Number(pct);
  if (!Number.isFinite(p)) return '';
  if (p >= 80) return 'A';
  if (p >= 60) return 'B';
  if (p >= 40) return 'C';
  return 'D';
}

// An imported absent subject is stored as an Absent row (never as a fake
// 0 score to display). The exact stored shape depends on the GAS write
// path, so accept every field the consumers already see: the sheet row
// (Result / Letter_Grade / Absent / Remark), the getExamResults subject
// value ({ score, max, pct, grade, result }), and the import record
// subject ({ absent }). A plain 0 score with no absent marker stays a 0.
const ABSENT_WORDS = ['absent', 'abs', 'မဖြေ', 'မဖြေဆို'];

function isAbsentWord(v) {
  if (v === true) return true;
  if (typeof v !== 'string') return false;
  const s = v.trim().toLowerCase();
  return ABSENT_WORDS.some((w) => s === w || s.includes('absent'));
}

export function isAbsentExamValue(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.absent === true || row.Absent === true || row.isAbsent === true) return true;
  if (String(row.Absent ?? '').trim().toUpperCase() === 'TRUE') return true;
  return [row.Result, row.result, row.Letter_Grade, row.letterGrade, row.grade, row.Status, row.Remark, row.remark]
    .some(isAbsentWord);
}

export const ABSENT_LABEL = 'မဖြေ';

// Official stored rank for one month, if any row carries one. The school
// file's rank (fail-count first, then total, Bio/Eco split) outranks the
// app-computed rank, which can differ when unmatched students were
// skipped at import. Returns the stored value as-is (e.g. 58 or "58/101")
// or null. getMonthKey is passed in because each page already owns a copy.
export function storedRankForMonth(rows, monthKey, getMonthKey) {
  if (!Array.isArray(rows) || typeof getMonthKey !== 'function') return null;
  for (const sc of rows) {
    if (getMonthKey(sc.Exam_Name || sc['Exam Name'] || sc.Term || '') !== monthKey) continue;
    const r = sc.Rank ?? sc.Class_Rank;
    if (r !== undefined && r !== null && String(r).trim() !== '' && String(r).trim() !== '—') return r;
  }
  return null;
}

// ── ONE canonical name set (v1.00.18 name reconciliation) ──────────
// Proven mismatch: the old Exam_Records rows used "May Chapter End
// Test" + long subjects (Myanmar/English/Biology/Economics/လူမှု and a
// ကျဘာသာ pseudo-subject), while every month table in this app matches
// subjects EXACTLY as Myan/Eng/Maths/Chem/Phys/Bio/Eco/Social and the
// management exam dropdown offers "May YKH Summer Classes Test" — so
// the old long-subject marks were invisible in the student/staff/
// management month tables, and an exact Exam_Name results query for
// May found nothing. Canonical therefore = what the display engine
// already handles; the importer writes exactly these strings, and
// readers normalise through here so a stray old/manual row can never
// become an invisible or duplicated second subject.
export const EXAM_CANONICAL_NAMES = [
  'May YKH Summer Classes Test',
  'July Chapter End Test',
  'October Midterm Test',
  'December Chapter End Test',
  'February Year End Test',
];

// Old stored spellings of the same exam. Scoped replace must delete
// these too (examImport.js sends them as replaceExamNames).
export const EXAM_NAME_ALIASES = {
  'may chapter end test': 'May YKH Summer Classes Test',
  'may (ykh summer classes)': 'May YKH Summer Classes Test',
  'may ykh summer classes': 'May YKH Summer Classes Test',
};

export function canonicalExamName(name) {
  const s = String(name ?? '').trim().replace(/\s+/g, ' ');
  return EXAM_NAME_ALIASES[s.toLowerCase()] || s;
}

// Exam dropdown options: canonical names first (so May/October are
// always selectable even when System_Config terms are stale), then any
// extra config terms, alias-folded and de-duplicated — never both
// spellings of May, one of which would query an empty exact name.
export function examDropdownOptions(configTerms) {
  const out = [...EXAM_CANONICAL_NAMES];
  for (const t of Array.isArray(configTerms) ? configTerms : []) {
    const c = canonicalExamName(t);
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

const EXAM_SUBJECT_ALIASES = {
  'မြန်မာ': 'Myan', myan: 'Myan', myanmar: 'Myan',
  'အင်္ဂလိပ်': 'Eng', eng: 'Eng', english: 'Eng',
  'သင်္ချာ': 'Maths', maths: 'Maths', math: 'Maths', mathematics: 'Maths',
  'ဓာတု': 'Chem', chem: 'Chem', chemistry: 'Chem',
  'ရူပ': 'Phys', phys: 'Phys', physics: 'Phys',
  'ဇီဝ': 'Bio', bio: 'Bio', biology: 'Bio',
  'ဘောဂ': 'Eco', 'စီးပွားရေး': 'Eco', eco: 'Eco', economics: 'Eco',
  'လူမှုရေး': 'Social', 'လူမှု': 'Social', social: 'Social',
  'social studies': 'Social', ss: 'Social',
};

// Canonical subject, '' for the fail-count pseudo-subject the old
// import stored as a subject (ကျဘာသာ အရေအတွက် is a count, never a
// mark), unknown subjects preserved trimmed (History etc. still show).
export function normalizeExamSubject(name) {
  const s = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (!s || s.includes('ကျဘာသာ')) return '';
  return EXAM_SUBJECT_ALIASES[s] || EXAM_SUBJECT_ALIASES[s.toLowerCase()] || s;
}

export function normalizeExamSubjects(list) {
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    const c = normalizeExamSubject(s);
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

// getExamResults rankList with subject keys folded to canonical, so
// Results/Ranking distinction + labels work even if a stray long-
// spelling row survives, and one subject can never appear twice.
export function normalizeExamResultSubjects(rankList) {
  return (Array.isArray(rankList) ? rankList : []).map((stu) => {
    const subjects = {};
    for (const [sub, v] of Object.entries(stu?.subjects || {})) {
      const c = normalizeExamSubject(sub);
      if (c) subjects[c] = v;
    }
    return { ...stu, subjects };
  });
}
