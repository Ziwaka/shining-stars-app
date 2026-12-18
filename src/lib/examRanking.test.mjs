// Shared exam ranking tests (v1.00.24) — synthetic students only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rankCohort, rankByStream, streamFromSubjects } from './examRanking.js';
import { topCompareIds } from './comparePicker.js';
import { buildCompare } from './examCompare.js';

test('627 tie: same rank 2,2 and 3 is skipped (user report)', () => {
  const r = rankCohort([
    { id: 'd', name: 'ဃ', total: 626, failCount: 0 },
    { id: 'b', name: 'ခ', total: 627, failCount: 0 },
    { id: 'a', name: 'က', total: 636, failCount: 0 },
    { id: 'c', name: 'ဂ', total: 627, failCount: 0 },
  ]);
  assert.deepEqual(r.map((e) => [e.id, e.rank]), [['a', 1], ['b', 2], ['c', 2], ['d', 4]]);
});

test('fewer fails first: higher total with 1 fail ranks below', () => {
  const r = rankCohort([
    { id: 'x', name: 'က', total: 650, failCount: 1 },
    { id: 'y', name: 'ခ', total: 420, failCount: 0 },
    { id: 'z', name: 'ဂ', total: 650, failCount: 1 },
  ]);
  assert.deepEqual(r.map((e) => [e.id, e.rank]), [['y', 1], ['x', 2], ['z', 2]]);
  // Same total, different fails is NOT a tie.
  const r2 = rankCohort([
    { id: 'x', name: 'က', total: 500, failCount: 1 },
    { id: 'y', name: 'ခ', total: 500, failCount: 0 },
  ]);
  assert.deepEqual(r2.map((e) => e.rank), [1, 2]);
});

test('Bio and Eco separate: both have a Rank 1', () => {
  const g = rankByStream([
    { id: 'b1', name: 'က', total: 636, failCount: 0, stream: 'Bio' },
    { id: 'e1', name: 'ခ', total: 561, failCount: 0, stream: 'Eco' },
    { id: 'b2', name: 'ဂ', total: 561, failCount: 0, stream: 'Bio' },
  ]);
  assert.equal(g.Bio[0].rank, 1); assert.equal(g.Eco[0].rank, 1);
  assert.equal(g.Bio[1].rank, 2); // Eco 561 never pushes Bio down
  assert.equal(streamFromSubjects({ Myan: 1, Eco: 2 }), 'Eco');
  assert.equal(streamFromSubjects(['Myan']), 'General');
});

test('Top 5 is exactly Rankings first five rows, stream-scoped', () => {
  // Compare data shaped as the Performance page builds it, ranks
  // from the shared rule: Eco rank 1 and a missing-exam student
  // must never enter the Bio Top 5.
  const bio = rankCohort([636, 627, 627, 626, 624, 591].map((t, i) =>
    ({ id: 'b' + i, name: 'စမ်း' + i, total: t, failCount: 0 })));
  const data = {};
  bio.forEach((e) => { data[e.id] = { name: e.name, months: { OCT: { total: e.total, rank: e.rank, stream: 'Bio' } } }; });
  data.e1 = { name: 'ဘောဂ', months: { OCT: { total: 699, rank: 1, stream: 'Eco' } } };
  data.m1 = { name: 'ပျောက်', months: { MAY: { total: 600, rank: 1, stream: 'Bio' } } };
  assert.deepEqual(topCompareIds(data, 'OCT', 5, 'Bio'), bio.slice(0, 5).map((e) => e.id));
  assert.deepEqual(bio.map((e) => e.rank), [1, 2, 2, 4, 5, 6]);
  assert.deepEqual(topCompareIds(data, 'OCT', 5, 'Eco'), ['e1']);
});

test('class Compare: absent counts in ranking, missing exam no rank, May alone', () => {
  const OCT = 'October Midterm Test', MAY = 'May YKH Summer Classes Test';
  const subs7 = ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio', 'Social'];
  const rowsFor = (id, name, exam, subs, marks) => subs.map((subject, i) => ({
    Academic_Year: '2026-2027', Exam_Name: exam, Grade: '12', Section: 'A',
    Student_ID: id, Name: name, Subject: subject, Max_Score: 100, Stream: 'Bio',
    ...(marks[i] === 'ABSENT'
      ? { Score: 0, Result: 'Absent', Absent: true, Remark: 'မဖြေ' }
      : { Score: marks[i], Result: marks[i] >= 40 ? 'Pass' : 'Fail', Absent: false }),
    Rank: 99, // a wrong stored rank must never win
  }));
  const rows = [
    ...rowsFor('a', 'က', OCT, subs7, [91, 91, 91, 91, 91, 91, 90]),        // 636
    ...rowsFor('b', 'ခ', OCT, subs7, [90, 90, 90, 90, 90, 90, 87]),        // 627
    ...rowsFor('c', 'ဂ', OCT, subs7, [89, 90, 90, 90, 90, 90, 88]),        // 627
    ...rowsFor('d', 'ဃ', OCT, subs7, [100, 100, 100, 100, 100, 100, 'ABSENT']), // 600, မဖြေ 1
    ...rowsFor('e', 'င', OCT, subs7, [60, 60, 60, 60, 60, 60, 60]),        // 420, 0 fails
    ...rowsFor('f', 'စ', MAY, subs7.slice(0, 6), [100, 100, 100, 100, 100, 100]), // May only
  ];
  const c = buildCompare(rows, { year: '2026-2027', grade: '12', exams: [MAY, OCT] });
  const by = (id) => c.students.find((s) => s.id === id);
  assert.equal(by('a').exams[OCT].rank, 1);
  assert.equal(by('b').exams[OCT].rank, 2);
  assert.equal(by('c').exams[OCT].rank, 2);
  assert.equal(by('e').exams[OCT].rank, 4); // 3 skipped; 420/0-fail above 600/မဖြေ
  assert.equal(by('d').exams[OCT].rank, 5);
  assert.equal(by('f').exams[OCT], null);   // missing exam: no rank at all
  assert.equal(by('f').exams[MAY].rank, 1); // May ranked within May only
  assert.equal(by('f').exams[MAY].max, 600);
});
