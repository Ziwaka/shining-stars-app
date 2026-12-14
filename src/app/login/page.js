"use client";
import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { WEB_APP_URL } from '@/lib/api';
import { clearStoredUser, getDefaultPathForRole, readStoredUser, saveStoredUser } from '@/features/users/auth';
import { validateLoginFields } from '@/lib/loginValidation';
import { CURRENT_APP_VERSION, VERSION_HISTORY } from '@/constants/versionHistory';
import { compareVersions, fetchVersionInfo } from '@/lib/versionCheck';

export default function LoginPage() {
  const [role, setRole] = useState('STUDENT');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [ready, setReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [changeNotice, setChangeNotice] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const hasTypedRef = useRef(false);
  const router = useRouter();

  // Mount: validate any stored session against the server before trusting
  // it. The role selector default is NOT a selection, so the server role is
  // used verbatim here. On any failure: clear local state and stay on /login.
  useEffect(() => {
    setTimeout(() => setReady(true), 100);
    try {
      if (sessionStorage.getItem('ssmt_session_expired') === '1') {
        sessionStorage.removeItem('ssmt_session_expired');
        setError('အကောင့်ဝင်ထားမှု သက်တမ်းကုန်သွားပါပြီ — ထပ်မံ ဝင်ရောက်ပါ။');
      }
    } catch { /* best effort */ }
    const stored = readStoredUser();
    if (!stored) return;
    let cancelled = false;
    const validateStored = async () => {
      try {
        const res = await fetch(WEB_APP_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'validateSession' }),
        });
        const result = await res.json();
        if (cancelled) return;
        const serverUser = result && (result.user || result.data || null);
        const serverRole = String((serverUser && (serverUser.userRole || serverUser.role)) || '').toLowerCase();
        if (result && result.success && serverUser && serverRole) {
          const validatedUser = result.user || serverUser;
          if (result.permissions) {
            Object.keys(result.permissions).forEach(function (k) {
              if (k.indexOf('Can_') === 0) validatedUser[k] = result.permissions[k];
            });
          }
          if (serverUser && serverUser.perms) {
            Object.keys(serverUser.perms).forEach(function (k) {
              if (k.indexOf('Can_') === 0) validatedUser[k] = serverUser.perms[k];
            });
          }
          saveStoredUser(validatedUser);
          router.push(getDefaultPathForRole(serverRole));
        } else {
          clearStoredUser();
        }
      } catch (err) {
        if (!cancelled) clearStoredUser();
      }
    };
    validateStored();
    return () => { cancelled = true; };
  }, [router]);

  // Mount: check for a newer deployed version, and note a completed
  // update once. Both are best-effort: any failure leaves the login
  // screen exactly as before, with no banner and no error.
  useEffect(() => {
    let cancelled = false;
    try {
      const lastSeen = localStorage.getItem('ssmt_last_seen_version');
      if (!lastSeen) {
        localStorage.setItem('ssmt_last_seen_version', CURRENT_APP_VERSION);
      } else if (compareVersions(lastSeen, CURRENT_APP_VERSION) < 0) {
        const entry = VERSION_HISTORY.find((e) => e.version === CURRENT_APP_VERSION);
        if (entry) setChangeNotice(entry.changes);
        localStorage.setItem('ssmt_last_seen_version', CURRENT_APP_VERSION);
      }
    } catch { /* best effort */ }
    fetchVersionInfo().then((info) => {
      if (cancelled) return;
      if (info && compareVersions(info.version, CURRENT_APP_VERSION) > 0) setUpdateInfo(info);
    });
    return () => { cancelled = true; };
  }, []);

  // Remember whether the user has typed anything: once typed, the
  // auto-reload below never fires for this visit, even if the fields
  // are cleared again.
  useEffect(() => {
    if (username !== '' || password !== '') hasTypedRef.current = true;
  }, [username, password]);

  // Auto force update: with empty credentials and no login in flight,
  // reload once after a short visible delay so the new bundle loads.
  // Guarded per fetched version in sessionStorage: it can never loop.
  // If the user typed anything, no auto-reload ever fires.
  useEffect(() => {
    if (!updateInfo || updateDismissed || hasTypedRef.current) return;
    if (username !== '' || password !== '' || loading) return;
    let already = '';
    try { already = sessionStorage.getItem('ssmt_update_reloaded_' + updateInfo.version) || ''; } catch { /* best effort */ }
    if (already === '1') return;
    const timer = setTimeout(() => {
      try { sessionStorage.setItem('ssmt_update_reloaded_' + updateInfo.version, '1'); } catch { /* best effort */ }
      window.location.reload();
    }, 4000);
    return () => clearTimeout(timer);
  }, [updateInfo, updateDismissed, username, password, loading]);

  // Discard a server session that must not be kept (role mismatch): clear
  // the proxy cookie via the intercepted logout action, then local state.
  const discardSession = async () => {
    try {
      await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch (err) { /* best effort; local clear below still runs */ }
    clearStoredUser();
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    // Empty credentials are blocked before ANY fetch (the page has no
    // <form>, so the required attributes never block). Per-field Burmese
    // errors; the generic banner stays for server failures.
    const fieldCheck = validateLoginFields(username, password);
    setUsernameError(fieldCheck.usernameError);
    setPasswordError(fieldCheck.passwordError);
    if (!fieldCheck.valid) return;
    setLoading(true); setError(''); setUsernameError(''); setPasswordError('');
    try {
      const res = await fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'login', role: role.toLowerCase(), username: username.trim(), password: password.trim() }),
      });
      const result = await res.json();
      if (result.success && result.user) {
        const serverRole = String(result.user.userRole || result.user.role || '').toLowerCase();
        const selectedRole = role.toLowerCase();
        // Role selector is UX only: the server role is authoritative. A
        // mismatch is a generic failure; the selected role is never written
        // over the server role, and the session is discarded.
        if (serverRole && serverRole !== selectedRole) {
          await discardSession();
          setError('ဝင်ရောက်မှု မအောင်မြင်ပါ');
          return;
        }
        const validatedUser = result.user;
        if (result.permissions) {
          Object.keys(result.permissions).forEach(function (k) {
            if (k.indexOf('Can_') === 0) validatedUser[k] = result.permissions[k];
          });
        }
        saveStoredUser(validatedUser);
        router.push(getDefaultPathForRole(serverRole || selectedRole));
      } else {
        // ONE generic error regardless of the server message: never branch
        // on message substrings (that leaks which credential was wrong).
        setError('ဝင်ရောက်မှု မအောင်မြင်ပါ');
      }
    } catch { setError('ကွန်ရက် ချိတ်ဆက်မှု ကျရှုံးသည်'); }
    finally { setLoading(false); }
  };

  const ROLES = [
    { id: 'STUDENT',    label: 'Student',    sub: 'ကျောင်းသား' },
    { id: 'STAFF',      label: 'Staff',      sub: 'ဆရာ / ဆရာမ' },
    { id: 'MANAGEMENT', label: 'Mgt',        sub: 'စီမံခန့်ခွဲ' },
  ];

  return (
    <div className="min-h-screen w-full flex flex-col" style={{background:'#0e0b1a'}}>

      {/* BG — clean, no scan lines */}
      <div className="fixed inset-0 -z-10">
        <div className="absolute inset-0" style={{background:'#0e0b1a'}} />
        <div className="absolute top-0 right-0 w-96 h-96 opacity-10 pointer-events-none"
          style={{background:'radial-gradient(circle at 80% 10%, #d4af37, transparent 60%)'}} />
        <div className="absolute bottom-0 left-0 w-80 h-80 opacity-[0.06] pointer-events-none"
          style={{background:'radial-gradient(circle at 20% 90%, #7c3aed, transparent 60%)'}} />
      </div>

      {/* HEADER */}
      <div className={`flex items-center justify-between px-6 pt-6 transition-all duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`}>
        <button onClick={() => router.push('/')} className="group flex items-center gap-2">
          <span style={{color:'rgba(212,175,55,0.85)', fontSize:'1.1rem', lineHeight:1}}>‹</span>
          <span style={{fontFamily:'Georgia,serif', fontSize:'0.6rem', letterSpacing:'0.3em', textTransform:'uppercase', color:'rgba(255,255,255,0.6)'}}>Home</span>
        </button>
        <p style={{fontFamily:'Georgia,serif', fontStyle:'italic', fontSize:'0.65rem', color:'rgba(212,175,55,0.85)', letterSpacing:'0.15em'}}>
          Shining Stars - Ma Thwe
        </p>
        <div style={{width:'3rem'}} />
      </div>

      {/* MAIN */}
      <div className={`flex-1 flex items-center justify-center px-6 py-8 transition-all duration-500 delay-100 ${ready ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
        style={{transform: ready ? 'translateY(0)' : 'translateY(16px)'}}>
        <div className="w-full" style={{maxWidth:'340px'}}>

          {/* LOGO */}
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center"
              style={{background:'rgba(212,175,55,0.08)', border:'1px solid rgba(212,175,55,0.2)'}}>
              <Image src="/logo.png" alt="Logo" width={64} height={64} unoptimized className="w-full h-full object-contain p-1.5"
                onError={e => { e.target.style.display='none'; e.target.parentNode.innerHTML='<span style="color:#d4af37;font-size:2rem">⭐</span>'; }} />
            </div>
          </div>

          {/* TITLE */}
          <div className="text-center mb-7">
            <h1 style={{
              fontFamily:'"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif',
              fontSize:'2.4rem', fontWeight:700, color:'#fff',
              letterSpacing:'-0.02em', lineHeight:1, marginBottom:'0.5rem'
            }}>Sign In</h1>
            <p style={{fontFamily:'Georgia,serif', fontSize:'0.55rem', color:'rgba(255,255,255,0.6)', letterSpacing:'0.45em', textTransform:'uppercase'}}>
              Authorized Access Only
            </p>
          </div>

          {/* UPDATE NOTICE — a newer deployed version is available */}
          {updateInfo && !updateDismissed && (
            <div role="status" style={{
              marginBottom:'1.25rem', padding:'0.9rem 1rem', borderRadius:'0.6rem',
              background:'rgba(212,175,55,0.08)', border:'1px solid rgba(212,175,55,0.35)',
            }}>
              <div style={{display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:'0.5rem'}}>
                <p style={{fontFamily:'Georgia,serif', fontSize:'0.75rem', fontWeight:700, color:'#d4af37', lineHeight:1.5}}>
                  {'ဗားရှင်းအသစ် ' + updateInfo.version + ' ရရှိပါပြီ'}
                </p>
                <button type="button" aria-label="Dismiss update notice" onClick={() => setUpdateDismissed(true)}
                  style={{flex:'none', minWidth:'44px', minHeight:'44px', marginTop:'-0.5rem', marginRight:'-0.5rem', background:'none', border:'none', cursor:'pointer', fontSize:'0.9rem', color:'rgba(255,255,255,0.6)'}}>✕</button>
              </div>
              <ul style={{paddingLeft:'18px', display:'flex', flexDirection:'column', gap:'4px', marginTop:'0.4rem', marginBottom:'0.75rem'}}>
                {(updateInfo.changesMy.length > 0 ? updateInfo.changesMy : updateInfo.changesEn).map((c, i) => (
                  <li key={i} style={{fontSize:'0.7rem', color:'rgba(255,255,255,0.75)', lineHeight:1.6}}>{c}</li>
                ))}
              </ul>
              <button type="button" onClick={() => window.location.reload()}
                style={{width:'100%', minHeight:'44px', padding:'0.6rem', borderRadius:'0.6rem', background:'rgba(212,175,55,0.15)', border:'1px solid rgba(212,175,55,0.45)', cursor:'pointer', fontFamily:'Georgia,serif', fontSize:'0.7rem', letterSpacing:'0.15em', textTransform:'uppercase', color:'#d4af37'}}>
                အသစ်ဖွင့်မည်
              </button>
            </div>
          )}

          {/* CHANGE NOTICE — what changed in this version, shown once */}
          {changeNotice && (
            <div role="status" style={{
              marginBottom:'1.25rem', padding:'0.9rem 1rem', borderRadius:'0.6rem',
              background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.12)',
            }}>
              <div style={{display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:'0.5rem'}}>
                <p style={{fontFamily:'Georgia,serif', fontSize:'0.75rem', fontWeight:700, color:'rgba(255,255,255,0.85)', lineHeight:1.5}}>
                  {'ဘာတွေပြောင်းလဲသွားလဲ — ဗားရှင်း ' + CURRENT_APP_VERSION}
                </p>
                <button type="button" aria-label="Dismiss change notice" onClick={() => setChangeNotice(null)}
                  style={{flex:'none', minWidth:'44px', minHeight:'44px', marginTop:'-0.5rem', marginRight:'-0.5rem', background:'none', border:'none', cursor:'pointer', fontSize:'0.9rem', color:'rgba(255,255,255,0.6)'}}>✕</button>
              </div>
              <ul style={{paddingLeft:'18px', display:'flex', flexDirection:'column', gap:'4px', marginTop:'0.4rem'}}>
                {changeNotice.map((c, i) => (
                  <li key={i} style={{fontSize:'0.7rem', color:'rgba(255,255,255,0.75)', lineHeight:1.6}}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* ROLE SELECTOR */}
          <div style={{display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'0.5rem', marginBottom:'1.5rem'}}>
            {ROLES.map(r => (
              <button key={r.id} type="button"
                onClick={() => { setRole(r.id); setError(''); setUsernameError(''); setPasswordError(''); }}
                className="relative flex flex-col items-center justify-center py-3 px-1 rounded-xl transition-all duration-200 active:scale-95"
                style={{
                  background: role === r.id ? 'rgba(212,175,55,0.12)' : 'rgba(255,255,255,0.03)',
                  border: role === r.id ? '1px solid rgba(212,175,55,0.45)' : '1px solid rgba(255,255,255,0.07)',
                }}>
                {role === r.id && (
                  <div className="absolute top-0 inset-x-4 h-px"
                    style={{background:'linear-gradient(to right, transparent, rgba(212,175,55,0.9), transparent)'}} />
                )}
                <span style={{
                  fontFamily:'Georgia,serif', fontSize:'0.65rem', fontWeight:700,
                  textTransform:'uppercase', letterSpacing:'0.08em',
                  color: role === r.id ? '#d4af37' : 'rgba(255,255,255,0.6)',
                  marginBottom:'0.2rem'
                }}>{r.label}</span>
                <span style={{
                  fontFamily:'sans-serif', fontSize:'0.55rem',
                  color: role === r.id ? 'rgba(212,175,55,0.85)' : 'rgba(255,255,255,0.6)',
                }}>{r.sub}</span>
              </button>
            ))}
          </div>

          {/* INPUTS — underline style */}
          <div style={{marginBottom:'1.25rem'}}>
            <div style={{marginBottom:'1.25rem'}}>
              <label style={{display:'block', fontFamily:'Georgia,serif', fontSize:'0.55rem', letterSpacing:'0.4em', textTransform:'uppercase', color:'rgba(212,175,55,0.85)', marginBottom:'0.5rem'}}>
                Username
              </label>
              <input type="text" required value={username} onChange={e => { setUsername(e.target.value); setUsernameError(''); }}
                placeholder="Enter username"
                className="w-full outline-none transition-all"
                style={{
                  background:'transparent', color:'#fff',
                  fontFamily:'Georgia,serif', fontSize:'0.9rem',
                  padding:'0.4rem 0', border:'none',
                  borderBottom:'1px solid rgba(255,255,255,0.12)',
                  width:'100%'
                }}
                onFocus={e => e.target.style.borderBottomColor='rgba(212,175,55,0.6)'}
                onBlur={e => e.target.style.borderBottomColor='rgba(255,255,255,0.12)'}
              />
              {usernameError && (<p style={{ color:'rgba(252,165,165,0.9)', fontSize:'0.65rem', marginTop:'0.4rem', fontFamily:'Georgia,serif', fontStyle:'italic' }}>{usernameError}</p>)}
            </div>
            <div>
              <label style={{display:'block', fontFamily:'Georgia,serif', fontSize:'0.55rem', letterSpacing:'0.4em', textTransform:'uppercase', color:'rgba(212,175,55,0.85)', marginBottom:'0.5rem'}}>
                Password
              </label>
              <div style={{position:'relative'}}>
                <input type={showPw ? 'text' : 'password'} required value={password} onChange={e => { setPassword(e.target.value); setPasswordError(''); }}
                  placeholder="Enter password"
                  className="w-full outline-none transition-all"
                  style={{
                    background:'transparent', color:'#fff',
                    fontFamily:'Georgia,serif', fontSize:'0.9rem',
                    padding:'0.4rem 0', paddingRight:'3rem',
                    border:'none', borderBottom:'1px solid rgba(255,255,255,0.12)',
                    width:'100%'
                  }}
                  onFocus={e => e.target.style.borderBottomColor='rgba(212,175,55,0.6)'}
                  onBlur={e => e.target.style.borderBottomColor='rgba(255,255,255,0.12)'}
                />
                <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(!showPw)}
                  style={{position:'absolute', right:0, top:'50%', transform:'translateY(-50%)',
                    fontFamily:'Georgia,serif', fontSize:'0.55rem', letterSpacing:'0.2em',
                    textTransform:'uppercase', color:'rgba(212,175,55,0.85)',
                    background:'none', border:'none', cursor:'pointer', padding:'0.25rem'}}>
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
              {passwordError && (<p style={{ color:'rgba(252,165,165,0.9)', fontSize:'0.65rem', marginTop:'0.4rem', fontFamily:'Georgia,serif', fontStyle:'italic' }}>{passwordError}</p>)}
            </div>
          </div>

          {/* ERROR */}
          {error && (
            <div style={{
              marginBottom:'1rem', padding:'0.65rem 1rem', borderRadius:'0.6rem',
              background:'rgba(220,38,38,0.07)', border:'1px solid rgba(220,38,38,0.2)',
              fontFamily:'Georgia,serif', fontStyle:'italic', fontSize:'0.7rem',
              color:'rgba(252,165,165,0.8)', textAlign:'center'
            }}>{error}</div>
          )}

          {/* SUBMIT */}
          <button onClick={handleLogin} disabled={loading}
            className="w-full flex items-center justify-center gap-3 rounded-xl transition-all duration-300 active:scale-[0.98]"
            style={{
              padding:'0.95rem',
              background: loading ? 'rgba(212,175,55,0.2)' : 'linear-gradient(135deg, #d4af37, #a07828)',
              boxShadow: loading ? 'none' : '0 4px 20px rgba(212,175,55,0.28)',
              cursor: loading ? 'not-allowed' : 'pointer',
              border: 'none'
            }}>
            {loading ? (
              <>
                <span className="w-4 h-4 rounded-full animate-spin inline-block"
                  style={{border:'2px solid rgba(0,0,0,0.2)', borderTopColor:'rgba(0,0,0,0.5)'}} />
                <span style={{fontFamily:'Georgia,serif', fontSize:'0.7rem', letterSpacing:'0.25em', textTransform:'uppercase', color:'rgba(0,0,0,0.75)'}}>
                  Verifying...
                </span>
              </>
            ) : (
              <span style={{fontFamily:'Georgia,serif', fontWeight:700, fontSize:'0.75rem', letterSpacing:'0.25em', textTransform:'uppercase', color:'#0e0b1a'}}>
                Authorize Entry
              </span>
            )}
          </button>

          {/* FORGOT PASSWORD HELP — inline note only, no reset flow */}
          <div style={{textAlign:'center', marginTop:'1rem'}}>
            <button type="button" onClick={() => setHelpOpen(!helpOpen)}
              style={{fontFamily:'Georgia,serif', fontSize:'0.65rem', color:'rgba(212,175,55,0.85)', letterSpacing:'0.15em', background:'none', border:'none', cursor:'pointer', padding:'0.75rem 1rem', minHeight:'44px'}}>
              {'စကားဝှက် မေ့သွားသလား? အကူအညီ'}
            </button>
          </div>
          {helpOpen && (
            <p style={{fontFamily:'Georgia,serif', fontStyle:'italic', fontSize:'0.7rem', color:'rgba(255,255,255,0.75)', textAlign:'center', lineHeight:1.6, margin:'0 0 0.5rem'}}>
              {'စကားဝှက်ကို သင်ကိုယ်တိုင် ပြန်သတ်မှတ်၍ မရပါ — စီမံခန့်ခွဲသူထံ ဆက်သွယ်ပါ။'}
            </p>
          )}

          {/* BOTTOM ORNAMENT */}
          <div className="flex items-center gap-3 mt-8">
            <div className="flex-1 h-px" style={{background:'linear-gradient(to right, transparent, rgba(212,175,55,0.15))'}} />
            <span style={{fontSize:'0.35rem', color:'rgba(212,175,55,0.25)'}}>◆ ◆ ◆</span>
            <div className="flex-1 h-px" style={{background:'linear-gradient(to left, transparent, rgba(212,175,55,0.15))'}} />
          </div>
        </div>
      </div>

      <div className="pb-5 text-center">
        <p style={{fontFamily:'Georgia,serif', fontSize:'0.5rem', color:'rgba(255,255,255,0.6)', letterSpacing:'0.4em', textTransform:'uppercase', marginBottom:'0.4rem'}}>
          Shining Stars - Ma Thwe · Est. 2019
        </p>
        <button type="button" onClick={() => setHistoryOpen(true)}
          style={{fontFamily:'Georgia,serif', fontSize:'0.65rem', color:'rgba(212,175,55,0.85)', letterSpacing:'0.25em', textTransform:'uppercase', background:'none', border:'none', cursor:'pointer', padding:'0.75rem 1rem'}}>
          {'Version ' + CURRENT_APP_VERSION}
        </button>
      </div>

      {/* VERSION HISTORY MODAL — same entries as the public history page */}
      {historyOpen && (
        <div role="dialog" aria-modal="true" aria-label="Version History" onClick={() => setHistoryOpen(false)}
          style={{position:'fixed', inset:0, zIndex:50, background:'rgba(0,0,0,0.7)', display:'flex', alignItems:'center', justifyContent:'center', padding:'1rem'}}>
          <div onClick={(e) => e.stopPropagation()}
            style={{background:'#0e0b1a', border:'1px solid rgba(212,175,55,0.35)', borderRadius:'1rem', maxWidth:'480px', width:'100%', maxHeight:'85vh', display:'flex', flexDirection:'column', padding:'1.25rem'}}>
            <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'1rem'}}>
              <p style={{fontFamily:'Georgia,serif', fontSize:'0.9rem', fontWeight:700, color:'#d4af37', letterSpacing:'0.1em'}}>ဗားရှင်းမှတ်တမ်း</p>
              <button type="button" aria-label="Close version history" onClick={() => setHistoryOpen(false)}
                style={{flex:'none', minWidth:'44px', minHeight:'44px', background:'none', border:'none', cursor:'pointer', fontSize:'0.9rem', color:'rgba(255,255,255,0.6)'}}>✕</button>
            </div>
            <div style={{overflowY:'auto', display:'flex', flexDirection:'column', gap:'1rem'}}>
              {VERSION_HISTORY.map((entry, i) => (
                <div key={i}>
                  <p style={{fontFamily:'Georgia,serif', fontSize:'0.8rem', fontWeight:700, color:'rgba(255,255,255,0.9)', marginBottom:'2px'}}>
                    {entry.version ? 'ဗားရှင်း ' + entry.version : 'ဗားရှင်းနံပါတ် မသတ်မှတ်ရသေးသော မှတ်တမ်း'}
                  </p>
                  <p style={{fontSize:'0.65rem', color:'rgba(255,255,255,0.5)', marginBottom:'0.5rem'}}>{entry.date ? entry.date : 'ရက်စွဲ မသိရ'}</p>
                  <ul style={{paddingLeft:'18px', display:'flex', flexDirection:'column', gap:'6px'}}>
                    {entry.changes.map((change, j) => (
                      <li key={j} style={{fontSize:'0.8rem', color:'rgba(255,255,255,0.75)', lineHeight:1.6}}>{change}</li>
                    ))}
                  </ul>
                  {entry.commits && entry.commits.length > 0 && (
                    <p style={{fontSize:'0.6rem', color:'rgba(255,255,255,0.5)', marginTop:'0.5rem'}}>{'Commits: ' + entry.commits.join(', ')}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        * { -webkit-tap-highlight-color: transparent; }
        body { background: #0e0b1a !important; }
        input::placeholder { color: rgba(255,255,255,0.55) !important; font-style:italic; }
        input:-webkit-autofill { -webkit-box-shadow: 0 0 0 100px #0e0b1a inset !important; -webkit-text-fill-color: rgba(255,255,255,0.85) !important; }
      `}</style>
    </div>
  );
}
