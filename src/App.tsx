import { useEffect, useRef, useState } from 'react';
import { useStore, emptyState, IS_DEMO, endDemo, normalize } from './store';
import { laurenceState, HAS_TEST_DATA } from './seed';
import { demoState } from './demo';
import { CURRENCIES } from './money';
import type { State } from './types';
import { Icon, Seg, Sheet } from './ui';
import Home from './screens/Home';
import Budget from './screens/Budget';
import { AccountEdit, UpdateBalances } from './screens/Accounts';
import Progress from './screens/Progress';
import BillsDebts from './screens/BillsDebts';
import IncomePage from './screens/IncomePage';
import { PayDayPage } from './screens/PayDay';
import More from './screens/More';
import SpendPage, { QuickSpend } from './screens/Spend';
import Goals from './screens/Goals';
import CalendarPage from './screens/CalendarPage';
import Report from './screens/Report';
import History from './screens/History';
import MoreMenu from './screens/MoreMenu';
import { UpdateBanner } from './update';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supa';
import { useSync, signOutAndClear, type SyncStatus } from './sync';
import Auth from './screens/Auth';
import { LockScreen, setPin, useLock } from './lock';
import { planCompare } from './budget';
import { stepLabel } from './engine';

type PageId = 'home' | 'budget' | 'accounts' | 'goals' | 'income' | 'payday' | 'progress' | 'calendar' | 'history' | 'settings' | 'spend' | 'more' | 'report';
interface Route { p: PageId; edit?: string; upd?: boolean }
const TABS: { id: PageId; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' }, { id: 'budget', label: 'Budget', icon: 'budget' }, { id: 'payday', label: 'Pay day', icon: 'check' }, { id: 'progress', label: 'Progress', icon: 'plan' }, { id: 'more', label: 'More', icon: 'more' },
];
export const SIDE: { id: PageId; label: string; icon: string; text: string }[] = [
  { id: 'home', label: 'Dashboard', icon: 'home', text: 'Your money at a glance' },
  { id: 'budget', label: 'Budget', icon: 'budget', text: 'Income, bills, debts, savings' },
  { id: 'accounts', label: 'Bills & debts', icon: 'debts', text: 'Add and change bills and debts' },
  { id: 'goals', label: 'Goals, savings & insurance', icon: 'goal', text: 'Save for things, your cover' },
  { id: 'income', label: 'Income', icon: 'track', text: 'Your income, "Got paid"' },
  { id: 'payday', label: 'Pay day', icon: 'check', text: 'What to pay where on pay day' },
  { id: 'progress', label: 'Progress', icon: 'plan', text: 'When each debt is finished' },
  { id: 'calendar', label: 'Calendar', icon: 'cal', text: 'Due days and reminders' },
  { id: 'history', label: 'History', icon: 'report', text: 'Past months, download PDF' },
  { id: 'spend', label: 'Spending', icon: 'cart', text: 'Safe to spend, + Spent, bank import' },
  { id: 'settings', label: 'Settings', icon: 'settings', text: 'Account, pay day, look, PIN' },
];

const STATUS_TEXT: Record<SyncStatus, string> = { offline: 'Offline · saved on device', syncing: 'Syncing…', synced: 'Synced', error: 'Sync problem · tap Settings', 'signed-out': 'Signed out' };

