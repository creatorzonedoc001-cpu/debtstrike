import { useState } from 'react';
import type { Account, Level, Priority, Role, State } from '../types';
import { compare, durationLabel, linesFrom, minFor, roleOf, rolePatch, stepDate, stepLabel, type Compare } from '../engine';
import { CYCLE_LABEL, uid } from '../money';
import { planCompare, planExtra, planOpts, summary } from '../budget';
import { ModeSwitch, NumField, Seg, type Setter, Switch, TopBar, useMoney } from '../ui';
import { PayoffChart } from '../charts';
import { SuggestionList, activateAttack, backToNormal, suggestions } from '../parts';
import PayDay from './PayDay';
import { SheetTable } from '../sheet';
import { payoffRows } from './Debts';

const LEVEL_TEXT: Record<Level, { title: string; text: string }> = {
  help: { title: 'Help · gentle', text: '"Can lower" accounts drop halfway to their minimum. Everything else stays normal. Low risk.' },
  attack: { title: 'Attack · strong', text: '"Can lower" accounts drop to their minimum. All the freed money goes to the target debt.' },
  extreme: { title: 'Extreme · short burst', text: '"Can lower" accounts drop to their lowest (if you set one) for about 3 months, then back to the minimum. You can also pause nice-to-haves. Use it for a short push only.' },
};
const PRIORITY_TEXT: Record<Priority, string> = {
  snowball: 'Smallest balance first: quick wins that keep you going.',
  avalanche: 'Highest interest rate first: the least interest paid overall.',
  custom: 'Your own order: use the arrows to choose what goes first.',
};
type Tab = 'payday' | 'plan' | 'compare' | 'timeline';

export default function Plan({ state, set, open }: { state: State; set: Setter; open: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>('payday');
  const cycle = state.settings.cycle;
  const { lines, c } = planCompare(state);
  const when = (k: number) => stepLabel(k, cycle);
  const active = state.plan.active;

  return (
    <>
      <TopBar title="Plan" right={<ModeSwitch active={active} onNormal={() => backToNormal(set)} onAttack={() => activateAttack(state, set)} />} />
      <div className="big-tabs" role="tablist" aria-label="Plan sections">
        {([['payday', 'Pay day', 'what to pay'], ['compare', 'Normal vs Attack', 'see the difference'], ['plan', 'Attack settings', 'how hard, extra, order'], ['timeline', 'Timeline', 'when each is gone']] as [Tab, string, string][]).map(([v, l, sub]) =>
          <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}><strong>{l}</strong><span>{sub}</span></button>)}
      </div>
      {tab === 'payday' && <PayDay state={state} set={set} open={open} />}
      {tab !== 'payday' && !lines.length && <div className="card">Add a debt with a balance on the Debts tab, then come back here.</div>}
      {tab === 'plan' && lines.length > 0 && <Setup state={state} set={set} c={c} goCompare={() => setTab('compare')} />}
      {tab === 'compare' && lines.length > 0 && <CompareTab state={state} set={set} c={c} open={open} />}
      {tab === 'timeline' && lines.length > 0 && <Timeline state={state} c={c} when={when} />}
      <div className="small" style={{ textAlign: 'center' }}>DebtStrike suggests; you decide. It is a budgeting tool, not financial advice.</div>
    </>
  );
}

