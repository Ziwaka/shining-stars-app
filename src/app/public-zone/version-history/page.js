"use client";
import Link from 'next/link';
import Image from 'next/image';
import { CURRENT_APP_VERSION, VERSION_HISTORY } from '@/constants/versionHistory';

export default function VersionHistoryPage() {
  const S = {
    page: { minHeight: '100vh', background: '#fdfcf0', fontFamily: 'system-ui,sans-serif', color: '#020617' },
    card: { background: '#fff', borderRadius: '24px', padding: '20px', boxShadow: '0 4px 20px rgba(0,0,0,0.06)', border: '1px solid #f1f5f9' },
  };

  return (
    <div style={S.page}>
      <style>{'*{box-sizing:border-box;margin:0;padding:0} a{text-decoration:none}'}</style>

      <div style={{ background: '#020617', borderBottom: '8px solid #fbbf24', padding: '20px 20px 16px' }}>
        <div style={{ maxWidth: '480px', margin: '0 auto', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <Image src="/logo.png" alt="Logo" width={52} height={52} unoptimized style={{ width: '52px', height: '52px', borderRadius: '12px', border: '3px solid #fbbf24' }} onError={e => e.target.style.display = 'none'} />
          <div>
            <p style={{ fontWeight: 900, fontSize: '16px', color: '#fff', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Shining Stars - Ma Thwe</p>
            <p style={{ fontSize: '10px', color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.2em', marginTop: '2px' }}>Version History</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: '480px', margin: '0 auto', padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={S.card}>
          <p style={{ fontWeight: 900, fontSize: '15px', color: '#020617', marginBottom: '3px' }}>ဗားရှင်းမှတ်တမ်း</p>
          <p style={{ fontSize: '11px', color: '#64748b' }}>{'လက်ရှိဗားရှင်း ' + CURRENT_APP_VERSION}</p>
        </div>

        {VERSION_HISTORY.map((entry, i) => (
          <div key={i} style={S.card}>
            <p style={{ fontWeight: 900, fontSize: '15px', color: '#020617', marginBottom: '3px' }}>
              {entry.version ? 'ဗားရှင်း ' + entry.version : 'ဗားရှင်းနံပါတ် မသတ်မှတ်ရသေးသော မှတ်တမ်း'}
            </p>
            <p style={{ fontSize: '11px', color: '#64748b', marginBottom: '10px' }}>{entry.date ? entry.date : 'ရက်စွဲ မသိရ'}</p>
            <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {entry.changes.map((change, j) => (
                <li key={j} style={{ fontSize: '13px', color: '#334155', lineHeight: 1.6 }}>{change}</li>
              ))}
            </ul>
            {entry.commits && entry.commits.length > 0 && (
              <p style={{ fontSize: '10px', color: '#64748b', marginTop: '10px' }}>{'Commits: ' + entry.commits.join(', ')}</p>
            )}
          </div>
        ))}

        <Link href="/public-zone" style={{ textAlign: 'center', color: '#64748b', fontSize: '12px', display: 'block', padding: '8px' }}>
          ◀ အများပြည်သူ ဇုန်သို့
        </Link>
      </div>
    </div>
  );
}
