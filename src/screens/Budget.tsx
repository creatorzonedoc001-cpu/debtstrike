import { useState, type ReactNode } from 'react';
import type { Account, Cycle, State } from '../types';
import { countsInBudget, paidIn, planCompare, receivedIn, viewWindow, type Window } from '../budget';
import { linesFrom, minFor } from '../engine';
import { CYCLE_LABEL, convert } from '../money';
import { Seg, type Setter, useMoney } from '../ui';
import { Donut } from '../charts';
import { newAccount } from './Accounts';
import IncomeCard from './Income';
import { tipsFor } from '../tips';

type Status = 'paid' | 'over' | 'part' | 'due' | 'todo' | 'got' | 'short' | 'varies' | 'nc' | 'paused' | 'set';
interface Row { id: string; name: string; sub?: string; planned: number; actual: number | null; status: Status; tip?: string; accId?: string }
interface Section { num: string; key: string; title: string; rows: Row[]; income?: boolean; star?: boolean; empty?: ReactNode }
const STATUS: Record<Status, [string, string]> = {
  paid: ['Paid', 'var(--green)'], over: ['Over', 'var(--neg)'], part: ['Part paid', 'var(--amber)'], due: ['Due', 'var(--amber)'], todo: ['To pay', 'var(--mu)'],
  got: ['Received', 'var(--green)'], short: ['Still to come', 'var(--amber)'], varies: ['Varies', 'var(--amber)'], nc: ['Not counted', 'var(--mu)'], paused: ['Paused', 'var(--mu)'], set: ['Set aside', 'var(--mu)'],
};
type Tab = 'overview' | 'income' | 'bills' | 'spending' | 'debts';

