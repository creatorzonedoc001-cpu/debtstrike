import { useState } from 'react';
import type { Account, Role, State } from '../types';
import { planCompare } from '../budget';
import { durationLabel, roleOf, rolePatch, stepDate, stepLabel, type Compare } from '../engine';
import { CYCLE_LABEL, convert } from '../money';
import { ModeSwitch, ROLE_INFO, type Setter, TopBar, useMoney } from '../ui';
import { activateAttack, backToNormal } from '../parts';
import { SheetTable, SumBoxes } from '../sheet';
import { payoffRows } from './Debts';
import { CompareTab, Setup } from './Plan';

type Tab = 'normal' | 'attack' | 'compare' | 'settings';

/** Progress: when will each debt be finished, in Normal and in Attack, side by side, plus the Attack settings. */
export default function Progress({ state, set, open }: { state: State; set: Setter; open: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>(state.plan.active ? 'attack' : 'normal');
  const { lines, c } = planCompare(state);
  return (
    <>
      <TopBar title="Progress" right={<ModeSwitch active={state.plan.active} onNormal={() => backToNormal(set)} onAttack={() => activateAttack(state, set)} />} />
      <div className="big-tabs" role="tablist" aria-label="Progress views">
        {([['normal', 'Normal', 'when each is finished'], ['attack', 'Attack', 'with roll-over and extra'], ['compare', 'Normal vs Attack', 'side by side'], ['settings', 'Attack settings', 'lower by, extra, order']] as [Tab, string, string][]).map(([v, l, sub]) =>
          <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}><strong>{l}{(v === 'attack') === state.plan.active && (v === 'attack' || v === 'normal') ? ' · in use' : ''}</strong><span>{sub}</span></button>)}
      </div>
      {!lines.length && <div className="card">Add your debts on the Bills &amp; debts page first.</div>}
      {lines.length > 0 && (tab === 'normal' || tab === 'attack') && <Road state={state} set={set} c={c} mode={tab} open={open} />}
      {lines.length > 0 && tab === 'compare' && <CompareTab state={state} set={set} c={c} open={open} />}
      {lines.length > 0 && tab === 'settings' && <><AttackChoices state={state} set={set} /><Setup state={state} set={set} c={c} goCompare={() => setTab('compare')} /></>}
      <div className="small" style={{ textAlign: 'center' }}>DebtStrike suggests; you decide. It is a budgeting tool, not financial advice.</div>
    </>
  );
}

