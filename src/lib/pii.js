// Student PII render guard (v1.00.00). Defence in depth: GAS
// _scrubStudentPII (split 1) strips these fields server-side for
// student sessions, so DOB, Religion, Nationality, NRC, parent
// occupations and phones never arrive from GAS for students. This
// guard mirrors the GAS function's EXACT field patterns by header
// name, so a field that does arrive anyway (stale cache, direct
// response) is still never rendered for student sessions. Staff and
// management sessions keep them. Patterns are the verbatim GAS deny
// list, matched as a substring on the lowercased label with spaces,
// underscores and apostrophes removed, plus the Burmese string for
// parents. Render-guard means not rendering, never CSS hiding.
export const PII_DENY_PATTERNS = ['phone', 'address', 'guardian', 'father', 'mother', 'parent', 'town', 'city', 'nrc', 'dob', 'birthdate', 'birth', 'religion', 'nation', 'emergency', 'occupation'];
export function isPIIField(label) {
  const nk = String(label == null ? '' : label).toLowerCase().replace(/[\s_']/g, '');
  if (nk.indexOf('မိဘ') !== -1) return true;
  return PII_DENY_PATTERNS.some(function (d) { return nk.indexOf(d) !== -1; });
}
export function canViewStudentPII(user) {
  const role = String((user && user.userRole) || '').trim().toLowerCase();
  return role === 'staff' || role === 'management';
}
export function canViewStudentPIIRole(role) {
  return canViewStudentPII({ userRole: role });
}
