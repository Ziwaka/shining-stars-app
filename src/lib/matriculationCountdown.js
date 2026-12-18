// ၂၀၂၇ တက္ကသိုလ်ဝင်စာမေးပွဲ countdown (v1.00.21) — official timetable
// data + pure countdown logic in one file, so every dashboard card
// can never disagree.
//
// Source, exactly as verified for SSSPS v24.42 from the announcement
// image the user supplied (2026-12-18): ပြည်ထောင်စုသမ္မတမြန်မာနိုင်ငံတော်အစိုးရ,
// ပညာရေးဝန်ကြီးဌာန, မြန်မာနိုင်ငံစာစစ်ဦးစီးဌာန, ကြေညာချက်,
// ၂၀၂၆ ခုနှစ် ဒီဇင်ဘာလ (၁၇) ရက် — the table headed
// "၂၀၂၇ ခုနှစ် တက္ကသိုလ်ဝင်စာမေးပွဲအချိန်စာရင်း", exactly the six rows
// below, every row နံနက် (၉) နာရီမှ (၁၂) နာရီအထိ. ၁၄-၃-၂၀၂၇
// (တနင်္ဂနွေနေ့) has no row in the printed table. General
// matriculation only — no other timetable is guessed or added here.
// Every printed weekday matches the real 2027 calendar; a unit test
// re-checks that so a typo here cannot ship quietly.
//
// The exam clock is Asia/Yangon whatever timezone the phone or
// computer is set to. Myanmar is UTC+6:30 all year (no daylight
// saving), so a Yangon wall-clock time is one fixed instant:
// Date.UTC(...) minus 6.5 hours. Nothing here ever asks the device
// what its local date or hour is.

export const MATRICULATION_EXAM_YEAR = '၂၀၂၇';
export const EXAM_START_HOUR_YANGON = 9;
export const EXAM_END_HOUR_YANGON = 12;
export const EXAM_TIME_LABEL = 'နံနက် (၉) နာရီမှ (၁၂) နာရီအထိ';
export const EXAM_TIME_LABEL_SHORT = 'နံနက် (၉)–(၁၂) နာရီ';

export const MATRICULATION_EXAM_DAYS = [
  { date: '2027-03-10', weekday: 'ဗုဒ္ဓဟူးနေ့', subject: 'မြန်မာစာ' },
  { date: '2027-03-11', weekday: 'ကြာသပတေးနေ့', subject: 'အင်္ဂလိပ်စာ' },
  { date: '2027-03-12', weekday: 'သောကြာနေ့', subject: 'သင်္ချာ' },
  { date: '2027-03-13', weekday: 'စနေနေ့', subject: 'ဓာတုဗေဒ/ပထဝီဝင်' },
  { date: '2027-03-15', weekday: 'တနင်္လာနေ့', subject: 'ရူပဗေဒ/သမိုင်း' },
  { date: '2027-03-16', weekday: 'အင်္ဂါနေ့', subject: 'ဇီဝဗေဒ/ဘောဂဗေဒ' },
];

export const MATRICULATION_EXAM_SOURCE =
  'ပညာရေးဝန်ကြီးဌာန၊ မြန်မာနိုင်ငံစာစစ်ဦးစီးဌာန ကြေညာချက် — ၂၀၂၆ ခုနှစ် ဒီဇင်ဘာလ (၁၇) ရက်';

const MYANMAR_DIGITS = '၀၁၂၃၄၅၆၇၈၉';
export function toMyanmarDigits(s) {
  return String(s).replace(/[0-9]/g, (d) => MYANMAR_DIGITS[Number(d)]);
}

export const YANGON_OFFSET_MS = 6.5 * 60 * 60 * 1000;

/** The real instant of `hour`:00 Yangon time on an ISO Yangon date. */
export function yangonInstant(date, hour) {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hour, 0, 0, 0) - YANGON_OFFSET_MS;
}

export const examStartMs = (day) => yangonInstant(day.date, EXAM_START_HOUR_YANGON);
export const examEndMs = (day) => yangonInstant(day.date, EXAM_END_HOUR_YANGON);

/** The Yangon calendar date ('YYYY-MM-DD') an instant falls on. */
export function yangonDateOf(nowMs) {
  const t = new Date(nowMs + YANGON_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** '2027-03-09' -> '၉-၃-၂၀၂၇', the shape the announcement prints. */
export function formatExamDate(day) {
  const [y, m, d] = day.date.split('-').map(Number);
  return toMyanmarDigits(`${d}-${m}-${y}`);
}

/**
 * A duration split for the countdown boxes. Whole units only, never
 * negative: the real time left until the paper starts, not a
 * calendar-day guess that would disagree with the clock beside it.
 */
export function splitRemaining(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

// phase: 'before' | 'today-before' | 'in-progress' | 'today-after'
//        | 'between' (in 2027, Sunday ၁၄-၃) | 'finished'
// targetMs: the end of the paper being sat, otherwise the start of
// the next paper; null once finished (the card then hides itself,
// exactly like SSSPS — no stale ၀ ၀ ၀ ၀ for the rest of the year).
export function getExamStatus(nowMs, days = MATRICULATION_EXAM_DAYS) {
  const today = days.find((d) => d.date === yangonDateOf(nowMs)) || null;
  const current = days.find((d) => nowMs >= examStartMs(d) && nowMs < examEndMs(d)) || null;
  const next = days.find((d) => examStartMs(d) > nowMs) || null;
  const last = days[days.length - 1];

  let phase;
  if (nowMs >= examEndMs(last)) phase = 'finished';
  else if (current) phase = 'in-progress';
  else if (today && nowMs < examStartMs(today)) phase = 'today-before';
  else if (today) phase = 'today-after';
  else if (nowMs < yangonInstant(days[0].date, 0)) phase = 'before';
  else phase = 'between';

  const targetMs =
    phase === 'finished' ? null : current ? examEndMs(current) : next ? examStartMs(next) : null;

  return {
    phase,
    today,
    current,
    next,
    targetMs,
    remaining: splitRemaining(targetMs === null ? 0 : targetMs - nowMs),
  };
}

/** One timetable row's state, for the expanded list's badge. */
export function examDayState(day, nowMs) {
  if (nowMs >= examEndMs(day)) return 'done';
  if (day.date === yangonDateOf(nowMs)) return 'today';
  return 'upcoming';
}
