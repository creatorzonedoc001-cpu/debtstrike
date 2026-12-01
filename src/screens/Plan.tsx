import { useState } from 'react';
import type { Level, Priority, State } from '../types';
import { durationLabel, minFor, stepLabel, type Compare } from '../engine';
import { CYCLE_LABEL, uid } from '../money';
import { planCompare, planExtra, summary } from '../budget';
import { Icon, NumField, Seg, type Setter, Switch, TopBar, useMoney } from '../ui';
import { PayoffChart } from '../charts';
import { PayList, SuggestionList, suggestions } from '../parts';

const LEVEL_TEXT: Record<Level, string> = {
  help: 'Keeps your normal payments. Extra money you choose goes to the first debt in your order, and finished payments roll on.',
  attack: 'Lowers payments to the minimum allowed (only where it is safe) and puts everything else on the first debt in your order.',
  extreme: 'Attack, plus pause nice-to-haves you pick and send that money to the strike too.',
};
const PRIORITY_TEXT: Record<Priority, string> = {
  snowball: 'Smallest balance first: quick wins that keep you going.',
  avalanche: 'Highest interest rate first: the least interest paid overall.',
  custom: 'Your own order: use the arrows to choose what goes first.',
};

export default function Plan({ state, set }: { state: State; set: Setter }) {
  const m = useMoney(state);
  const [view, setView] = useState<'setup' | 'timeline'>('setup');
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const plan = state.plan;
  const priority = plan.priority ?? 'snowball';
  const { lines, c } = planCompare(state);
  const nice = state.accounts.filter(a => a.kind === 'nice');
  const when = (k: number) => stepLabel(k, cycle);
  const setPlan = (p: Partial<State['plan']>) => set(s => ({ ...s, plan: { ...s.plan, ...p } }));
  const s = summary(state);
  const tips = suggestions(state, lines, c, set, n => m(n));
  const minTotal = lines.reduce((t, l) => t + minFor(l, plan.level), 0);
  const normalTotal = lines.reduce((t, l) => t + l.normal, 0);
  const extraAll = planExtra(state);
  const onceOffs = plan.onceOffs ?? [];

  if (!lines.length) return (<><h1>Plan</h1><div className="card">Add a debt with a balance on the Debts tab, then come back here.</div></>);
  if (view === 'timeline') return <Timeline state={state} c={c} when={when} close={() => setView('setup')} />;

  const activate = () => {
    if (!confirm('Activate this plan? Your payments change to the plan. You can go back to Normal at any time.')) return;
    set(st => ({ ...st, plan: { ...st.plan, active: true, startedAt: new Date().toISOString(), startTotal: lines.reduce((t, l) => t + l.balance, 0), startBalances: Object.fromEntries(lines.map(l => [l.id, l.balance])) } }));
  };
  const backToNormal = () => { if (confirm('Go back to Normal mode? Normal payments come back. Paid-off debts stay paid off.')) setPlan({ active: false }); };
  const order = plan.customOrder?.length ? [...lines].sort((a, b) => { const ia = plan.customOrder!.indexOf(a.id), ib = plan.customOrder!.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); }) : [...lines].sort((a, b) => a.balance - b.balance);
  const move = (i: number, d: number) => { const ids = order.map(l => l.id); const j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; setPlan({ customOrder: ids, priority: 'custom' }); };
  const payOrder = [...lines].sort((a, b) => (c.attack.clear[a.id] ?? 1e9) - (c.attack.clear[b.id] ?? 1e9));

  return (
    <>
      <TopBar title={plan.active ? 'Strike plan' : 'Attack Mode'} right={plan.active ? <span className="pill" style={{ background: 'var(--orange)' }}>Active</span> : <span className="pill p-fixed">Suggestion only</span>} />

      <div className="grid2">
        <div className="card col" style={{ gap: 3 }}>
          <div className="label">Normal</div>
          <div className="mid">{c.normal.finished ? stepLabel(c.normal.steps, cycle) : 'Never'}</div>
          <div className="small">Gone in 4 months: <strong>{c.goneEarlyNormal}</strong></div>
          <div className="small">Interest: <strong>{m(c.normal.interest)}</strong></div>
        </div>
        <div className="card dark col" style={{ gap: 3 }}>
          <div className="label" style={{ color: '#FF8A5B' }}>{plan.level} · {priority === 'custom' ? 'my order' : priority}</div>
          <div className="mid">{c.attack.finished ? stepLabel(c.attack.steps, cycle) : 'Never'}</div>
          <div className="small">Gone in 4 months: <strong style={{ color: 'var(--tx)' }}>{c.goneEarlyAttack}</strong></div>
          <div className="small">Interest: <strong style={{ color: 'var(--tx)' }}>{m(c.attack.interest)}</strong></div>
        </div>
      </div>
      <div className="card col" style={{ gap: 6 }}>
        <div className="row"><div className="label">Debt left over time</div><span className="small"><span style={{ color: 'var(--accent-text)', fontWeight: 700 }}>━ Plan</span> · <span style={{ color: '#64748B' }}>┅ Normal</span></span></div>
        <PayoffChart startTotal={lines.reduce((t, l) => t + l.balance, 0)} normal={c.normal.totals} attack={c.attack.totals} labelAt={k => stepLabel(k, cycle)} fmt={n => m(n)} />
        <div className="note-line" style={{ fontSize: 14, textAlign: 'center' }}>
          {c.normal.finished && c.attack.finished
            ? <><strong>{c.stepsSooner > 0 ? `${durationLabel(c.stepsSooner, cycle)} sooner` : 'Same finish date'}</strong>{c.interestSaved > 1 ? <>, <strong>{m(c.interestSaved)} less interest</strong></> : null}. Then {m(c.attack.budget)} a {per} is yours again.</>
            : c.attack.finished ? <><strong>Debt-free {stepLabel(c.attack.steps, cycle)}</strong>. Normal payments never finish some debts.</> : <>Add payments so the plan can finish.</>}
        </div>
      </div>

      <div className="card col">
        <div className="label">1 · Funding every {per}</div>
        <div className="row" style={{ fontSize: 14 }}><span>{plan.level === 'help' ? 'Normal payments' : 'Minimum payments'}</span><strong>{m(minTotal)}</strong></div>
        {plan.level !== 'help' && normalTotal - minTotal > 0.5 && <div className="row small"><span>Freed by lowering to minimums</span><span>+{m(normalTotal - minTotal)}</span></div>}
        <NumField label={`Extra from your surplus (surplus now ${m(s.left)})`} value={plan.extra} onChange={n => setPlan({ extra: Math.max(0, n) })} step="50" />
        {extraAll - (plan.extra || 0) > 0.5 && <div className="row small"><span>Paused nice-to-haves</span><span>+{m(extraAll - (plan.extra || 0))}</span></div>}
        <div className="row" style={{ borderTop: '2px solid var(--line-strong)', paddingTop: 8 }}><strong>Total to debt per {per}</strong><strong style={{ color: 'var(--accent-text)' }}>{m(c.attack.budget)}</strong></div>
      </div>

      <div className="card col">
        <div className="row"><div className="label">2 · Once-off payments</div><button type="button" className="link" onClick={() => setPlan({ onceOffs: [...onceOffs, { id: uid(), label: 'Bonus', amount: 0, date: new Date().toISOString().slice(0, 10) }] })}>+ Add</button></div>
        {!onceOffs.length && <div className="small">A bonus, 13th cheque, tax refund or side-business profit? Add it with its date and it goes on the first debt in your order.</div>}
        {onceOffs.map(o => (
          <div key={o.id} className="col" style={{ gap: 6, borderTop: '1px solid var(--line)', paddingTop: 8 }}>
            <div className="grid2">
              <label className="field">What<input value={o.label} onChange={e => setPlan({ onceOffs: onceOffs.map(x => x.id === o.id ? { ...x, label: e.target.value } : x) })} /></label>
              <label className="field">Date<input type="date" value={o.date} onChange={e => setPlan({ onceOffs: onceOffs.map(x => x.id === o.id ? { ...x, date: e.target.value } : x) })} /></label>
            </div>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}><NumField label="Amount" value={o.amount} onChange={n => setPlan({ onceOffs: onceOffs.map(x => x.id === o.id ? { ...x, amount: Math.max(0, n) } : x) })} step="50" /></div>
              <button type="button" className="btn soft small" onClick={() => setPlan({ onceOffs: onceOffs.filter(x => x.id !== o.id) })}>Remove</button>
            </div>
          </div>
        ))}
      </div>

      <div className="card col">
        <div className="label">3 · Which debt first?</div>
        <Seg orange value={priority} onChange={v => setPlan({ priority: v, customOrder: v === 'custom' && !plan.customOrder?.length ? order.map(l => l.id) : plan.customOrder })} options={[{ v: 'snowball', label: 'Snowball' }, { v: 'avalanche', label: 'Avalanche' }, { v: 'custom', label: 'My order' }]} />
        <div className="small">{PRIORITY_TEXT[priority]}</div>
        {priority === 'custom' && order.map((l, i) => (
          <div key={l.id} className="row" style={{ fontSize: 14 }}>
            <span><strong>{i + 1}.</strong> {l.name} <span className="small">· {m(l.balance)}</span></span>
            <span style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="icon-btn" style={{ background: 'var(--s2)', width: 40, height: 40 }} aria-label={`Move ${l.name} up`} onClick={() => move(i, -1)} disabled={i === 0}>▲</button>
              <button type="button" className="icon-btn" style={{ background: 'var(--s2)', width: 40, height: 40 }} aria-label={`Move ${l.name} down`} onClick={() => move(i, 1)} disabled={i === order.length - 1}>▼</button>
            </span>
          </div>
        ))}
      </div>

      <div className="card col">
        <div className="label">4 · How hard?</div>
        <Seg orange value={plan.level} onChange={v => setPlan({ level: v })} options={[{ v: 'help', label: 'Help' }, { v: 'attack', label: 'Attack' }, { v: 'extreme', label: 'Extreme' }]} />
        <div className="small">{LEVEL_TEXT[plan.level]}</div>
        {plan.level === 'extreme' && nice.map(a => <Switch key={a.id} on={plan.cutNice.includes(a.id)} onChange={v => setPlan({ cutNice: v ? [...plan.cutNice, a.id] : plan.cutNice.filter(x => x !== a.id) })}>Pause {a.name} · {m(a.payment)}/{CYCLE_LABEL[a.paymentFreq]}</Switch>)}
        {c.lowered.length > 0 && <div className="col" style={{ gap: 4, borderTop: '1px solid var(--line)', paddingTop: 8 }}>
          {c.lowered.map(l => <div key={l.name} className="row" style={{ fontSize: 14 }}><span>{l.name}</span><span><span className="struck">{m(l.from)}</span> → <strong>{m(l.to)}</strong></span></div>)}
          <div className="small">Check each company's minimum before you lower a payment.</div>
        </div>}
      </div>

      <SuggestionList items={tips} />
      <PayList state={{ ...state, plan: { ...plan, active: true } }} lines={lines} c={c} m={n => m(n)} />

      <div className="card col">
        <div className="label">Pay-off order</div>
        {payOrder.map((l, i) => (
          <div key={l.id} className="row" style={{ fontSize: 14 }}>
            <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ flex: 'none', width: 24, height: 24, borderRadius: 12, background: i === 0 ? 'var(--orange)' : 'var(--s2)', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span><span>{l.name}<span className="small"> · {m(l.balance)}</span></span></span>
            <strong style={{ whiteSpace: 'nowrap' }}>{c.attack.clear[l.id] ? when(c.attack.clear[l.id]) : 'later'}</strong>
          </div>
        ))}
      </div>

      <button type="button" className="btn soft full" onClick={() => setView('timeline')}><span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><Icon name="attack" size={18} />Money freedom timeline</span></button>
      {plan.active
        ? <button type="button" className="btn ghost full" onClick={backToNormal}>Back to Normal</button>
        : <button type="button" className="btn primary full" onClick={activate}>Activate plan</button>}
      <div className="small" style={{ textAlign: 'center' }}>DebtStrike suggests; you decide. It is a budgeting tool, not financial advice.</div>
    </>
  );
}

