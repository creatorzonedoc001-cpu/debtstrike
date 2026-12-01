import { useEffect, useState } from 'react';
import { useStore, emptyState } from './store';
import { laurenceState, HAS_TEST_DATA } from './seed';
import { CURRENCIES } from './money';
import type { State } from './types';
import { Icon, Seg } from './ui';
import Home from './screens/Home';
import Budget from './screens/Budget';
import Debts from './screens/Debts';
import { AccountEdit, UpdateBalances } from './screens/Accounts';
import Plan from './screens/Plan';
import Track from './screens/Track';
import More from './screens/More';
import { UpdateBanner } from './update';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supa';
import { useSync, type SyncStatus } from './sync';
import Auth from './screens/Auth';

type Tab = 'home' | 'debts' | 'plan' | 'budget' | 'track';
const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' }, { id: 'debts', label: 'Debts' }, { id: 'plan', label: 'Plan' }, { id: 'budget', label: 'Budget' }, { id: 'track', label: 'Track' },
];

const STATUS_TEXT: Record<SyncStatus, string> = { offline: 'Offline · saved on device', syncing: 'Syncing…', synced: 'Synced', error: 'Sync problem · tap Settings', 'signed-out': 'Signed out' };

export const Logo = ({ size = 32 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="11" fill="#FF6A2B" /><path d="M12 15h20M12 22h20M12 29h20" stroke="#0B1220" strokeWidth="3" strokeLinecap="round" /><path d="M10 33L34 11" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" /></svg>
);

export default function App() {
  const [state, setState] = useStore();
  const set = (fn: (s: State) => State) => setState(fn);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { setSession(s); if (ev === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  const sync = useSync(session, state, s => setState(s));
  const [tab, setTab] = useState<Tab>('home');
  const [editing, setEditing] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [updating, setUpdating] = useState(false);
  const theme = state.settings.theme ?? 'dark';
  useEffect(() => { document.documentElement.dataset.theme = theme; document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#0B1220' : '#F4F6FA'); }, [theme]);
  const toggleTheme = () => set(s => ({ ...s, settings: { ...s.settings, theme: theme === 'dark' ? 'light' : 'dark' } }));
  const go = (t: string) => { setEditing(null); setSettings(false); setUpdating(false); setTab(t as Tab); window.scrollTo(0, 0); };
  const open = (id: string) => { setUpdating(false); setEditing(id); window.scrollTo(0, 0); };
  const update = () => { setEditing(null); setSettings(false); setUpdating(true); window.scrollTo(0, 0); };

  if (!authReady) return <main className="app narrow"><div className="card" style={{ marginTop: 40 }}>Loading…</div></main>;
  if (recovery && session) return <Auth recovery onDone={() => setRecovery(false)} />;
  if (!session) return <Auth />;
  if (!sync.ready) return <main className="app narrow"><div className="card col" style={{ marginTop: 40 }}><strong>Getting your data…</strong><span className="small">Syncing with your account.</span></div></main>;
  if (!state.settings.setupDone) return <Setup set={set} />;

  let body;
  if (updating) body = <UpdateBalances state={state} set={set} close={() => setUpdating(false)} />;
  else if (editing) body = <AccountEdit state={state} set={set} id={editing} close={() => setEditing(null)} />;
  else if (settings) body = <More state={state} set={set} close={() => setSettings(false)} email={session.user.email ?? ''} sync={sync} replace={s => setState(s)} />;
  else if (tab === 'home') body = <Home state={state} set={set} go={go} open={open} update={update} />;
  else if (tab === 'debts') body = <Debts state={state} set={set} open={open} update={update} />;
  else if (tab === 'plan') body = <Plan state={state} set={set} open={open} />;
  else if (tab === 'budget') body = <Budget state={state} set={set} open={open} update={update} />;
  else body = <Track state={state} set={set} />;

  const initial = (state.settings.name || 'Me').trim().charAt(0).toUpperCase();
  return (
    <>
      <UpdateBanner />
      <aside className="sidebar" aria-label="Main menu">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px' }}><Logo size={34} /><span className="display" style={{ fontSize: 21, fontWeight: 700 }}>Debt<span style={{ color: 'var(--orange)' }}>Strike</span></span></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {TABS.map(t => <button key={t.id} type="button" className="side-link" aria-current={tab === t.id && !editing && !settings ? 'page' : undefined} onClick={() => go(t.id)}><Icon name={t.id} />{t.id === 'home' ? 'Dashboard' : t.label}</button>)}
          <button type="button" className="side-link" aria-current={settings ? 'page' : undefined} onClick={() => { setEditing(null); setSettings(true); }}><Icon name="settings" />Settings</button>
        </div>
        {!state.plan.active && <div style={{ marginTop: 'auto', background: 'linear-gradient(160deg, rgba(255,106,43,.22), rgba(255,106,43,.04))', border: '1px solid rgba(255,106,43,.35)', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong>Attack Mode</strong><span className="small" style={{ lineHeight: 1.4 }}>Same money, smarter order, debt-free sooner.</span>
          <button type="button" className="btn primary small" onClick={() => go('plan')}>Open plan</button>
        </div>}
        <div style={{ marginTop: state.plan.active ? 'auto' : 0, display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px' }}><span className="avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38 }}>{initial}</span><div><div style={{ fontWeight: 600, fontSize: 14 }}>{state.settings.name || 'Me'}</div><div className="small">{STATUS_TEXT[sync.status]}</div></div></div>
      </aside>
      <header className="app-head">
        <div className="app-head-inner">
          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Logo size={30} /><span className="display" style={{ fontSize: 19, fontWeight: 700 }}>Hi{state.settings.name ? ' ' + state.settings.name : ''}</span></span>
          <span style={{ display: 'flex', gap: 8 }}><button type="button" className="theme-btn" aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} /></button>
          <button type="button" className="avatar" aria-label="Settings" onClick={() => { setEditing(null); setSettings(true); window.scrollTo(0, 0); }}>{initial}<span className="avatar-gear"><Icon name="settings" size={12} color="#0B1220" /></span></button></span>
        </div>
      </header>
      <main className={'app' + (tab !== 'home' && tab !== 'budget' || editing || settings || updating ? ' narrow' : '')}>{body}</main>
      <nav className="nav" aria-label="Main">
        <div className="nav-inner">
          {TABS.map(t => {
            const cur = tab === t.id && !editing && !settings && !updating;
            return (
              <button key={t.id} type="button" aria-current={cur ? 'page' : undefined} onClick={() => go(t.id)}>
                <span className="nav-ico"><Icon name={t.id === 'home' ? 'home' : t.id === 'budget' ? 'budget' : t.id} /></span>{t.label}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function Setup({ set }: { set: (fn: (s: State) => State) => void }) {
  const [name, setName] = useState('');
  const [cur, setCur] = useState('ZAR');
  const [cycle, setCycle] = useState<State['settings']['cycle']>('monthly');
  const start = () => {
    const c = CURRENCIES.find(x => x.code === cur)!;
    const e = emptyState();
    set(() => ({ ...e, settings: { ...e.settings, name, currency: c.code, locale: c.locale, cycle, setupDone: true } }));
  };
  return (
    <main className="app" style={{ paddingTop: 24 }}>
      <div className="row" style={{ justifyContent: 'flex-start', gap: 12 }}>
        <Logo size={52} />
        <div><div className="display" style={{ fontSize: 30, fontWeight: 700 }}>DebtStrike</div><div className="sub">Your budget, plus a plan to strike out debt.</div></div>
      </div>
      <div className="card dark col">
        <div className="mid">Strike your debt, one account at a time.</div>
        <div className="small">Add your debts and bills, see your debt-free date, then let Attack Mode plan the fastest way out. You stay in control.</div>
      </div>
      {HAS_TEST_DATA && <div className="card col">
        <div className="label">Test version</div>
        <div style={{ fontSize: 14 }}>Load Laurence's accounts and bills to test with real numbers.</div>
        <button type="button" className="btn primary" onClick={() => set(s => laurenceState({ ...s }))}>Load my test data</button>
      </div>}
      <div className="card col">
        <div className="label">{HAS_TEST_DATA ? 'Or start empty' : 'Get started'}</div>
        <label className="field">Your name<input value={name} onChange={e => setName(e.target.value)} autoComplete="given-name" /></label>
        <label className="field">Currency<select value={cur} onChange={e => setCur(e.target.value)}>{CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}</select></label>
        <div className="small">I get paid / budget per</div>
        <Seg value={cycle} onChange={setCycle} options={[{ v: 'weekly', label: 'Week' }, { v: 'fortnightly', label: '2 weeks' }, { v: 'monthly', label: 'Month' }]} />
        <button type="button" className="btn primary" onClick={start}>Start</button>
      </div>
      <div className="small">Saved to your account and synced to your phone and PC. DebtStrike suggests; you decide. Not financial advice.</div>
    </main>
  );
}
