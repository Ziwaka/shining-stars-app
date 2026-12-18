"use client";
// ၂၀၂၇ တက္ကသိုလ်ဝင်စာမေးပွဲ countdown (v1.00.21), one shared card
// for the management, staff and student dashboards. Bundled data
// only (src/lib/matriculationCountdown.js — the SSSPS v24.42
// verified official timetable), so it shows even when school data
// failed to load, and the full timetable expands in place: no new
// route, no permission question, no horizontal scroll. Once the
// last paper has ended it renders nothing at all, exactly like
// SSSPS — no stale ၀ ၀ ၀ ၀ for the rest of the year. Ticks every
// second; the clock is Asia/Yangon whatever the device timezone is.
import { useEffect, useState } from 'react';
import {
  MATRICULATION_EXAM_DAYS, MATRICULATION_EXAM_YEAR, MATRICULATION_EXAM_SOURCE,
  EXAM_TIME_LABEL, EXAM_TIME_LABEL_SHORT,
  formatExamDate, getExamStatus, examDayState, toMyanmarDigits,
} from '@/lib/matriculationCountdown';

const num = (n) => toMyanmarDigits(String(n));
const pad = (n) => toMyanmarDigits(String(n).padStart(2, '0'));

export default function ExamCountdownCard() {
  const [now, setNow] = useState(null); // set on mount: SSR never guesses the second
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const s = getExamStatus(now);
  if (s.phase === 'finished') return null;

  const boxes = [
    { value: num(s.remaining.days), label: 'ရက်' },
    { value: pad(s.remaining.hours), label: 'နာရီ' },
    { value: pad(s.remaining.minutes), label: 'မိနစ်' },
    { value: pad(s.remaining.seconds), label: 'စက္ကန့်' },
  ];

  // One honest line for where the exam stands right now (SSSPS wording).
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

  return (
    <div data-testid="exam-countdown" style={{
      background: '#fff', border: '1px solid #E7D9A8', borderTop: '4px solid #D4AF37',
      borderRadius: 18, padding: '12px 14px', boxShadow: '0 4px 16px rgba(0,0,0,0.07)',
      minWidth: 0, color: '#0F172A', fontFamily: "system-ui,sans-serif",
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <span style={{ fontSize: 18, flexShrink: 0 }}>🎓</span>
        <p style={{ fontWeight: 900, fontSize: 14, margin: 0, flex: 1, minWidth: 0, lineHeight: 1.4 }}>
          {MATRICULATION_EXAM_YEAR} တက္ကသိုလ်ဝင်စာမေးပွဲ
        </p>
        <button
          data-testid="exam-timetable-toggle"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          style={{
            background: 'rgba(212,175,55,0.14)', color: '#8A6D1A', border: '1px solid rgba(212,175,55,0.45)',
            borderRadius: 99, padding: '5px 12px', fontSize: 11, fontWeight: 900,
            cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
          }}
        >အချိန်စာရင်း {open ? '▴' : '▾'}</button>
      </div>

      <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px', minWidth: 0 }}>
        <div
          data-testid="exam-countdown-boxes"
          aria-label={`${headline} ${num(s.remaining.days)} ရက် ${num(s.remaining.hours)} နာရီ ${num(s.remaining.minutes)} မိနစ်`}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(52px, 64px))', gap: 6, flexShrink: 0 }}
        >
          {boxes.map((b) => (
            <div key={b.label} style={{ minWidth: 0, borderRadius: 12, background: '#141232', padding: '6px 4px', textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 900, lineHeight: 1.2, color: '#F0D060' }}>{b.value}</div>
              <div style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.3, color: 'rgba(255,255,255,0.65)' }}>{b.label}</div>
            </div>
          ))}
        </div>
        <div style={{ flex: '1 1 190px', minWidth: 0 }}>
          <p style={{ fontSize: 12, fontWeight: 900, color: '#8A6D1A', margin: 0, lineHeight: 1.6 }}>{headline}</p>
          {s.next && (
            <p style={{ fontSize: 12, color: '#475569', margin: '2px 0 0', lineHeight: 1.6 }}>
              {/* On the morning of an exam day the next paper IS
                  today's, already named above — never repeat it. */}
              {s.phase !== 'today-before' && (
                <>
                  {s.phase === 'before' ? 'ပထမဘာသာ' : 'နောက်ဘာသာ'} —{' '}
                  <b style={{ color: '#0F172A' }}>{s.next.subject}</b> ·{' '}
                </>
              )}
              {formatExamDate(s.next)} ({s.next.weekday}) · {EXAM_TIME_LABEL_SHORT}
            </p>
          )}
        </div>
      </div>

      {open && (
        <div data-testid="exam-timetable" style={{ marginTop: 10, borderTop: '1px solid #F1E8CF', paddingTop: 8 }}>
          {MATRICULATION_EXAM_DAYS.map((day) => {
            const state = examDayState(day, now);
            const isNext = s.next && s.next.date === day.date && state !== 'today';
            return (
              <div key={day.date} data-testid="exam-day" data-date={day.date} style={{
                display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 10px',
                padding: '6px 8px', borderRadius: 10, minWidth: 0,
                background: state === 'today' ? 'rgba(212,175,55,0.16)' : 'transparent',
                borderBottom: '1px solid rgba(15,23,42,0.05)',
              }}>
                <span style={{ fontWeight: 900, fontSize: 12, whiteSpace: 'nowrap', color: state === 'done' ? '#94A3B8' : '#0F172A' }}>
                  {formatExamDate(day)}
                </span>
                <span style={{ fontSize: 11, color: '#64748B', whiteSpace: 'nowrap' }}>({day.weekday})</span>
                <span style={{ fontWeight: 900, fontSize: 13, flex: '1 1 140px', minWidth: 0, color: state === 'done' ? '#94A3B8' : '#8A6D1A', lineHeight: 1.5 }}>
                  {day.subject}
                {state === 'today' && (
                  <span style={{ fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 99, background: '#D4AF37', color: '#141232', marginLeft: 8, whiteSpace: 'nowrap' }}>ယနေ့</span>
                )}
                {state === 'done' && (
                  <span style={{ fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 99, background: '#E2E8F0', color: '#64748B', marginLeft: 8, whiteSpace: 'nowrap' }}>ပြီးပါပြီ</span>
                )}
                {isNext && (
                  <span style={{ fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 99, background: 'rgba(212,175,55,0.18)', color: '#8A6D1A', border: '1px solid rgba(212,175,55,0.5)', marginLeft: 8, whiteSpace: 'nowrap' }}>နောက်လာမည့်</span>
                )}
                </span>
              </div>
            );
          })}
          <p style={{ fontSize: 10, color: '#94A3B8', margin: '8px 0 0', lineHeight: 1.7 }}>
            နေ့တိုင်း {EXAM_TIME_LABEL} · ၁၄-၃-၂၀၂၇ (တနင်္ဂနွေနေ့) ဘာသာရပ် မပါပါ<br />
            မူရင်း — {MATRICULATION_EXAM_SOURCE}
          </p>
        </div>
      )}
    </div>
  );
}
