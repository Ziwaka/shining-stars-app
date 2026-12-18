"use client";
import { useState } from 'react';

// ⓘ info icon — small explanation texts live here, not inline
// (user rule 2026-12-14). Tap to show/hide the explanation.
// stopPropagation + preventDefault so it is safe inside clickable
// cards and links (tapping ⓘ must not navigate or toggle the card).
export default function InfoTip({ text, color }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <span style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <button
        type="button"
        aria-label="ရှင်းလင်းချက် ကြည့်ရန်"
        aria-expanded={open}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((v) => !v); }}
        style={{
          width: 22, height: 22, minWidth: 22, minHeight: 22, flexShrink: 0, borderRadius: '50%', // minHeight: the mobile button min-height:36px rule made this a 22x36 oval on the real iPhone (v1.00.22)
          border: '1px solid currentColor', background: 'transparent',
          color: color || 'inherit', opacity: 0.75, cursor: 'pointer',
          fontSize: 12, lineHeight: 1, padding: 0, marginLeft: 6,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 700, textTransform: 'none', letterSpacing: 'normal',
        }}
      >
        i
      </button>
      {open && (
        <span
          role="note"
          style={{
            display: 'block', marginTop: 6, padding: '6px 8px',
            borderRadius: 8, background: 'rgba(100,116,139,0.14)',
            fontSize: 11, fontWeight: 400, lineHeight: 1.6,
            textTransform: 'none', letterSpacing: 'normal',
            whiteSpace: 'normal', maxWidth: 280,
          }}
        >
          {text}
        </span>
      )}
    </span>
  );
}
