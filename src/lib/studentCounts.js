// Student counting rules (v1.00.00). One definition shared by Dashboard,
// Directory and Analytics labels. Same rules as GAS _isActiveStatus /
// _sexBucket / _hostelBucket: active iff Status is boolean true or the
// trimmed case-insensitive string TRUE, ACTIVE, 1 or YES (missing Status
// is INACTIVE); Sex M/MALE/ကျား and F/FEMALE/မ, anything else
// unclassified; residence hostel iff the normalised School/Hostel value
// contains "hostel" or "boarding", otherwise day (bucket name "day" here,
// "school" in GAS - same bucket). There is no unknown residence bucket;
// unclassifiedResidence is always 0 and is kept only for shape stability.
// Headline totals come from the GAS getStudentSnapshot action (see
// studentSnapshot.js); countStudents is row-derived detail only and must
// never be presented as the headline total.
export function isActiveStudent(row) {
  if (!row) return false;
  const s = row.Status;
  if (s === true) return true;
  const t = String(s == null ? '' : s).trim().toUpperCase();
  return t === 'TRUE' || t === 'ACTIVE' || t === '1' || t === 'YES';
}
export function classifySex(row) {
  const sex = String((row && row.Sex) || '').trim().toUpperCase();
  if (sex === 'M' || sex === 'MALE' || sex === '\u1000\u103b\u102c\u1038') return 'male';
  if (sex === 'F' || sex === 'FEMALE' || sex === '\u1019') return 'female';
  return 'other';
}
export function classifyResidence(row) {
  const v = String((row && (row['School/Hostel'] || row.School_Hostel)) || '').trim().toLowerCase();
  if (v.indexOf('hostel') !== -1 || v.indexOf('boarding') !== -1) return 'hostel';
  return 'day';
}
export function countStudents(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const out = { total: list.length, active: 0, archived: 0, male: 0, female: 0, unclassifiedSex: 0, hostel: 0, day: 0, unclassifiedResidence: 0 };
  list.forEach(function (r) {
    if (!isActiveStudent(r)) { out.archived += 1; return; }
    out.active += 1;
    const sx = classifySex(r);
    if (sx === 'male') out.male += 1;
    else if (sx === 'female') out.female += 1;
    else out.unclassifiedSex += 1;
    const rs = classifyResidence(r);
    if (rs === 'hostel') out.hostel += 1;
    else out.day += 1;
  });
  return out;
}
// coerceSnapshotCounts: shape-checks a getStudentSnapshot response into
// the counts object pages display. Returns null when the snapshot is
// missing or malformed, so callers fail closed with an honest message
// instead of a local recount. Never counts rows.
export function coerceSnapshotCounts(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const n = function (v) { const x = Number(v); return Number.isFinite(x) ? x : null; };
  const total = n(raw.total);
  const active = n(raw.active);
  const archived = n(raw.archived);
  if (total === null || active === null || archived === null) return null;
  const male = n(raw.male); const female = n(raw.female); const unknownSex = n(raw.unknownSex);
  const hostel = n(raw.hostel); const day = n(raw.school); const unknownHostel = n(raw.unknownHostel);
  if (male === null || female === null || unknownSex === null || hostel === null || day === null || unknownHostel === null) return null;
  const gradeCounts = (raw.gradeCounts && typeof raw.gradeCounts === 'object' && !Array.isArray(raw.gradeCounts)) ? raw.gradeCounts : null;
  if (gradeCounts === null) return null;
  return { total: total, active: active, archived: archived, male: male, female: female, unknownSex: unknownSex, hostel: hostel, day: day, unknownHostel: unknownHostel, gradeCounts: gradeCounts };
}
