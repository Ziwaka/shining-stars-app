// Exam-workbook import — pure parsing, matching and payload building
// (v1.00.18). No UI, no network, no file reading: the panel turns each
// uploaded workbook into { fileName, sheets: { sheetName: rows2D } }
// (XLSX.utils.sheet_to_json(ws, { header: 1, defval: null })) and this
// module does everything that can be unit-tested.
//
// School rules, approved 2026-12-18:
//   * May YKH summer test is a real exam of 2026-2027 (6 subjects, no
//     Social); July and October have 7.
//   * The "(Grade)" sheet of each month is authoritative. A base sheet
//     only contributes flagged all-zero students who are missing from
//     the Grade sheet, and a rank-comparison workbook only contributes
//     flagged October students missing from both. No student is ever
//     hardcoded here, and an existing record is never overwritten by a
//     supplement (class included).
//   * Score 0 means မဖြေ (absent) and is flagged, never hidden.
//   * Rank is fail-count first, then total, Bio and Eco separate. The
//     October sheet's stated rank is official; May/July ranks are
//     computed with the same rule.
//   * Letters: A >= 80%, B >= 60%, C >= 40%, D below — per subject and
//     overall, by percentage, so a 600-mark and a 700-mark exam use the
//     same cut-offs. The workbooks' own overall letter (which can be a
//     spreadsheet FALSE below the C cut-off) is never read at all.
//   * ခုံအမှတ် (seat number) is display only. It is NEVER a key: not for
//     matching a directory student, not for pairing sheets, not for
//     de-duplication. Seats change between exams.
//   * Matched students only. This module never creates a student and
//     never silently drops a row: everything it cannot place comes back
//     as a flag or a warning for the preview to show.
//
// Privacy: this repo is public. Nothing in this file or its tests may
// contain a real student name or mark; fixtures are synthetic.

import { normalizeGradeKey, gradeKeyFromStudentId } from './gradeKey';

export const EXAM_IMPORT_EXAMS = [
  // aliases: old stored spellings of the SAME exam, deleted by scoped
  // replace (see buildImportChunks). Keep in step with examDisplay.js.
  { month: 'MAY', examName: 'May YKH Summer Classes Test', aliases: ['May Chapter End Test'] },
  { month: 'JUL', examName: 'July Chapter End Test' },
  { month: 'OCT', examName: 'October Midterm Test' },
];

const ACADEMIC_YEAR = '2026-2027';
const EXAM_NAME_BY_MONTH = Object.fromEntries(EXAM_IMPORT_EXAMS.map((e) => [e.month, e.examName]));
const SUBJECT_ORDER = ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio', 'Eco', 'Social'];

// Header labels exactly as the school writes them, plus the English
// spellings the app already stores. 'ဇီဝ / ဘောဂ' is the comparison
// workbook's combined column; the student's stream decides the subject.
const SUBJECT_HEADERS = {
  'မြန်မာ': 'Myan', myan: 'Myan', myanmar: 'Myan',
  'အင်္ဂလိပ်': 'Eng', eng: 'Eng', english: 'Eng',
  'သင်္ချာ': 'Maths', maths: 'Maths', math: 'Maths', mathematics: 'Maths',
  'ဓာတု': 'Chem', chem: 'Chem', chemistry: 'Chem',
  'ရူပ': 'Phys', phys: 'Phys', physics: 'Phys',
  'ဇီဝ': 'Bio', bio: 'Bio', biology: 'Bio',
  'ဘောဂ': 'Eco', 'စီးပွားရေး': 'Eco', eco: 'Eco', economics: 'Eco',
  'လူမှုရေး': 'Social', social: 'Social',
};

// Consumer-compatible distinction thresholds, same map as the exam
// entry pages (ManagementExamRecordsPage SUBJECT_DISTINCTION_MAP).
const DISTINCTION_PCT = { Myan: 75, Eng: 75, Bio: 75, Eco: 75, Maths: 80, Phys: 80, Chem: 80, Social: 80 };

// ---------------------------------------------------------------- letters

function letterFromPct(pct) {
  if (!Number.isFinite(pct)) return null;
  if (pct >= 80) return 'A';
  if (pct >= 60) return 'B';
  if (pct >= 40) return 'C';
  return 'D';
}

export function subjectGradeLetter(score, max = 100) {
  const s = Number(score);
  const m = Number(max);
  if (!Number.isFinite(s) || !Number.isFinite(m) || m <= 0) return null;
  return letterFromPct((s / m) * 100);
}

export function overallGradeLetter(total, maxTotal) {
  const t = Number(total);
  const m = Number(maxTotal);
  if (!Number.isFinite(t) || !Number.isFinite(m) || m <= 0) return null;
  return letterFromPct((t / m) * 100);
}

// ------------------------------------------------------------- primitives

function myanmarDigitsToAscii(s) {
  return String(s).replace(/[၀-၉]/g, (c) => String(c.charCodeAt(0) - 0x1040));
}

// Name/text key for EQUALITY only: NFC, Myanmar digits folded, all
// whitespace and zero-width joiners removed, lower-cased. Tone marks
// and every other Myanmar combining mark are KEPT — stripping them (as
// universal search does for typing convenience) would merge different
// students' names, which matching must never do.
function textKey(v) {
  if (v === null || v === undefined) return '';
  return myanmarDigitsToAscii(String(v).normalize('NFC'))
    .replace(/[\s\u200b\u200c\ufeff]/g, '')
    .toLowerCase();
}

function cleanText(v) {
  if (v === null || v === undefined || typeof v === 'boolean') return null;
  const s = String(v).normalize('NFC').trim();
  if (!s || s === '#N/A' || s === '#VALUE!' || s === '#REF!' || s === '—' || s === '-') return null;
  return s;
}

