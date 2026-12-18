// Performance Hub Compare picker tests (v1.00.21) — synthetic students only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COMPARE_STUDENTS, MAX_PICKER_RESULTS,
  topCompareIds, compareSectionsPresent, searchCompareCandidates,
  addCompareId, removeCompareId, validCompareIds,
} from './comparePicker.js';

// 60 synthetic Grade 12 students: the checkbox-wall size that broke
// the old tab. Sections A/B/C, latest (OCT) totals 300..595 so the
// top scorer is known exactly; student 7 has no OCT at all.
function bigClass() {
  const data = {};
  for (let i = 1; i <= 60; i++) {
    const id = 'ENR-SYN-' + String(i).padStart(3, '0');
    data[id] = {
      name: 'စမ်းသပ်ကျောင်းသား ' + i,
      section: ['A', 'B', 'C'][i % 3],
      months: {
        MAY: { subs: { Myan: 50 }, total: 300 + i, rank: 61 - i },
        ...(i === 7 ? {} : { OCT: { subs: { Myan: 60 }, total: 300 + i * 5, rank: 61 - i } }),
      },
    };
  }
  return data;
}
const fields = {
  'ENR-SYN-042': ['U Uniquefathername', '09-777-123-456', 'Uniqueschool BEHS', 'REG-4242'],
  'ENR-SYN-043': ['Father Ordinary', '09-111-111-111'],
};

test('empty query renders nobody — the full class list never appears', () => {
  const data = bigClass();
  for (const q of ['', '   ', null, undefined]) {
    const r = searchCompareCandidates(data, { query: q, latestMonth: 'OCT' });
    assert.deepEqual(r, { results: [], totalMatches: 0, moreCount: 0 });
  }
  // A section alone, without a query, is still not a list.
  assert.equal(searchCompareCandidates(data, { query: '', section: 'A' }).results.length, 0);
});

test('broad query caps at 8 and honestly reports the rest', () => {
  const r = searchCompareCandidates(bigClass(), { query: 'စမ်းသပ်ကျောင်းသား', latestMonth: 'OCT' });
  assert.equal(r.results.length, MAX_PICKER_RESULTS);
  assert.equal(r.totalMatches, 60);
  assert.equal(r.moreCount, 52);
  // Highest latest total first: student 60 (600), then 59 ...
  assert.equal(r.results[0].id, 'ENR-SYN-060');
  assert.equal(r.results[0].latestTotal, 600);
  assert.equal(r.results[0].latestRank, 1);
});

test('universal search: father, phone, previous school, registration, ID', () => {
  const data = bigClass();
  const find = (q) => searchCompareCandidates(data, { query: q, fieldsById: fields, latestMonth: 'OCT' });
  for (const q of ['Uniquefathername', '09777123456', '09 777 123', 'Uniqueschool', 'REG-4242', 'ENR-SYN-042']) {
    const r = find(q);
    assert.equal(r.totalMatches, 1, q);
    assert.equal(r.results[0].id, 'ENR-SYN-042', q);
  }
  assert.equal(find('မရှိသောအမည်xyz').totalMatches, 0);
});

test('section dropdown narrows the search, All does not', () => {
  const data = bigClass();
  const a = searchCompareCandidates(data, { query: 'စမ်းသပ်', section: 'A', latestMonth: 'OCT' });
  assert.equal(a.totalMatches, 20); // i % 3 === 0 -> A
  assert.ok(a.results.every((x) => x.section === 'A'));
  assert.equal(searchCompareCandidates(data, { query: 'စမ်းသပ်', section: 'All' }).totalMatches, 60);
  assert.equal(searchCompareCandidates(data, { query: 'စမ်းသပ်', section: 'Z' }).totalMatches, 0);
  assert.deepEqual(compareSectionsPresent(data), ['A', 'B', 'C']);
  assert.deepEqual(compareSectionsPresent({ x: { name: 'n', section: '  ', months: {} } }), []);
});

test('already-selected students stay visible, marked', () => {
  const r = searchCompareCandidates(bigClass(), {
    query: 'ENR-SYN-042', selectedIds: ['ENR-SYN-042'], latestMonth: 'OCT',
  });
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].selected, true);
});

test('Top 5 is the five highest latest totals, deterministic on ties', () => {
  assert.deepEqual(topCompareIds(bigClass(), 'OCT'),
    ['ENR-SYN-060', 'ENR-SYN-059', 'ENR-SYN-058', 'ENR-SYN-057', 'ENR-SYN-056']);
  const tied = {
    b: { name: 'ခ', section: 'A', months: { OCT: { subs: {}, total: 500 } } },
    a: { name: 'က', section: 'A', months: { OCT: { subs: {}, total: 500 } } },
    c: { name: 'ဂ', section: 'A', months: { MAY: { subs: {}, total: 590 } } }, // no OCT
  };
  assert.deepEqual(topCompareIds(tied, 'OCT'), ['a', 'b', 'c']); // tie by name, no-latest last, small grade fills
  assert.equal(topCompareIds(bigClass(), 'OCT', 99).length, MAX_COMPARE_STUDENTS); // never over the cap
  assert.deepEqual(topCompareIds(null, 'OCT'), []);
  assert.deepEqual(topCompareIds({}, null), []);
});

test('add respects the 10 maximum and says why a tap did nothing', () => {
  let ids = [];
  for (let i = 1; i <= 10; i++) {
    const r = addCompareId(ids, 'id' + i);
    assert.equal(r.added, true);
    ids = r.ids;
  }
  const full = addCompareId(ids, 'id11');
  assert.equal(full.added, false);
  assert.equal(full.reason, 'full');
  assert.equal(full.ids.length, 10);
  assert.equal(addCompareId(ids, 'id3').reason, 'already');
  assert.equal(addCompareId(ids, '').reason, 'invalid');
  assert.deepEqual(removeCompareId(ids, 'id3').includes('id3'), false);
  assert.equal(addCompareId(removeCompareId(ids, 'id3'), 'id11').added, true); // room again after a removal
});

test('stale ids from another grade or a reload never count or render', () => {
  const data = bigClass();
  assert.deepEqual(
    validCompareIds(data, ['ENR-SYN-001', 'ENR-OTHER-GRADE', 'ENR-SYN-001', 'ENR-SYN-002']),
    ['ENR-SYN-001', 'ENR-SYN-002']);
  assert.deepEqual(validCompareIds(null, ['x']), []);
  assert.deepEqual(validCompareIds(data, 'junk'), []);
  assert.equal(validCompareIds(data, Object.keys(data)).length, MAX_COMPARE_STUDENTS);
});

test('junk input is honest, never throws', () => {
  assert.deepEqual(searchCompareCandidates(null, { query: 'x' }), { results: [], totalMatches: 0, moreCount: 0 });
  assert.equal(searchCompareCandidates({ a: { name: 'က' } }, { query: 'က' }).results[0].latestTotal, null);
  assert.deepEqual(compareSectionsPresent(undefined), []);
  assert.deepEqual(removeCompareId(null, 'x'), []);
});
