"use client";
// v1.00.23: phone timetable day picker. The week grid itself stays
// one DOM table (same cells, same edit inputs, same save logic);
// on a phone CSS hides every day column except the picked one, so
// nothing scrolls sideways and nothing is crammed at 11px. Desktop
// (>=768px) and print always show the full week — this control is
// phone-only (.ss-phone-only in globals.css).

export function effectivePhoneDay(days, picked) {
  const list = (days || []).filter(Boolean);
  if (!list.length) return '';
  if (picked && list.includes(picked)) return picked;
  const today = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()];
  return list.includes(today) ? today : list[0];
}

// Class for a day header/cell: hidden on phone unless it is the
// picked day. Screen-only CSS, so printing keeps the full week.
export function phoneDayClass(day, pickedDay) {
  return day === pickedDay ? 'ss-day-on' : 'ss-day-off';
}

export default function PhoneDaySelect({ days, value, onChange }) {
  const list = (days || []).filter(Boolean);
  if (list.length < 2) return null;
  const current = effectivePhoneDay(list, value);
  return (
    <label className="ss-phone-only ss-day-select">
      <span>နေ့</span>
      <select
        aria-label="နေ့ ရွေးရန်"
        data-testid="phone-day-select"
        value={current}
        onChange={e => onChange(e.target.value)}
      >
        {list.map(d => <option key={d} value={d}>{d}</option>)}
      </select>
    </label>
  );
}