function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const s = myanmarDigitsToAscii(v).trim().replace(/,/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function cellText(row, i) {
  if (!Array.isArray(row) || i === null || i === undefined || i < 0) return null;
  return cleanText(row[i]);
}

// ------------------------------------------------------- sheet detection

const MONTH_TITLE_PATTERNS = [
  { month: 'MAY', re: /မေလ|\bmay\b/i },
  { month: 'JUL', re: /ဇူလိုင်|\bjuly?\b/i },
  { month: 'OCT', re: /အောက်တိုဘာ|\boct(ober)?\b/i },
];

function monthFromText(text) {
  const s = String(text || '');
  for (const p of MONTH_TITLE_PATTERNS) if (p.re.test(s)) return p.month;
  return null;
}

// Title block = the rows above the first table header (the school files
// carry year / school / exam / "Grade - 12" there). Capped so a sheet
// with no header cannot make us scan student rows for a grade.
function titleText(rows, firstHeaderRow) {
  const end = Math.min(firstHeaderRow === -1 ? 6 : firstHeaderRow, 10);
  const parts = [];
  for (let r = 0; r < end && r < rows.length; r++) {
    for (const c of rows[r] || []) {
      if (typeof c === 'string' && c.trim()) parts.push(c.trim());
    }
  }
  return parts.join(' | ');
}

function gradeFromTitle(title) {
  const s = myanmarDigitsToAscii(title);
  const m = s.match(/grade\s*-?\s*(\d{1,2})\b/i) || s.match(/အတန်း\s*-?\s*(\d{1,2})\b/);
  return m ? String(Number(m[1])) : null;
}

function gradeFromFileName(fileName) {
  const m = myanmarDigitsToAscii(String(fileName || '')).match(/(?:^|[^a-z0-9])g(?:rade)?\s*-?\s*(10|11|12)\b/i);
  return m ? m[1] : null;
}

function headerCells(row) {
  const map = new Map(); // textKey -> [column indexes]
  (row || []).forEach((c, i) => {
    if (typeof c !== 'string') return;
    const k = textKey(c);
    if (!k) return;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  });
  return map;
}

function firstCol(headers, labels) {
  for (const label of labels) {
    const cols = headers.get(textKey(label));
    if (cols && cols.length) return cols[0];
  }
  return null;
}

// A grade-table header row names စဉ် and ခုံအမှတ်; a comparison header
// names စဉ်, အမည် and လ (one row per student per month, no seat).
function findHeaderRows(rows) {
  const grade = [];
  let comparison = -1;
  rows.forEach((row, r) => {
    if (!Array.isArray(row)) return;
    const h = headerCells(row);
    if (!h.has(textKey('စဉ်'))) return;
    if (h.has(textKey('ခုံအမှတ်'))) grade.push(r);
    else if (h.has(textKey('အမည်')) && h.has(textKey('လ')) && comparison === -1) comparison = r;
  });
  return { grade, comparison };
}

// ---------------------------------------------------------- record build

function finishRecord(base, marks) {
  // marks: { Subject: number|null } in school order, null = blank cell.
  const subjects = {};
  const flags = [...(base.flags || [])];
  let missing = 0;
  for (const subject of SUBJECT_ORDER) {
    if (!(subject in marks)) continue;
    const score = marks[subject];
    if (score === null || score === undefined) { missing++; continue; }
    subjects[subject] = { score: round2(score), max: 100, absent: score === 0 };
    if (score < 0 || score > 100) flags.push('SCORE_OUT_OF_RANGE');
  }
  if (missing) flags.push('MISSING_SUBJECT_SCORE');
  const scores = Object.values(subjects).map((s) => s.score);
  const total = round2(scores.reduce((a, b) => a + b, 0));
  const maxTotal = Object.keys(marks).length * 100;
  const statedTotal = base.statedTotal === null || base.statedTotal === undefined ? null : round2(base.statedTotal);
  if (statedTotal !== null && Math.abs(statedTotal - total) > 0.01) flags.push('CHECKSUM_MISMATCH');
  if (scores.length && scores.every((s) => s === 0)) flags.push('ALL_ZERO_ABSENT');
  else if (scores.some((s) => s === 0)) flags.push('PARTIAL_ZERO_ABSENT');
  return {
    key: [ACADEMIC_YEAR, base.grade, base.month, base.stream, base.source.fileName, base.source.sheet, base.source.row].join('|'),
    academicYear: ACADEMIC_YEAR,
    grade: base.grade,
    month: base.month,
    examName: EXAM_NAME_BY_MONTH[base.month],
    stream: base.stream,
    name: base.name,
    classSection: base.classSection ?? null,
    schoolHostel: base.schoolHostel ?? null,
    previousSchool: base.previousSchool ?? null,
    seatNo: base.seatNo ?? null,
    subjects,
    statedTotal,
    total,
    maxTotal,
    overallGrade: overallGradeLetter(total, maxTotal),
    failCount: scores.filter((s) => s < 40).length,
    rank: null,
    rankSource: null,
    flags: [...new Set(flags)],
    source: base.source,
    _statedRank: base.statedRank ?? null,
    _supplement: !!base.supplement,
  };
}

// ------------------------------------------------- grade-workbook sheets

function parseGradeSheet(rows, headerRows, ctx, warnings) {
  const records = [];
  let inherited = {}; // Eco blocks sometimes omit the S/H + Previous
  // School header labels while keeping the columns; inherit positions
  // from the block above on the same sheet (proven in the data audit).
  headerRows.forEach((hr, bi) => {
    const end = bi + 1 < headerRows.length ? headerRows[bi + 1] : rows.length;
    const headers = headerCells(rows[hr]);
    const seatCol = firstCol(headers, ['ခုံအမှတ်']);
    const nameCol = firstCol(headers, ['အမည်', 'Name']);
    if (seatCol === null || nameCol === null) return;

    // Subject columns by header label, left to right. Header typo by
    // position: some Eco tables label the Social column ဘောဂ a second
    // time; a repeated stream subject after the real one is Social.
    const subjectCols = {};
    let stream = 'Bio';
    (rows[hr] || []).forEach((c, i) => {
      if (typeof c !== 'string') return;
      const label = c.normalize('NFC').trim();
      let subject = SUBJECT_HEADERS[label] || SUBJECT_HEADERS[label.toLowerCase()];
      if (!subject) return;
      if (subject === 'Eco') stream = 'Eco';
      if (subjectCols[subject] !== undefined) {
        if ((subject === 'Eco' || subject === 'Bio') && subjectCols.Social === undefined) {
          subject = 'Social';
          warnings.push({
            code: 'HEADER_TYPO_SOCIAL_BY_POSITION',
            message: 'A repeated stream-subject header was read as Social by column position.',
            fileName: ctx.fileName, sheet: ctx.sheet,
          });
        } else return;
      }
      subjectCols[subject] = i;
    });
    if (!Object.keys(subjectCols).length) return;

    const meta = {
      classSection: firstCol(headers, ['Class', 'Section', 'အခန်း']),
      schoolHostel: firstCol(headers, ['S/H', 'School/Hostel', 'School_Hostel']),
      previousSchool: firstCol(headers, ['Previous School', 'Transferred from']),
      total: firstCol(headers, ['စုစုပေါင်း', 'Total']),
      rank: firstCol(headers, ['Rank', 'အဆင့်']),
    };
    for (const k of ['classSection', 'schoolHostel', 'previousSchool']) {
      if (meta[k] === null && inherited[k] !== undefined) meta[k] = inherited[k];
      if (meta[k] !== null) inherited[k] = meta[k];
    }

    for (let r = hr + 1; r < end; r++) {
      const row = rows[r] || [];
      // A student row has a numeric seat and a name. Title rows, the
      // ရမှတ်/Grade sub-header, "၁ ဘာသာကျ" fail separators and footers
      // never do, so they fall out here without special cases.
      const seatNo = toNumber(row[seatCol]);
      const name = cellText(row, nameCol);
      if (seatNo === null || !name) continue;
      const marks = {};
      for (const [subject, col] of Object.entries(subjectCols)) marks[subject] = toNumber(row[col]);
      records.push(finishRecord({
        grade: ctx.grade, month: ctx.month, stream, name, seatNo,
        classSection: cellText(row, meta.classSection),
        schoolHostel: cellText(row, meta.schoolHostel),
        previousSchool: cellText(row, meta.previousSchool),
        statedTotal: meta.total === null ? null : toNumber(row[meta.total]),
        statedRank: meta.rank === null ? null : toNumber(row[meta.rank]),
        source: { fileName: ctx.fileName, sheet: ctx.sheet, row: r + 1 },
      }, marks));
    }
  });
  return records;
}

// ------------------------------------------------ comparison workbook

const COMPARISON_MONTHS = { 'အောက်တိုဘာ': 'OCT', 'ဇူလိုင်': 'JUL', 'မေ': 'MAY' };

function parseComparisonSheet(rows, hr, ctx) {
  const headers = headerCells(rows[hr]);
  const col = {
    serial: firstCol(headers, ['စဉ်']),
    name: firstCol(headers, ['အမည်', 'Name']),
    classSection: firstCol(headers, ['Class', 'Section']),
    group: firstCol(headers, ['အုပ်စု', 'Group', 'Stream', 'Steam']),
    schoolHostel: firstCol(headers, ['School/Hostel', 'S/H']),
    previousSchool: firstCol(headers, ['Previous School', 'Transferred from']),
    month: firstCol(headers, ['လ', 'Month']),
    total: firstCol(headers, ['စုစုပေါင်း', 'Total']),
    rank: firstCol(headers, ['Rank', 'အဆင့်']),
  };
  if (col.name === null || col.month === null) return [];
  const subjectCols = {};
  let combinedCol = null;
  (rows[hr] || []).forEach((c, i) => {
    if (typeof c !== 'string') return;
    const label = c.normalize('NFC').trim();
    if (/ဇီဝ\s*\/\s*ဘောဂ/.test(label) || /^bio\s*\/\s*eco$/i.test(label)) { combinedCol = i; return; }
    const subject = SUBJECT_HEADERS[label] || SUBJECT_HEADERS[label.toLowerCase()];
    if (subject && subjectCols[subject] === undefined) subjectCols[subject] = i;
  });

  const students = [];
  let current = null;
  for (let r = hr + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const serial = col.serial === null ? null : toNumber(row[col.serial]);
    const name = cellText(row, col.name);
    if (serial !== null && name) {
      const group = cellText(row, col.group) || '';
      current = {
        name,
        stream: /ဘောဂ|eco/i.test(group) ? 'Eco' : 'Bio',
        classSection: cellText(row, col.classSection),
        schoolHostel: cellText(row, col.schoolHostel),
        previousSchool: cellText(row, col.previousSchool),
        months: {},
      };
      students.push(current);
    }
    if (!current) continue;
    const monthLabel = cellText(row, col.month);
    const month = monthLabel ? (COMPARISON_MONTHS[monthLabel] || monthFromText(monthLabel)) : null;
    if (!month) continue;
    const marks = {};
    for (const [subject, c] of Object.entries(subjectCols)) marks[subject] = toNumber(row[c]);
    if (combinedCol !== null) marks[current.stream] = toNumber(row[combinedCol]);
    current.months[month] = {
      marks,
      statedTotal: col.total === null ? null : toNumber(row[col.total]),
      statedRank: col.rank === null ? null : toNumber(row[col.rank]),
      row: r + 1,
    };
  }
  return students.map((s) => ({ ...s, grade: ctx.grade, fileName: ctx.fileName, sheet: ctx.sheet }));
}

// ------------------------------------------------------------------ ranks

// Competition rank ("1224"), fail-count first then total descending,
// inside one grade + month + stream cohort. Bio and Eco never mix.
function competitionRank(record, cohort) {
  return 1 + cohort.filter((o) =>
    o.failCount < record.failCount ||
    (o.failCount === record.failCount && o.total > record.total)).length;
}

function assignRanks(records) {
  const cohorts = new Map();
  for (const r of records) {
    const k = [r.grade, r.month, r.stream].join('|');
    if (!cohorts.has(k)) cohorts.set(k, []);
    cohorts.get(k).push(r);
  }
  for (const cohort of cohorts.values()) {
    for (const r of cohort) {
      if (r._supplement) {
        // Supplement rule (documented for the preview): a supplement
        // that carries its own stated rank (the comparison workbook
        // ranks October officially) keeps it, source 'supplement'. A
        // supplement without one (an all-zero student dropped from
        // the Grade sheet) gets the fails-first competition rank it
        // earns against the FULL cohort, supplements included — for
        // all-zero students that is the shared last rank — flagged
        // RANK_COMPUTED_SUPPLEMENT. Official ranks of the other
        // students are never renumbered to make room.
        if (r._statedRank !== null) { r.rank = r._statedRank; }
        else { r.rank = competitionRank(r, cohort); r.flags.push('RANK_COMPUTED_SUPPLEMENT'); }
        r.rankSource = 'supplement';
      } else if (r.month === 'OCT' && r._statedRank !== null) {
        r.rank = r._statedRank;
        r.rankSource = 'official';
      } else {
        r.rank = competitionRank(r, cohort);
        r.rankSource = 'computed';
        if (r.month === 'OCT') r.flags.push('RANK_COMPUTED_MISSING_OFFICIAL');
      }
    }
  }
}

// ----------------------------------------------------------------- parse

export function parseExamWorkbooks(workbooks) {
  const warnings = [];
  const files = [];
  // grade|month -> { grade: {records, fileName, sheet} | null, base: ... }
  const groups = new Map();
  const comparisonCandidates = [];

  for (const wb of Array.isArray(workbooks) ? workbooks : []) {
    const fileName = String((wb && wb.fileName) || '');
    const fileInfo = { fileName, kind: 'unknown', sheets: [], records: 0 };
    files.push(fileInfo);
    const wbComparisons = [];

    for (const [sheet, rows] of Object.entries((wb && wb.sheets) || {})) {
      if (!Array.isArray(rows) || !rows.length) continue;
      const { grade: gradeHeaders, comparison: comparisonHeader } = findHeaderRows(rows);
      const firstHeader = gradeHeaders.length ? gradeHeaders[0] : comparisonHeader;
      const title = titleText(rows, firstHeader);
      // Grade and month come from the sheet's own titles first, then
      // the sheet name, and only last from the file name.
      const grade = gradeFromTitle(title) || gradeFromFileName(sheet) || gradeFromFileName(fileName);

      const yearMatch = myanmarDigitsToAscii(title).match(/(20\d{2})\s*-\s*(20\d{2})/);
      if (yearMatch && `${yearMatch[1]}-${yearMatch[2]}` !== ACADEMIC_YEAR) {
        warnings.push({
          code: 'ACADEMIC_YEAR_MISMATCH',
          message: `Sheet title says ${yearMatch[1]}-${yearMatch[2]}; this import is ${ACADEMIC_YEAR}.`,
          fileName, sheet,
        });
      }

      if (comparisonHeader !== -1 && !gradeHeaders.length) {
        if (!grade) {
          warnings.push({ code: 'GRADE_NOT_DETECTED', message: 'Comparison sheet skipped: no grade in its title or file name.', fileName, sheet });
          continue;
        }
        const students = parseComparisonSheet(rows, comparisonHeader, { grade, fileName, sheet });
        wbComparisons.push({ grade, sheet, students });
        fileInfo.sheets.push({ sheet, kind: 'comparison', grade, month: null, students: students.length });
        continue;
      }
      if (!gradeHeaders.length) {
        fileInfo.sheets.push({ sheet, kind: 'ignored', grade: grade || null, month: null, students: 0 });
        continue;
      }
      const titleMonth = monthFromText(title);
      const sheetMonth = monthFromText(sheet);
      const month = titleMonth || sheetMonth;
      if (titleMonth && sheetMonth && titleMonth !== sheetMonth) {
        warnings.push({
          code: 'MONTH_TITLE_SHEET_MISMATCH',
          message: `Title month ${titleMonth} differs from sheet-name month ${sheetMonth}; the title was used.`,
          fileName, sheet,
        });
      }
      if (!grade || !month) {
        warnings.push({
          code: !grade ? 'GRADE_NOT_DETECTED' : 'MONTH_NOT_DETECTED',
          message: 'Exam sheet skipped: grade or month could not be read from its titles, sheet name or file name.',
          fileName, sheet,
        });
        continue;
      }
      const isGradeSheet = /\(\s*grade\s*\)/i.test(sheet);
      const records = parseGradeSheet(rows, gradeHeaders, { grade, month, fileName, sheet }, warnings);
      fileInfo.sheets.push({ sheet, kind: isGradeSheet ? 'grade' : 'base', grade, month, students: records.length });
      const k = `${grade}|${month}`;
      if (!groups.has(k)) groups.set(k, { grade, month, gradeSheet: null, baseSheet: null });
      const g = groups.get(k);
      const slot = isGradeSheet ? 'gradeSheet' : 'baseSheet';
      if (g[slot]) {
        warnings.push({
          code: 'DUPLICATE_SHEET_IGNORED',
          message: `Another ${isGradeSheet ? '(Grade)' : 'base'} sheet for Grade ${grade} ${month} was already read; this one was ignored.`,
          fileName, sheet,
        });
      } else {
        g[slot] = { records, fileName, sheet };
      }
    }

    if (wbComparisons.length) {
      fileInfo.kind = 'comparison';
      // The comparison workbook repeats the main table per class
      // (A/B/C sheets). Only the largest sheet is the source; the
      // repeats would supplement the same student several times.
      const main = wbComparisons.reduce((a, b) => (b.students.length > a.students.length ? b : a));
      if (wbComparisons.length > 1) {
        warnings.push({
          code: 'COMPARISON_REPEAT_SHEETS_IGNORED',
          message: `Comparison workbook has ${wbComparisons.length} tables; only the largest ("${main.sheet}", ${main.students.length} students) was used.`,
          fileName, sheet: main.sheet,
        });
      }
      comparisonCandidates.push(main);
    } else if (fileInfo.sheets.some((s) => s.kind === 'grade' || s.kind === 'base')) {
      fileInfo.kind = 'exam';
    } else {
      warnings.push({ code: 'NO_EXAM_SHEETS', message: 'No exam or comparison table was found in this file.', fileName, sheet: null });
    }
  }

  const records = [];
  for (const g of groups.values()) {
    let main = g.gradeSheet;
    if (!main && g.baseSheet) {
      // No (Grade) sheet uploaded for this exam: use the base sheet
      // rather than returning nothing, but say so loudly.
      main = g.baseSheet;
      warnings.push({
        code: 'BASE_SHEET_NO_GRADE_SHEET',
        message: `Grade ${g.grade} ${g.month} has no (Grade) sheet; the base sheet was used.`,
        fileName: main.fileName, sheet: main.sheet,
      });
      for (const r of main.records) r.flags.push('BASE_SHEET_NO_GRADE_SHEET');
    }
    if (!main) continue;
    records.push(...main.records);

    if (g.gradeSheet && g.baseSheet) {
      // Base sheets contribute ONLY all-zero students missing from the
      // Grade sheet (by name, either stream — seat is never a key).
      // A non-zero base-only name is usually a spelling variant of a
      // Grade-sheet student; it is reported, never imported twice.
      const present = new Set(g.gradeSheet.records.map((r) => textKey(r.name)));
      let nonZeroIgnored = 0;
      for (const r of g.baseSheet.records) {
        if (present.has(textKey(r.name))) continue;
        const scores = Object.values(r.subjects).map((s) => s.score);
        if (scores.length && scores.every((s) => s === 0)) {
          r._supplement = true;
          r.flags.push('SUPPLEMENT_BASE_ALL_ZERO');
          records.push(r);
          present.add(textKey(r.name));
        } else nonZeroIgnored++;
      }
      if (nonZeroIgnored) {
        warnings.push({
          code: 'BASE_ONLY_NONZERO_IGNORED',
          message: `${nonZeroIgnored} base-sheet name(s) for Grade ${g.grade} ${g.month} are not in the (Grade) sheet and are not all-zero (often a spelling variant); the (Grade) sheet stayed authoritative.`,
          fileName: g.baseSheet.fileName, sheet: g.baseSheet.sheet,
        });
      }
    }
  }

  // Comparison supplements: October rows whose name is in neither the
  // Grade sheet nor the base supplements. Only when that grade's
  // October exam was actually uploaded — a comparison file alone must
  // never become the exam.
  for (const comp of comparisonCandidates) {
    const oct = records.filter((r) => r.grade === comp.grade && r.month === 'OCT');
    if (!oct.length) {
      warnings.push({
        code: 'COMPARISON_WITHOUT_EXAM',
        message: `Comparison table for Grade ${comp.grade} was not used: no October exam sheet for that grade was uploaded.`,
        fileName: comp.students[0]?.fileName || null, sheet: comp.sheet,
      });
      continue;
    }
    const present = new Set(oct.map((r) => textKey(r.name)));
    for (const s of comp.students) {
      const m = s.months.OCT;
      if (!m || m.statedTotal === null || present.has(textKey(s.name))) continue;
      if (!Object.values(m.marks).some((v) => v !== null)) continue;
      const rec = finishRecord({
        grade: comp.grade, month: 'OCT', stream: s.stream, name: s.name, seatNo: null,
        classSection: s.classSection, schoolHostel: s.schoolHostel, previousSchool: s.previousSchool,
        statedTotal: m.statedTotal, statedRank: m.statedRank, supplement: true,
        flags: ['SUPPLEMENT_COMPARISON'],
        source: { fileName: s.fileName, sheet: s.sheet, row: m.row },
      }, m.marks);
      records.push(rec);
      present.add(textKey(s.name));
    }
  }

  // Duplicate name inside one grade + month + stream: flagged on every
  // copy, never merged or dropped here.
  const nameCounts = new Map();
  for (const r of records) {
    const k = [r.grade, r.month, r.stream, textKey(r.name)].join('|');
    nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
  }
  for (const r of records) {
    if (nameCounts.get([r.grade, r.month, r.stream, textKey(r.name)].join('|')) > 1) r.flags.push('DUPLICATE_NAME');
  }

  assignRanks(records);
  for (const r of records) { delete r._statedRank; delete r._supplement; r.flags = [...new Set(r.flags)]; }
  records.sort((a, b) =>
    a.grade.localeCompare(b.grade) ||
    EXAM_IMPORT_EXAMS.findIndex((e) => e.month === a.month) - EXAM_IMPORT_EXAMS.findIndex((e) => e.month === b.month) ||
    a.stream.localeCompare(b.stream) ||
    (a.rank ?? 9999) - (b.rank ?? 9999) ||
    a.source.row - b.source.row);
  for (const f of files) f.records = records.filter((r) => r.source.fileName === f.fileName).length;
  return { records, warnings, files };
}

// --------------------------------------------------------------- matching

const NAME_FIELDS = ['အမည်', 'Name (ALL CAPITAL)', 'Name', 'Name (MM)', 'Name_MM', 'မြန်မာအမည်', 'Myanmar Name', 'name'];
// Enrollment only. Registration No. is a different field; storing it
// as Student_ID would orphan the exam rows from every consumer.
const ID_FIELDS = ['Enrollment No.', 'Enrollment no.', 'Enrollment Number', 'Student_ID', 'Student ID'];

function firstText(row, fields) {
  for (const f of fields) {
    const v = cleanText(row ? row[f] : null);
    if (v) return v;
  }
  return null;
}

// Directory grade/section: Grade may be '12', 'G12', 'Grade 12A' or
// Myanmar digits (gradeKey.js canonical rule); a suffix letter is the
// section when Section itself is blank. Class ('12A') and finally the
// Enrollment No. (YY/G12/seq) are fallbacks so a student is not lost
// to one blank cell.
function directoryGradeSection(row) {
  let key = normalizeGradeKey(row.Grade) || normalizeGradeKey(row.Class) || normalizeGradeKey(row.Class_Section);
  if (!key) key = gradeKeyFromStudentId(firstText(row, ID_FIELDS) || '');
  const m = key.match(/^(\d{1,2})([A-Z])?$/);
  const grade = m ? String(Number(m[1])) : (key || null);
  let section = cleanText(row.Section) || cleanText(row.section);
  if (section) {
    const sm = normalizeGradeKey(section).match(/^\d{1,2}([A-Z])$/) || section.trim().toUpperCase().match(/^([A-Z])$/);
    section = sm ? sm[1] : section.trim().toUpperCase();
  } else if (m && m[2]) section = m[2];
  else {
    const cm = normalizeGradeKey(row.Class).match(/^\d{1,2}([A-Z])$/);
    section = cm ? cm[1] : null;
  }
  return { grade, section: section || null };
}

function sectionKey(v) {
  const s = cleanText(v);
  if (!s) return null;
  const m = normalizeGradeKey(s).match(/^\d{1,2}([A-Z])$/) || s.trim().toUpperCase().match(/^([A-Z])$/);
  return m ? m[1] : s.trim().toUpperCase();
}

function streamKey(v) {
  const s = cleanText(v);
  if (!s) return null;
  if (/ဘောဂ|စီးပွား|eco/i.test(s)) return 'Eco';
  if (/ဇီဝ|bio/i.test(s)) return 'Bio';
  return null;
}

function agree(a, b) {
  if (!a || !b) return null;
  return a === b;
}

function corroborate(record, cand) {
  return {
    grade: agree(record.grade, cand.grade),
    section: agree(sectionKey(record.classSection), cand.section),
    previousSchool: agree(textKey(record.previousSchool) || null, textKey(cand.previousSchool) || null),
    schoolHostel: agree(textKey(record.schoolHostel) || null, textKey(cand._schoolHostel) || null),
    stream: agree(record.stream, cand._stream),
  };
}

export function matchExamRecords(records, students) {
  const directory = (Array.isArray(students) ? students : [])
    .filter((row) => row && typeof row === 'object')
    .map((row) => {
      const { grade, section } = directoryGradeSection(row);
      return {
        studentId: firstText(row, ID_FIELDS),
        name: firstText(row, NAME_FIELDS),
        grade,
        section,
        previousSchool: firstText(row, ['Transferred from', 'Previous School', 'Previous_School']),
        _schoolHostel: firstText(row, ['School/Hostel', 'School_Hostel', 'S/H']),
        _stream: streamKey(firstText(row, ['Steam', 'Stream', 'ဘာသာတွဲ'])),
        inactive: !(row.Status === true || String(row.Status || '').toUpperCase() === 'TRUE'),
        _nameKeys: new Set(NAME_FIELDS.map((f) => textKey(row[f])).filter(Boolean)),
      };
    })
    .filter((s) => s._nameKeys.size);

  const byNameGrade = new Map();
  for (const s of directory) {
    if (!s.grade) continue;
    for (const nk of s._nameKeys) {
      const k = `${s.grade}|${nk}`;
      if (!byNameGrade.has(k)) byNameGrade.set(k, []);
      if (!byNameGrade.get(k).includes(s)) byNameGrade.get(k).push(s);
    }
  }

  const publicCandidate = (s) => ({
    studentId: s.studentId, name: s.name, grade: s.grade,
    section: s.section, previousSchool: s.previousSchool,
  });
  const noCorroboration = { grade: null, section: null, previousSchool: null, schoolHostel: null, stream: null };

  return (Array.isArray(records) ? records : []).map((record) => {
    // Grade must agree; the name must be exactly equal after NFC /
    // whitespace / digit normalisation (tone marks kept). Seat number
    // plays no part. Inactive directory rows are still candidates —
    // a student who left after the exam still sat it; the preview,
    // not this function, decides.
    const candidates = byNameGrade.get(`${record.grade}|${textKey(record.name)}`) || [];
    let match;
    if (!candidates.length) {
      match = { status: 'unmatched', studentId: null, studentName: null, candidates: [], corroboration: { ...noCorroboration } };
    } else if (candidates.length === 1) {
      const s = candidates[0];
      match = { status: 'matched', studentId: s.studentId, studentName: s.name, candidates: candidates.map(publicCandidate), corroboration: corroborate(record, s) };
    } else {
      // Same name, same grade. Corroboration may narrow ONLY when
      // exactly one candidate agrees with the file on section or on
      // previous school; if section points at one student and the
      // previous school at another, that is two pointers and the
      // record stays ambiguous for a human to pick in the preview.
      const pointed = candidates.filter((s) => {
        const c = corroborate(record, s);
        return c.section === true || c.previousSchool === true;
      });
      if (pointed.length === 1) {
        const s = pointed[0];
        match = { status: 'matched', studentId: s.studentId, studentName: s.name, candidates: candidates.map(publicCandidate), corroboration: corroborate(record, s) };
      } else {
        match = {
          status: 'ambiguous', studentId: null, studentName: null,
          candidates: candidates.map(publicCandidate),
          corroboration: { ...noCorroboration, grade: true },
        };
      }
    }
    return { ...record, match };
  });
}

// Manual resolve for unmatched records (name spelling differs between
// the exam file and the directory). The directory payload is the whole
// Student_Directory sheet (ManagementExamRecordsPage getData, no Status
// filter), so inactive students ARE present and stay choosable — a
// student who left after the exam still sat it — marked inactive.
export function importDirectory(students) {
  return (Array.isArray(students) ? students : [])
    .filter((row) => row && typeof row === 'object')
    .map((row) => {
      const { grade, section } = directoryGradeSection(row);
      return {
        studentId: firstText(row, ID_FIELDS),
        name: firstText(row, NAME_FIELDS),
        grade, section,
        inactive: !(row.Status === true || String(row.Status || '').toUpperCase() === 'TRUE'),
      };
    })
    .filter((x) => x.studentId && x.name && x.grade)
    .sort((a, b) => String(a.section || '').localeCompare(String(b.section || ''))
      || String(a.studentId).localeCompare(String(b.studentId)));
}

export const manualResolveKey = (r) => `${r.grade}|${textKey(r.name)}`;

// choices: manualResolveKey -> studentId. One choice fixes every record
// with the same normalised name+grade (all exams). Duplicate guard: a
// chosen student already matched in the same exam+grade (automatically
// or by another manual choice) blocks that record — it stays unmatched
// with manualDuplicate, never double-imported.
export function resolveUnmatchedRecords(records, choices, directory) {
  const list = Array.isArray(records) ? records : [];
  const byId = new Map((directory || []).map((x) => [String(x.studentId), x]));
  const claimed = new Set();
  const claimKey = (r, id) => `${r.grade}|${r.examName}|${id}`;
  list.forEach((r) => {
    if (r.match?.status === 'matched' && r.match.studentId) claimed.add(claimKey(r, r.match.studentId));
  });
  return list.map((r) => {
    if (r.match?.status !== 'unmatched') return r;
    const key = manualResolveKey(r);
    const choice = choices ? choices[key] : '';
    if (!choice) return { ...r, manualKey: key };
    const stu = byId.get(String(choice));
    if (!stu || String(stu.grade) !== String(r.grade)) return { ...r, manualKey: key };
    if (claimed.has(claimKey(r, choice))) {
      return { ...r, manualKey: key, manualDuplicate: true, manualChoiceName: stu.name };
    }
    claimed.add(claimKey(r, choice));
    return { ...r, manualKey: key,
      match: { ...r.match, status: 'matched', studentId: String(choice),
        studentName: stu.name, resolvedByPerson: true, manual: true,
        candidates: [{ studentId: stu.studentId, name: stu.name, grade: stu.grade, section: stu.section }] } };
  });
}

// ---------------------------------------------------------------- payload

// Flat long-format rows for the GAS importExamRecords action: one row
// per matched student per subject, field names exactly as the live
// consumers read them (Exam_Name, Rank, Letter_Grade, Percentage,
// Result, Remark — plus Term, which the hostel detail still reads,
// and Distinction, which bulk entry has always sent). No Previous
// School / S/H / seat: exam rows are read by student sessions, so
// corroboration data stays in the preview and never in the sheet.
//
// Section is the file's class when the file has one; May sheets have
// no class column filled, so the matched directory section is the
// fallback snapshot. An absent subject keeps Score 0 with
// Absent: true, Result 'Absent' and Remark 'မဖြေ' so every consumer
// (including one that only sees Result/Remark) can show မဖြေ instead
// of a fake fail.
export function buildImportPayload(records, options = {}) {
  const list = Array.isArray(records) ? records : [];
  const existing = options && options.existingKeys
    ? (options.existingKeys instanceof Set ? options.existingKeys : new Set(options.existingKeys))
    : null;
  const rows = [];
  const seenKeys = new Set();
  const counts = {
    records: list.length, rows: 0,
    matched: 0, ambiguous: 0, unmatched: 0,
    duplicate: 0, checksumMismatch: 0, scoreOutOfRange: 0, blocked: 0, absentSubjects: 0,
    missingStudentId: 0, duplicateRowsSkipped: 0,
    newRows: existing ? 0 : null, updateRows: existing ? 0 : null,
  };

  for (const r of list) {
    if ((r.flags || []).includes('DUPLICATE_NAME')) counts.duplicate++;
    if ((r.flags || []).includes('CHECKSUM_MISMATCH')) counts.checksumMismatch++;
    if ((r.flags || []).includes('SCORE_OUT_OF_RANGE')) counts.scoreOutOfRange++;
    const status = r.match && r.match.status;
    if (status === 'matched') counts.matched++;
    else if (status === 'ambiguous') counts.ambiguous++;
    else counts.unmatched++;
    if (status !== 'matched') continue;
    // Safety block (v1.00.18 integration): a record whose stated total
    // disagrees with its subject marks, or with a mark outside 0-100,
    // is NEVER sent, even when matched. It stays in the preview flagged
    // and counted (counts.blocked); the school file must be corrected
    // and re-read. The real 2026 files had zero of either.
    if ((r.flags || []).includes('CHECKSUM_MISMATCH') || (r.flags || []).includes('SCORE_OUT_OF_RANGE')) {
      counts.blocked++;
      continue;
    }
    if (!r.match.studentId) { counts.missingStudentId++; continue; }

    const candidate = (r.match.candidates || []).find((c) => c.studentId === r.match.studentId);
    const section = sectionKey(r.classSection) || (candidate && candidate.section) || '';
    for (const subject of SUBJECT_ORDER) {
      const s = r.subjects && r.subjects[subject];
      if (!s) continue;
      const key = [r.academicYear, r.examName, r.grade, r.match.studentId, subject].join('|');
      if (seenKeys.has(key)) { counts.duplicateRowsSkipped++; continue; }
      seenKeys.add(key);
      if (s.absent) counts.absentSubjects++;
      const pct = round2((s.score / s.max) * 100);
      rows.push({
        Academic_Year: r.academicYear,
        Exam_Name: r.examName,
        Term: r.examName,
        Grade: r.grade,
        Section: section,
        Student_ID: r.match.studentId,
        Name: r.match.studentName || r.name,
        Subject: subject,
        Score: s.score,
        Max_Score: s.max,
        Percentage: pct,
        Letter_Grade: subjectGradeLetter(s.score, s.max),
        Result: s.absent ? 'Absent' : (pct >= 40 ? 'Pass' : 'Fail'),
        Distinction: !s.absent && DISTINCTION_PCT[subject] !== undefined && pct >= DISTINCTION_PCT[subject],
        Rank: r.rank ?? '',
        Absent: !!s.absent,
        Stream: r.stream,
        Remark: s.absent ? 'မဖြေ' : '',
      });
      if (existing) { if (existing.has(key)) counts.updateRows++; else counts.newRows++; }
    }
  }
  counts.rows = rows.length;
  return { rows, counts };
}

// GAS importExamRecords request bodies, exactly per the deployed-file
// contract (13_Exam_Import): ONE Academic_Year + Exam_Name + Grade per
// chunk (top-level, never mixed), <=400 records per chunk,
// chunkIndex/totalChunks across the whole import, and records carrying
// only the fields GAS validates. Derived fields (Percentage, letter,
// Result, Distinction) are recomputed server-side and not sent;
// Recorded_By comes from the session, never the client. An absent
// subject sends Absent:true with Score '' (stored blank + Result
// 'Absent', displayed မဖြေ). A rank that is not a positive integer and
// a stream GAS does not allow are sent blank rather than rejected.
export const EXAM_IMPORT_MAX_CHUNK = 400;

export function buildImportChunks(rows, options = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const size = Math.min(EXAM_IMPORT_MAX_CHUNK, Math.max(1, Number(options.chunkSize) || EXAM_IMPORT_MAX_CHUNK));
  const groups = new Map();
  for (const r of list) {
    const k = [r.Academic_Year, r.Exam_Name, r.Grade].join('|');
    if (!groups.has(k)) groups.set(k, { Academic_Year: r.Academic_Year, Exam_Name: r.Exam_Name, Grade: String(r.Grade), rows: [] });
    groups.get(k).rows.push(r);
  }
  const chunks = [];
  for (const g of groups.values()) {
    for (let i = 0; i < g.rows.length; i += size) {
      chunks.push({
        action: 'importExamRecords',
        importId: options.importId || '',
        // Scoped replace (user-ordered full correction), ONE contract
        // with 13_Exam_Import: replaceScope:true on EVERY chunk. The
        // scope is derived SERVER-side from the chunk alone (year +
        // grade 10/11/12 + the proven old/new names of its canonical
        // exam; a client-sent name list is never trusted, so none is
        // sent). GAS makes the full backup copy once per importId,
        // deletes a scope only on its first arriving chunk, and a
        // per-scope marker makes later chunks and every retry of the
        // same importId skip the delete. Every-chunk (not first-only)
        // is what stays safe if a first chunk's delete lands but its
        // response is lost, or chunks ever arrive out of order: the
        // marker, not client bookkeeping, decides. Proven end to end
        // in gas-test/contract.mjs against the real GAS file.
        ...(options.replaceScope ? { replaceScope: true } : {}),
        chunkIndex: chunks.length,
        totalChunks: 0, // filled below, once every group is split
        ...(options.fileName ? { fileName: options.fileName } : {}),
        Academic_Year: g.Academic_Year,
        Exam_Name: g.Exam_Name,
        Grade: g.Grade,
        records: g.rows.slice(i, i + size).map((r) => ({
          Student_ID: r.Student_ID,
          Name: r.Name,
          Subject: r.Subject,
          Score: r.Absent ? '' : r.Score,
          Max_Score: r.Max_Score,
          Section: r.Section || '',
          Rank: Number.isInteger(Number(r.Rank)) && Number(r.Rank) >= 1 && String(r.Rank).trim() !== '' ? Number(r.Rank) : '',
          Absent: !!r.Absent,
          Stream: ['', 'Bio', 'Eco', 'General'].includes(r.Stream || '') ? (r.Stream || '') : '',
        })),
      });
    }
  }
  chunks.forEach((c) => { c.totalChunks = chunks.length; });
  return chunks;
}

// Dry-run bodies: exactly ONE call per Academic_Year+Exam_Name+Grade
// group (the group's first real chunk, verbatim, plus dryRun:true).
// GAS writes nothing on dryRun and returns wouldDelete for the whole
// scope, so summing per chunk would double-count a >400 group — one
// call per group is the only correct shape. Same importId as the real
// import; dryRun leaves no marker, so the real run still replaces.
export function buildDryRunChunks(chunks) {
  const seen = new Set();
  const out = [];
  for (const c of Array.isArray(chunks) ? chunks : []) {
    const k = [c.Academic_Year, c.Exam_Name, c.Grade].join('|');
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ ...c, dryRun: true });
  }
  return out;
}