function Setup({ state, set, c, goCompare }: { state: State; set: Setter; c: Compare; goCompare: () => void }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const plan = state.plan;
  const priority = plan.priority ?? 'snowball';
  const lines = linesFrom(state.accounts, cycle);
  const nice = state.accounts.filter(a => a.kind === 'nice');
  const setPlan = (p: Partial<State['plan']>) => set(s => ({ ...s, plan: { ...s.plan, ...p } }));
  const s = summary(state);
  const tips = suggestions(state, lines, c, set, n => m(n));
  const onceOffs = plan.onceOffs ?? [];
  const keep = plan.keep;
  const keepChoice = !keep || !keep.value ? 'none' : keep.mode === 'pct' ? (keep.value === 10 ? '10' : keep.value === 20 ? '20' : 'pct') : 'amount';
  const noKeep = keep?.value ? compare(lines, plan.level, planExtra(state), cycle, { ...planOpts(state), keep: undefined }) : null;
  const normalTotal = lines.reduce((t, l) => t + l.normal, 0);
  const baseTotal = lines.reduce((t, l) => t + minFor(l, plan.level, 1), 0);
  const order = plan.customOrder?.length ? [...lines].sort((a, b) => { const ia = plan.customOrder!.indexOf(a.id), ib = plan.customOrder!.indexOf(b.id); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); }) : [...lines].sort((a, b) => a.balance - b.balance);
  const move = (i: number, d: number) => { const ids = order.map(l => l.id); const j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; setPlan({ customOrder: ids, priority: 'custom' }); };
  const payOrder = [...lines].sort((a, b) => (c.attack.clear[a.id] ?? 1e9) - (c.attack.clear[b.id] ?? 1e9));

  return (
    <>
      <button type="button" className="card dark col" onClick={goCompare} style={{ gap: 4, textAlign: 'left', cursor: 'pointer', border: 0 }}>
        <div className="label" style={{ color: '#FF8A5B' }}>This plan</div>
        <div style={{ fontSize: 16, lineHeight: 1.4 }}>
          {c.attack.finished ? <>Debt-free <strong>{stepLabel(c.attack.steps, cycle)}</strong>{c.stepsSooner > 0 ? <>, <strong style={{ color: 'var(--green)' }}>{durationLabel(c.stepsSooner, cycle)} sooner</strong> than Normal</> : null}.</> : <>This plan doesn't finish yet: add payments or extra.</>}
        </div>
        <span className="small">See Normal vs Attack →</span>
      </button>

      <div className="card col">
        <div className="label">1 · How hard?</div>
        <Seg orange value={plan.level} onChange={v => setPlan({ level: v })} options={[{ v: 'help', label: 'Help' }, { v: 'attack', label: 'Attack' }, { v: 'extreme', label: 'Extreme' }]} />
        <div style={{ fontSize: 14, lineHeight: 1.45 }}><strong>{LEVEL_TEXT[plan.level].title}.</strong> {LEVEL_TEXT[plan.level].text}</div>
        <div className="small">Which debts are in the attack, and which may be lowered, is set on the <strong>Normal vs Attack</strong> tab.</div>
        {plan.level === 'extreme' && nice.length > 0 && <>
          <div className="label" style={{ marginTop: 6 }}>Pause nice-to-haves</div>
          {nice.map(a => <Switch key={a.id} on={plan.cutNice.includes(a.id)} onChange={v => setPlan({ cutNice: v ? [...plan.cutNice, a.id] : plan.cutNice.filter(x => x !== a.id) })}>Pause {a.name} · {m(a.payment)}/{CYCLE_LABEL[a.paymentFreq]}</Switch>)}
        </>}
        <div className="small">Check each company's minimum before you lower a payment.</div>
      </div>

      <div className="card col">
        <div className="label">2 · Money for the strike, every {per}</div>
        <div className="row" style={{ fontSize: 14 }}><span>Normal payments now</span><strong>{m(normalTotal)}</strong></div>
        {normalTotal - baseTotal > 0.5 && <div className="row small"><span>Freed by lowering</span><span>+{m(normalTotal - baseTotal)}</span></div>}
        <NumField label={`Extra from your surplus (surplus now ${m(s.left)})`} value={plan.extra} onChange={n => setPlan({ extra: Math.max(0, n) })} step="50" />
        {planExtra(state) - (plan.extra || 0) > 0.5 && <div className="row small"><span>Paused nice-to-haves</span><span>+{m(planExtra(state) - (plan.extra || 0))}</span></div>}
        <div className="label" style={{ marginTop: 6 }}>Keep some for me</div>
        <div className="small">Take part of the freed money for food or a treat. The rest strikes.</div>
        <Seg value={keepChoice === 'pct' ? 'none' : keepChoice} onChange={v => setPlan({ keep: v === 'none' ? undefined : v === 'amount' ? { mode: 'amount', value: keep?.mode === 'amount' ? keep.value : 100 } : { mode: 'pct', value: +v } })}
          options={[{ v: 'none', label: 'Nothing' }, { v: '10', label: '10%' }, { v: '20', label: '20%' }, { v: 'amount', label: 'Amount' }]} />
        {keep?.mode === 'amount' && <NumField label={`Keep per ${per}`} value={keep.value} onChange={n => setPlan({ keep: { mode: 'amount', value: Math.max(0, n) } })} step="50" />}
        {c.keep > 0.5 && <div className="card info" style={{ padding: '10px 12px', fontSize: 14, lineHeight: 1.45 }}>You keep <strong>{m(c.keep)}</strong> a {per}.{noKeep && noKeep.attack.finished && c.attack.finished ? (c.attack.steps > noKeep.attack.steps ? <> Cost: debt-free <strong>{durationLabel(c.attack.steps - noKeep.attack.steps, cycle)} later</strong> ({stepLabel(c.attack.steps, cycle)} instead of {stepLabel(noKeep.attack.steps, cycle)}).</> : <> It doesn't change your debt-free date.</>) : null}</div>}
        <div className="row" style={{ borderTop: '2px solid var(--line-strong)', paddingTop: 8 }}><strong>Total to debt per {per}</strong><strong style={{ color: 'var(--accent-text)' }}>{m(c.attack.budget)}</strong></div>
      </div>

      <div className="card col">
        <div className="label">3 · Which debt first?</div>
        <Seg orange value={priority} onChange={v => setPlan({ priority: v, customOrder: v === 'custom' && !plan.customOrder?.length ? order.map(l => l.id) : plan.customOrder })} options={[{ v: 'snowball', label: 'Snowball' }, { v: 'avalanche', label: 'Avalanche' }, { v: 'custom', label: 'My order' }]} />
        <div className="small">{PRIORITY_TEXT[priority]} "Speed up" accounts always come last.</div>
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
        <div className="row"><div className="label">4 · Once-off payments</div><button type="button" className="link" onClick={() => setPlan({ onceOffs: [...onceOffs, { id: uid(), label: 'Bonus', amount: 0, date: new Date().toISOString().slice(0, 10) }] })}>+ Add</button></div>
        {!onceOffs.length && <div className="small">A bonus, 13th cheque, tax refund or side-business profit? Add it with its date and it goes on the target debt.</div>}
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

      <SuggestionList items={tips} />

      <div className="card col">
        <div className="label">Pay-off order</div>
        {payOrder.map((l, i) => (
          <div key={l.id} className="row" style={{ fontSize: 14 }}>
            <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ flex: 'none', width: 24, height: 24, borderRadius: 12, background: i === 0 ? 'var(--orange)' : 'var(--s2)', color: i === 0 ? '#0B1220' : 'var(--tx)', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span><span>{l.name}<span className="small"> · {m(l.balance)}</span></span></span>
            <strong style={{ whiteSpace: 'nowrap' }}>{c.attack.clear[l.id] ? stepLabel(c.attack.clear[l.id], cycle) : 'later'}</strong>
          </div>
        ))}
      </div>
      {!state.plan.active
        ? <button type="button" className="btn primary full" onClick={() => activateAttack(state, set)}>Switch to Attack Mode</button>
        : <button type="button" className="btn ghost full" onClick={() => backToNormal(set)}>Back to Normal</button>}
    </>
  );
}

function CompareTab({ state, set, c, open }: { state: State; set: Setter; c: Compare; open: (id: string) => void }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const lines = linesFrom(state.accounts, cycle);
  const by = stepDate(c.earlySteps, cycle).toLocaleDateString(undefined, { month: 'long' });
  const fin = (r: Compare['normal']) => r.finished ? stepLabel(r.steps, cycle) : 'Never';
  const opts = planOpts(state);
  const extraStep = cycle === 'weekly' ? 100 : cycle === 'fortnightly' ? 250 : 500;
  const more = compare(lines, state.plan.level, planExtra(state) + extraStep, cycle, opts);
  const keepTry = state.plan.keep?.value ? null : compare(lines, state.plan.level, planExtra(state), cycle, { ...opts, keep: { mode: 'amount', value: extraStep } });
  const noKeep = state.plan.keep?.value ? compare(lines, state.plan.level, planExtra(state), cycle, { ...opts, keep: undefined }) : null;
  const noApr = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005 && !a.apr);
  const cars = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005 && roleOf(a) === 'keep');
  const verdict = c.normal.finished && c.attack.finished
    ? (c.stepsSooner > 0 || c.goneEarlyAttack > c.goneEarlyNormal
      ? <>Attack makes you <strong style={{ color: 'var(--green)' }}>debt-free {c.stepsSooner > 0 ? durationLabel(c.stepsSooner, cycle) + ' sooner' : 'on the same date'}</strong>{c.interestSaved > 1 ? <> and saves <strong>{m(c.interestSaved)}</strong> interest</> : null}. <strong>{c.goneEarlyAttack} debts paid off by {by}</strong> instead of {c.goneEarlyNormal}. Same money, smarter order.</>
      : <>For your debts Attack makes <strong>little difference</strong> right now. Adding real minimums, interest rates or a little extra would change that.</>)
    : c.attack.finished ? <>Normal payments never finish some debts. <strong>Attack makes you debt-free {fin(c.attack)}</strong>.</> : <>Neither plan finishes yet. Add payments to every debt.</>;

  return (
    <>
      <div className="vs-grid">
        <div className={'vs-card' + (!state.plan.active ? ' on' : '')}>
          <div className="vs-head"><span>Normal</span>{!state.plan.active && <span className="pill p-fixed">in use</span>}</div>
          <div className="vs-big">{fin(c.normal)}</div><div className="small">debt-free</div>
          <dl className="vs-dl"><dt>Interest</dt><dd>{m(c.normal.interest)}</dd><dt>Paid off by {by}</dt><dd>{c.goneEarlyNormal} of {lines.length}</dd><dt>To debt / {per}</dt><dd>{m(c.normal.budget)}</dd></dl>
        </div>
        <div className={'vs-card atk' + (state.plan.active ? ' on' : '')}>
          <div className="vs-head"><span>Attack</span>{state.plan.active && <span className="pill" style={{ background: 'var(--orange)', color: '#0B1220' }}>in use</span>}</div>
          <div className="vs-big">{fin(c.attack)}</div><div className="small">debt-free{c.stepsSooner > 0 ? <strong style={{ color: 'var(--green)' }}> · {durationLabel(c.stepsSooner, cycle)} sooner</strong> : null}</div>
          <dl className="vs-dl"><dt>Interest</dt><dd>{m(c.attack.interest)}</dd><dt>Paid off by {by}</dt><dd>{c.goneEarlyAttack} of {lines.length}</dd><dt>To debt / {per}</dt><dd>{m(c.attack.budget)}</dd></dl>
        </div>
      </div>
      <div className="card col" style={{ gap: 10 }}>
        <div style={{ fontSize: 15.5, lineHeight: 1.5 }}>{verdict}</div>
        {state.plan.active
          ? <button type="button" className="btn ghost full" onClick={() => backToNormal(set)}>Go back to Normal payments</button>
          : <button type="button" className="btn primary full" style={{ padding: 15, fontSize: 16 }} onClick={() => activateAttack(state, set)}>Use the Attack plan on my pay days</button>}
      </div>

      <SheetTable title={`Each debt: Normal vs Attack (per ${per})`} cols={[{ label: 'Debt' }, { label: 'Normal pays', right: true }, { label: 'Attack pays', right: true }, { label: 'Normal: gone', right: true }, { label: 'Attack: gone', right: true }]}
        rows={payoffRows(state, 'attack', c).map(r => {
          const n = payoffRows(state, 'normal', c).find(x => x.id === r.id)!;
          const faster = r.steps && n.steps && n.steps > r.steps;
          return { key: r.id, dim: r.role === 'keep', cells: [<span><strong>{r.name}</strong>{r.role === 'keep' ? <span className="small"> · not in attack</span> : null}</span>, m(n.pay), <strong style={{ color: r.pay > n.pay + 0.5 ? 'var(--accent-text)' : r.pay < n.pay - 0.5 ? 'var(--green)' : undefined }}>{m(r.pay)}</strong>, n.steps ? stepLabel(n.steps, cycle) : 'never', <strong style={{ color: faster ? 'var(--green)' : undefined }}>{r.steps ? stepLabel(r.steps, cycle) : '–'}</strong>] };
        })}
        foot={<div className="small" style={{ padding: '6px 2px' }}><span style={{ color: 'var(--accent-text)' }}>Orange</span> = gets strike money · <span style={{ color: 'var(--green)' }}>green</span> = lowered or paid off sooner. Pays shown for the first pay day.</div>} />

      <InAttack state={state} set={set} />

      {noApr.length > 0 && (
        <div className="card note col" style={{ gap: 6, fontSize: 14 }}>
          <strong>Interest shows {c.normal.interest < 1 ? 'R0' : 'too low'}: {noApr.length} debt{noApr.length > 1 ? 's have' : ' has'} no interest rate</strong>
          <span style={{ lineHeight: 1.45 }}>Without rates the dates are a little early and you can't see what Attack saves. The rate is on each statement ("interest rate" or "annual rate"). Store and credit cards are often around 20% a year.</span>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 6, flexWrap: 'wrap' }}>{noApr.map(a => <button key={a.id} type="button" className="btn soft small" onClick={() => open(a.id)}>Add for {a.name}</button>)}</div>
        </div>
      )}

      <div className="card col">
        <PayoffChart startTotal={lines.reduce((t, l) => t + l.balance, 0)} normal={c.normal.totals} attack={c.attack.totals} labelAt={k => stepLabel(k, cycle)} fmt={n => m(n)} />
        <div className="small"><span style={{ color: 'var(--accent-text)', fontWeight: 700 }}>━ Attack</span> · <span>┅ Normal</span> · debt left over time</div>
      </div>

      <div className="card col">
        <div className="label">What if…</div>
        <WhatIf label={`+${m(extraStep)} a ${per} extra`} res={more.attack.finished ? `${stepLabel(more.attack.steps, cycle)}${c.attack.finished && c.attack.steps > more.attack.steps ? ` · ${durationLabel(c.attack.steps - more.attack.steps, cycle)} sooner` : ''}` : 'still not finished'} good
          action={{ label: `Add ${m(extraStep)}`, run: () => set(s => ({ ...s, plan: { ...s.plan, extra: (s.plan.extra || 0) + extraStep } })) }} />
        {noKeep && <WhatIf label={`Keeping ${m(c.keep)} a ${per} for me`} res={noKeep.attack.finished && c.attack.finished ? (c.attack.steps > noKeep.attack.steps ? `costs ${durationLabel(c.attack.steps - noKeep.attack.steps, cycle)}` : 'costs nothing in time') : '—'} />}
        {keepTry && <WhatIf label={`Keep ${m(extraStep)} a ${per} for food`} res={keepTry.attack.finished && c.attack.finished ? (keepTry.attack.steps > c.attack.steps ? `${stepLabel(keepTry.attack.steps, cycle)} · ${durationLabel(keepTry.attack.steps - c.attack.steps, cycle)} later` : 'same date') : 'not finished'} />}
        {cars.map(a => <CarIf key={a.id} state={state} set={set} a={a} c={c} />)}
      </div>
    </>
  );
}

/** Plain switches per debt: is it in the attack, and may its payment be lowered? */
function InAttack({ state, set }: { state: State; set: Setter }) {
  const m = useMoney(state);
  const debts = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005);
  const setRole = (a: Account, r: Role) => set(s => ({ ...s, accounts: s.accounts.map(x => x.id === a.id ? { ...x, ...rolePatch(r) } : x) }));
  return (
    <section className="sheet-block">
      <div className="sheet-title"><span>Which debts are in the attack?</span></div>
      <div className="small" style={{ lineHeight: 1.5, padding: '0 2px 8px' }}><strong>In the attack</strong> = it gets extra money when it's its turn. Switch it off for things like your car: it just keeps its normal payment.<br /><strong>May lower</strong> = Attack may pay only the minimum on it for now, so more money goes to the target.</div>
      <div className="xt-wrap"><table className="xt">
        <thead><tr><th>Debt</th><th className="r">Owe</th><th className="c">In the attack</th><th className="c">May lower</th></tr></thead>
        <tbody>{debts.map(a => {
          const r = roleOf(a); const inA = r !== 'keep'; const low = r === 'lower';
          const minOk = a.minimum > 0 && a.minimum < a.payment;
          return (
            <tr key={a.id}>
              <td><strong>{a.name}</strong>{r === 'speed' && <div className="small">speed up: gets the rolled money last</div>}{low && !minOk && <div className="small" style={{ color: 'var(--amber)' }}>minimum = payment, add the real minimum</div>}{low && minOk && <div className="small">min {m(a.minimum)}/{CYCLE_LABEL[a.paymentFreq]}</div>}</td>
              <td className="r">{m(Math.abs(a.balance))}</td>
              <td className="c"><Toggle on={inA} label={`${a.name} in the attack`} onChange={v => setRole(a, v ? 'strike' : 'keep')} /></td>
              <td className="c">{inA ? <Toggle on={low} label={`${a.name} may lower`} onChange={v => setRole(a, v ? 'lower' : 'strike')} /> : <span className="small">–</span>}</td>
            </tr>
          );
        })}</tbody>
      </table></div>
    </section>
  );
}
function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="tgl" onClick={() => onChange(!on)}><span>{on ? 'Yes' : 'No'}</span></button>;
}

