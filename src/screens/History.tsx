import { useState } from 'react';
import type { State } from '../types';
import { type Setter, TopBar, useMoney } from '../ui';
import { SheetTable } from '../sheet';
import { catOf } from '../spend';
import { MonthSheet, monthWindow } from './Budget';

const dShort = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Balance of a debt on a date: the last recorded balance on or before it. */
function balanceOn(h: { date: string; balance: number }[], iso: string, fallback: number) {
  let b: number | null = null;
  for (const x of [...h].sort((a, c) => a.date.localeCompare(c.date))) if (x.date <= iso) b = Math.abs(x.balance);
  return b ?? (h.length ? Math.abs(h[0].balance) : fallback);
}

/** History: pick a month and see what you paid where, what you spent and what came in. */
export default function History({ state, set, open, close }: { state: State; set: Setter; open: (id: string) => void; close?: () => void }) {
  const m = useMoney(state);
  const dates = [...(state.payments ?? []).map(p => p.date), ...(state.spends ?? []).map(s => s.date), ...state.incomes.flatMap(i => (i.received ?? []).map(r => r.date)), ...state.accounts.flatMap(a => a.history.map(h => h.date))];
  const now = new Date(); const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const months = [...new Set([cur, ...dates.map(d => d.slice(0, 7))])].sort().reverse();
  const [ym, setYm] = useState(cur);
  const [y, mo] = ym.split('-').map(Number);
  const w = monthWindow(y, mo - 1);
  const inM = (d: string) => d >= w.startIso && d < w.endIso;
  const name = (item: string) => { const [id, part] = item.split(':'); const a = state.accounts.find(x => x.id === id); return (a?.name ?? 'Deleted account') + (part === 'arrears' ? ' arrears' : ''); };
  const pays = (state.payments ?? []).filter(p => inM(p.date)).sort((a, b) => a.date.localeCompare(b.date));
  const spends = (state.spends ?? []).filter(s => inM(s.date)).sort((a, b) => a.date.localeCompare(b.date));
  const got = state.incomes.flatMap(i => (i.received ?? []).filter(r => inM(r.date)).map(r => ({ ...r, name: i.name }))).sort((a, b) => a.date.localeCompare(b.date));
  const tIn = got.reduce((t, x) => t + x.amount, 0), tPaid = pays.reduce((t, x) => t + x.amount, 0), tSpent = spends.reduce((t, x) => t + x.amount, 0);
  void tIn;
  const lastDay = new Date(w.end.getTime() - 86400000); const lastIso = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`;
  const dayBefore = new Date(w.start.getTime() - 86400000); const beforeIso = `${dayBefore.getFullYear()}-${String(dayBefore.getMonth() + 1).padStart(2, '0')}-${String(dayBefore.getDate()).padStart(2, '0')}`;
  const debts = state.accounts.filter(a => a.kind === 'debt' && a.history.length).map(a => {
    const start = balanceOn(a.history, beforeIso, Math.abs(a.balance)), end = balanceOn(a.history, lastIso, Math.abs(a.balance));
    const paid = pays.filter(p => p.item === a.id).reduce((t, p) => t + p.amount, 0);
    return { a, start, end, paid };
  }).filter(d => d.start > 0.005 || d.end > 0.005 || d.paid > 0);
  const byItem = new Map<string, number>(); for (const p of pays) byItem.set(p.item, (byItem.get(p.item) ?? 0) + p.amount);
  const monthName = (k: string) => { const [yy, mm] = k.split('-').map(Number); return new Date(yy, mm - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };

  return (
    <>
      <TopBar title="History" onBack={close} right={<select className="view-select" aria-label="Month" value={ym} onChange={e => setYm(e.target.value)}>{months.map(k => <option key={k} value={k}>{monthName(k)}</option>)}</select>} />
      <MonthSheet state={state} set={set} open={open} view="monthly" w={w} past={ym !== cur} />
      <div className="sheet-title" style={{ marginTop: 8 }}><span>The details for {monthName(ym)}</span></div>
      <div className="sheet-grid">
        <SheetTable title="Debt balances" cols={[{ label: 'Debt' }, { label: 'Start', right: true }, { label: 'End', right: true }, { label: 'Down by', right: true }]}
          rows={debts.map(d => ({ key: d.a.id, cells: [d.a.name, m(d.start), m(d.end), <strong style={{ color: d.start - d.end > 0.5 ? 'var(--green)' : d.end - d.start > 0.5 ? 'var(--neg)' : undefined }}>{d.start - d.end > 0.5 ? m(d.start - d.end) : d.end - d.start > 0.5 ? '+' + m(d.end - d.start) : '–'}</strong>] }))}
          total={['Total', m(debts.reduce((t, d) => t + d.start, 0)), m(debts.reduce((t, d) => t + d.end, 0)), m(debts.reduce((t, d) => t + d.start - d.end, 0))]}
          empty="No debt balances recorded for this month." />
        <SheetTable title="Paid to (totals)" cols={[{ label: 'Paid to' }, { label: 'Times', right: true }, { label: 'Total', right: true }]}
          rows={[...byItem.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, cells: [name(k), String(pays.filter(p => p.item === k).length), <strong>{m(v)}</strong>] }))}
          total={['Total', String(pays.length), m(tPaid)]} empty="No payments ticked off this month." />
      </div>
      <SheetTable title="Payments made" cols={[{ label: 'Date' }, { label: 'To' }, { label: 'Mode', hideSm: true }, { label: 'Amount', right: true }]}
        rows={pays.map(p => ({ key: p.id, cells: [dShort(p.date), name(p.item), p.mode === 'attack' ? 'Attack' : 'Normal', m(p.amount)] }))} total={['', 'Total', '', m(tPaid)]} empty="Nothing paid yet this month. Tick payments off on Pay day." />
      <div className="sheet-grid">
        <SheetTable title="Spending" cols={[{ label: 'Date' }, { label: 'What' }, { label: 'Amount', right: true }]}
          rows={spends.map(s => ({ key: s.id, cells: [dShort(s.date), <span>{catOf(s.cat).icon} {s.note || catOf(s.cat).label}</span>, m(s.amount)] }))} total={['', 'Total', m(tSpent)]} empty="No spending logged this month." />
        <SheetTable title="Money in" cols={[{ label: 'Date' }, { label: 'From' }, { label: 'Amount', right: true }]}
          rows={got.map((g, i) => ({ key: g.date + i, cells: [dShort(g.date), g.name, m(g.amount)] }))} total={['', 'Total', m(tIn)]} empty="Tap “Got paid” on your income (Budget) to record money in." />
      </div>
    </>
  );
}
