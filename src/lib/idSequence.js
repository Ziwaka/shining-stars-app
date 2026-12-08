// Student ID sequence check (v1.00.00). IDs are caller-supplied
// (GAS addStudent requires Enrollment No.) and deletes are soft
// (Status=false, row kept), so gaps are traceable from the directory
// list including archived rows. A gap is shown as an ID with no record;
// no name or PII is ever invented for a missing ID. Self-contained: no
// imports, so the unit test can load the real source.
export function parseStudentId(value) {
  const s = String(value == null ? '' : value).trim();
  if (!s) return null;
  const parts = s.split('/');
  if (parts.length !== 3) return null;
  const year = parts[0].trim();
  if (!/^\d{2}$/.test(year)) return null;
  const gp = parts[1].trim().toUpperCase();
  let gradeKey = '';
  if (gp === 'KG') gradeKey = 'KG';
  else {
    const m = gp.match(/^G(\d{1,2})[A-Z]?$/);
    if (!m) return null;
    const n = Number(m[1]);
    if (n < 1 || n > 12) return null;
    gradeKey = String(n);
  }
  const seq = Number(parts[2].trim());
  if (!Number.isInteger(seq) || seq < 1) return null;
  return { year: year, gradeKey: gradeKey, seq: seq, raw: s };
}
export function findSequenceGaps(rows, gradeKey) {
  const key = String(gradeKey == null ? '' : gradeKey).trim();
  const seen = {};
  const duplicates = [];
  const list = Array.isArray(rows) ? rows : [];
  list.forEach(function (r) {
    const p = parseStudentId(r && (r['Enrollment No.'] || r.Student_ID || r['Student ID']));
    if (!p) return;
    if (key && p.gradeKey !== key) return;
    if (seen[p.seq]) {
      if (duplicates.indexOf(p.seq) === -1) duplicates.push(p.seq);
      return;
    }
    seen[p.seq] = p;
  });
  const seqs = Object.keys(seen).map(Number).sort(function (a, b) { return a - b; });
  if (seqs.length === 0) return { gradeKey: key, min: 0, max: 0, present: seqs, missing: [], duplicates: duplicates, capped: false };
  const min = seqs[0];
  const max = seqs[seqs.length - 1];
  if (max - min > 500) return { gradeKey: key, min: min, max: max, present: seqs, missing: [], duplicates: duplicates, capped: true };
  const missing = [];
  for (let n = min; n <= max; n++) { if (!seen[n]) missing.push(n); }
  return { gradeKey: key, min: min, max: max, present: seqs, missing: missing, duplicates: duplicates, capped: false };
}
export function formatSeq(seq) {
  return String(seq).padStart(3, '0');
}
