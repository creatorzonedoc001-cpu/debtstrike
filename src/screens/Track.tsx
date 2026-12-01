import { useState } from 'react';
import type { State } from '../types';
import { NumField, type Setter, useMoney } from '../ui';
import { UpdateBalances } from './Accounts';

export default function Track({ state, set }: { state: State; set: Setter }) {
  const m = useMoney(state);
  const debts = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005);
  const [acc, setAcc] = useState(debts[0]?.id ?? '');
  const [amt, setAmt] = useState(0);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [updating, setUpdating] = useState(false);
  const [msg, setMsg] = useState('');
  const sel = state.accounts.find(a => a.id === acc) ?? debts[0];

  if (updating) return <UpdateBalances state={state} set={set} close={() => setUpdating(false)} />;

  const log = () => {
    if (!sel || !amt) return;
    const nb = Math.max(0, +(Math.abs(sel.balance) - amt).toFixed(2));
    set(s => ({ ...s, accounts: s.accounts.map(a => a.id === sel.id ? { ...a, balance: nb, history: [...a.history, { date, balance: nb, note: `Paid ${m(amt, true)}` }] } : a) }));
    setMsg(nb === 0 ? `${sel.name} is paid off. Well done!` : `Saved. ${sel.name}: ${m(nb, true)} left.`);
    setAmt(0); setTimeout(() => setMsg(''), 3500);
  };

  const activity = state.accounts.flatMap(a => a.history.map(h => ({ ...h, name: a.name })))
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);

  return (
    <>
      <h1>Track</h1>
      <div className="card col">
        <div className="label">Log a payment</div>
        {debts.length === 0 ? <div className="small">No open debts.</div> : <>
          <label className="field">Debt<select value={sel?.id} onChange={e => setAcc(e.target.value)}>{debts.map(a => <option key={a.id} value={a.id}>{a.name} · owe {m(Math.abs(a.balance))}</option>)}</select></label>
          <div className="grid2">
            <NumField label="Amount paid" value={amt} onChange={setAmt} />
            <label className="field">Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          </div>
          {sel && <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
            {sel.payment > 0 && <button type="button" className="btn soft small" onClick={() => setAmt(sel.payment)}>Normal {m(sel.payment)}</button>}
            <button type="button" className="btn soft small" onClick={() => setAmt(Math.abs(sel.balance))}>Settle {m(Math.abs(sel.balance), true)}</button>
          </div>}
          <button type="button" className="btn primary" onClick={log} disabled={!amt}>Save payment</button>
        </>}
      </div>

      <div className="card col">
        <div className="label">Statements in?</div>
        <div style={{ fontSize: 14 }}>Type the new outstanding amounts for all your debts on one screen. A minus sign from the bank is fine.</div>
        <button type="button" className="btn dark" onClick={() => setUpdating(true)}>Update all balances</button>
      </div>

      <div className="card col" style={{ gap: 0 }}>
        <div className="label" style={{ paddingBottom: 6 }}>Recent activity</div>
        {activity.length === 0 && <div className="small">Payments and balance updates show here.</div>}
        {activity.map((h, i) => (
          <div key={i} className="row" style={{ borderTop: '1px solid var(--line)', padding: '8px 0', fontSize: 14 }}>
            <span>{h.name}<div className="small">{h.date} · {h.note ?? 'Update'}</div></span>
            <span className="amount">{m(h.balance, true)}</span>
          </div>
        ))}
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </>
  );
}
