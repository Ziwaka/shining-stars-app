// Compare Data logic tests (v1.00.20) — synthetic students only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompare, subjectTrack, sortCompare, buildExportRows, compareFilename,
  compareYears, compareGrades, compareSections, compareExams, compareSubjects,
  rankNumber, fmtRankDiff,
} from './examCompare.js';

const MAY = 'May YKH Summer Classes Test';
const JUL = 'July Chapter End Test';
const OCT = 'October Midterm Test';
const MAY_SUBS = ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio']; // /600, no Social
const SUBS7 = [...MAY_SUBS, 'Social']; // /700

// marks: {subject: score | 'ABSENT'}; unspecified subjects get `fill`.
function examRows({ id, name, exam, subs, marks = {}, fill = 50, rank = '', section = 'A', stream = 'Bio', grade = '12', year = '2026-2027' }) {
  return subs.map((subject) => {
    const m = subject in marks ? marks[subject] : fill;
    const absent = m === 'ABSENT';
    return {
      Academic_Year: year, Exam_Name: exam, Term: exam, Grade: grade, Section: section,
      Student_ID: id, Name: name, Subject: subject,
      Score: absent ? '' : m, Max_Score: 100,
      Percentage: absent ? '' : m, Letter_Grade: absent ? '' : '',
      Result: absent ? 'Absent' : (m >= 40 ? 'Pass' : 'Fail'),
      Distinction: !absent && m >= 80, Rank: rank,
      Absent: absent, Stream: stream, Remark: absent ? 'မဖြေ' : '',
    };
  });
}

