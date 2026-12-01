import { useState } from 'react';
import { supabase, appUrl } from '../supa';
import { startDemo } from '../store';

type Mode = 'in' | 'up' | 'forgot' | 'reset';

const Logo = () => (
  <svg width="52" height="52" viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="11" fill="#FF6A2B" /><path d="M12 15h20M12 22h20M12 29h20" stroke="#0B1220" strokeWidth="3" strokeLinecap="round" /><path d="M10 33L34 11" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" /></svg>
);

export default function Auth({ recovery, onDone }: { recovery?: boolean; onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'reset' : 'in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');

  const friendly = (m: string) => {
    if (/invalid login/i.test(m)) return 'Wrong email or password.';
    if (/email not confirmed/i.test(m)) return 'Please confirm your email first: check your inbox (and spam) for the link.';
    if (/already registered/i.test(m)) return 'This email already has an account. Sign in instead.';
    if (/failed to fetch|network/i.test(m)) return 'No internet connection. Connect once to sign in; after that the app works offline.';
    return m;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setInfo('');
    if ((mode === 'up' || mode === 'reset') && pw.length < 8) return setErr('Use at least 8 characters for your password.');
    if ((mode === 'up' || mode === 'reset') && pw !== pw2) return setErr('The two passwords are not the same.');
    setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
        if (error) throw error;
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: pw, options: { emailRedirectTo: appUrl() } });
        if (error) throw error;
        if (!data.session) { setInfo('Account created. We sent you an email: tap the link in it to confirm, then sign in here.'); setMode('in'); }
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl() });
        if (error) throw error;
        setInfo('If that email has an account, a reset link is on its way. Open it on this device.');
      } else {
        const { error } = await supabase.auth.updateUser({ password: pw });
        if (error) throw error;
        setInfo('Password changed.'); onDone?.();
      }
    } catch (e) { setErr(friendly((e as Error).message)); }
    setBusy(false);
  };

  const title = { in: 'Sign in', up: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' }[mode];
  return (
    <main className="app narrow auth">
      <div className="row" style={{ justifyContent: 'flex-start', gap: 12, marginTop: 28 }}>
        <Logo />
        <div><div className="display" style={{ fontSize: 30, fontWeight: 700 }}>Debt<span style={{ color: 'var(--orange)' }}>Strike</span></div><div className="sub">Your budget, plus a plan to strike out debt.</div></div>
      </div>
      <form className="card col" onSubmit={submit} style={{ gap: 12 }}>
        <h1 style={{ fontSize: 22 }}>{title}</h1>
        {mode !== 'reset' && <label className="field">Email<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
        {mode !== 'forgot' && <label className="field">{mode === 'reset' ? 'New password' : 'Password'}
          <input type={show ? 'text' : 'password'} required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={e => setPw(e.target.value)} />
        </label>}
        {(mode === 'up' || mode === 'reset') && <label className="field">Type it again<input type={show ? 'text' : 'password'} required autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} /></label>}
        {mode !== 'forgot' && <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, color: 'var(--mu)' }}><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} style={{ width: 18, height: 18 }} />Show password</label>}
        {err && <div className="card warn" style={{ fontSize: 14, padding: '10px 12px' }} role="alert">{err}</div>}
        {info && <div className="card info" style={{ fontSize: 14, padding: '10px 12px' }} role="status">{info}</div>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Please wait…' : { in: 'Sign in', up: 'Create account', forgot: 'Send reset link', reset: 'Save new password' }[mode]}</button>
        {mode === 'in' && <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="link" onClick={() => { setMode('forgot'); setErr(''); setInfo(''); }}>Forgot password?</button>
          <button type="button" className="link" onClick={() => { setMode('up'); setErr(''); setInfo(''); }}>New here? Create an account</button>
        </div>}
        {(mode === 'up' || mode === 'forgot') && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { setMode('in'); setErr(''); }}>Back to sign in</button>}
      </form>
      {!recovery && <div className="card col" style={{ gap: 8 }}>
        <strong>Just looking?</strong>
        <span className="small" style={{ lineHeight: 1.5 }}>Try the full app with a sample household. No account needed, nothing is saved.</span>
        <button type="button" className="btn dark" onClick={startDemo}>Try the free demo</button>
      </div>}
      <div className="card col" style={{ gap: 6, fontSize: 14 }}>
        <strong>Your data is private</strong>
        <span className="small" style={{ lineHeight: 1.5 }}>Only you can see your numbers: the database itself locks every account to its owner. No bank logins needed. The app keeps working offline and syncs your phone and PC when there's signal.</span>
      </div>
      <div className="small" style={{ textAlign: 'center' }}>DebtStrike suggests; you decide. Not financial advice.</div>
    </main>
  );
}
