import { useState } from 'react';
import type { Account, Kind, Role, State } from '../types';
import { uid, CYCLE_LABEL, convert } from '../money';
import { Icon, NumField, Pill, ROLE_INFO, RolePill, Seg, type Setter, Switch, TopBar, useMoney } from '../ui';
import { roleOf, rolePatch } from '../engine';
import { applyPayment } from '../budget';
import { tipsFor } from '../tips';

const CATEGORIES = ['Credit cards', 'Store accounts', 'Buy now, pay later', 'Fines', 'Loans', 'Vehicle', 'Home', 'Household', 'Staff wages', 'Transport', 'Communication', 'Insurance', 'Schooling', 'Entertainment', 'Groceries', 'Other'];

export function newAccount(kind: Kind): Account {
  return { id: uid(), name: '', kind, category: kind === 'debt' ? 'Credit cards' : kind === 'nice' ? 'Entertainment' : 'Household', balance: 0, payment: 0, paymentFreq: 'monthly', minimum: 0, safety: kind === 'debt' ? 'flex' : 'fixed', apr: 0, inAttack: kind === 'debt', history: [] };
}

export default function Accounts({ state, set, open, onUpdate }: { state: State; set: Setter; open: (id: string) => void; onUpdate: () => void }) {
  const m = useMoney(state);
  const debts = state.accounts.filter(a => a.kind === 'debt');
  const bills = state.accounts.filter(a => a.kind === 'bill');
  const nice = state.accounts.filter(a => a.kind === 'nice');
  const owed = debts.reduce((s, a) => s + Math.abs(a.balance), 0) + state.accounts.reduce((s, a) => s + Math.abs(a.arrears?.amount ?? 0), 0);
  const add = (kind: Kind) => { const a = newAccount(kind); set(s => ({ ...s, accounts: [...s.accounts, a] })); open(a.id); };
  const per = (a: Account) => `${m(a.payment)}/${CYCLE_LABEL[a.paymentFreq]}`;

  return (
    <>
      <div className="row"><h1>Accounts</h1><button type="button" className="btn dark small" onClick={onUpdate}>Update balances</button></div>
      <div className="card dark">
        <div className="row small"><span>Total owed · {debts.filter(d => Math.abs(d.balance) > 0).length} debts</span><span className="pill" style={{ background: 'var(--s2)', color: 'var(--tx)' }}>{state.settings.currency}</span></div>
        <div className="big">{m(owed, true)}</div>
      </div>

      <div className="card list">
        <div className="row" style={{ paddingBottom: 6 }}><div className="label">Debts</div><button type="button" className="link" onClick={() => add('debt')}>+ Add debt</button></div>
        {debts.map(a => (
          <button key={a.id} type="button" className="item" onClick={() => open(a.id)} style={{ background: 'none', border: 0, borderTop: '1px solid var(--line)', textAlign: 'left', width: '100%', cursor: 'pointer' }}>
            <div className="row"><strong>{a.name || 'New debt'}</strong><span className="amount"><span className="small" style={{ fontWeight: 400 }}>owe </span>{m(Math.abs(a.balance), true)}</span></div>
            <div className="row small"><span>Pay {a.payment ? per(a) : '— not set'}</span><RolePill role={roleOf(a)} /></div>
            {a.limit ? <div className="row small"><span>Limit {m(a.limit)}</span><span>Still open: <strong>{m(Math.max(0, a.limit - Math.abs(a.balance)))}</strong> (borrowed)</span></div> : null}
            {a.arrears && a.arrears.amount > 0 && <div className="row small"><span>Arrears {m(a.arrears.amount)}</span><Pill k="behind" /></div>}
          </button>
        ))}
      </div>

      {([['Fixed bills', bills, 'bill'], ['Nice-to-have', nice, 'nice']] as const).map(([title, list, kind]) => (
        <div key={title} className="card list">
          <div className="row" style={{ paddingBottom: 6 }}><div className="label">{title}</div><button type="button" className="link" onClick={() => add(kind)}>+ Add</button></div>
          {list.map(a => (
            <button key={a.id} type="button" className="item" onClick={() => open(a.id)} style={{ background: 'none', border: 0, borderTop: '1px solid var(--line)', textAlign: 'left', width: '100%', cursor: 'pointer' }}>
              <div className="row"><span><strong>{a.name || 'New item'}</strong> <span className="small">· {a.category}</span></span><span className="amount">{per(a)}</span></div>
              {a.arrears && a.arrears.amount > 0 && <div className="row small"><span>Behind by {m(a.arrears.amount)}</span><Pill k="behind" /></div>}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

export function AccountEdit({ state, set, id, close }: { state: State; set: Setter; id: string; close: () => void }) {
  const m = useMoney(state);
  const a = state.accounts.find(x => x.id === id);
  const [logAmt, setLogAmt] = useState(0);
  if (!a) return <TopBar title="Not found" onBack={close} />;
  const up = (patch: Partial<Account>) => set(s => ({ ...s, accounts: s.accounts.map(x => x.id === id ? { ...x, ...patch } : x) }));
  const tips = a.kind !== 'debt' ? tipsFor(a.name, a.category) : null;
  const remove = () => { if (confirm(`Delete ${a.name || 'this account'}?`)) { set(s => ({ ...s, accounts: s.accounts.filter(x => x.id !== id) })); close(); } };
  const logPayment = () => {
    if (!logAmt) return;
    set(s => applyPayment(s, a.id, logAmt, s.plan.active ? 'attack' : 'normal'));
    setLogAmt(0);
  };

  return (
    <>
      <TopBar title={a.name || 'New account'} onBack={close} right={<button type="button" className="btn primary small" onClick={close}>Done</button>} />
      <div className="card col">
        <label className="field">Name<input value={a.name} onChange={e => up({ name: e.target.value })} placeholder="e.g. Store card" /></label>
        <div className="small">Type</div>
        <Seg value={a.kind} onChange={k => up(k === 'debt' ? { kind: k, ...rolePatch('lower') } : { kind: k, safety: 'fixed', inAttack: false, role: undefined })} options={[{ v: 'debt', label: 'Debt' }, { v: 'bill', label: 'Fixed bill' }, { v: 'nice', label: 'Nice-to-have' }]} />
        <label className="field">Category<select value={a.category} onChange={e => up({ category: e.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
        <div className="grid2">
          <NumField label="Payment" value={a.payment} onChange={n => up({ payment: n, minimum: !a.minimum || a.minimum === a.payment || a.minimum > n ? n : a.minimum })} />
          <label className="field">Every<select value={a.paymentFreq} onChange={e => up({ paymentFreq: e.target.value as Account['paymentFreq'] })}>
            <option value="weekly">Week</option><option value="fortnightly">2 weeks</option><option value="monthly">Month</option></select></label>
        </div>
        {a.paymentFreq === 'monthly' && <NumField label="Due day of the month" value={a.dueDay ?? 0} onChange={n => up({ dueDay: n >= 1 && n <= 31 ? Math.round(n) : undefined })} step="1" hint="e.g. 7. Pay day shows it in the right week." />}
      </div>

      {a.kind === 'debt' && (
        <div className="card col">
          <NumField label="Outstanding balance (what you owe)" value={Math.abs(a.balance)} onChange={n => up({ balance: Math.abs(n) })} hint="A minus sign from your bank is fine: it counts as owed." />
          <div className="grid2">
            <NumField label="Minimum allowed" value={a.minimum} onChange={n => up({ minimum: n })} hint={`per ${CYCLE_LABEL[a.paymentFreq]}`} />
            <NumField label="Interest % per year" value={a.apr} onChange={n => up({ apr: n })} hint="0 if unknown" />
          </div>
          <NumField label="Credit limit (cards, optional)" value={a.limit ?? 0} onChange={n => up({ limit: n || undefined })} />
          <div className="small" style={{ lineHeight: 1.45 }}>Interest rate: look on the statement for "interest rate" or "annual rate". Store and credit cards are often around 20%. Without it the plan can't show interest savings.</div>
        </div>
      )}

      {a.kind === 'debt' && (
        <div className="card col">
          <div className="label">In Attack Mode, this account…</div>
          {(Object.keys(ROLE_INFO) as Role[]).map(r => (
            <button key={r} type="button" className="role-opt" aria-pressed={roleOf(a) === r} onClick={() => up(rolePatch(r))}>
              <span className="ic" aria-hidden="true">{ROLE_INFO[r].icon}</span>
              <span><strong style={{ fontSize: 15 }}>{ROLE_INFO[r].label}</strong><div className="small" style={{ lineHeight: 1.4, marginTop: 2 }}>{ROLE_INFO[r].text}</div></span>
            </button>
          ))}
          {roleOf(a) === 'lower' && <>
            <div className="label" style={{ marginTop: 4 }}>Pay how much less in Attack?</div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
              {[100, 200, 300].map(v => <button key={v} type="button" className="btn soft small" aria-pressed={a.lowerBy === v} style={a.lowerBy === v ? { background: 'var(--orange)', color: '#0B1220' } : undefined} onClick={() => up({ lowerBy: v })}>R{v} less</button>)}
              <button type="button" className="btn soft small" aria-pressed={!a.lowerBy} style={!a.lowerBy ? { background: 'var(--orange)', color: '#0B1220' } : undefined} onClick={() => up({ lowerBy: undefined })}>Down to minimum</button>
            </div>
            <NumField label={`Or type an amount less per ${CYCLE_LABEL[a.paymentFreq]}`} value={a.lowerBy ?? 0} onChange={n => up({ lowerBy: n > 0 ? n : undefined })} step="50" />
            {(() => { const attackPay = a.lowerBy ? Math.max(a.minimum || 0, a.payment - a.lowerBy) : (a.minimum || a.payment); const ok = a.minimum > 0 && a.minimum < a.payment;
              return <div className="card info" style={{ padding: '10px 12px', fontSize: 14, lineHeight: 1.45 }}>Attack pays <strong>{m(attackPay)}</strong> instead of {m(a.payment)} a {CYCLE_LABEL[a.paymentFreq]}. The <strong>{m(a.payment - attackPay)}</strong> goes to your target debt.{!ok && <> <span style={{ color: 'var(--amber)' }}>Add the real minimum from the statement, so the app never goes below it.</span></>}</div>; })()}
          </>}
          {roleOf(a) === 'speed' && <NumField label={`Extra on top every ${CYCLE_LABEL[a.paymentFreq]} (optional)`} value={a.speedExtra ?? 0} onChange={n => up({ speedExtra: Math.max(0, n) || undefined })} hint="Comes from your surplus. Ask the bank that extra goes to the capital." />}
        </div>
      )}

      <div className="card col">
        <Switch on={!!a.arrears} onChange={v => up({ arrears: v ? { amount: 0, payment: 0, safety: 'never', inAttack: true } : undefined })}>Fell behind on this account?</Switch>
        {a.arrears && <>
          <NumField label="Built-up amount (arrears)" value={a.arrears.amount} onChange={n => up({ arrears: { ...a.arrears!, amount: n } })} />
          <NumField label={`Catch-up payment per ${CYCLE_LABEL[a.paymentFreq]}`} value={a.arrears.payment} onChange={n => up({ arrears: { ...a.arrears!, payment: n } })} />
          <Switch on={a.arrears.inAttack} onChange={v => up({ arrears: { ...a.arrears!, inAttack: v } })}>Add arrears to Attack Mode</Switch>
          <div className="card info" style={{ padding: '10px 12px', fontSize: 14 }}>The normal {m(a.payment)} keeps being paid. The {m(a.arrears.amount)} arrears becomes its own line on your strike list.</div>
        </>}
      </div>

      {a.kind === 'debt' && (
        <div className="card col">
          <div className="label">Log a payment</div>
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}><NumField label="Amount paid" value={logAmt} onChange={setLogAmt} /></div>
            <button type="button" className="btn dark" onClick={logPayment} disabled={!logAmt}>Save</button>
          </div>
          {a.history.length > 0 && <div className="list">{[...a.history].reverse().slice(0, 6).map((h, i) => (
            <div key={i} className="row small" style={{ padding: '6px 0' }}><span>{h.date}{h.note ? ' · ' + h.note : ''}</span><span className="amount">{m(h.balance, true)}</span></div>
          ))}</div>}
        </div>
      )}

      {tips && (
        <div className="card col">
          <div className="label">Ways to lower {tips.title.toLowerCase()}</div>
          {tips.tips.map((t, i) => <div key={i} className="row" style={{ alignItems: 'flex-start', justifyContent: 'flex-start', fontSize: 14 }}><Icon name="check" size={18} color="var(--green)" /><span style={{ flex: 1 }}>{t}</span></div>)}
          <div className="small">Your bill now: {m(convert(a.payment, a.paymentFreq, 'monthly'))} a month.</div>
        </div>
      )}
      <button type="button" className="btn soft full" onClick={remove} style={{ color: 'var(--neg)' }}>Delete</button>
    </>
  );
}

export function UpdateBalances({ state, set, close }: { state: State; set: Setter; close: () => void }) {
  const m = useMoney(state);
  const debts = state.accounts.filter(a => a.kind === 'debt' || a.arrears);
  const [vals, setVals] = useState<Record<string, number>>(() => Object.fromEntries(debts.map(a => [a.id, Math.abs(a.kind === 'debt' ? a.balance : a.arrears?.amount ?? 0)])));
  const save = () => {
    const date = new Date().toISOString().slice(0, 10);
    set(s => ({ ...s, accounts: s.accounts.map(a => {
      if (vals[a.id] === undefined) return a;
      const v = Math.abs(+vals[a.id].toFixed(2));
      if (a.kind === 'debt') return a.balance === v ? a : { ...a, balance: v, history: [...a.history, { date, balance: v, note: 'Statement update' }] };
      return a.arrears ? { ...a, arrears: { ...a.arrears, amount: v } } : a;
    }) }));
    close();
  };
  return (
    <>
      <TopBar title="Update balances" onBack={close} />
      <div className="sub">Type the outstanding amounts from your latest statements (a minus sign is fine). The date is saved with each change.</div>
      <div className="card col">
        {debts.map(a => (
          <NumField key={a.id} label={a.kind === 'debt' ? a.name : a.name + ' arrears'} value={vals[a.id]} onChange={n => setVals(v => ({ ...v, [a.id]: n }))}
            hint={`Was ${m(a.kind === 'debt' ? a.balance : a.arrears?.amount ?? 0, true)}`} />
        ))}
      </div>
      <button type="button" className="btn primary full" onClick={save}>Save all</button>
    </>
  );
}