const rows = [
  // တစ်: May 360/600=60% rank10 -> Jul 490/700=70% rank4 -> Oct 455/700=65% rank6
  ...examRows({ id: 'ENR-1', name: 'စမ်းတစ်', exam: MAY, subs: MAY_SUBS, fill: 60, rank: 10 }),
  ...examRows({ id: 'ENR-1', name: 'စမ်းတစ်', exam: JUL, subs: SUBS7, fill: 70, rank: 4 }),
  ...examRows({ id: 'ENR-1', name: 'စမ်းတစ်', exam: OCT, subs: SUBS7, fill: 65, rank: '6/30' }),
  // နှစ်: absent Maths + one fail in July, no May at all
  ...examRows({ id: 'ENR-2', name: 'စမ်းနှစ်', exam: JUL, subs: SUBS7, fill: 50, marks: { Maths: 'ABSENT', Eng: 30 }, rank: 20, section: 'B' }),
  ...examRows({ id: 'ENR-2', name: 'စမ်းနှစ်', exam: OCT, subs: SUBS7, fill: 80, rank: 2, section: 'B' }),
  // သုံး: Eco stream, drops hard, missing October
  ...examRows({ id: 'ENR-3', name: 'စမ်းသုံး', exam: MAY, subs: ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Eco'], fill: 90, rank: 1, stream: 'Eco' }),
  ...examRows({ id: 'ENR-3', name: 'စမ်းသုံး', exam: JUL, subs: ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Eco', 'Social'], fill: 40, rank: 25, stream: 'Eco' }),
  // other grade / other year noise + old spellings that must fold
  ...examRows({ id: 'ENR-9', name: 'စမ်းကိုးး', exam: JUL, subs: SUBS7, fill: 99, grade: '10' }),
  ...examRows({ id: 'ENR-8', name: 'စမ်းရှစ်', exam: JUL, subs: SUBS7, fill: 99, year: '2025-2026' }),
  { Academic_Year: '2026-2027', Exam_Name: 'May Chapter End Test', Grade: 'Grade 12', Section: 'A', Student_ID: 'ENR-1', Name: 'စမ်းတစ်', Subject: 'Myanmar', Score: 60, Max_Score: 100, Result: 'Pass', Rank: 10, Stream: 'Bio' },
  { Academic_Year: '2026-2027', Exam_Name: JUL, Grade: '12', Section: 'A', Student_ID: 'ENR-1', Name: 'စမ်းတစ်', Subject: 'ကျဘာသာ အရေအတွက်', Score: 0, Max_Score: 100 },
];
const cmp = () => buildCompare(rows, { year: '2026-2027', grade: '12', exams: [OCT, MAY, JUL] });
const byId = (c, id) => c.students.find((s) => s.id === id);

test('options come from data, canonical exam order, old spellings folded', () => {
  assert.deepEqual(compareYears(rows), ['2026-2027', '2025-2026']);
  assert.deepEqual(compareGrades(rows, '2026-2027'), ['10', '12']);
  assert.deepEqual(compareSections(rows, '2026-2027', '12'), ['A', 'B']);
  assert.deepEqual(compareExams(rows, '2026-2027', '12'), [MAY, JUL, OCT]);
  assert.deepEqual(compareSubjects(rows, '2026-2027', '12'), ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio', 'Eco', 'Social']);
});

test('May /600 vs July /700: totals as stored, change in % points only', () => {
  const c = cmp(); const s = byId(c, 'ENR-1');
  assert.deepEqual(c.exams, [MAY, JUL, OCT]);
  assert.equal(s.exams[MAY].total, 360); assert.equal(s.exams[MAY].max, 600); assert.equal(s.exams[MAY].pct, 60);
  assert.equal(s.exams[JUL].total, 490); assert.equal(s.exams[JUL].max, 700); assert.equal(s.exams[JUL].pct, 70);
  assert.equal(s.changes[JUL].pctDiff, 10); // never 490-360=130
  assert.equal(s.changes[OCT].pctDiff, -5);
  assert.equal(s.changes[MAY], null);
});

test('duplicate folded row and ကျဘာသာ pseudo-subject never double a total', () => {
  const s = byId(cmp(), 'ENR-1');
  assert.equal(Object.keys(s.exams[MAY].subjects).length, 6);
  assert.equal(Object.keys(s.exams[JUL].subjects).length, 7);
});

test('shared ranking rule wins over a stored rank (v1.00.24)', () => {
  const s = byId(cmp(), 'ENR-1');
  // Stored said 6/30, but the Bio cohort here is ENR-2 (560) then
  // ENR-1 (455): rank 2 on every surface, never the stored text.
  assert.equal(s.exams[OCT].rank, 2); assert.equal(s.exams[OCT].rankRaw, '2');
  assert.equal(s.changes[JUL].rankDiff, 0);  // Bio rank 1 -> 1
  assert.equal(s.changes[OCT].rankDiff, -1); // 1 -> 2, down 1
  assert.equal(fmtRankDiff(6), '▲6'); assert.equal(fmtRankDiff(-2), '▼2'); assert.equal(fmtRankDiff(0), '—0');
  assert.equal(rankNumber(''), null); assert.equal(rankNumber('58/101'), 58);
});

test('absent is မဖြေ, not a fail and not a score; fail counted apart', () => {
  const s = byId(cmp(), 'ENR-2');
  assert.equal(s.exams[JUL].absents, 1);
  assert.equal(s.exams[JUL].fails, 1); // Eng 30 only
  assert.equal(s.exams[JUL].subjects.Maths.score, null);
  assert.equal(s.exams[JUL].max, 700);
  assert.equal(s.exams[JUL].total, 50 * 5 + 30);
});

test('missing exam stays null and its change is skipped, both directions', () => {
  const c = cmp();
  assert.equal(byId(c, 'ENR-2').exams[MAY], null);
  assert.equal(byId(c, 'ENR-2').changes[JUL], null); // no May to compare against
  assert.equal(byId(c, 'ENR-3').exams[OCT], null);
  assert.equal(byId(c, 'ENR-3').changes[OCT], null);
  assert.equal(byId(c, 'ENR-3').stream, 'Eco');
});

test('section filter uses latest selected section', () => {
  const c = buildCompare(rows, { year: '2026-2027', grade: '12', section: 'B', exams: [MAY, JUL, OCT] });
  assert.deepEqual(c.students.map((s) => s.id), ['ENR-2']);
});

test('subject track: score, letter A80/B60/C40, marks change, absent gap', () => {
  const c = cmp();
  const t = subjectTrack(byId(c, 'ENR-1'), c.exams, 'Maths');
  assert.deepEqual(t.map((x) => x.cell.score), [60, 70, 65]);
  assert.deepEqual(t.map((x) => x.cell.letter), ['B', 'B', 'B']);
  assert.deepEqual(t.map((x) => x.marksDiff), [null, 10, -5]);
  const a = subjectTrack(byId(c, 'ENR-2'), c.exams, 'Maths');
  assert.equal(a[0].cell, null); assert.equal(a[1].cell.absent, true);
  assert.equal(a[2].cell.letter, 'A'); assert.equal(a[2].marksDiff, null); // prev absent
  assert.equal(subjectTrack(byId(c, 'ENR-2'), c.exams, 'Eng')[1].cell.letter, 'D');
});

test('sorts: rank latest, % up, % down, name, enrollment; no-change last', () => {
  const c = cmp();
  // Oct Bio ranks: ENR-2 =1, ENR-1=2, ENR-3 missing -> last
  assert.deepEqual(sortCompare(c.students, 'rank', c.exams).map((s) => s.id), ['ENR-2', 'ENR-1', 'ENR-3']);
  // Oct % change: ENR-2 up big (40->80), ENR-1 -5, ENR-3 none
  assert.deepEqual(sortCompare(c.students, 'up', c.exams).map((s) => s.id), ['ENR-2', 'ENR-1', 'ENR-3']);
  assert.deepEqual(sortCompare(c.students, 'down', c.exams).map((s) => s.id), ['ENR-1', 'ENR-2', 'ENR-3']);
  assert.deepEqual(sortCompare(c.students, 'enrollment', c.exams).map((s) => s.id), ['ENR-1', 'ENR-2', 'ENR-3']);
  assert.equal(sortCompare(c.students, 'name', c.exams).length, 3);
});

test('class summary: count, average %, passed all, distinctions', () => {
  const c = cmp();
  assert.equal(c.summary.count, 3);
  assert.equal(c.summary.perExam[MAY].count, 2);
  assert.equal(c.summary.perExam[MAY].avgPct, 75); // (60+90)/2
  assert.equal(c.summary.perExam[JUL].passedAll, 2); // ENR-2 has fail+absent; ENR-3 all 40 = pass
  assert.equal(c.summary.perExam[OCT].distinctions, 7); // ENR-2 all 80
  assert.equal(c.summary.perExam[OCT].distinctionStudents, 1);
});

test('export rows: Myanmar headers, — for missing, % change, subject view', () => {
  const c = cmp();
  const sorted = sortCompare(c.students, 'enrollment', c.exams);
  const ex = buildExportRows(sorted, c.exams, { year: '2026-2027', grade: '12' });
  assert.match(ex.title[0], /နှိုင်းယှဉ်စာရင်း/);
  assert.match(ex.title[2], /\/600/);
  assert.deepEqual(ex.header.slice(0, 5), ['စဉ်', 'အမည်', 'Enrollment', 'အခန်း', 'ဘာသာတွဲ']);
  assert.equal(ex.body[0][1], 'စမ်းတစ်');
  assert.deepEqual(ex.body[0].slice(5, 12), [360, 600, 60, '1', 0, 0, 0]); // shared-rule Bio rank, not stored 10
  assert.ok(ex.body[0].includes('▼1')); // Oct 1 -> 2
  assert.equal(ex.body[1][5], '—'); // ENR-2 no May
  assert.equal(ex.aoa.length, 6 + 3);
  const subj = buildExportRows(sorted, c.exams, { year: '2026-2027', grade: '12', subject: 'Maths' });
  assert.match(subj.title[1], /သင်္ချာ/);
  assert.ok(subj.body[1].includes('မဖြေ'));
  assert.equal(compareFilename({ grade: '12', exams: c.exams, year: '2026-2027' }),
    'Compare_Grade12_AllSections_May-July-October_2026-2027.xlsx');
});

test('empty / junk input is honest, never throws', () => {
  const c = buildCompare(null, { exams: [MAY] });
  assert.equal(c.students.length, 0); assert.equal(c.summary.perExam[MAY].avgPct, null);
  assert.deepEqual(buildCompare([{}, null, 'x'], {}).students, []);
});