export const Logo = ({ size = 32 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="11" fill="var(--orange)" /><path d="M12 15h20M12 22h20M12 29h20" stroke="#0B1220" strokeWidth="3" strokeLinecap="round" /><path d="M10 33L34 11" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" /></svg>
);

export default function App() {
  const [state, setState] = useStore();
  const set = (fn: (s: State) => State) => setState(fn);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(IS_DEMO);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    if (IS_DEMO) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { setSession(s); if (ev === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (IS_DEMO && !state.settings.setupDone) setState(demoState()); }, [state.settings.setupDone, setState]);
  const sync = useSync(IS_DEMO ? null : session, state, s => setState(s && s.settings ? normalize(s) : s));
  const lock = useLock();
  const [route, setRoute] = useState<Route>({ p: 'home' });
  useEffect(() => {
    history.replaceState({ r: { p: 'home' } }, '');
    const onPop = (e: PopStateEvent) => { setRoute((e.state && e.state.r) || { p: 'home' }); window.scrollTo(0, 0); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = (r: Route) => { setRoute(r); history.pushState({ r }, ''); window.scrollTo(0, 0); };
  const back = () => { if (history.state && history.state.r && history.length > 1) history.back(); else navigate({ p: 'home' }); };
  const page = route.p, editing = route.edit ?? null, updating = !!route.upd;
  const [spending, setSpending] = useState(false);
  const [party, setParty] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  useEffect(() => { let t = 0; const on = (e: Event) => { setToastMsg((e as CustomEvent).detail); clearTimeout(t); t = window.setTimeout(() => setToastMsg(''), 3200); }; window.addEventListener('ds-toast', on); return () => window.removeEventListener('ds-toast', on); }, []);
  const theme = state.settings.theme ?? 'dark';
  const accent = state.settings.accent ?? 'orange';
  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.dataset.accent = accent; document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#0B1220' : '#F4F6FA'); }, [theme, accent]);

  // paid-off celebration
  const paidOff = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) <= 0.005 && a.history.length > 0).map(a => a.id).join(',');
  const prevPaid = useRef<string | null>(null);
  useEffect(() => {
    if (prevPaid.current !== null && sync.ready) {
      const before = new Set(prevPaid.current.split(',').filter(Boolean));
      const fresh = paidOff.split(',').filter(id => id && !before.has(id));
      if (fresh.length) setParty(fresh[0]);
    }
    if (sync.ready || IS_DEMO) prevPaid.current = paidOff;
  }, [paidOff, sync.ready]);

  const toggleTheme = () => set(s => ({ ...s, settings: { ...s.settings, theme: theme === 'dark' ? 'light' : 'dark' } }));
  const ALIAS: Record<string, PageId> = { plan: 'payday', track: 'spend', debts: 'accounts' };
  const go = (t: string) => navigate({ p: (ALIAS[t] ?? t) as PageId });
  const open = (id: string) => navigate({ p: page, edit: id });
  const update = () => navigate({ p: page, upd: true });
  const goPage = (p: string) => go(p);

  if (!authReady) return <main className="app narrow"><div className="card" style={{ marginTop: 40 }}>Loading…</div></main>;
  if (!IS_DEMO && recovery && session) return <Auth recovery onDone={() => setRecovery(false)} />;
  if (!IS_DEMO && !session) return <Auth />;
  if (!IS_DEMO && lock.locked) return <LockScreen onUnlock={lock.unlock} onForgot={async () => { if (confirm('Sign out to reset your PIN? Your data stays safe in your account.')) { await setPin(null); await signOutAndClear(true, s => setState(s)); location.reload(); } }} />;
  if (!IS_DEMO && !sync.ready) return <main className="app narrow"><div className="card col" style={{ marginTop: 40 }}><strong>Getting your data…</strong><span className="small">Syncing with your account.</span></div></main>;
  if (!state.settings.setupDone) return IS_DEMO ? <main className="app narrow"><div className="card" style={{ marginTop: 40 }}>Loading the demo…</div></main> : <Setup set={set} />;

  let body;
  const closePage = back;
  if (updating) body = <UpdateBalances state={state} set={set} close={back} />;
  else if (editing) body = <AccountEdit state={state} set={set} id={editing} close={back} />;
  else if (page === 'settings') body = IS_DEMO ? <DemoSettings /> : <More state={state} set={set} close={closePage} email={session?.user.email ?? ''} sync={sync} replace={s => setState(s)} />;
  else if (page === 'accounts') body = <BillsDebts state={state} set={set} open={open} update={update} />;
  else if (page === 'goals') body = <Goals state={state} set={set} open={open} />;
  else if (page === 'income') body = <IncomePage state={state} set={set} />;
  else if (page === 'payday') body = <PayDayPage state={state} set={set} open={open} />;
  else if (page === 'progress') body = <Progress state={state} set={set} open={open} />;
  else if (page === 'calendar') body = <CalendarPage state={state} set={set} open={open} />;
  else if (page === 'history') body = <History state={state} set={set} open={open} />;
  else if (page === 'report') body = <Report state={state} set={set} close={closePage} />;
  else if (page === 'spend') body = <SpendPage state={state} set={set} />;
  else if (page === 'budget') body = <Budget state={state} set={set} open={open} update={update} />;
  else if (page === 'more') body = <MoreMenu go={goPage} />;
  else body = <Home state={state} set={set} go={go} open={open} update={update} spend={() => setSpending(true)} />;

  const wide = ['home', 'budget', 'accounts', 'progress', 'history', 'goals', 'income'].includes(page) && !editing && !updating;
  const initial = (state.settings.name || 'Me').trim().charAt(0).toUpperCase();
  const curSide = editing || updating ? null : page;
  const partyAcc = party ? state.accounts.find(a => a.id === party) : null;
  const pc = partyAcc ? planCompare(state) : null;
  return (
    <>
      <UpdateBanner />
      {IS_DEMO && <div className="demo-bar" role="status"><span><strong>Demo</strong> · sample household, nothing is saved</span><button type="button" onClick={endDemo}>Create my account</button></div>}
      <aside className="sidebar" aria-label="Main menu">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px' }}><Logo size={34} /><span className="display" style={{ fontSize: 21, fontWeight: 700 }}>Debt<span style={{ color: 'var(--orange)' }}>Strike</span></span></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {SIDE.map(t => <button key={t.id} type="button" className="side-link" aria-current={curSide === t.id ? 'page' : undefined} onClick={() => go(t.id)}><Icon name={t.icon} />{t.label}</button>)}
        </div>
        <button type="button" className="btn primary" style={{ marginTop: 'auto' }} onClick={() => setSpending(true)}>+ I spent</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px' }}><span className="avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38 }}>{initial}</span><div><div style={{ fontWeight: 600, fontSize: 14 }}>{state.settings.name || 'Me'}</div><div className="small">{IS_DEMO ? 'Demo' : STATUS_TEXT[sync.status]}</div></div></div>
      </aside>
      <header className="app-head">
        <div className="app-head-inner">
          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Logo size={30} /><span className="display" style={{ fontSize: 19, fontWeight: 700 }}>Hi{state.settings.name ? ' ' + state.settings.name : ''}</span></span>
          <span style={{ display: 'flex', gap: 8 }}><button type="button" className="theme-btn" aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} /></button>
          <button type="button" className="avatar" aria-label="Settings" onClick={() => goPage('settings')}>{initial}<span className="avatar-gear"><Icon name="settings" size={12} color="#0B1220" /></span></button></span>
        </div>
      </header>
      <main className={'app' + (wide ? '' : ' narrow')}>{body}</main>
      {!editing && !updating && page !== 'settings' && <button type="button" className="fab" onClick={() => setSpending(true)} aria-label="I spent money"><Icon name="plus" size={22} />Spent</button>}
      <nav className="nav" aria-label="Main">
        <div className="nav-inner">
          {TABS.map(t => {
            const cur = page === t.id && !editing && !updating;
            return <button key={t.id} type="button" aria-current={cur ? 'page' : undefined} onClick={() => go(t.id)}><span className="nav-ico"><Icon name={t.icon} /></span>{t.label}</button>;
          })}
        </div>
      </nav>
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      {spending && <Sheet label="I spent" onClose={() => setSpending(false)}><div className="display" style={{ fontSize: 22, fontWeight: 700 }}>I spent…</div><QuickSpend state={state} set={set} done={() => setSpending(false)} /></Sheet>}
      {partyAcc && pc && (
        <Sheet label="Paid off" onClose={() => setParty(null)}>
          <div className="party" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ left: (i * 37) % 100 + '%', animationDelay: (i % 7) * 0.12 + 's', background: ['#FF6A2B', '#34D399', '#FBBF24', '#38BDF8', '#A78BFA'][i % 5] }} />)}</div>
          <div style={{ fontSize: 44, textAlign: 'center' }}>🎉</div>
          <div className="display" style={{ fontSize: 26, fontWeight: 700, textAlign: 'center' }}>{partyAcc.name} is paid off!</div>
          <div style={{ textAlign: 'center', fontSize: 15, lineHeight: 1.5 }}>One less account. {state.plan.active ? <>Its payment now rolls to the next debt.</> : null} {pc.c[state.plan.active ? 'attack' : 'normal'].finished ? <>Debt-free date: <strong>{stepLabel(pc.c[state.plan.active ? 'attack' : 'normal'].steps, state.settings.cycle)}</strong>.</> : null}</div>
          <a className="btn soft full" href={'https://wa.me/?text=' + encodeURIComponent(`🎉 I just paid off ${partyAcc.name}! One less debt, struck with DebtStrike.`)} target="_blank" rel="noopener">Share on WhatsApp</a>
          <button type="button" className="btn primary full" onClick={() => setParty(null)}>Keep striking</button>
        </Sheet>
      )}
    </>
  );
}

function DemoSettings() {
  return (
    <div className="card col" style={{ gap: 10, marginTop: 10 }}>
      <strong>Settings are off in the demo</strong>
      <span className="small" style={{ lineHeight: 1.5 }}>Create a free account to save your own budget, sync your phone and PC, set a PIN and choose your colours.</span>
      <button type="button" className="btn primary" onClick={endDemo}>Create my account</button>
    </div>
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