/** The road to debt-free: one bar per debt from now to the week it's paid off. */
function Road({ state, set, c, mode, open }: { state: State; set: Setter; c: Compare; mode: 'normal' | 'attack'; open: (id: string) => void }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const rows = payoffRows(state, mode, c).sort((a, b) => (a.steps ?? 1e6) - (b.steps ?? 1e6));
  const sim = mode === 'attack' ? c.attack : c.normal;
  const max = Math.max(1, ...rows.map(r => r.steps ?? 0));
  const last = rows.filter(r => r.steps).slice(-1)[0];
  const byIdx = c.earlySteps;
  const gone3 = rows.filter(r => r.steps && r.steps <= byIdx).length;
  const nameOf = (id: string) => rows.find(r => r.id === id)?.name ?? '';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(f * max));
  return (
    <>
      <SumBoxes items={[
        { label: 'Everything paid off', value: last?.steps ? stepLabel(last.steps, cycle) : 'not yet', sub: last?.steps ? durationLabel(last.steps, cycle) + ' from now' : 'some payments are too small', tone: mode === 'attack' ? 'accent' : undefined },
        { label: `Paid off by ${stepDate(byIdx, cycle).toLocaleDateString(undefined, { month: 'long' })}`, value: `${gone3} of ${rows.length}`, sub: 'debts gone' },
        { label: 'Interest still to pay', value: m(rows.reduce((t, r) => t + r.interest, 0)), sub: rows.some(r => !r.apr && !r.arrears) ? 'add interest rates for accuracy' : 'estimate' },
        { label: `To debts per ${per}`, value: m(rows.reduce((t, r) => t + r.pay, 0)), sub: mode === 'attack' ? 'same money, smarter order' : 'your normal payments' },
      ]} />
      {mode === 'attack' && !state.plan.active && <div className="card row" style={{ gap: 10, flexWrap: 'wrap' }}><span style={{ fontSize: 15 }}>This is what Attack would do. You're still on Normal.</span><button type="button" className="btn primary" onClick={() => activateAttack(state, set)}>Use Attack on my pay days</button></div>}
      <section className="sheet-block">
        <div className="sheet-title"><span>{mode === 'attack' ? 'Attack: when each debt is finished' : 'Normal: when each debt is finished'}</span><span className="small">tap a debt to change it</span></div>
        <div className="road">
          {rows.map(r => (
            <button key={r.id} type="button" className="road-row" onClick={() => open(r.acc.id)}>
              <span className="road-name"><strong>{r.name}</strong><span className="small">{m(r.owe)} · {m(r.pay)}/{per}</span></span>
              <span className="road-track"><i style={{ width: Math.max(3, (r.steps ?? max) / max * 100) + '%', background: !r.steps ? 'var(--neg)' : r.role === 'keep' ? '#94A3B8' : mode === 'attack' ? 'var(--orange)' : '#8FB8FF' }} /></span>
              <span className="road-when"><strong>{r.steps ? stepLabel(r.steps, cycle) : 'never'}</strong><span className="small">{r.steps ? durationLabel(r.steps, cycle) : 'pay more'}</span></span>
            </button>
          ))}
          <div className="road-axis"><span />{ticks.map((t, i) => <span key={i}>{t === 0 ? 'Now' : stepDate(t, cycle).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}</span>)}<span /></div>
        </div>
      </section>
      {mode === 'attack' && sim.events.length > 0 && (
        <SheetTable title="What happens when (Attack)" cols={[{ label: 'When' }, { label: 'What happens' }]}
          rows={sim.events.map((e, i) => {
            const next = sim.events[i + 1];
            return { key: e.lineId, cells: [<strong style={{ color: 'var(--accent-text)', whiteSpace: 'nowrap' }}>{stepLabel(e.step, cycle)}</strong>, <span><strong>{e.name} paid off.</strong> {next ? <>All its money (its own {m(e.rolled)} a {per} plus the strike money) moves on{nameOf(next.lineId) ? <>. Next to go: <strong>{nameOf(next.lineId)}</strong></> : null}.</> : <>That's the last one: <strong>{m(sim.budget)} a {per}</strong> is yours again.</>}</span>] };
          })} />
      )}
      {mode === 'normal' && <div className="card" style={{ fontSize: 14.5, lineHeight: 1.5 }}>In <strong>Normal</strong>, when a debt is finished its payment just stops: that money goes back to your pocket (and usually gets spent). Switch to the <strong>Attack</strong> tab to see what happens if every finished payment moves on to the next debt instead.</div>}
    </>
  );
}

/** Per debt: what may Attack do? (lower by, takes extra, fixed, left out) */
function AttackChoices({ state, set }: { state: State; set: Setter }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const debts = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005);
  const up = (a: Account, patch: Partial<Account>) => set(s => ({ ...s, accounts: s.accounts.map(x => x.id === a.id ? { ...x, ...patch } : x) }));
  const attackPay = (a: Account) => {
    const r = roleOf(a); if (r !== 'lower') return a.payment;
    return a.lowerBy ? Math.max(a.minimum || 0, a.payment - a.lowerBy) : Math.min(a.payment, a.minimum || a.payment);
  };
  return (
    <section className="sheet-block">
      <div className="sheet-title"><span>What may Attack do with each debt?</span></div>
      <div className="small" style={{ lineHeight: 1.5, padding: '0 2px 8px' }}>Attack always keeps your total the same and rolls every finished payment on to the next debt. Here you choose which payments may be <strong>lowered</strong> (the money saved goes to the target), and which can only take extra.</div>
      <div className="xt-wrap"><table className="xt">
        <thead><tr><th>Debt</th><th className="r">Pays/{per}</th><th>Attack may…</th><th>Lower by</th><th className="r">Attack pays</th></tr></thead>
        <tbody>{debts.map(a => {
          const r = roleOf(a);
          return (
            <tr key={a.id}>
              <td><strong>{a.name}</strong><div className="small">owe {m(Math.abs(a.balance))}{a.minimum && a.minimum < a.payment ? ` · min ${m(a.minimum)}` : ''}</div></td>
              <td className="r">{m(convert(a.payment, a.paymentFreq, cycle))}</td>
              <td><select className="role-select" style={{ minHeight: 38, fontSize: 13.5 }} value={r} aria-label={`Attack for ${a.name}`} onChange={e => up(a, rolePatch(e.target.value as Role))}>
                {(Object.keys(ROLE_INFO) as Role[]).map(k => <option key={k} value={k}>{ROLE_INFO[k].icon} {ROLE_INFO[k].label}</option>)}
              </select></td>
              <td>{r === 'lower'
                ? <select className="role-select" style={{ minHeight: 38, fontSize: 13.5 }} aria-label={`Lower ${a.name} by`} value={a.lowerBy ? String(a.lowerBy) : 'min'} onChange={e => up(a, { lowerBy: e.target.value === 'min' ? undefined : +e.target.value })}>
                  {[100, 200, 300, 400, 500].filter(v => v < a.payment).map(v => <option key={v} value={v}>R{v} less</option>)}
                  <option value="min">down to minimum</option>
                </select>
                : <span className="small">–</span>}</td>
              <td className="r"><strong style={{ color: attackPay(a) < a.payment - 0.5 ? 'var(--green)' : undefined }}>{m(convert(attackPay(a), a.paymentFreq, cycle))}</strong></td>
            </tr>
          );
        })}</tbody>
      </table></div>
      <div className="small" style={{ padding: '6px 2px', lineHeight: 1.5 }}>{(Object.keys(ROLE_INFO) as Role[]).map(k => <div key={k}><strong>{ROLE_INFO[k].icon} {ROLE_INFO[k].label}:</strong> {ROLE_INFO[k].text}</div>)}</div>
    </section>
  );
}
