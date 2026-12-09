"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { WEB_APP_URL } from '@/lib/api';
import { clearStoredUser, readStoredUser } from '@/features/users/auth';

export default function ChangePasswordPage() {
  const router = useRouter();
  const stored = typeof window !== 'undefined' ? readStoredUser() : null;
  const displayName = stored ? (stored.Name || stored.username || '') : '';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);

  const handleChange = async (e) => {
    e.preventDefault();
    setError('');
    setUnavailable(false);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Please fill in all fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'changePassword', currentPassword: currentPassword, oldPassword: currentPassword, newPassword: newPassword }),
      });
      if (res.status === 400) {
        setUnavailable(true);
        setError('Password ပြောင်းလဲခြင်း မရနိုင်ပါ — စီမံခန့်ခွဲသူထံ ဆက်သွယ်ပါ');
        return;
      }
      const result = await res.json();
      if (result && result.success) {
        try {
          await fetch(WEB_APP_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'logout' }),
          });
        } catch (err) { /* best effort */ }
        clearStoredUser();
        router.push('/login');
        return;
      }
      if (result && (result.code === 'SESSION_REQUIRED' || result.code === 'FORBIDDEN')) {
        clearStoredUser();
        router.push('/login');
        return;
      }
      setError((result && result.message) || 'Password ပြောင်းလဲမှု မအောင်မြင်ပါ');
    } catch (err) {
      setError('Password ပြောင်းလဲမှု မအောင်မြင်ပါ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-6 py-8" style={{ background: '#0e0b1a' }}>
      <div className="w-full" style={{ maxWidth: '340px' }}>
        <h1 style={{ fontFamily: 'Georgia,serif', fontSize: '1.8rem', fontWeight: 700, color: '#fff', textAlign: 'center', marginBottom: '0.5rem' }}>Change Password</h1>
        <p style={{ fontFamily: 'Georgia,serif', fontSize: '0.7rem', color: 'rgba(255,255,255,0.6)', textAlign: 'center', marginBottom: '1.5rem' }}>
          {displayName ? ('Signed in as ' + displayName + ' — please set a new password.') : 'Please set a new password before continuing.'}
        </p>
        <form onSubmit={handleChange}>
          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontFamily: 'Georgia,serif', fontSize: '0.55rem', letterSpacing: '0.4em', textTransform: 'uppercase', color: 'rgba(212,175,55,0.85)', marginBottom: '0.5rem' }}>Current Password</label>
            <div style={{ position: 'relative' }}>
              <input type={showCurrentPassword ? 'text' : 'password'} required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Enter current password" className="w-full outline-none" style={{ background: 'transparent', color: 'rgba(255,255,255,0.85)', fontFamily: 'Georgia,serif', fontSize: '0.9rem', padding: '0.4rem 0', paddingRight: '3rem', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.12)', width: '100%' }} />
              <button type="button" aria-label={showCurrentPassword ? 'Hide password' : 'Show password'} onClick={() => setShowCurrentPassword(!showCurrentPassword)} style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', fontFamily: 'Georgia,serif', fontSize: '0.55rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(212,175,55,0.85)', background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem' }}>{showCurrentPassword ? 'Hide' : 'Show'}</button>
            </div>
          </div>
          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontFamily: 'Georgia,serif', fontSize: '0.55rem', letterSpacing: '0.4em', textTransform: 'uppercase', color: 'rgba(212,175,55,0.85)', marginBottom: '0.5rem' }}>New Password</label>
            <div style={{ position: 'relative' }}>
              <input type={showNewPassword ? 'text' : 'password'} required value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Enter new password" className="w-full outline-none" style={{ background: 'transparent', color: 'rgba(255,255,255,0.85)', fontFamily: 'Georgia,serif', fontSize: '0.9rem', padding: '0.4rem 0', paddingRight: '3rem', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.12)', width: '100%' }} />
              <button type="button" aria-label={showNewPassword ? 'Hide password' : 'Show password'} onClick={() => setShowNewPassword(!showNewPassword)} style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', fontFamily: 'Georgia,serif', fontSize: '0.55rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(212,175,55,0.85)', background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem' }}>{showNewPassword ? 'Hide' : 'Show'}</button>
            </div>
          </div>
          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontFamily: 'Georgia,serif', fontSize: '0.55rem', letterSpacing: '0.4em', textTransform: 'uppercase', color: 'rgba(212,175,55,0.85)', marginBottom: '0.5rem' }}>Confirm New Password</label>
            <div style={{ position: 'relative' }}>
              <input type={showConfirmPassword ? 'text' : 'password'} required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirm new password" className="w-full outline-none" style={{ background: 'transparent', color: 'rgba(255,255,255,0.85)', fontFamily: 'Georgia,serif', fontSize: '0.9rem', padding: '0.4rem 0', paddingRight: '3rem', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.12)', width: '100%' }} />
              <button type="button" aria-label={showConfirmPassword ? 'Hide password' : 'Show password'} onClick={() => setShowConfirmPassword(!showConfirmPassword)} style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', fontFamily: 'Georgia,serif', fontSize: '0.55rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(212,175,55,0.85)', background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem' }}>{showConfirmPassword ? 'Hide' : 'Show'}</button>
            </div>
          </div>
          {error && (
            <div style={{ marginBottom: '1rem', padding: '0.65rem 1rem', borderRadius: '0.6rem', background: 'rgba(220,38,38,0.07)', border: '1px solid rgba(220,38,38,0.2)', fontFamily: 'Georgia,serif', fontStyle: 'italic', fontSize: '0.7rem', color: 'rgba(252,165,165,0.8)', textAlign: 'center' }}>{error}</div>
          )}
          {unavailable && (
            <p style={{ fontFamily: 'Georgia,serif', fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)', textAlign: 'center', marginBottom: '1rem' }}>Please contact the administrator.</p>
          )}
          <button type="submit" disabled={loading} className="w-full rounded-xl transition-all active:scale-[0.98]" style={{ padding: '0.95rem', background: loading ? 'rgba(212,175,55,0.2)' : 'linear-gradient(135deg, #d4af37, #a07828)', cursor: loading ? 'not-allowed' : 'pointer', border: 'none' }}>
            <span style={{ fontFamily: 'Georgia,serif', fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.25em', textTransform: 'uppercase', color: '#0e0b1a' }}>{loading ? 'Saving...' : 'Change Password'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
