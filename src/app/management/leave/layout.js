"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { gasRead } from '@/lib/gasClient';
import { countPendingLeaves, LEAVE_PENDING_EVENT } from '@/lib/leavePending';

export default function LeaveLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);

  // Pending badge (v1.00.16): counted from the SAME source and with
  // the SAME predicate as the approval list (getData Leave_Records +
  // countPendingLeaves), refreshed on every tab change and updated
  // instantly when useLeaveData broadcasts a fresh count. Before, it
  // counted a one-off getInitialData fetch from first mount (the
  // heaviest payload in the app) and never refreshed, so badge and
  // list disagreed (11 vs 18) and the whole leave section waited on
  // that fetch before rendering anything. The badge fetch no longer
  // blocks the page: children render at once, badge fills in.
  const fetchPendingCount = async () => {
    try {
      const data = await gasRead({ action: 'getData', sheetName: 'Leave_Records' });
      if (data.success) setPendingCount(countPendingLeaves(data.data || []));
    } catch (error) {
      console.error('Error fetching pending count:', error);
    }
  };

  useEffect(() => {
    const auth = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || "null");
    if (!auth || auth.userRole !== 'management') {
      router.push('/login');
      return;
    }
    setUser(auth);
    fetchPendingCount();
    const onPending = (e) => {
      if (e && e.detail && typeof e.detail.count === 'number') setPendingCount(e.detail.count);
    };
    window.addEventListener(LEAVE_PENDING_EVENT, onPending);
    return () => window.removeEventListener(LEAVE_PENDING_EVENT, onPending);
  }, [router, pathname]);

  const tabs = [
    { id: 'approval', label: 'Review', path: '/management/leave/approval', badge: pendingCount },
    { id: 'submit', label: 'Submit', path: '/management/leave/submit' },
    { id: 'analysis', label: 'Analysis', path: '/management/leave/analysis' },
    { id: 'history', label: 'History', path: '/management/leave/history' }
  ];

  return (
    <div className="bg-[#F0F9FF] font-black text-slate-950 h-screen flex flex-col overflow-hidden">
      <div className="max-w-[1400px] mx-auto w-full px-3 md:px-6 py-3 md:py-4 flex-1 flex flex-col h-full overflow-hidden">
        
        {/* Header - Smaller */}
        <div className="bg-slate-950 rounded-[2rem] p-4 md:p-5 border-b-[8px] border-[#fbbf24] shadow-xl flex flex-col md:flex-row items-center justify-between gap-2 relative overflow-hidden mb-3 flex-shrink-0">
          <div className="absolute right-0 top-0 w-60 h-60 bg-[#fbbf24]/10 rounded-full blur-[80px] -mr-20 -mt-20 pointer-events-none"/>
          <div className="z-10 text-center md:text-left">
            <p className="text-[#fbbf24] text-[10px] md:text-[10px] uppercase tracking-[0.5em] font-black mb-1">Management Hub</p>
            <h1 className="text-2xl md:text-3xl italic uppercase font-black text-white tracking-tighter leading-tight">Leave</h1>
          </div>
          <button 
            onClick={fetchPendingCount} 
            className="bg-[#fbbf24] rounded-xl px-4 py-3 text-slate-950 text-base hover:scale-105 active:scale-95 transition-all shadow-lg font-bold flex-shrink-0"
          >
            ↻
          </button>
        </div>

        {/* Tabs - Smaller */}
        <div className="bg-white p-1.5 rounded-[1.5rem] shadow-lg border border-slate-100 mb-3 flex-shrink-0">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-1">
            {tabs.map(tab => (
              <Link 
                key={tab.id} 
                href={tab.path}
                data-submit-tab={tab.id === 'submit' ? 'true' : undefined}
                className={`py-3.5 px-3 rounded-xl font-black uppercase text-[11px] md:text-[10px] tracking-widest transition-all flex items-center justify-center gap-1 whitespace-nowrap text-center
                  ${pathname === tab.path ? 'bg-slate-950 text-white shadow-lg' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
              >
                {tab.label}
                {tab.badge > 0 && (
                  <span className={`text-[10px] px-1 py-0.5 rounded-md font-black ${pathname === tab.path ? 'bg-[#fbbf24] text-slate-950' : 'bg-slate-200 text-slate-600'}`}>
                    {tab.badge}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>

        {/* Page Content - Scrollable Area */}
        <div className="flex-1 overflow-y-auto min-h-0 bg-white rounded-[1.5rem] p-4 shadow-lg">
          {children}
        </div>

        {/* Footer - Smaller */}
        <div className="mt-2 text-center flex-shrink-0">
          <p className="text-[10px] md:text-[10px] font-black text-slate-300 uppercase tracking-[0.6em]">Shining Stars Academy</p>
        </div>
      </div>

      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        html, body { overflow: hidden; height: 100%; margin: 0; padding: 0; }
        .overflow-y-auto { overflow-y: auto !important; -webkit-overflow-scrolling: touch; }
      `}</style>
    </div>
  );
}