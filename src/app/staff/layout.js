import Sidebar from '@/components/layout/Sidebar';

// Staff zone shell (v1.00.14): phone (<768px) renders exactly as
// before — the shell is display:contents and the rail is hidden.
// At 768px and wider the left rail appears and the page content
// becomes the centre column (see .ss-staff-shell in globals.css).
// No auth here: each staff page keeps its own AuthGate.
export default function StaffLayout({ children }) {
  return (
    <div className="ss-staff-shell">
      <Sidebar />
      <div className="ss-staff-main">{children}</div>
    </div>
  );
}
