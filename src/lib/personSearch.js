// Person search helpers — one shared UNIVERSAL matcher (v1.00.17):
// typing ANY information about a person (father/mother/guardian name,
// previous school, phone, address, town, Registration No., class,
// house, position, department, email, ...) surfaces them at once,
// Myanmar + English, partial match, instant as typed. Search runs
// client-side over the row the page already loaded — no per-keystroke
// server call, and no field is searched that the session did not
// already receive (GAS scrubs student PII server-side; see pii.js).
// Zero imports: no import cycle is possible. norm / stripMarks below
// are character-identical to the Analysis page originals
// (ManagementLeaveAnalysisPage.js); the build harness asserts source
// and behavioural equivalence on fixture strings including Myanmar
// text.

export const norm = (s) => {
  if (s === null || s === undefined) return '';
  try { return String(s).normalize('NFC').trim().toLowerCase(); }
  catch (e) { return String(s).trim().toLowerCase(); }
};

export const stripMarks = (s) => {
  if (!s) return '';
  try {
    return String(s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u102B-\u103E\u103A-\u103F]/g, '')
      .trim()
      .toLowerCase();
  } catch (e) { return String(s).trim().toLowerCase(); }
};

export const normSearchText = norm;
export const stripSearchMarks = stripMarks;

// Keys that must NEVER be searchable, on any surface: credentials,
// photo/image URLs (a typed "cloudinary" must not match everyone),
// tokens/hashes, and internal bookkeeping keys (leading underscore,
// e.g. _rowIndex). Matched as a substring on the lowercased key with
// spaces/underscores/apostrophes removed.
const SEARCH_EXCLUDE_PATTERNS = ['password', 'photo', 'image', 'url', 'token', 'hash', 'secret', 'attachmentlink', 'salary', 'ရောဂါ', 'မစား'];
// salary + clinical/food-exclusion notes are excluded on purpose:
// searching them on a picker would be an oracle for data that
// surface does not display, even though authorised detail pages do.
// Student-PII key patterns, verbatim copy of src/lib/pii.js
// PII_DENY_PATTERNS (this module stays zero-import). Student-role
// surfaces pass { excludePII: true } so a field that arrived in the
// payload anyway (stale cache, direct response) can never be probed
// through search — defence in depth behind the GAS server scrub.
const SEARCH_PII_PATTERNS = ['phone', 'address', 'guardian', 'father', 'mother', 'parent', 'town', 'city', 'nrc', 'dob', 'birthdate', 'birth', 'religion', 'nation', 'emergency', 'occupation'];

