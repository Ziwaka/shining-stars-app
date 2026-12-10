// Person search helpers — one shared matcher for Myanmar / English / ID.
// Zero imports: no import cycle is possible. norm / stripMarks below are
// character-identical to the Analysis page originals
// (ManagementLeaveAnalysisPage.js); the build harness asserts source and
// behavioural equivalence on fixture strings including Myanmar text.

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

// Exact H-A1 directory field list for one directory row. The caller adds
// the leave/stats row's own Name / User_ID fields. Each field is checked
// SEPARATELY — never through a ||-chain that returns only the first id.
export function directoryPersonFields(row) {
  if (!row) return [];
  return [
    row['အမည်'],
    row['Name (ALL CAPITAL)'],
    row.Name,
    row.Name_MM,
    row['Name (MM)'],
    row['မြန်မာအမည်'],
    row['Enrollment No.'],
    row.Staff_ID,
    row.Student_ID,
  ].filter(Boolean);
}

// Broader field list for directory-row pickers (Submit/Notes shape plus
// Registration No.): every name variant and every id variant, separately.
export function personSearchFields(row) {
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

// True when the (trimmed) query is a substring of ANY field, under norm
// or stripMarks matching. An empty query matches everything.
export function personMatchFields(fields, query) {
  const q = norm(query);
  if (!q) return true;
  const qStripped = stripMarks(query);
  const list = Array.isArray(fields) ? fields : [fields];
  for (const f of list) {
    if (f === null || f === undefined || f === '') continue;
    if (norm(f).includes(q)) return true;
    if (stripMarks(f).includes(qStripped)) return true;
  }
  return false;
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
