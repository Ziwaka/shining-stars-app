// ONE exam ranking rule for the whole app (v1.00.24).
//
// User report 2026-12-19: two Grade 12 October totals of 627 showed
// Rank 2 and Rank 3 in Performance Compare, and Compare's first
// student was only 3rd in Rankings. Root causes: Compare numbered
// rows index+1 by total alone (Bio+Eco mixed, fails ignored), while
// Rankings sorted a cumulative average of every exam's percentages.
// The school file itself was right (2, 2, next 4).
//
// The rule, non-negotiable: within ONE exam + ONE grade + ONE stream
// (Bio and Eco never mix), fewer failed subjects first, then total
// descending. Ties (same fail count AND same total) get the SAME
// rank and the next rank is skipped — competition ranking 1,2,2,4.
// A မဖြေ (absent) subject counts in the fail count, exactly as the
// approved import does (examImport.js: score 0 is < 40). A student
// with no rows for an exam simply has no entry here — never rank 0,
// never last. Order inside a tie is name, then id, so every surface
// lists tied students identically.

export const STREAM_ORDER = ['Bio', 'Eco', 'General'];
export const STREAM_LABEL = { Bio: 'ဇီဝဗေဒ', Eco: 'ဘောဂဗေဒ', General: 'အထွေထွေ' };

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Sort one cohort into ranking order (no ranks yet).
export function byRankingOrder(a, b) {
  return num(a.failCount) - num(b.failCount) ||
    num(b.total) - num(a.total) ||
    String(a.name || '').localeCompare(String(b.name || '')) ||
    String(a.id || '').localeCompare(String(b.id || ''));
}

// One cohort (one exam, grade, stream) -> sorted entries with .rank.
// Entries: { id, name, total, failCount, ... } — extra fields kept.
export function rankCohort(entries) {
  const sorted = (Array.isArray(entries) ? entries : []).slice().sort(byRankingOrder);
  let lastKey = null;
  let lastRank = 0;
  return sorted.map((e, i) => {
    const key = `${num(e.failCount)}|${num(e.total)}`;
    const rank = key === lastKey ? lastRank : i + 1;
    lastKey = key;
    lastRank = rank;
    return { ...e, rank };
  });
}

// Entries carrying .stream -> { Bio: [ranked...], Eco: [...] } with
// only the streams actually present, in STREAM_ORDER.
export function rankByStream(entries) {
  const groups = {};
  (Array.isArray(entries) ? entries : []).forEach((e) => {
    const s = STREAM_ORDER.includes(e.stream) ? e.stream : 'General';
    (groups[s] ??= []).push(e);
  });
  const out = {};
  STREAM_ORDER.forEach((s) => { if (groups[s]?.length) out[s] = rankCohort(groups[s]); });
  return out;
}

// Stream from canonical subject keys present (Bio/Eco), else General.
export function streamFromSubjects(subjects) {
  const keys = Array.isArray(subjects) ? subjects : Object.keys(subjects || {});
  if (keys.includes('Bio')) return 'Bio';
  if (keys.includes('Eco')) return 'Eco';
  return 'General';
}