function WhatIf({ label, res, good, action }: { label: string; res: string; good?: boolean; action?: { label: string; run: () => void } }) {
  return (
    <div className="row" style={{ fontSize: 14, borderTop: '1px solid var(--line)', paddingTop: 8, gap: 10, flexWrap: 'wrap' }}>
      <span style={{ flex: 1 }}>{label}<div><strong style={{ color: good ? 'var(--green)' : 'var(--amber)' }}>{res}</strong></div></span>
      {action && <button type="button" className="btn soft small" onClick={action.run}>{action.label}</button>}
    </div>
  );
}

/** "Keep normal" debt (e.g. the car): what if the rolled money goes there once the strike list is done? */
function CarIf({ state, set, a, c }: { state: State; set: Setter; a: Account; c: Compare }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle;
  const st2: State = { ...state, accounts: state.accounts.map(x => x.id === a.id ? { ...x, ...rolePatch('speed') } : x) };
  const c2 = planCompare(st2).c;
  const withRoll = c2.attack.clear[a.id], alone = c2.normal.clear[a.id];
  if (!withRoll || !c.attack.finished) return null;
  return (
    <div className="col" style={{ gap: 6, borderTop: '1px solid var(--line)', paddingTop: 8, fontSize: 14 }}>
      <span><strong>{a.name}</strong> is on "Keep normal". When the other debts are gone ({stepLabel(c.attack.steps, cycle)}), the {m(c.attack.budget)} a {CYCLE_LABEL[cycle]} could go on it:</span>
      <strong style={{ color: 'var(--green)' }}>Paid off {stepLabel(withRoll, cycle)}{alone ? ` instead of ${stepLabel(alone, cycle)}` : ''}{alone && alone > withRoll ? ` · ${durationLabel(alone - withRoll, cycle)} sooner` : ''}{c2.normal.interest - c2.attack.interest - (c.normal.interest - c.attack.interest) > 1 ? ` · saves about ${m(c2.normal.interest - c2.attack.interest - (c.normal.interest - c.attack.interest))} interest` : ''}</strong>
      <span className="small">Its payment stays normal until then. Ask the bank that extra payments go to the capital.</span>
      <button type="button" className="btn soft small" style={{ alignSelf: 'flex-start' }} onClick={() => set(s => ({ ...s, accounts: s.accounts.map(x => x.id === a.id ? { ...x, ...rolePatch('speed') } : x) }))}>Set {a.name} to "Speed up"</button>
    </div>
  );
}

function Timeline({ state, c, when }: { state: State; c: Compare; when: (k: number) => string }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const max = Math.max(...c.attack.ladder.map(l => l.power), 1);
  const firstNormal = Math.min(...Object.values(c.normal.clear), 1e9);
  return (
    <>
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
            {isLast ? <strong>Debt-free{state.accounts.some(a => a.kind === 'debt' && roleOf(a) === 'keep' && Math.abs(a.balance) > 0) ? ' (except protected)' : ''}!</strong> : <>Its <strong>{m(e.rolled)}</strong>/{per} rolls on{i === 2 ? <strong> · 3 gone in {durationLabel(e.step, cycle)}</strong> : null}</>}</Event>;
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
