import type { Account, State } from '../types';
import { CYCLE_LABEL, convert } from '../money';
import { RolePill, type Setter, useMoney } from '../ui';
import { Donut, Legend } from '../charts';
import { baseOf, categoryColors } from '../parts';
import { newAccount } from './Accounts';
import { planCompare } from '../budget';
import { PER_YEAR, durationLabel, roleOf, simulateNormal, stepLabel, type Compare } from '../engine';
import { SheetTable, SumBoxes } from '../sheet';

export interface PayoffRow { id: string; acc: Account; name: string; owe: number; apr: number; pay: number; normalPay: number; steps?: number; interest: number; role: string; arrears?: boolean }

/** One row per debt (and arrears): what you pay per pay period and when it's paid off, in the current mode (or the mode asked for). */
export function payoffRows(state: State, mode: 'normal' | 'attack' = state.plan.active ? 'attack' : 'normal', cIn?: Compare): PayoffRow[] {
  const cycle = state.settings.cycle;
  const { lines, c: c0 } = planCompare(state);
  const c = cIn ?? c0;
  const sim = mode === 'attack' ? c.attack : c.normal;
  const pays = c.attack.schedule[0]?.pays ?? {};
  const out: PayoffRow[] = [];
  for (const a of state.accounts) {
    if (a.kind === 'debt' && Math.abs(a.balance) > 0.005) {
      const l = lines.find(x => x.id === a.id);
      const normalPay = convert(a.payment, a.paymentFreq, cycle);
      if (l) out.push({ id: a.id, acc: a, name: a.name, owe: Math.abs(a.balance), apr: a.apr, pay: mode === 'attack' ? pays[a.id] ?? 0 : Math.min(normalPay, l.balance), normalPay, steps: sim.clear[a.id], interest: sim.interestBy[a.id] ?? 0, role: roleOf(a) });
      else {
        const solo = simulateNormal([{ id: a.id, name: a.name, balance: Math.abs(a.balance), normal: normalPay, min: normalPay, apr: a.apr || 0, safety: a.safety, role: 'strike', floor: normalPay, floorSteps: 0, speed: 0 }], PER_YEAR[cycle]);
        out.push({ id: a.id, acc: a, name: a.name, owe: Math.abs(a.balance), apr: a.apr, pay: normalPay, normalPay, steps: solo.finished ? solo.steps : undefined, interest: solo.interest, role: 'keep' });
      }
    }
    if (a.arrears && Math.abs(a.arrears.amount) > 0.005) {
      const id = a.id + ':arrears'; const normalPay = convert(a.arrears.payment, a.paymentFreq, cycle);
      out.push({ id, acc: a, name: a.name + ' arrears', owe: Math.abs(a.arrears.amount), apr: 0, pay: mode === 'attack' && a.arrears.inAttack ? pays[id] ?? 0 : normalPay, normalPay, steps: sim.clear[id], interest: 0, role: a.arrears.inAttack ? 'strike' : 'keep', arrears: true });
    }
  }
  return out.sort((x, y) => x.owe - y.owe);
}

