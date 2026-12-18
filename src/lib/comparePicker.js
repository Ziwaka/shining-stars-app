// Performance Hub Compare picker (v1.00.21) — pure logic, no fetching.
//
// The Compare tab used to render one checkbox per student of the
// grade (a wall of ~110 names for Grade 12, pushing the actual
// comparison off the screen). This module is the search-first
// replacement's brain: type anything (name, parent, phone, ID, ...)
// and at most 8 candidates appear; chosen students become removable
// chips, at most 10; "Top 5" picks the highest latest-month totals.
//
// Input is the compareData map the page already builds from
// Exam_Records: { studentId: { name, section, months: { MAY:
// { subs, total, rank }, ... } } }. Universal search reuses the one
// shared matcher from personSearch (zero-import module, so no cycle);
// the caller joins the directory row and passes its searchable fields
// per id, exactly like the Rankings tab does.

import { personMatchFields } from './personSearch.js';

export const MAX_COMPARE_STUDENTS = 10;
export const MAX_PICKER_RESULTS = 8;
export const TOP_PICK_COUNT = 5;

const latestTotalOf = (stu, latestMonth) => {
  const t = latestMonth && stu && stu.months ? stu.months[latestMonth]?.total : null;
  return typeof t === 'number' && !isNaN(t) ? t : 0;
};

// Deterministic order everywhere: latest total desc, then name, then
// id — so equal totals never shuffle between renders or machines.
function byLatestThenName(compareData, latestMonth) {
  return (a, b) =>
    latestTotalOf(compareData[b], latestMonth) - latestTotalOf(compareData[a], latestMonth) ||
    String(compareData[a]?.name || '').localeCompare(String(compareData[b]?.name || '')) ||
    String(a).localeCompare(String(b));
}

// Top N ids in the ONE ranking order (v1.00.24): the shared ranks
// the page computed (this exam, stream separate, fewer fails first,
// ties share a rank), so Compare's Top 5 is exactly Rankings' first
// five rows. With a stream, only that stream's cohort counts and a
// student missing the exam never fills in. Without ranks (legacy
// data) it falls back to latest total, name, id.
export function topCompareIds(compareData, latestMonth, n = TOP_PICK_COUNT, stream = null) {
  if (!compareData || typeof compareData !== 'object') return [];
  const cap = Math.max(0, Math.min(Number(n) || 0, MAX_COMPARE_STUDENTS));
  let ids = Object.keys(compareData);
  if (stream && latestMonth) {
    ids = ids.filter((id) => compareData[id]?.months?.[latestMonth]?.stream === stream);
  }
  const monthOf = (id) => (latestMonth ? compareData[id]?.months?.[latestMonth] : null);
  const ranked = ids.some((id) => monthOf(id)?.rank);
  if (!ranked) return ids.sort(byLatestThenName(compareData, latestMonth)).slice(0, cap);
  return ids.sort((a, b) => {
    const ma = monthOf(a), mb = monthOf(b);
    if (!ma?.rank && !mb?.rank) return String(a).localeCompare(String(b));
    if (!ma?.rank) return 1;
    if (!mb?.rank) return -1;
    return ma.rank - mb.rank ||
      String(compareData[a]?.name || '').localeCompare(String(compareData[b]?.name || '')) ||
      String(a).localeCompare(String(b));
  }).slice(0, cap);
}

// Sections actually present in this grade's exam data, for the
// dropdown — never a hard-coded A/B/C list that may not exist.
export function compareSectionsPresent(compareData) {
  if (!compareData || typeof compareData !== 'object') return [];
  const set = new Set();
  Object.values(compareData).forEach((stu) => {
    const s = String(stu?.section || '').trim();
    if (s) set.add(s);
  });
  return [...set].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

// Search candidates. An empty query returns NOTHING on purpose: the
// whole point is that the full class list is never rendered. The
// section dropdown only narrows a search. Results are capped at 8
// with the true match count kept, so the UI can say "+N more — keep
// typing" instead of silently hiding students. Already-selected
// students stay visible, marked selected, so a search never looks
// like it lost someone.
export function searchCompareCandidates(compareData, opts = {}) {
  const empty = { results: [], totalMatches: 0, moreCount: 0 };
  if (!compareData || typeof compareData !== 'object') return empty;
  const query = String(opts.query || '').trim();
  if (!query) return empty;
  const section = String(opts.section || 'All');
  const selected = new Set(Array.isArray(opts.selectedIds) ? opts.selectedIds : []);
  const fieldsById = opts.fieldsById && typeof opts.fieldsById === 'object' ? opts.fieldsById : {};
  const latestMonth = opts.latestMonth || null;
  const limit = Math.max(1, Number(opts.limit) || MAX_PICKER_RESULTS);

  const matched = Object.keys(compareData).filter((id) => {
    const stu = compareData[id];
    if (section !== 'All' && String(stu?.section || '').trim() !== section) return false;
    const extra = Array.isArray(fieldsById[id]) ? fieldsById[id] : [];
    return personMatchFields([stu?.name, id, stu?.section, ...extra], query);
  }).sort(byLatestThenName(compareData, latestMonth));

  const results = matched.slice(0, limit).map((id) => {
    const stu = compareData[id] || {};
    const month = latestMonth && stu.months ? stu.months[latestMonth] : null;
    return {
      id,
      name: stu.name || id,
      section: String(stu.section || '').trim(),
      latestTotal: month && typeof month.total === 'number' ? month.total : null,
      latestRank: month && month.rank ? month.rank : null,
      selected: selected.has(id),
    };
  });
  return { results, totalMatches: matched.length, moreCount: Math.max(0, matched.length - results.length) };
}

// Add one id, honestly: the caller can tell "already chosen" from
// "10 is the maximum" instead of a tap that silently does nothing.
export function addCompareId(selectedIds, id, max = MAX_COMPARE_STUDENTS) {
  const ids = Array.isArray(selectedIds) ? [...selectedIds] : [];
  if (!id) return { ids, added: false, reason: 'invalid' };
  if (ids.includes(id)) return { ids, added: false, reason: 'already' };
  if (ids.length >= max) return { ids, added: false, reason: 'full' };
  return { ids: [...ids, id], added: true, reason: 'ok' };
}

export function removeCompareId(selectedIds, id) {
  return (Array.isArray(selectedIds) ? selectedIds : []).filter((x) => x !== id);
}

// Ids that still exist in the current grade's data, in chosen order,
// duplicates dropped. A reload or grade change can leave stale ids
// behind; the count, chips and cards must only ever show real ones.
export function validCompareIds(compareData, selectedIds) {
  if (!compareData || typeof compareData !== 'object') return [];
  const seen = new Set();
  return (Array.isArray(selectedIds) ? selectedIds : []).filter((id) => {
    if (!compareData[id] || seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(0, MAX_COMPARE_STUDENTS);
}
