import { useState } from 'react';
import type { Cycle, Income, IncomeKind, State } from '../types';
import { convert, CYCLE_LABEL, uid } from '../money';
import { countsInBudget } from '../budget';
import { NumField, Seg, type Setter, Switch, useMoney } from '../ui';

const KIND_LABEL: Record<IncomeKind, string> = { fixed: 'Fixed', sometimes: 'Sometimes', varies: 'Varies' };
const KIND_HELP: Record<IncomeKind, string> = {
  fixed: 'Same amount, always comes. Counts in your budget.',
  sometimes: "Comes some months, not others (like rent when there's a tenant).",
  varies: 'Comes often, but the amount changes (flexible payments, side business).',
};

/** Income streams card for the Budget tab. */
export default function IncomeCard({ state, set, view }: { state: State; set: Setter; view: Cycle }) {
  const m = useMoney(state);
  const [editing, setEditing] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [amt, setAmt] = useState(0);
  const [msg, setMsg] = useState<{ text: string; amount: number } | null>(null);
  const up = (id: string, p: Partial<Income>) => set(s => ({ ...s, incomes: s.incomes.map(x => x.id === id ? { ...x, ...p } : x) }));
  const add = () => { const i: Income = { id: uid(), name: '', amount: 0, freq: 'monthly', kind: 'fixed', count: true, received: [] }; set(s => ({ ...s, incomes: [...s.incomes, i] })); setEditing(i.id); };
  const counted = state.incomes.filter(countsInBudget).reduce((t, i) => t + convert(i.amount, i.freq, view), 0);
  const notCounted = state.incomes.filter(i => !countsInBudget(i)).reduce((t, i) => t + convert(i.amount, i.freq, view), 0);
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 7);
  const gotThisMonth = (i: Income) => (i.received ?? []).filter(r => r.date.startsWith(monthStart)).reduce((t, r) => t + r.amount, 0);

  const savePaid = (i: Income) => {
    if (!amt) return;
    up(i.id, { received: [...(i.received ?? []), { date: today, amount: amt }] });
    const extra = countsInBudget(i) ? Math.max(0, amt - i.amount) : amt;
    setMsg(extra > 0 ? { text: `${m(amt)} from ${i.name} logged. ${m(extra)} of it is extra money, not in your budget.`, amount: extra } : { text: `${m(amt)} from ${i.name} logged.`, amount: 0 });
    setPaying(null); setAmt(0);
  };
  const toDebt = (amount: number) => {
    set(s => ({ ...s, plan: { ...s.plan, onceOffs: [...(s.plan.onceOffs ?? []), { id: uid(), label: 'Extra income', amount, date: today }] } }));
    setMsg({ text: `${m(amount)} added as a once-off on your debt this ${CYCLE_LABEL[state.settings.cycle]}. See the Plan tab.`, amount: 0 });
  };

  return (
    <div className="card col" style={{ gap: 0 }}>
      <div className="row" style={{ paddingBottom: 6 }}><div className="label">Income streams</div><button type="button" className="link" onClick={add}>+ Add income</button></div>
      {state.incomes.map(i => {
        const kind = i.kind ?? 'fixed';
        const open = editing === i.id;
        return (
          <div key={i.id} style={{ borderTop: '1px solid var(--line)', padding: '8px 0' }} className="col">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <button type="button" onClick={() => setEditing(open ? null : i.id)} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', flex: 1 }}>
                <strong style={{ fontSize: 15 }}>{i.name || 'New income'}</strong>
                <div className="small">{m(i.amount)} per {CYCLE_LABEL[i.freq]} · <span className={'pill ' + (kind === 'fixed' ? 'p-flex' : 'p-under')} style={{ padding: '1px 7px' }}>{KIND_LABEL[kind]}</span>{!countsInBudget(i) ? ' · not in budget' : ''}{gotThisMonth(i) ? ` · got ${m(gotThisMonth(i))} this month` : ''}</div>
              </button>
              <button type="button" className="btn soft small" onClick={() => { setPaying(paying === i.id ? null : i.id); setAmt(i.amount); }}>Got paid</button>
            </div>
            {paying === i.id && (
              <div className="row" style={{ alignItems: 'flex-end' }}>
                <div style={{ flex: 1 }}><NumField label={`Amount received today`} value={amt} onChange={setAmt} /></div>
                <button type="button" className="btn primary" onClick={() => savePaid(i)} disabled={!amt}>Save</button>
              </div>
            )}
            {open && (
              <div className="col" style={{ background: 'var(--s2)', borderRadius: 12, padding: 12 }}>
                <label className="field">Name<input value={i.name} onChange={e => up(i.id, { name: e.target.value })} placeholder="e.g. Rent, Salary, Airtime sales" /></label>
                <div className="grid2">
                  <NumField label={kind === 'fixed' ? 'Amount' : 'Usual amount'} value={i.amount} onChange={n => up(i.id, { amount: n })} />
                  <label className="field">Every<select value={i.freq} onChange={e => up(i.id, { freq: e.target.value as Cycle })}><option value="weekly">Week</option><option value="fortnightly">2 weeks</option><option value="monthly">Month</option></select></label>
                </div>
                <Seg value={kind} onChange={k => up(i.id, { kind: k, count: k === 'fixed' })} options={[{ v: 'fixed', label: 'Fixed' }, { v: 'sometimes', label: 'Sometimes' }, { v: 'varies', label: 'Varies' }]} />
                <div className="small">{KIND_HELP[kind]}</div>
                {kind !== 'fixed' && <Switch on={!!i.count} onChange={v => up(i.id, { count: v })}>Count it in my budget anyway</Switch>}
                <div className="row">
                  <button type="button" className="link" style={{ color: 'var(--neg)' }} onClick={() => { if (confirm(`Remove ${i.name || 'this income'}?`)) set(s => ({ ...s, incomes: s.incomes.filter(x => x.id !== i.id) })); }}>Remove</button>
                  <button type="button" className="btn dark small" onClick={() => setEditing(null)}>Done</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div className="row" style={{ borderTop: '2px solid var(--line-strong)', paddingTop: 8 }}><strong>In my budget</strong><span className="amount">{m(counted)}/{CYCLE_LABEL[view]}</span></div>
      {notCounted > 0 && <div className="row small" style={{ paddingTop: 4 }}><span>Not counted (sometimes / varies)</span><span>up to {m(notCounted)}/{CYCLE_LABEL[view]}</span></div>}
      {msg && (
        <div className="card note col" style={{ marginTop: 10, gap: 8 }}>
          <div style={{ fontSize: 14 }}>{msg.text}</div>
          {msg.amount > 0 && <div className="row" style={{ justifyContent: 'flex-start', gap: 8 }}>
            <button type="button" className="btn dark small" onClick={() => toDebt(msg.amount)}>Put {m(msg.amount)} on debt</button>
            <button type="button" className="btn soft small" onClick={() => setMsg(null)}>Keep it</button>
          </div>}
          {msg.amount === 0 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setMsg(null)}>OK</button>}
        </div>
      )}
    </div>
  );
}
