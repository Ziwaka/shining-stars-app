"use client";
// Exam countdowns (v1.00.22): ONE compact card at the TOP of every
// dashboard (user 2026-12-18: "Count Down ကို အပေါ်တင်ပေးပါ ပြီး
// ကျောင်းတွင်းစစ် အချိန်ဇယားနဲ့ Count Down ထပ်ထည့်").
// Top row: ကျောင်းတွင်းစာမေးပွဲ (3–11 Feb 2027, sooner) — whole
// Yangon calendar days only, because the user's schedule image
// gives no exam time and none is invented. During the exam it
// names today's subject or the Chinese New Year holiday; after
// 11 Feb the row hides itself.
// Second row: ၂၀၂၇ တက္ကသိုလ်ဝင်စာမေးပွဲ, the v1.00.21 logic
// unchanged (official timetable, Asia/Yangon, live clock, hides
// after the last paper). Each timetable expands in place — no new
// route, no horizontal scroll. Bundled data only, so it shows even
// when school data failed to load.
import { useEffect, useState } from 'react';
import {
  MATRICULATION_EXAM_DAYS, MATRICULATION_EXAM_YEAR, MATRICULATION_EXAM_SOURCE,
  EXAM_TIME_LABEL, EXAM_TIME_LABEL_SHORT,
  formatExamDate, getExamStatus, examDayState, toMyanmarDigits,
} from '@/lib/matriculationCountdown';
import { INTERNAL_EXAM_DAYS, getInternalExamStatus, internalDayState } from '@/lib/internalExam';

const num = (n) => toMyanmarDigits(String(n));
const pad = (n) => toMyanmarDigits(String(n).padStart(2, '0'));

function Toggle({ testid, open, onClick }) {
  return (
    <button
      data-testid={testid}
      onClick={onClick}
      aria-expanded={open}
      style={{
        background: 'rgba(212,175,55,0.14)', color: '#8A6D1A', border: '1px solid rgba(212,175,55,0.45)',
        borderRadius: 99, padding: '4px 10px', fontSize: 11, fontWeight: 900, minHeight: 30,
        cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
      }}
    >အချိန်စာရင်း {open ? '▴' : '▾'}</button>
  );
}

function DayRows({ days, stateOf, nextDate, testid }) {
  return days.map((day) => {
    const state = stateOf(day);
    const isNext = nextDate === day.date && state !== 'today';
    return (
      <div key={day.date} data-testid={testid} data-date={day.date} style={{
        display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '1px 8px',
        padding: '4px 6px', borderRadius: 8, minWidth: 0,
        background: state === 'today' ? 'rgba(212,175,55,0.16)' : day.holiday ? 'rgba(220,38,38,0.06)' : 'transparent',
        borderBottom: '1px solid rgba(15,23,42,0.05)',
      }}>
        <span style={{ fontWeight: 900, fontSize: 12, whiteSpace: 'nowrap', color: state === 'done' ? '#94A3B8' : '#0F172A' }}>
          {formatExamDate(day)}
        </span>
        <span style={{ fontSize: 11, color: '#64748B', whiteSpace: 'nowrap' }}>({day.weekday})</span>
        <span style={{ fontWeight: 900, fontSize: 13, flex: '1 1 130px', minWidth: 0, lineHeight: 1.5,
          color: state === 'done' ? '#94A3B8' : day.holiday ? '#B91C1C' : '#8A6D1A' }}>
          {day.subject}
          {state === 'today' && <span style={badge('#D4AF37', '#141232')}>ယနေ့</span>}
          {state === 'done' && <span style={badge('#E2E8F0', '#64748B')}>ပြီးပါပြီ</span>}
          {isNext && <span style={{ ...badge('rgba(212,175,55,0.18)', '#8A6D1A'), border: '1px solid rgba(212,175,55,0.5)' }}>နောက်လာမည့်</span>}
        </span>
      </div>
    );
  });
}
const badge = (bg, color) => ({
  fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 99,
  background: bg, color, marginLeft: 8, whiteSpace: 'nowrap',
});

// Big day count, one compact navy box (never four giant boxes).
function DayBox({ days, sub }) {
  return (
    <div style={{ flexShrink: 0, minWidth: 80, borderRadius: 12, background: '#141232', padding: '5px 8px', textAlign: 'center' }}>
      <div style={{ fontSize: 19, fontWeight: 900, lineHeight: 1.2, color: '#F0D060', whiteSpace: 'nowrap' }}>{days}</div>
      <div style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.3, color: 'rgba(255,255,255,0.7)' }}>{sub}</div>
    </div>
  );
}

