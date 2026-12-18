// Internal exam tests (v1.00.22) — the user's 2026-12-18 schedule
// image exactly; no exam time exists in the image, none is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERNAL_EXAM_DAYS, getInternalExamStatus, internalDayState } from './internalExam.js';
import { yangonInstant } from './matriculationCountdown.js';

const yangon = (date, h = 0) => yangonInstant(date, 0) + h * 3600000;

test('exactly the nine rows of the user image, holidays included', () => {
  assert.deepEqual(INTERNAL_EXAM_DAYS.map((d) => [d.date, d.subject, !!d.holiday]), [
    ['2027-02-03', 'မြန်မာစာ', false], ['2027-02-04', 'အင်္ဂလိပ်စာ', false],
    ['2027-02-05', 'သင်္ချာ', false], ['2027-02-06', 'တရုတ်နှစ်သစ်ကူး ပိတ်ရက်', true],
    ['2027-02-07', 'တရုတ်နှစ်သစ်ကူး ပိတ်ရက်', true], ['2027-02-08', 'ဓာတုဗေဒ', false],
    ['2027-02-09', 'ရူပဗေဒ', false], ['2027-02-10', 'ဇီဝဗေဒ', false],
    ['2027-02-11', 'လူမှုရေး', false],
  ]);
  assert.equal(INTERNAL_EXAM_DAYS.some((d) => 'time' in d || 'hour' in d), false);
});

test('every weekday is the real weekday of that 2027 date', () => {
  const my = ['တနင်္ဂနွေနေ့', 'တနင်္လာနေ့', 'အင်္ဂါနေ့', 'ဗုဒ္ဓဟူးနေ့', 'ကြာသပတေးနေ့', 'သောကြာနေ့', 'စနေနေ့'];
  for (const d of INTERNAL_EXAM_DAYS) {
    const [y, m, day] = d.date.split('-').map(Number);
    assert.equal(my[new Date(Date.UTC(y, m - 1, day)).getUTCDay()], d.weekday, d.date);
  }
});

test('before: whole Yangon calendar days to 3 Feb, any hour/device tz', () => {
  assert.deepEqual(
    (({ phase, daysLeft }) => [phase, daysLeft])(getInternalExamStatus(yangon('2026-12-18', 22))),
    ['before', 47]); // 18 Dec -> 3 Feb
  assert.equal(getInternalExamStatus(yangon('2027-02-02', 23)).daysLeft, 1);
  assert.equal(getInternalExamStatus(yangon('2027-02-02', 0)).daysLeft, 1);
  assert.equal(getInternalExamStatus(yangon('2026-12-18')).next.subject, 'မြန်မာစာ');
});

test('during: today subject, holiday, and the next real paper', () => {
  const d1 = getInternalExamStatus(yangon('2027-02-03', 8));
  assert.equal(d1.phase, 'during'); assert.equal(d1.today.subject, 'မြန်မာစာ');
  assert.equal(d1.next.subject, 'အင်္ဂလိပ်စာ');
  const hol = getInternalExamStatus(yangon('2027-02-06', 10));
  assert.equal(hol.today.holiday, true); assert.equal(hol.next.date, '2027-02-08'); // skips Sunday holiday
  const last = getInternalExamStatus(yangon('2027-02-11', 20));
  assert.equal(last.today.subject, 'လူမှုရေး'); assert.equal(last.next, null);
});

test('after 11 Feb the internal row hides; row states follow Yangon date', () => {
  assert.equal(getInternalExamStatus(yangon('2027-02-12')).phase, 'finished');
  assert.equal(getInternalExamStatus(yangon('2027-03-10')).phase, 'finished');
  const now = yangon('2027-02-08', 9);
  assert.equal(internalDayState(INTERNAL_EXAM_DAYS[0], now), 'done');
  assert.equal(internalDayState(INTERNAL_EXAM_DAYS[5], now), 'today');
  assert.equal(internalDayState(INTERNAL_EXAM_DAYS[8], now), 'upcoming');
});
