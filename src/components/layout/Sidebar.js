"use client";
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { logoutEverywhere } from '@/features/users/auth';

// ══════════════════════════════════════════════════════════════
//  Shining Stars — Staff left rail (big screens only, v1.00.14)
//
//  Revives the previously dead Sidebar pattern as a CSS-only rail:
//  hidden below 768px (phone layout byte-identical, no bottom nav
//  is added), shown as the left column at 768px and wider.
//  No JS innerWidth checks — breakpoints live in globals.css
//  (.ss-staff-shell / .ss-staff-rail), so there is no hydration
//  flicker. Auth stays with each page's own AuthGate; this rail
//  is navigation only and grants nothing.
// ══════════════════════════════════════════════════════════════

const MENU_ITEMS = [
  { name: 'Staff Home',        path: '/staff',             icon: '🏠' },
  { name: 'My Profile',        path: '/staff/profile',     icon: '👤' },
  { name: 'Leave Hub',         path: '/staff/leave',       icon: '🗓️' },
  { name: 'Staff Directory',   path: '/staff/staff-dir',   icon: '👔' },
  { name: 'Student Directory', path: '/staff/student-dir', icon: '🎓' },
];

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = async () => {
    await logoutEverywhere();
  };

  return (
    <aside className="ss-staff-rail ss-nav" aria-label="Staff">
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '4px 10px 14px' }}
        onClick={() => router.push('/staff')}
      >
        <div style={{
          width: 36, height: 36, borderRadius: 10, flexShrink: 0,
          background: 'linear-gradient(135deg,#9E9ECA,#6B6BA8)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
        }}>🌟</div>
        <div style={{ lineHeight: 1.15 }}>
          <p style={{ color: '#E2E2F0', fontSize: 13, fontWeight: 800, margin: 0, letterSpacing: '0.04em' }}>SSMT</p>
          <p style={{ color: '#9E9ECA', fontSize: 10, margin: 0, textTransform: 'uppercase', letterSpacing: '0.22em', fontWeight: 700 }}>Staff Hub</p>
        </div>
      </div>
      {MENU_ITEMS.map((item) => {
        const isActive = item.path === '/staff'
          ? pathname === '/staff'
          : pathname === item.path || pathname.startsWith(item.path + '/');
        return (
          <Link
            key={item.path}
            href={item.path}
            className="ss-nav-link"
            data-active={isActive ? 'true' : 'false'}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 12px', borderRadius: 12, textDecoration: 'none',
              color: isActive ? '#fbbf24' : '#CBCBE5',
              fontSize: 13, fontWeight: 700,
            }}
          >
            <span style={{ fontSize: 18 }}>{item.icon}</span>
            <span>{item.name}</span>
          </Link>
        );
      })}
      <div style={{ flex: 1 }} />
      <button
        onClick={handleLogout}
        style={{
          padding: '9px 12px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
          background: 'rgba(158,158,202,0.12)', border: '1px solid rgba(158,158,202,0.30)',
          color: '#9E9ECA', fontSize: 11, fontWeight: 800,
          textTransform: 'uppercase', letterSpacing: '0.06em',
        }}
      >
        Logout ⏻
      </button>
    </aside>
  );
}