export default function Debts({ state, set, open, update, embedded }: { state: State; set: Setter; open: (id: string) => void; update: () => void; embedded?: boolean }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const attack = state.plan.active;
  const rows = payoffRows(state);
  const all = state.accounts.filter(a => a.kind === 'debt');
  const done = all.filter(a => Math.abs(a.balance) <= 0.005);
  const { c } = planCompare(state);
  const sim = attack ? c.attack : c.normal;
  const owe = rows.reduce((t, r) => t + r.owe, 0);
  const paying = rows.reduce((t, r) => t + r.pay, 0);
  const struck = all.reduce((t, a) => t + Math.max(0, baseOf(a) - Math.abs(a.balance)), 0);
  const lastStep = Math.max(0, ...rows.map(r => r.steps ?? 1e6));
  const freeAll = lastStep < 1e6 ? stepLabel(lastStep, cycle) : null;
  const colors = categoryColors(all);
  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.acc.category || 'Other', (byCat.get(r.acc.category || 'Other') ?? 0) + r.owe);
  const parts = [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, color: colors[label] ?? '#94A3B8' }));
  const add = () => { const a = newAccount('debt'); set(s => ({ ...s, accounts: [...s.accounts, a] })); open(a.id); };
  const totalInterest = rows.reduce((t, r) => t + r.interest, 0);
  const noApr = rows.filter(r => !r.apr && !r.arrears).length;

  return (
    <>
      {!embedded && <div className="page-head">
        <div><h1>Debt payoff plan</h1><div className="sub">{attack ? 'Attack Mode amounts' : 'Normal amounts'} · per {per}</div></div>
        <div style={{ display: 'flex', gap: 8 }}><button type="button" className="btn dark small" onClick={update}>Update balances</button><button type="button" className="btn primary small" onClick={add}>+ Add debt</button></div>
      </div>}
      {embedded && <div className="sheet-title" style={{ marginTop: 6 }}><span>Debt payoff plan · {attack ? 'Attack' : 'Normal'}</span></div>}
      <SumBoxes items={[
        { label: 'Still owe', value: m(owe), sub: `${rows.length} debts` },
        { label: `Paying per ${per}`, value: m(paying), tone: 'accent' },
        { label: 'Paid off so far', value: m(struck), tone: 'pos', sub: done.length ? `${done.length} debts gone` : undefined },
        { label: 'Debt-free', value: freeAll ?? 'not yet', sub: sim.finished && freeAll ? durationLabel(lastStep, cycle) + ' to go' : 'some payments are too small' },
      ]} />

      <SheetTable cols={[{ label: 'Debt' }, { label: 'Still owe', right: true }, { label: 'Interest / yr', right: true, hideSm: true }, { label: `Pay / ${per}`, right: true }, { label: 'Time left', right: true, hideSm: true }, { label: 'Paid off by', right: true }, { label: 'Interest cost', right: true, hideSm: true }]}
        rows={rows.map(r => {
          const b = baseOf(r.acc); const pct = !r.arrears && b ? (b - r.owe) / b : 0;
          return {
            key: r.id, onClick: () => open(r.acc.id), dim: false,
            cells: [
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}><span className="dot" style={{ background: colors[r.acc.category || 'Other'] ?? '#94A3B8', flex: 'none' }} /><span style={{ minWidth: 0 }}><strong>{r.name}</strong>{r.role === 'keep' ? <> <RolePill role="keep" /></> : null}<div className="mini-bar"><i style={{ width: Math.max(2, pct * 100) + '%' }} /></div></span></span>,
              m(r.owe),
              r.apr ? r.apr + '%' : <span style={{ color: 'var(--amber)' }}>add</span>,
              <span>{attack && Math.abs(r.pay - r.normalPay) > 0.5 ? <><strong style={{ color: r.pay > r.normalPay ? 'var(--accent-text)' : undefined }}>{m(r.pay)}</strong><div className="small"><span className="struck-amt">{m(r.normalPay)}</span></div></> : m(r.pay)}</span>,
              r.steps ? durationLabel(r.steps, cycle) : 'pay more',
              <strong>{r.steps ? stepLabel(r.steps, cycle) : <span style={{ color: 'var(--neg)' }}>never</span>}</strong>,
              r.apr ? m(r.interest) : '–',
            ],
          };
        })}
        total={['Total', m(owe), '', m(paying), freeAll ? durationLabel(lastStep, cycle) : '–', freeAll ?? '–', totalInterest ? m(totalInterest) : '–']}
        empty="No debts yet. Tap + Add debt." />

      {freeAll && <div className="free-banner">Debt-free by {freeAll}! {attack && c.stepsSooner > 0 ? <span className="small">({durationLabel(c.stepsSooner, cycle)} sooner than Normal)</span> : null}</div>}
      {noApr > 0 && <div className="small" style={{ color: 'var(--amber)' }}>{noApr} debt{noApr > 1 ? 's have' : ' has'} no interest rate, so "Interest cost" and the dates are a little early. Tap a debt to add it from the statement.</div>}

      <div className="sheet-grid">
        {parts.length > 0 && (
          <section className="sheet-block">
            <div className="sheet-title"><span>What you owe by type</span></div>
            <div className="row" style={{ gap: 14, alignItems: 'center' }}><Donut parts={parts} size={128} stroke={20} center={m(owe)} centerSub="still owe" /><Legend parts={parts} fmt={n => m(n)} /></div>
          </section>
        )}
        <section className="sheet-block">
          <div className="sheet-title"><span>How to pay off faster</span></div>
          <ul className="tips-list">
            <li><strong>Snowball:</strong> minimum on everything, extra on the <em>smallest</em> debt first. Quick wins keep you going.</li>
            <li><strong>Avalanche:</strong> extra on the <em>highest interest</em> first. Saves the most money.</li>
            <li><strong>"Pay more"</strong> means the payment doesn't cover the interest. Raise it.</li>
            <li>Update balances when statements come in, so the dates stay right.</li>
          </ul>
        </section>
      </div>

      {done.length > 0 && (
        <SheetTable title="Paid off 🎉" cols={[{ label: 'Debt' }, { label: 'Was', right: true }, { label: 'Paid off', right: true }]}
          rows={done.map(a => ({ key: a.id, onClick: () => open(a.id), cells: [<span className="struck">{a.name}</span>, m(baseOf(a)), a.history.length ? a.history[a.history.length - 1].date : '–'] }))} />
      )}
    </>
  );
}