function searchKeyNorm(key) {
  return String(key == null ? '' : key).toLowerCase().replace(/[\s_']/g, '');
}
export function isSearchExcludedKey(key, opts) {
  const raw = String(key == null ? '' : key);
  if (raw.startsWith('_')) return true;
  const nk = searchKeyNorm(raw);
  if (SEARCH_EXCLUDE_PATTERNS.some((d) => nk.indexOf(d) !== -1)) return true;
  if (opts && opts.excludePII) {
    if (nk.indexOf('မိဘ') !== -1) return true;
    if (SEARCH_PII_PATTERNS.some((d) => nk.indexOf(d) !== -1)) return true;
  }
  return false;
}

// EVERY searchable value in a loaded row: all scalar (string/number)
// fields except excluded keys above. This is what makes search
// universal — father/mother/guardian names, previous school, phones,
// address, town/city, Registration No., grade/section/class, house,
// position, department, email and any future sheet column are all
// covered without a field list to fall behind the sheet. Booleans
// (Status flags) and nested objects/arrays are not search text.
export function universalRowFields(row, opts) {
  if (!row || typeof row !== 'object') return [];
  const out = [];
  for (const key of Object.keys(row)) {
    if (isSearchExcludedKey(key, opts)) continue;
    const v = row[key];
    if (v === null || v === undefined || v === '') continue;
    if (typeof v === 'string' || typeof v === 'number') out.push(v);
  }
  return out;
}

// Directory-row fields for joined leave/stats searches. Since
// v1.00.17 this is the universal field set of the joined directory
// row, so a leave row is found by the person's father name, phone,
// previous school, etc. — not only name/ID. The caller still adds the
// leave/stats row's own Name / User_ID fields. Each field is checked
// SEPARATELY — never through a ||-chain that returns only the first id.
export function directoryPersonFields(row, opts) {
  return universalRowFields(row, opts);
}

// Field set for directory-row pickers. Since v1.00.17: universal
// (every searchable field in the loaded row). Student-role pickers
// pass { excludePII: true }.
export function personSearchFields(row, opts) {
  return universalRowFields(row, opts);
}

// Legacy name/ID-only field set. ONLY for student-role pickers
// (StudentLeave other-person search): universal search is a
// staff/management capability, and a student session must not gain
// a wider search over classmates than it had before v1.00.17 —
// GAS already scrubs PII for student sessions, this is the client
// half of the same boundary.
export function nameIdFields(row) {
  if (!row) return [];
  return [
    row['အမည်'],
    row['Name (ALL CAPITAL)'],
    row.Name,
    row.name,
    row.Staff_Name,
    row.Name_MM,
    row['Name (MM)'],
    row['မြန်မာအမည်'],
    row['Myanmar Name'],
    row['Enrollment No.'],
    row['Enrollment Number'],
    row.Student_ID,
    row['Student ID'],
    row['Registration No.'],
    row.Staff_ID,
    row.ID,
    row.Username,
  ].filter(Boolean);
}

// Digits only, Myanmar digits (၀-၉) folded to 0-9, so a phone typed
// as 09 777, 09-777, 09777 or ၀၉၇၇၇ all match a stored number in any
// of those formats.
export function digitsOf(s) {
  return String(s == null ? '' : s)
    .replace(/[\u1040-\u1049]/g, (c) => String(c.charCodeAt(0) - 0x1040))
    .replace(/[^0-9]/g, '');
}
// A query made only of digits / + / - / spaces / parentheses (at
// least 3 digits) is treated as a phone/number fragment and also
// matched digit-for-digit. Queries containing letters (IDs like
// ENR-2001, names) never take this path, so ID search is unchanged.
export function isPhoneLikeQuery(query) {
  const q = String(query == null ? '' : query).trim();
  if (!q || /[^\d\u1040-\u1049+\-\s()]/.test(q)) return false;
  return digitsOf(q).length >= 3;
}

function matchSingleToken(fields, token) {
  const q = norm(token);
  if (!q) return true;
  const qStripped = stripMarks(token);
  const qDigits = isPhoneLikeQuery(token) ? digitsOf(token) : '';
  for (const f of fields) {
    if (f === null || f === undefined || f === '') continue;
    if (norm(f).includes(q)) return true;
    if (qStripped && stripMarks(f).includes(qStripped)) return true;
    if (qDigits && digitsOf(f).includes(qDigits)) return true;
  }
  return false;
}

// True when the query matches ANY field, under norm or stripMarks
// matching, plus digit-normalised matching for phone-like queries.
// A multi-word query also matches when every word matches some field
// (e.g. a name plus a town typed together). Empty query matches all.
export function personMatchFields(fields, query) {
  const q = norm(query);
  if (!q) return true;
  const list = Array.isArray(fields) ? fields : [fields];
  if (matchSingleToken(list, query)) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) return tokens.every((t) => matchSingleToken(list, t));
  return false;
}

// Universal row match: any searchable field in the loaded row.
// opts.excludePII for student-role surfaces (see above);
// opts.extraFields for caller-joined text (leave history, notes).
export function personMatchRow(row, query, opts) {
  const fields = universalRowFields(row, opts);
  if (opts && Array.isArray(opts.extraFields)) fields.push(...opts.extraFields);
  return personMatchFields(fields, query);
}

// ID-first-then-name directory join, mirroring the Analysis page
// getMyanmarName predicates. Students first, then staff. Returns the
// directory row or null. An empty directory degrades to null, never throws.
export function findDirectoryPerson(allStudents, allStaff, userId, userName) {
  const students = Array.isArray(allStudents) ? allStudents : [];
  const staff = Array.isArray(allStaff) ? allStaff : [];
  if (userId || userName) {
    const student = students.find((s) =>
      (userId && (s.Student_ID === userId || s['Enrollment No.'] === userId || String(s['Enrollment No.'] || '') === String(userId))) ||
      (userName && (s['Name (ALL CAPITAL)'] === userName || s.Name === userName || s['အမည်'] === userName))
    );
    if (student) return student;
    const member = staff.find((s) =>
      (userId && s.Staff_ID === userId) ||
      (userName && (s.Name === userName || s['Name (ALL CAPITAL)'] === userName))
    );
    if (member) return member;
  }
  return null;
}

// Joined Myanmar name for a leave/stats person, via the same join.
// Staff rows fall back to Name_MM, as in the Analysis page.
export function getJoinedMyanmarName(allStudents, allStaff, userId, userName) {
  if (!userId && !userName) return '';
  const students = Array.isArray(allStudents) ? allStudents : [];
  const student = students.find((s) =>
    (userId && (s.Student_ID === userId || s['Enrollment No.'] === userId || String(s['Enrollment No.'] || '') === String(userId))) ||
    (userName && (s['Name (ALL CAPITAL)'] === userName || s.Name === userName || s['အမည်'] === userName))
  );
  if (student) return student['အမည်'] || '';
  const staff = Array.isArray(allStaff) ? allStaff : [];
  const member = staff.find((s) =>
    (userId && s.Staff_ID === userId) ||
    (userName && (s.Name === userName || s['Name (ALL CAPITAL)'] === userName))
  );
  if (member) return member['အမည်'] || member.Name_MM || '';
  return '';
}