export default function Budget({ state, set, open, update }: { state: State; set: Setter; open: (id: string) => void; update: () => void }) {
  const [view, setView] = useState<Cycle>(state.settings.cycle);
  const [tab, setTab] = useState<Tab>('overview');
  const m = useMoney(state);
  const per = CYCLE_LABEL[view];
  const w = viewWindow(state, view);
  const secs = build(state, view, w);
  const tot = (k: string) => secs.find(s => s.key === k)!.rows.reduce((t, r) => t + r.planned, 0);
  const income = tot('income');
  const outKeys = ['bills', 'spending', 'savings', 'debts', 'extra', 'me'];
  const out = outKeys.reduce((t, k) => t + tot(k), 0);
  const left = income - out;
  const debtPay = tot('debts') + tot('extra');
  const dti = income > 0 ? debtPay / income : 0;
  const wide = typeof window !== 'undefined' && window.innerWidth >= 1024;
  const add = (kind: 'bill' | 'nice') => { const a = newAccount(kind); set(st => ({ ...st, accounts: [...st.accounts, a] })); open(a.id); };
  const flow = [
    { label: 'Fixed bills', value: tot('bills'), color: '#38BDF8' },
    { label: 'Debt payments', value: debtPay, color: '#FF6A2B' },
    { label: 'Everyday & nice', value: tot('spending'), color: '#A78BFA' },
    { label: 'Me money', value: tot('me'), color: '#34D399' },
    { label: 'Savings', value: tot('savings'), color: '#2DD4BF' },
    { label: left < 0 ? 'Short' : 'Left over', value: Math.max(0, left), color: '#64748B' },
  ].filter(p => p.value > 0.5);
  const shown = tab === 'overview' ? secs : secs.filter(s => tab === 'income' ? s.key === 'income' : tab === 'bills' ? s.key === 'bills' : tab === 'spending' ? (s.key === 'spending' || s.key === 'savings' || s.key === 'me') : (s.key === 'debts' || s.key === 'extra'));
  const range = view === 'monthly' ? w.start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : `${w.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${new Date(w.end.getTime() - 86400000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;

  const glance = (
    <div className="card col" style={{ gap: 6 }}>
      <div className="label">Your {per} at a glance</div>
      {[['Total income', income, 'var(--tx)'], ['Fixed bills', tot('bills')], ['Everyday & nice-to-have', tot('spending')], ['Savings', tot('savings')], ['Debt payments', tot('debts')], ['★ Extra toward debt', tot('extra'), 'var(--accent-text)'], ['Me money', tot('me'), 'var(--green)']].map(([n, v, col]) => (
        <div key={n as string} className="row" style={{ fontSize: 14, borderBottom: '1px solid var(--line)', padding: '5px 0' }}><span style={{ color: (col as string) ?? 'var(--mu)' }}>{n}</span><strong style={{ color: col as string | undefined }}>{m(v as number)}</strong></div>
      ))}
      <div style={{ marginTop: 6, padding: 14, borderRadius: 14, background: left < -0.5 ? 'var(--neg-bg)' : 'rgba(52,211,153,.12)' }}>
        <div className="label" style={{ color: left < -0.5 ? 'var(--neg)' : 'var(--green)' }}>{left < -0.5 ? 'Short' : 'Left over'}</div>
        <div className="display" style={{ fontSize: 32, fontWeight: 700, color: left < -0.5 ? 'var(--neg)' : 'var(--green)' }}>{m(left)}</div>
        <div className="small">{left < -0.5 ? 'More goes out than comes in. Look at Everyday spending and nice-to-haves first.' : 'Not given a job yet. Keep it as a buffer, or put it on debt in the Plan tab.'}</div>
      </div>
    </div>
  );
  const dtiCard = (
    <div className="card col" style={{ gap: 8 }}>
      <div className="row" style={{ alignItems: 'baseline' }}><span className="label">Debt-to-income</span><span className="display" style={{ fontSize: 24, fontWeight: 700, color: dti < .36 ? 'var(--green)' : dti < .43 ? 'var(--amber)' : 'var(--neg)' }}>{Math.round(dti * 100)}%</span></div>
      <div className="dti" aria-label={`Debt payments are ${Math.round(dti * 100)}% of income`}><span style={{ left: `calc(${Math.min(100, dti * 100)}% - 2px)` }} /></div>
      <div className="row small"><span>Healthy &lt;36%</span><span>36–43%</span><span>Too high &gt;43%</span></div>
      <div className="small">Debt payments take {Math.round(dti * 100)}% of your income{dti < .36 ? '. Healthy.' : dti < .43 ? '. Getting tight.' : '. Too high: Attack Mode helps bring it down.'}</div>
    </div>
  );
  const donut = (
    <div className="card col">
      <div className="label">Where your income goes</div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <Donut size={124} stroke={20} parts={flow} center={m(income)} centerSub={`per ${per}`} />
        <div className="col" style={{ gap: 6, flex: 1 }}>{flow.map(p => <div key={p.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: p.color, flex: 'none' }} /><span className="small" style={{ flex: 1 }}>{p.label}</span><strong>{income ? Math.round(p.value / income * 100) : 0}%</strong></div>)}</div>
      </div>
    </div>
  );

  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div><h1>Budget</h1><div className="sub">{range} · plan it, then tick it off as money moves</div></div>
        <button type="button" className="btn dark small" onClick={update}>Update balances</button>
      </div>
      <Seg value={view} onChange={setView} options={[{ v: 'weekly', label: 'Week' }, { v: 'fortnightly', label: '2 weeks' }, { v: 'monthly', label: 'Month' }]} />
      <div className="tabbar" role="group" aria-label="Budget sections">
        {([['overview', 'Overview'], ['income', 'Income'], ['bills', 'Bills'], ['spending', 'Spending'], ['debts', 'Debts']] as [Tab, string][]).map(([v, l]) => <button key={v} type="button" aria-pressed={tab === v} onClick={() => setTab(v)}>{l}</button>)}
      </div>
      {state.plan.active && <div className="small" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>Attack Mode is on: debt amounts are the Attack amounts.</div>}

      <div className="bp-grid">
        <div className="col" style={{ gap: 14, minWidth: 0 }}>
          {!wide && tab === 'overview' && glance}
          <div className="card" style={{ padding: '8px 10px' }}>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', padding: '4px 2px 6px' }}>
              {[['Planned (you type)', 'planned'], ['Paid / received', ''], ['On track', 'g'], ['Needs attention', 'r']].map(([t, k]) => <span key={t} className="small" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span style={{ width: 10, height: 10, borderRadius: 3, background: k === 'planned' ? '#8FB8FF' : k === 'g' ? 'var(--green)' : k === 'r' ? 'var(--neg)' : 'var(--mu)' }} />{t}</span>)}
            </div>
            <div className="bp-row bp-head"><span>Category</span><span className="r">Planned</span><span className="r hide-sm">Paid</span><span className="r hide-sm">Left</span><span className="hide-sm" style={{ textAlign: 'right' }}>Status &amp; tip</span></div>
            {shown.map(s => {
              const p = s.rows.reduce((t, r) => t + r.planned, 0), a = s.rows.reduce((t, r) => t + (r.actual ?? 0), 0);
              return (
                <details key={s.key} className={'bp-sec' + (s.star ? ' star' : '')} open={wide || tab !== 'overview'}>
                  <summary><span className="bp-name"><span className="bp-num">{s.num}</span><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</span></span><span className="r">{m(p)}</span><span className="r hide-sm">{m(a)}</span><span className="r hide-sm" style={{ color: 'var(--mu)' }}>{m(p - a)}</span><span className="hide-sm small" style={{ textAlign: 'right' }}>{s.rows.length} item{s.rows.length === 1 ? '' : 's'} ▾</span></summary>
                  {s.rows.map(r => <BudgetRow key={r.id} r={r} m={m} income={s.income} onOpen={r.accId ? () => open(r.accId!) : undefined} />)}
                  {!s.rows.length && <div className="small" style={{ padding: '8px 12px' }}>{s.empty}</div>}
                  {s.key === 'bills' && <div style={{ padding: '6px 10px' }}><button type="button" className="link" onClick={() => add('bill')}>+ Add bill</button></div>}
                  {s.key === 'spending' && <div style={{ padding: '6px 10px' }}><button type="button" className="link" onClick={() => add('nice')}>+ Add groceries, data, a treat…</button></div>}
                </details>
              );
            })}
            {tab === 'overview' && <div className="bp-row" style={{ borderBottom: 0, fontWeight: 700, fontSize: 15 }}><span>{left < -0.5 ? 'Short' : 'Left over'}</span><span className="r" style={{ color: left < -0.5 ? 'var(--neg)' : 'var(--green)' }}>{m(left)}</span><span className="hide-sm" /><span className="hide-sm" /><span className="hide-sm" /></div>}
          </div>
          {tab === 'income' && <IncomeCard state={state} set={set} view={view} />}
          {tab === 'debts' && <DebtSchedule state={state} />}
        </div>
        <div className="col" style={{ gap: 14 }}>
          {wide && glance}
          {dtiCard}
          {donut}
        </div>
      </div>
    </>
  );
}

function BudgetRow({ r, m, income, onOpen }: { r: Row; m: (n: number, c?: boolean) => string; income?: boolean; onOpen?: () => void }) {
  const [label, color] = STATUS[r.status];
  const leftV = r.actual === null ? null : r.planned - r.actual;
  return (
    <div className="bp-row">
      <span className="bp-item" style={{ minWidth: 0 }}>
        {onOpen ? <button type="button" onClick={onOpen} style={{ background: 'none', border: 0, color: 'var(--tx)', padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>{r.name}</button> : r.name}
        {r.sub && <div className="small">{r.sub}</div>}
      </span>
      <span className="r planned">{r.planned ? m(r.planned) : '—'}</span>
      <span className="r hide-sm">{r.actual === null ? <span className="small">—</span> : m(r.actual)}</span>
      <span className="r hide-sm" style={{ color: leftV === null ? 'var(--mu)' : leftV < -0.5 ? (income ? 'var(--green)' : 'var(--neg)') : 'var(--mu)' }}>{leftV === null ? '—' : m(leftV)}</span>
      <span style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0, justifyContent: 'flex-end' }}>
        <span className="pill" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color, flex: 'none' }}>{label}</span>
        {r.tip && <span className="small hide-sm" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }} title={r.tip}>{r.tip}</span>}
      </span>
    </div>
  );
}

function status(planned: number, actual: number, a?: Account, w?: Window): Status {
  if (planned <= 0.005 && actual <= 0.005) return 'todo';
  if (actual > planned + 0.5) return 'over';
  if (actual >= planned - 0.5) return 'paid';
  if (actual > 0.005) return 'part';
  if (a?.dueDay && w) { const d = new Date(w.start.getFullYear(), w.start.getMonth(), a.dueDay); if (d >= w.start && d < w.end) return 'due'; }
  return 'todo';
}

function build(state: State, view: Cycle, w: Window): Section[] {
  const cycle = state.settings.cycle;
  const active = state.plan.active;
  const lines = linesFrom(state.accounts, cycle);
  const { c } = planCompare(state);
  const pays = c.attack.schedule[0]?.pays ?? {};
  const paused = active && state.plan.level === 'extreme' ? state.plan.cutNice : [];
  const due = (a: Account) => a.dueDay ? `due on the ${a.dueDay}` : undefined;

  const income: Row[] = state.incomes.map(i => {
    const planned = countsInBudget(i) ? convert(i.amount, i.freq, view) : 0;
    const got = receivedIn(i, w);
    const st: Status = !countsInBudget(i) ? 'nc' : got >= planned - 0.5 && got > 0 ? 'got' : (i.kind ?? 'fixed') === 'varies' ? 'varies' : 'short';
    return { id: i.id, name: i.name || 'Income', sub: !countsInBudget(i) ? `about ${convert(i.amount, i.freq, view).toFixed(0)} when it comes` : undefined, planned, actual: got, status: st };
  });
  const acc = (a: Account, kind: 'bill' | 'nice'): Row => {
    const isP = kind === 'nice' && paused.includes(a.id);
    const planned = isP ? 0 : convert(a.payment, a.paymentFreq, view);
    const actual = paidIn(state, a.id, w);
    return { id: a.id, accId: a.id, name: a.name || 'Item', sub: due(a), planned, actual, status: isP ? 'paused' : status(planned, actual, a, w), tip: kind === 'bill' ? tipsFor(a.name, a.category)?.tips[0] : undefined };
  };
  const debtRows: Row[] = []; const extraRows: Row[] = [];
  const addDebt = (a: Account, id: string, name: string, payment: number) => {
    const line = lines.find(l => l.id === id);
    const regular = active && line ? convert(minFor(line, state.plan.level, 1), cycle, view) : convert(payment, a.paymentFreq, view);
    const strike = active && line ? convert(Math.max(0, (pays[id] ?? 0) - minFor(line, state.plan.level, 1)), cycle, view) : 0;
    const paid = paidIn(state, id, w);
    const regPaid = Math.min(paid, regular);
    debtRows.push({ id, accId: a.id, name, sub: line ? undefined : 'keep normal', planned: regular, actual: regPaid, status: status(regular, regPaid, a, w), tip: active && line && regular < convert(payment, a.paymentFreq, view) - 0.5 ? 'Lowered by Attack Mode' : undefined });
    if (strike > 0.5) extraRows.push({ id: id + ':x', accId: a.id, name, planned: strike, actual: Math.max(0, paid - regular), status: status(strike, Math.max(0, paid - regular)), tip: 'Strike money: the target debt' });
  };
  for (const a of state.accounts) {
    if (a.kind === 'debt' && Math.abs(a.balance) > 0.005) addDebt(a, a.id, a.name, a.payment);
    if (a.arrears && Math.abs(a.arrears.amount) > 0.005) addDebt(a, a.id + ':arrears', a.name + ' arrears', a.arrears.payment);
  }
  const keep = active ? convert(c.keep, cycle, view) : 0;
  const me: Row[] = [];
  if (state.settings.meMoney) me.push({ id: 'me', name: 'Yours to enjoy', planned: convert(state.settings.meMoney, cycle, view), actual: null, status: 'set' });
  if (keep > 0.5) me.push({ id: 'keep', name: 'Kept from Attack Mode', planned: keep, actual: null, status: 'set', tip: 'Your keep-for-me choice' });
  const sav: Row[] = state.settings.sinking ? [{ id: 'sink', name: 'Sinking funds', sub: 'school, car service, Christmas…', planned: convert(state.settings.sinking, cycle, view), actual: null, status: 'set' }] : [];

  return [
    { num: '1', key: 'income', title: 'Income', rows: income, income: true, empty: 'Add your salary and other income on the Income tab.' },
    { num: '2', key: 'bills', title: 'Fixed bills', rows: state.accounts.filter(a => a.kind === 'bill').map(a => acc(a, 'bill')), empty: 'No fixed bills yet.' },
    { num: '3', key: 'spending', title: 'Everyday & nice-to-have', rows: state.accounts.filter(a => a.kind === 'nice').map(a => acc(a, 'nice')), empty: 'Groceries are missing? Add them so the left over is real.' },
    { num: '4', key: 'savings', title: 'Savings', rows: sav, empty: 'Set sinking funds in Settings: money put away for school fees, car service, Christmas.' },
    { num: '5', key: 'debts', title: 'Debt payments', rows: debtRows, empty: 'No debts. 🎉' },
    { num: '★', key: 'extra', title: 'Extra toward debt', rows: extraRows, star: true, empty: active ? 'No strike money this period.' : 'Switch on Attack Mode (Plan tab) to send extra to one debt at a time.' },
    { num: '6', key: 'me', title: 'Me money', rows: me, empty: 'Set your me money in Settings. It is protected in every plan.' },
  ];
}

/** Per-debt schedule: the next pay days in this plan. */
function DebtSchedule({ state }: { state: State }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle;
  const { lines, c } = planCompare(state);
  const sched = state.plan.active ? c.attack.schedule.slice(0, 6) : [];
  if (!lines.length) return null;
  const date = (k: number) => { const d = new Date(); d.setDate(d.getDate() + (k - 1) * (cycle === 'weekly' ? 7 : cycle === 'fortnightly' ? 14 : 30)); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
  return (
    <div className="card col" style={{ gap: 6, overflowX: 'auto' }}>
      <div className="label">{state.plan.active ? 'Your next pay days (Attack plan)' : 'Payment schedule'}</div>
      {!state.plan.active && <div className="small">Switch on Attack Mode to see how the strike money moves from debt to debt.</div>}
      {sched.length > 0 && (
        <table className="dtable" style={{ minWidth: 420 }}>
          <thead><tr><th>Debt</th>{sched.map(s => <th key={s.step} className="r">{date(s.step)}</th>)}</tr></thead>
          <tbody>{lines.map(l => <tr key={l.id}><td>{l.name}</td>{sched.map(s => <td key={s.step} className="r" style={{ color: s.target === l.name ? 'var(--accent-text)' : undefined, fontWeight: s.target === l.name ? 700 : 400 }}>{s.pays[l.id] ? m(s.pays[l.id]) : '—'}</td>)}</tr>)}</tbody>
        </table>
      )}
    </div>
  );
}