function Timeline({ state, c, when, close }: { state: State; c: Compare; when: (k: number) => string; close: () => void }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const max = Math.max(...c.attack.ladder.map(l => l.power), 1);
  const firstNormal = Math.min(...Object.values(c.normal.clear), 1e9);
  return (
    <>
      <TopBar title="Money freedom timeline" onBack={close} />
      <div className="card col" style={{ gap: 7 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>Strike power: money on your target per {per}</div>
        {c.attack.ladder.map((l, i) => (
          <div key={i} className="row" style={{ fontSize: 13 }}>
            <span style={{ width: 110, flex: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
            <div className="bar" style={{ flex: 1, height: 14, background: 'var(--s2)' }}><div style={{ width: (l.power / max * 100) + '%', background: i === c.attack.ladder.length - 1 ? '#34D399' : 'var(--orange)' }} /></div>
            <strong style={{ width: 70, textAlign: 'right' }}>{m(l.power)}</strong>
          </div>
        ))}
      </div>
      <div className="card col" style={{ gap: 10 }}>
        <Event when={when(1)} color="var(--orange)">Strike starts: <strong>{m(c.attack.ladder[0]?.power ?? 0)}</strong>/{per} on {c.attack.ladder[0]?.name}</Event>
        {c.attack.events.map((e, i) => {
          const isLast = i === c.attack.events.length - 1;
          return <Event key={e.lineId} when={when(e.step)} color="var(--green)">{e.name} gone.{' '}
            {isLast ? <strong>Debt-free{state.accounts.some(a => a.kind === 'debt' && !a.inAttack && Math.abs(a.balance) > 0) ? ' (except protected)' : ''}!</strong> : <>Its <strong>{m(e.rolled)}</strong>/{per} rolls on{i === 2 ? <strong> · 3 gone in {durationLabel(e.step, cycle)}</strong> : null}</>}</Event>;
        })}
        {c.attack.finished && <Event when={when(c.attack.steps + 1)} color="var(--green)"><strong>{m(c.attack.budget)}</strong>/{per} back in your pocket</Event>}
      </div>
      <div className="card dark" style={{ fontSize: 14, lineHeight: 1.45 }}>
        Normal mode: first debt gone {firstNormal < 1e9 ? when(firstNormal) : 'never'}, debt-free {c.normal.finished ? when(c.normal.steps) : 'never'}.<br />
        <strong style={{ color: '#FF8A5B' }}>{c.normal.finished && c.attack.finished ? `${durationLabel(c.stepsSooner, cycle)} sooner, ${m(c.interestSaved)} less interest.` : 'The plan finishes debts that normal payments never would.'}</strong>
      </div>
    </>
  );
}

function Event({ when, color, children }: { when: string; color: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <span style={{ flex: 'none', width: 78, fontSize: 13, fontWeight: 700, color: 'var(--accent-text)', paddingTop: 1 }}>{when}</span>
      <span className="dot" style={{ background: color, marginTop: 4 }} />
      <span style={{ fontSize: 14, lineHeight: 1.35 }}>{children}</span>
    </div>
  );
}
