// Pure leave-duration helpers (v1.00.00). Single place for all leave day
// maths. Dates arrive as ISO (YYYY-MM-DD), DD/MM/YYYY, DD-MM-YYYY, ISO
// datetimes or Date objects. Slash dates are DD/MM (Myanmar convention,
// same rule as GAS parseDateVal). Invalid or reversed ranges return null;
// callers reject them. Stored values are never rewritten by this file.
export const LEAVE_MAX_DAYS = 365;
const BURMESE_DIGITS = { '\u1040': '0', '\u1041': '1', '\u1042': '2', '\u1043': '3', '\u1044': '4', '\u1045': '5', '\u1046': '6', '\u1047': '7', '\u1048': '8', '\u1049': '9' };
export function toAsciiDigits(value) {
  return String(value == null ? '' : value).split('').map(function (ch) { return BURMESE_DIGITS[ch] || ch; }).join('');
}
function validYMD(y, m, d) {
  if (!y || y < 100 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const ms = Date.UTC(y, m - 1, d);
  const chk = new Date(ms);
  if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== m - 1 || chk.getUTCDate() !== d) return null;
  return ms;
}
export function parseLeaveDate(value) {
  if (value == null) return null;
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    return validYMD(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }
  const s = toAsciiDigits(value).trim();
  if (!s || s === '-') return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
  if (m) return validYMD(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return validYMD(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}
export function leaveModeOf(record) {
  const raw = String((record && (record.Leave_Mode || record.Duration_Type || record.durType || record.Duration)) || '').trim().toUpperCase();
  if (raw.indexOf('HALF') !== -1) return 'HALF';
  if (raw.indexOf('PERIOD') !== -1) return 'PERIOD';
  return 'FULL';
}
export function calcLeaveDays(start, end, mode) {
  const m = String(mode || '').trim().toUpperCase();
  const s = parseLeaveDate(start);
  if (s === null) return null;
  if (m.indexOf('PERIOD') !== -1) return 0;
  const e = end ? parseLeaveDate(end) : s;
  if (e === null) return null;
  if (e < s) return null;
  if (m.indexOf('HALF') !== -1) return 0.5;
  const days = Math.round((e - s) / 86400000) + 1;
  if (days < 1) return 1;
  if (days > LEAVE_MAX_DAYS) return LEAVE_MAX_DAYS;
  return days;
}
export function clampStoredDays(value) {
  const n = Number(value);
  if (!isFinite(n) || n <= 0) return 0;
  if (n === 0.5) return 0.5;
  if (n > LEAVE_MAX_DAYS) return LEAVE_MAX_DAYS;
  return n;
}
export function displayLeaveDays(record) {
  const d = calcLeaveDays(record && record.Start_Date, record && record.End_Date, leaveModeOf(record));
  if (d !== null) return d;
  return clampStoredDays(record && record.Total_Days);
}
export function isValidLeaveRange(start, end) {
  return calcLeaveDays(start, end, 'FULL') !== null;
}