export default function ExamCountdownCard() {
  const [now, setNow] = useState(null); // set on mount: SSR never guesses the second
  const [openInternal, setOpenInternal] = useState(false);
  const [openMatric, setOpenMatric] = useState(false);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const internal = getInternalExamStatus(now);
  const s = getExamStatus(now);
  if (internal.phase === 'finished' && s.phase === 'finished') return null;

  const headline =
    s.phase === 'in-progress' && s.current
      ? `ယနေ့ ဖြေဆိုနေဆဲ — ${s.current.subject} · ပြီးဆုံးရန် ကျန်`
      : s.phase === 'today-before' && s.today
        ? `ယနေ့ ${s.today.subject} — စတင်ရန် ကျန်`
        : s.phase === 'today-after' && s.today
          ? `ယနေ့ ${s.today.subject} ပြီးပါပြီ — နောက်ဘာသာ စတင်ရန် ကျန်`
          : s.phase === 'between'
            ? 'နောက်ဘာသာ စတင်ရန် ကျန်'
            : 'စတင်ရန် ကျန်';

  const row = { display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 };
  const title = { fontWeight: 900, fontSize: 13, margin: 0, lineHeight: 1.45, minWidth: 0 };
  const detail = { fontSize: 11.5, color: '#475569', margin: '1px 0 0', lineHeight: 1.55 };

  return (
    <div data-testid="exam-countdown" style={{
      background: '#fff', border: '1px solid #E7D9A8', borderTop: '4px solid #D4AF37',
      borderRadius: 16, padding: '10px 12px', boxShadow: '0 4px 16px rgba(0,0,0,0.07)',
      minWidth: 0, color: '#0F172A', fontFamily: "system-ui,sans-serif",
    }}>
      {internal.phase !== 'finished' && (
        <div data-testid="internal-countdown">
          <div style={row}>
            {internal.phase === 'before'
              ? <DayBox days={`${num(internal.daysLeft)} ရက်`} sub="ကျန်သေး" />
              : <DayBox days="ယနေ့" sub={internal.today?.holiday ? 'ပိတ်ရက်' : 'ဖြေဆိုရ'} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={title}>🏫 ကျောင်းတွင်းစာမေးပွဲ</p>
              <p style={detail}>
                {internal.phase === 'before'
                  ? <>၃-၂-၂၀၂၇ စမည် · <b style={{ color: '#0F172A' }}>မြန်မာစာ</b></>
                  : internal.today
                    ? <>ယနေ့ — <b style={{ color: internal.today.holiday ? '#B91C1C' : '#0F172A' }}>{internal.today.subject}</b>
                        {internal.next && <> · နောက် {formatExamDate(internal.next)} {internal.next.subject}</>}</>
                    : internal.next && <>နောက် {formatExamDate(internal.next)} — <b style={{ color: '#0F172A' }}>{internal.next.subject}</b></>}
              </p>
            </div>
            <Toggle testid="internal-timetable-toggle" open={openInternal} onClick={() => setOpenInternal((v) => !v)} />
          </div>
          {openInternal && (
            <div data-testid="internal-timetable" style={{ marginTop: 8, borderTop: '1px solid #F1E8CF', paddingTop: 6 }}>
              <DayRows days={INTERNAL_EXAM_DAYS} stateOf={(d) => internalDayState(d, now)}
                nextDate={internal.next?.date} testid="internal-day" />
              <p style={{ fontSize: 10, color: '#94A3B8', margin: '6px 0 0', lineHeight: 1.7 }}>
                ၃–၅ နှင့် ၈–၁၁ ဖေဖော်ဝါရီ ၂၀၂၇ · ၆–၇ ဖေဖော်ဝါရီ တရုတ်နှစ်သစ်ကူး ပိတ်ရက်
              </p>
            </div>
          )}
        </div>
      )}

      {s.phase !== 'finished' && (
        <div data-testid="matric-countdown" style={internal.phase !== 'finished'
          ? { marginTop: 10, borderTop: '1px solid #F1E8CF', paddingTop: 10 } : undefined}>
          <div style={row}>
            <DayBox
              days={`${num(s.remaining.days)} ရက်`}
              sub={`${pad(s.remaining.hours)}:${pad(s.remaining.minutes)}:${pad(s.remaining.seconds)}`}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={title}>🎓 {MATRICULATION_EXAM_YEAR} တက္ကသိုလ်ဝင်စာမေးပွဲ</p>
              <p style={detail}>
                {s.phase === 'before' && s.next
                  ? <>{formatExamDate(s.next)} စမည် · <b style={{ color: '#0F172A' }}>{s.next.subject}</b> · {EXAM_TIME_LABEL_SHORT}</>
                  : <><span style={{ fontWeight: 900, color: '#8A6D1A' }}>{headline}</span>
                      {s.next && <> · {formatExamDate(s.next)} · {EXAM_TIME_LABEL_SHORT}</>}</>}
              </p>
            </div>
            <Toggle testid="exam-timetable-toggle" open={openMatric} onClick={() => setOpenMatric((v) => !v)} />
          </div>
          {openMatric && (
            <div data-testid="exam-timetable" style={{ marginTop: 8, borderTop: '1px solid #F1E8CF', paddingTop: 6 }}>
              <DayRows days={MATRICULATION_EXAM_DAYS} stateOf={(d) => examDayState(d, now)}
                nextDate={s.next?.date} testid="exam-day" />
              <p style={{ fontSize: 10, color: '#94A3B8', margin: '6px 0 0', lineHeight: 1.7 }}>
                နေ့တိုင်း {EXAM_TIME_LABEL} · ၁၄-၃-၂၀၂၇ (တနင်္ဂနွေနေ့) ဘာသာရပ် မပါပါ<br />
                မူရင်း — {MATRICULATION_EXAM_SOURCE}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
