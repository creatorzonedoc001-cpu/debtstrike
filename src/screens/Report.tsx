import type { State } from '../types';
import { payItems, planCompare, summary } from '../budget';
import { durationLabel, stepLabel } from '../engine';
import { CYCLE_LABEL } from '../money';
import { safeToSpend } from '../spend';
import { type Setter, TopBar, useMoney } from '../ui';

/** Text for a WhatsApp message: pay day summary and progress. */
export function shareText(state: State, m: (n: number) => string): string {
  const { c } = planCompare(state);
  const cycle = state.settings.cycle;
  const attack = state.plan.active;
  const { items, win } = payItems(state);
  const now = items.filter(i => (attack ? i.attack : i.normal) > 0.005 || i.paid > 0);
  const paid = now.reduce((t, i) => t + i.paid, 0), total = now.reduce((t, i) => t + (attack ? i.attack : i.normal), 0);
  const owed = state.accounts.filter(a => a.kind === 'debt').reduce((t, a) => t + Math.abs(a.balance), 0);
  const sim = attack ? c.attack : c.normal;
  const lines = [
    `💪 DebtStrike · pay day ${win.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`,
    `Paid ${m(paid)} of ${m(total)}${attack ? ' (Attack Mode)' : ''}`,
    `Still owe ${m(owed)}`,
    sim.finished ? `Debt-free: ${stepLabel(sim.steps, cycle)}${attack && c.stepsSooner > 0 ? ` (${durationLabel(c.stepsSooner, cycle)} sooner than normal)` : ''}` : '',
  ];
  const t = items.find(i => i.target);
  if (attack && t) lines.push(`🎯 Striking: ${t.name}`);
  return lines.filter(Boolean).join('\n');
}
export function shareWhatsApp(state: State, m: (n: number) => string) {
  window.open('https://wa.me/?text=' + encodeURIComponent(shareText(state, m)), '_blank', 'noopener');
}

export default function Report({ state, close }: { state: State; set: Setter; close?: () => void }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const s = summary(state);
  const { lines, c } = planCompare(state);
  const safe = safeToSpend(state);
  const debts = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005).sort((a, b) => Math.abs(a.balance) - Math.abs(b.balance));
  const sim = state.plan.active ? c.attack : c.normal;
  return (
    <>
      <div className="no-print"><TopBar title="Report" onBack={close} right={<span style={{ display: 'flex', gap: 8 }}><button type="button" className="btn soft small" onClick={() => shareWhatsApp(state, n => m(n))}>WhatsApp</button><button type="button" className="btn primary small" onClick={() => window.print()}>Print / Save PDF</button></span>} /></div>
      <div className="report col" style={{ gap: 14 }}>
        <div>
          <div className="display" style={{ fontSize: 26, fontWeight: 700 }}>DebtStrike report</div>
          <div className="small">{state.settings.name ? state.settings.name + ' · ' : ''}{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} · {state.plan.active ? `Attack Mode (${state.plan.level})` : 'Normal mode'}</div>
        </div>
        <div className="rep-kpis">
          <div><span className="small">Income / {per}</span><strong>{m(s.income)}</strong></div>
          <div><span className="small">Left over / {per}</span><strong>{m(s.left)}</strong></div>
          <div><span className="small">Still owe</span><strong>{m(s.owed)}</strong></div>
          <div><span className="small">Debt-free</span><strong>{sim.finished ? stepLabel(sim.steps, cycle) : 'not yet'}</strong></div>
        </div>
        {state.plan.active && c.normal.finished && c.attack.finished && <div style={{ fontSize: 15 }}>Attack Mode: debt-free <strong>{durationLabel(Math.max(0, c.stepsSooner), cycle)} sooner</strong> than Normal{c.interestSaved > 1 ? `, ${m(c.interestSaved)} less interest` : ''}.</div>}
        <div>
          <div className="label">Debts</div>
          <table className="dtable"><thead><tr><th>Debt</th><th className="r">Balance</th><th className="r">Pays / {per}</th><th className="r">Rate</th><th className="r">Paid off</th></tr></thead>
            <tbody>{debts.map(a => { const l = lines.find(x => x.id === a.id); const k = sim.clear[a.id]; return <tr key={a.id}><td>{a.name}</td><td className="r">{m(Math.abs(a.balance))}</td><td className="r">{m(l ? l.normal : a.payment)}</td><td className="r">{a.apr ? a.apr + '%' : '—'}</td><td className="r">{k ? stepLabel(k, cycle) : '—'}</td></tr>; })}</tbody></table>
        </div>
        <div>
          <div className="label">Budget per {per}</div>
          <table className="dtable"><tbody>
            <tr><td>Income</td><td className="r">{m(s.income)}</td></tr>
            <tr><td>Fixed bills</td><td className="r">{m(s.billsTotal)}</td></tr>
            <tr><td>Debt payments</td><td className="r">{m(s.debtsTotal + s.arrearsTotal)}</td></tr>
            <tr><td>Nice-to-haves</td><td className="r">{m(s.niceTotal)}</td></tr>
            <tr><td>Me money & sinking funds</td><td className="r">{m(s.meMoney + s.sinking)}</td></tr>
            <tr><td><strong>Left over</strong></td><td className="r"><strong>{m(s.left)}</strong></td></tr>
          </tbody></table>
        </div>
        <div>
          <div className="label">This pay period</div>
          <div style={{ fontSize: 14 }}>Safe to spend {m(safe.plannedSpend)} · spent {m(safe.spent)} · left {m(safe.left)}</div>
        </div>
        {(state.goals ?? []).length > 0 && <div>
          <div className="label">Savings goals</div>
          {(state.goals ?? []).map(g => <div key={g.id} className="row" style={{ fontSize: 14 }}><span>{g.icon} {g.name}</span><span>{m(g.saved)} of {m(g.target)}</span></div>)}
        </div>}
        <div className="small">DebtStrike is a budgeting tool. It makes suggestions only and is not financial advice.</div>
      </div>
    </>
  );
}
