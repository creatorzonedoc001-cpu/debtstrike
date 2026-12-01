import { useState } from 'react';
import type { Account, Kind, State } from '../types';
import { CYCLE_LABEL, convert } from '../money';
import { RolePill, type Setter, useMoney } from '../ui';
import { roleOf } from '../engine';
import { SheetTable, SumBoxes, type SRow } from '../sheet';
import { newAccount } from './Accounts';
import Debts from './Debts';

const isInsurance = (a: Account) => /insur|assur|funeral|medical aid|cover/i.test(a.category + ' ' + a.name);

/** Bills & debts: one place to add and change everything. Two tabs: Bills (budget layout) and Debts. */
export default function BillsDebts({ state, set, open, update }: { state: State; set: Setter; open: (id: string) => void; update: () => void }) {
  const [tab, setTab] = useState<'bills' | 'debts'>('bills');
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const add = (kind: Kind, category?: string) => { const a = { ...newAccount(kind), ...(category ? { category } : {}) }; set(s => ({ ...s, accounts: [...s.accounts, a] })); open(a.id); };
  const bills = state.accounts.filter(a => a.kind !== 'debt');
  const debts = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005);
  const perC = (a: Account) => convert(a.payment, a.paymentFreq, cycle);
  const groups = new Map<string, Account[]>();
  for (const a of bills) { const g = a.kind === 'nice' ? 'Nice-to-haves' : isInsurance(a) ? 'Insurance' : (a.category || 'Other'); groups.set(g, [...(groups.get(g) ?? []), a]); }
  const order = [...groups.keys()].sort((a, b) => (a === 'Nice-to-haves' ? 1 : 0) - (b === 'Nice-to-haves' ? 1 : 0) || groups.get(b)!.reduce((t, x) => t + perC(x), 0) - groups.get(a)!.reduce((t, x) => t + perC(x), 0));
  const billTotal = bills.reduce((t, a) => t + perC(a), 0);
  const groupRows = (names: string[]): SRow[] => names.flatMap(g => [
    { key: 'h:' + g, cells: [<strong className="grp">{g}</strong>, '', '', '', <strong className="small">{m(groups.get(g)!.reduce((t, x) => t + perC(x), 0))}</strong>], dim: false, hot: false },
    ...groups.get(g)!.map(a => ({ key: a.id, onClick: () => open(a.id), cells: [<span>{a.name || 'New bill'}</span>, `${m(a.payment)}`, CYCLE_LABEL[a.paymentFreq], a.paymentFreq === 'monthly' ? (a.dueDay ? `${a.dueDay}${['th', 'st', 'nd', 'rd'][a.dueDay % 10 > 3 || [11, 12, 13].includes(a.dueDay) ? 0 : a.dueDay % 10]}` : <span style={{ color: 'var(--amber)' }}>set</span>) : '–', m(perC(a))] })),
  ]);
  const half = Math.ceil(order.length / 2);
  const cols = [{ label: 'Bill' }, { label: 'Amount', right: true }, { label: 'Every' }, { label: 'Due' }, { label: `Per ${per}`, right: true }];

  return (
    <>
      <div className="page-head">
        <div><h1>Bills &amp; debts</h1><div className="sub">Add and change everything here. Budget, Pay day and Progress use these.</div></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn soft small" onClick={() => add('bill')}>+ Add bill</button>
          <button type="button" className="btn primary small" onClick={() => add('debt')}>+ Add debt</button>
          <button type="button" className="btn dark small" onClick={update}>Update balances</button>
        </div>
      </div>
      <div className="seg-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'bills'} onClick={() => setTab('bills')}>Bills <span className="small">· {bills.length} · {m(billTotal)}/{per}</span></button>
        <button type="button" role="tab" aria-selected={tab === 'debts'} onClick={() => setTab('debts')}>Debts <span className="small">· {debts.length} · owe {m(debts.reduce((t, a) => t + Math.abs(a.balance), 0))}</span></button>
      </div>

      {tab === 'bills' && <>
        <SumBoxes items={[
          { label: `Bills per ${per}`, value: m(billTotal) },
          { label: 'Per month', value: m(bills.reduce((t, a) => t + convert(a.payment, a.paymentFreq, 'monthly'), 0)) },
          { label: 'Insurance', value: m(bills.filter(isInsurance).reduce((t, a) => t + perC(a), 0)), sub: `per ${per}` },
          { label: 'Nice-to-haves', value: m(bills.filter(a => a.kind === 'nice').reduce((t, a) => t + perC(a), 0)), sub: `per ${per} · easy to pause` },
        ]} />
        <div className="sheet-grid two">
          <SheetTable title="Bills" cols={cols} rows={groupRows(order.slice(0, half))} empty="No bills yet." action={<button type="button" className="link" onClick={() => add('bill')}>+ Add</button>} />
          <SheetTable title="More bills" cols={cols} rows={groupRows(order.slice(half))} total={['Total all bills', '', '', '', m(billTotal)]} empty="–" action={<button type="button" className="link" onClick={() => add('nice')}>+ Nice-to-have</button>} />
        </div>
        <div className="small">Tap a bill to change it, set its due day or see saving tips. Monthly bills are shown per {per} so you can see what to put away each pay day.</div>
      </>}

      {tab === 'debts' && <>
        <DebtsList state={state} open={open} m={m} />
        <Debts state={state} set={set} open={open} update={update} embedded />
      </>}
    </>
  );
}

function DebtsList({ state, open, m }: { state: State; open: (id: string) => void; m: (n: number) => string }) {
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const debts = state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005);
  const groups = new Map<string, Account[]>();
  for (const a of debts) groups.set(a.category || 'Other', [...(groups.get(a.category || 'Other') ?? []), a]);
  const attackText = (a: Account) => {
    const r = roleOf(a);
    if (r === 'lower') return a.lowerBy ? `R${a.lowerBy} less` : a.minimum && a.minimum < a.payment ? `down to ${m(a.minimum)}` : 'set minimum';
    return '';
  };
  const rows: SRow[] = [...groups.entries()].flatMap(([g, list]) => [
    { key: 'h:' + g, cells: [<strong className="grp">{g}</strong>, '', '', '', '', ''] },
    ...list.map(a => ({ key: a.id, onClick: () => open(a.id), cells: [
      <strong>{a.name}</strong>, m(Math.abs(a.balance)), m(convert(a.payment, a.paymentFreq, cycle)),
      a.minimum && a.minimum < a.payment ? m(convert(a.minimum, a.paymentFreq, cycle)) : <span style={{ color: roleOf(a) === 'fixed' ? 'var(--mu)' : 'var(--amber)' }}>{roleOf(a) === 'fixed' ? 'fixed' : '?'}</span>,
      a.apr ? a.apr + '%' : <span style={{ color: 'var(--amber)' }}>add</span>,
      <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}><RolePill role={roleOf(a)} />{attackText(a) && <span className="small">{attackText(a)}</span>}</span>,
    ] })),
  ]);
  return (
    <SheetTable title="Your debts" cols={[{ label: 'Debt' }, { label: 'Owe', right: true }, { label: `Pays / ${per}`, right: true }, { label: 'Min', right: true, hideSm: true }, { label: 'Rate', right: true, hideSm: true }, { label: 'In Attack', right: true }]}
      rows={rows} empty="No debts yet. Tap + Add debt."
      foot={<div className="small" style={{ padding: '6px 2px', lineHeight: 1.5 }}>Tap a debt to change its balance, minimum, interest and what Attack may do with it. <span style={{ color: 'var(--amber)' }}>?</span> = minimum not known yet (look on the statement).</div>} />
  );
}
