// Matriculation countdown tests (v1.00.21) — synthetic instants only.
// Data and logic are the SSSPS v24.42 verified source, adapted to JS.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATRICULATION_EXAM_DAYS, EXAM_TIME_LABEL, MATRICULATION_EXAM_SOURCE,
  yangonInstant, yangonDateOf, examStartMs, examEndMs, formatExamDate,
  splitRemaining, getExamStatus, examDayState,
} from './matriculationCountdown.js';

/** A Yangon wall-clock moment, e.g. yangon('2027-03-10', 10, 30). */
const yangon = (date, h = 0, m = 0, s = 0) =>
  yangonInstant(date, 0) + ((h * 60 + m) * 60 + s) * 1000;

test('exactly the six printed rows, general matriculation only', () => {
  assert.deepEqual(MATRICULATION_EXAM_DAYS, [
    { date: '2027-03-10', weekday: 'ဗုဒ္ဓဟူးနေ့', subject: 'မြန်မာစာ' },
    { date: '2027-03-11', weekday: 'ကြာသပတေးနေ့', subject: 'အင်္ဂလိပ်စာ' },
    { date: '2027-03-12', weekday: 'သောကြာနေ့', subject: 'သင်္ချာ' },
    { date: '2027-03-13', weekday: 'စနေနေ့', subject: 'ဓာတုဗေဒ/ပထဝီဝင်' },
    { date: '2027-03-15', weekday: 'တနင်္လာနေ့', subject: 'ရူပဗေဒ/သမိုင်း' },
    { date: '2027-03-16', weekday: 'အင်္ဂါနေ့', subject: 'ဇီဝဗေဒ/ဘောဂဗေဒ' },
  ]);
  assert.equal(MATRICULATION_EXAM_DAYS.some((d) => d.date === '2027-03-14'), false); // Sunday, no row
  assert.equal(EXAM_TIME_LABEL, 'နံနက် (၉) နာရီမှ (၁၂) နာရီအထိ');
  assert.ok(MATRICULATION_EXAM_SOURCE.includes('မြန်မာနိုင်ငံစာစစ်ဦးစီးဌာန'));
  assert.deepEqual(MATRICULATION_EXAM_DAYS.map(formatExamDate),
    ['၁၀-၃-၂၀၂၇', '၁၁-၃-၂၀၂၇', '၁၂-၃-၂၀၂၇', '၁၃-၃-၂၀၂၇', '၁၅-၃-၂၀၂၇', '၁၆-၃-၂၀၂၇']);
});

test('every printed weekday is the real weekday of that 2027 date', () => {
  const my = ['တနင်္ဂနွေနေ့', 'တနင်္လာနေ့', 'အင်္ဂါနေ့', 'ဗုဒ္ဓဟူးနေ့', 'ကြာသပတေးနေ့', 'သောကြာနေ့', 'စနေနေ့'];
  for (const d of MATRICULATION_EXAM_DAYS) {
    const [y, m, day] = d.date.split('-').map(Number);
    assert.equal(my[new Date(Date.UTC(y, m - 1, day)).getUTCDay()], d.weekday, d.date);
  }
  assert.equal(new Date(Date.UTC(2027, 2, 14)).getUTCDay(), 0); // the gap is a Sunday
});

test('Yangon clock whatever the device timezone (boundary instants)', () => {
  assert.equal(examStartMs(MATRICULATION_EXAM_DAYS[0]), Date.parse('2027-03-10T02:30:00Z')); // ၉ နာရီ Yangon
  assert.equal(examEndMs(MATRICULATION_EXAM_DAYS[5]), Date.parse('2027-03-16T05:30:00Z'));
  // Still 9 March in UTC / New York, already exam day in Yangon.
  const now = Date.parse('2027-03-09T18:00:00Z'); // 10 Mar 00:30 Yangon
  assert.equal(yangonDateOf(now), '2027-03-10');
  assert.equal(getExamStatus(now).phase, 'today-before');
  assert.equal(getExamStatus(now).today.subject, 'မြန်မာစာ');
  // One second before Yangon midnight is still the day before.
  assert.equal(yangonDateOf(yangon('2027-03-10') - 1000), '2027-03-09');
  assert.equal(getExamStatus(yangon('2027-03-10') - 1000).phase, 'before');
});

test('before / day-before: real time left to the first paper', () => {
  const s = getExamStatus(yangon('2026-12-18', 16, 0));
  assert.equal(s.phase, 'before');
  assert.equal(s.next.subject, 'မြန်မာစာ');
  assert.equal(s.targetMs, examStartMs(MATRICULATION_EXAM_DAYS[0]));
  assert.ok(s.remaining.days > 70 && s.remaining.days < 90, JSON.stringify(s.remaining));
  const eve = getExamStatus(yangon('2027-03-09', 9, 0)); // exactly 24h before
  assert.equal(eve.phase, 'before');
  assert.deepEqual(eve.remaining, { days: 1, hours: 0, minutes: 0, seconds: 0 });
});

test('day 1: before the paper, in progress, after', () => {
  const morning = getExamStatus(yangon('2027-03-10', 8, 0));
  assert.equal(morning.phase, 'today-before');
  assert.deepEqual(morning.remaining, { days: 0, hours: 1, minutes: 0, seconds: 0 });
  const sitting = getExamStatus(yangon('2027-03-10', 10, 30));
  assert.equal(sitting.phase, 'in-progress');
  assert.equal(sitting.current.subject, 'မြန်မာစာ');
  assert.deepEqual(sitting.remaining, { days: 0, hours: 1, minutes: 30, seconds: 0 }); // to ၁၂ နာရီ
  const after = getExamStatus(yangon('2027-03-10', 12, 0)); // end instant itself
  assert.equal(after.phase, 'today-after');
  assert.equal(after.next.subject, 'အင်္ဂလိပ်စာ');
});

test('Sunday between, last day, and finished (card hides)', () => {
  const sunday = getExamStatus(yangon('2027-03-14', 10, 0));
  assert.equal(sunday.phase, 'between');
  assert.equal(sunday.today, null);
  assert.equal(sunday.next.subject, 'ရူပဗေဒ/သမိုင်း');
  const last = getExamStatus(yangon('2027-03-16', 11, 0));
  assert.equal(last.phase, 'in-progress');
  assert.equal(last.current.subject, 'ဇီဝဗေဒ/ဘောဂဗေဒ');
  const done = getExamStatus(yangon('2027-03-16', 12, 0));
  assert.equal(done.phase, 'finished');
  assert.equal(done.targetMs, null);
  assert.deepEqual(done.remaining, { days: 0, hours: 0, minutes: 0, seconds: 0 });
  assert.equal(getExamStatus(yangon('2027-06-01')).phase, 'finished');
});

test('row states and remaining split never go negative', () => {
  const now = yangon('2027-03-12', 10, 0);
  assert.equal(examDayState(MATRICULATION_EXAM_DAYS[0], now), 'done');
  assert.equal(examDayState(MATRICULATION_EXAM_DAYS[2], now), 'today');
  assert.equal(examDayState(MATRICULATION_EXAM_DAYS[5], now), 'upcoming');
  assert.deepEqual(splitRemaining(-5000), { days: 0, hours: 0, minutes: 0, seconds: 0 });
  assert.deepEqual(splitRemaining(90061000), { days: 1, hours: 1, minutes: 1, seconds: 1 });
});
