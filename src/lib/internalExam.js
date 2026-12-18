// ကျောင်းတွင်းစာမေးပွဲ (internal exam) Feb 2027 (v1.00.22) — data
// exactly as the exam-schedule image the user supplied 2026-12-18
// ("EXAM SCHEDULE — FEBRUARY-MARCH 2027", ကျောင်းတွင်းစာမေးပွဲ column).
// The image gives NO exam time for the internal exam, so none is
// invented here: the countdown is whole Yangon calendar days to
// 3 Feb 2027. Weekdays verified against the real 2027 calendar
// (Asia/Yangon) and re-checked by a unit test.
import { yangonDateOf } from './matriculationCountdown.js';

export const INTERNAL_EXAM_DAYS = [
  { date: '2027-02-03', weekday: 'ဗုဒ္ဓဟူးနေ့', subject: 'မြန်မာစာ' },
  { date: '2027-02-04', weekday: 'ကြာသပတေးနေ့', subject: 'အင်္ဂလိပ်စာ' },
  { date: '2027-02-05', weekday: 'သောကြာနေ့', subject: 'သင်္ချာ' },
  { date: '2027-02-06', weekday: 'စနေနေ့', subject: 'တရုတ်နှစ်သစ်ကူး ပိတ်ရက်', holiday: true },
  { date: '2027-02-07', weekday: 'တနင်္ဂနွေနေ့', subject: 'တရုတ်နှစ်သစ်ကူး ပိတ်ရက်', holiday: true },
  { date: '2027-02-08', weekday: 'တနင်္လာနေ့', subject: 'ဓာတုဗေဒ' },
  { date: '2027-02-09', weekday: 'အင်္ဂါနေ့', subject: 'ရူပဗေဒ' },
  { date: '2027-02-10', weekday: 'ဗုဒ္ဓဟူးနေ့', subject: 'ဇီဝဗေဒ' },
  { date: '2027-02-11', weekday: 'ကြာသပတေးနေ့', subject: 'လူမှုရေး' },
];

const dayNumber = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

// phase: 'before' (daysLeft = whole Yangon calendar days to 3 Feb)
//        | 'during' (today = today's subject or holiday row)
//        | 'finished' (after 11 Feb — the section hides itself)
export function getInternalExamStatus(nowMs, days = INTERNAL_EXAM_DAYS) {
  const todayIso = yangonDateOf(nowMs);
  const first = days[0];
  const last = days[days.length - 1];
  if (todayIso > last.date) return { phase: 'finished', daysLeft: 0, today: null, next: null };
  const today = days.find((d) => d.date === todayIso) || null;
  const next = days.find((d) => d.date > todayIso && !d.holiday) || null;
  if (todayIso < first.date) {
    return { phase: 'before', daysLeft: dayNumber(first.date) - dayNumber(todayIso), today: null, next: first };
  }
  return { phase: 'during', daysLeft: 0, today, next };
}

export function internalDayState(day, nowMs) {
  const todayIso = yangonDateOf(nowMs);
  if (day.date < todayIso) return 'done';
  if (day.date === todayIso) return 'today';
  return 'upcoming';
}
