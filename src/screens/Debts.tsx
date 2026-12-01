import { useState } from 'react';
import type { State } from '../types';
import { CYCLE_LABEL } from '../money';
import { Icon, Pill, RolePill, Seg, type Setter, useMoney } from '../ui';
import { roleOf } from '../engine';
import { Donut, Legend } from '../charts';
import { baseOf, categoryColors } from '../parts';
import { newAccount } from './Accounts';

export default function Debts({ state, set, open, update }: { state: State; set: Setter; open: (id: string) => void; update: () => void }) {
  const m = useMoney(state);
  const [tab, setTab] = useState<'active' | 'done'>('active');
  const all = state.accounts.filter(a => a.kind === 'debt');
  const active = all.filter(a => Math.abs(a.balance) > 0.005).sort((a, b) => Math.abs(a.balance) - Math.abs(b.balance));
  const done = all.filter(a => Math.abs(a.balance) <= 0.005);
  const colors = categoryColors(all);
  const byCat = new Map<string, number>();
  for (const a of active) byCat.set(a.category || 'Other', (byCat.get(a.category || 'Other') ?? 0) + Math.abs(a.balance));
  const parts = [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, color: colors[label] }));
  const owed = active.reduce((t, a) => t + Math.abs(a.balance), 0) + state.accounts.reduce((t, a) => t + Math.abs(a.arrears?.amount ?? 0), 0);
  const arrears = state.accounts.filter(a => a.arrears && Math.abs(a.arrears.amount) > 0.005);
  const add = () => { const a = newAccount('debt'); set(s => ({ ...s, accounts: [...s.accounts, a] })); open(a.id); };

  return (
    <>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}><h1>Debts</h1><span style={{ display: 'flex', gap: 8 }}><button type="button" className="btn dark small" onClick={update}>Update balances</button><button type="button" className="btn primary small" onClick={add}>+ Add debt</button></span></div>

      {active.length > 0 && (
        <div className="card row" style={{ gap: 14, alignItems: 'center' }}>
          <Donut parts={parts} size={128} stroke={20} center={m(owed)} centerSub="still owe" />
          <Legend parts={parts} fmt={n => m(n)} />
        </div>
      )}

      <Seg value={tab} onChange={setTab} options={[{ v: 'active', label: `In progress · ${active.length + arrears.length}` }, { v: 'done', label: `Paid off · ${done.length}` }]} />

      {tab === 'active' && <>
        {active.map(a => {
          const base = baseOf(a); const bal = Math.abs(a.balance); const paid = base ? (base - bal) / base : 0;
          return (
            <button key={a.id} type="button" className="card col" onClick={() => open(a.id)} style={{ border: 0, textAlign: 'left', cursor: 'pointer', gap: 6 }}>
              <div className="row">
                <span style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}><span className="dot" style={{ background: colors[a.category || 'Other'] }} /><strong style={{ fontSize: 16 }}>{a.name || 'New debt'}</strong></span>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><RolePill role={roleOf(a)} /><span aria-label={`Edit ${a.name}`} style={{ width: 32, height: 32, borderRadius: 10, background: 'var(--s2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="edit" size={16} /></span></span>
              </div>
              <div className="row" style={{ alignItems: 'baseline' }}><span className="small">{a.category} · owe</span><span className="mid">{m(bal, true)}</span></div>
              <div className="bar" aria-label={`${Math.round(paid * 100)}% paid`}><div style={{ width: Math.max(2, paid * 100) + '%', background: 'var(--green)' }} /></div>
              <div className="row small"><span>{Math.round(paid * 100)}% paid of {m(base)}</span><span>Pay {a.payment ? `${m(a.payment)}/${CYCLE_LABEL[a.paymentFreq]}` : <strong style={{ color: 'var(--neg)' }}>not set</strong>}</span></div>
              <div className="row small"><span>{a.apr ? `${a.apr}% interest` : <span style={{ color: 'var(--amber)' }}>interest not set</span>} · min {m(a.minimum)}</span>{a.limit ? <span>Still open <strong>{m(Math.max(0, a.limit - bal))}</strong></span> : null}</div>
            </button>
          );
        })}
        {arrears.map(a => (
          <button key={a.id + 'arr'} type="button" className="card col" onClick={() => open(a.id)} style={{ border: 0, textAlign: 'left', cursor: 'pointer', gap: 6, background: 'var(--neg-bg)' }}>
            <div className="row"><strong style={{ fontSize: 16 }}>{a.name} arrears</strong><Pill k="behind" /></div>
            <div className="row small"><span>Catch-up {m(a.arrears!.payment)}/{CYCLE_LABEL[a.paymentFreq]}{a.arrears!.inAttack ? ' · on strike list' : ''}</span><span className="mid">{m(Math.abs(a.arrears!.amount), true)}</span></div>
          </button>
        ))}
        {active.length + arrears.length === 0 && <div className="card">No debts yet. Tap <strong>+ Add debt</strong> to start.</div>}
      </>}

      {tab === 'done' && (done.length ? done.map(a => (
        <button key={a.id} type="button" className="card row" onClick={() => open(a.id)} style={{ border: 0, textAlign: 'left', cursor: 'pointer' }}>
          <span><span className="struck" style={{ fontSize: 16 }}>{a.name}</span><div className="small">{m(baseOf(a))} paid off{a.history.length ? ' · ' + a.history[a.history.length - 1].date : ''}</div></span>
          <span className="pill p-flex">Paid off</span>
        </button>
      )) : <div className="card">Nothing here yet. Your first paid-off debt lands here.</div>)}
    </>
  );
}
