// Grade-key normalisation (v1.00.00). Canonical format, agreed with the
// GAS side (_normGradeKey, same rule, same test cases): strip the
// "Grade"/"G" prefix case-insensitively, convert Burmese digits ၀-၉ to
// 0-9, trim, and KEEP suffix letters after digits. 'Grade 1', 'G1',
// '1', '၁' all map to '1'; 'G12A' and 'Grade 12A' map to '12A';
// 'KG' is kept. Anything that is not KG or 1-2 digits plus an optional
// suffix letter maps to ''. GAS compares Grade by this key, so every
// timetable fetch must send the canonical key. Never invents entries.
const BURMESE_DIGITS = { '\u1040': '0', '\u1041': '1', '\u1042': '2', '\u1043': '3', '\u1044': '4', '\u1045': '5', '\u1046': '6', '\u1047': '7', '\u1048': '8', '\u1049': '9' };
export function normalizeGradeKey(value) {
  let s = String(value == null ? '' : value).split('').map(function (ch) { return BURMESE_DIGITS[ch] || ch; }).join('').trim().toUpperCase().replace(/[\s\-]+/g, '');
  if (!s) return '';
  s = s.replace(/^GRADE/, '');
  s = s.replace(/^G(?=\d)/, '');
  if (s === 'KG' || s === 'KINDERGARTEN') return 'KG';
  if (!/^\d{1,2}[A-Z]?$/.test(s)) return '';
  return s;
}
export function gradeKeyFromStudentId(value) {
  const s = String(value == null ? '' : value).toUpperCase();
  if (s.indexOf('KG') !== -1) return 'KG';
  const m = s.match(/G(\d{1,2})/);
  if (m) return normalizeGradeKey(m[1]);
  return '';
}
export function gradeDisplayLabel(key) {
  const k = normalizeGradeKey(key);
  if (!k) return '';
  return 'Grade ' + k;
}
