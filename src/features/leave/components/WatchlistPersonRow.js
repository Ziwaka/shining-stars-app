"use client";
import { useState } from 'react';
import { formatDateDisplay } from './DateHelpers';

// Compact watchlist person row — presentation only. All data comes from the
// stats user object (the same fields the old card used). The whole row opens
// the detail modal; the chevron toggles the FULL reason list without opening
// the modal (stopPropagation). Expanded state is per-row and local.
export default function WatchlistPersonRow({ user: u, mmName, hasDuplicates, onViewDetails }) {
  const [expanded, setExpanded] = useState(false);
  const reasons = u.reasons || [];
  return (
    <div className="min-w-0 cursor-pointer rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 transition-all hover:bg-white hover:shadow-md" onClick={() => onViewDetails(u)}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        {reasons.length > 0 ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? 'အကြောင်းရင်းများ ဖျောက်မည်' : 'အကြောင်းရင်းများ ကြည့်မည်'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-base text-slate-500 hover:bg-slate-100"
            onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}
          >
            {expanded ? '▾' : '▸'}
          </button>
        ) : (
          <span className="h-11 w-11 shrink-0" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-col md:flex-row md:items-baseline md:gap-1.5">
            <p className="line-clamp-2 min-w-0 flex-auto text-[15px] font-black leading-6 text-slate-900">{mmName || u.name}</p>
            {mmName && <p className="min-w-0 truncate text-[10px] font-bold text-slate-500 md:max-w-[45%] md:shrink-0">{u.name}</p>}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <span className="text-[11px] px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-600 font-black">{u.id}</span>
            <span className={`text-[11px] px-2 py-1 rounded-md font-black uppercase ${u.type === 'STUDENT' ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-700'}`}>
              {u.type}
            </span>
            {u.grade && (
              <span className="text-[11px] px-2 py-1 rounded-md bg-sky-100 text-sky-700 font-black">G-{u.grade}</span>
            )}
            {hasDuplicates && (
              <span className="text-[11px] px-2 py-1 rounded-md bg-amber-100 text-amber-800 font-black uppercase">⚠️ Duplicate</span>
            )}
          </div>
        </div>
        <div className="ml-[54px] flex basis-full flex-wrap items-baseline gap-2 md:ml-0 md:basis-auto md:block md:text-right">
          <span className="text-xl font-black leading-none text-amber-600 md:block">{u.totalDays}d</span>
          <span className="text-[10px] uppercase text-slate-400 md:block">total</span>
          <span className="whitespace-nowrap text-[11px] font-bold md:mt-1 md:block">
            <span className="text-rose-600">{u.consecutiveMax || 0} MAX</span>
            <span className="text-slate-300"> · </span>
            <span className="text-amber-600">{u.weekCount || 0} WK</span>
            <span className="text-slate-300"> · </span>
            <span className="text-emerald-600">{u.monthCount || 0} MO</span>
          </span>
        </div>
      </div>
      {expanded && reasons.length > 0 && (
        <div className="mt-2.5 border-t border-slate-200 pt-2.5">
          <p className="text-[10px] text-slate-400 font-black uppercase mb-2">Recent:</p>
          <div className="space-y-2">
            {reasons.map((r, ri) => (
              <div key={ri} className="bg-white p-2 rounded-lg text-[10px]">
                <span className="text-slate-500 block mb-1">📅 {formatDateDisplay(r.start)}{r.type ? ` · ${r.type}` : ''}</span>
                <span className="text-slate-700 italic">&quot;{r.text || ''}&quot;</span>
                {r.remark && r.remark !== '-' && r.remark !== '' && (
                  <span className="text-amber-600 block text-[11px] font-bold mt-0.5">✏️ {r.remark}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
