import { useState } from 'react';
import type { Cycle, State } from '../types';
import { receivedIn, viewWindow, type Window } from '../budget';
import { build, type Row, type Section } from '../budgetModel';
import { ModeSwitch, type Setter, useMoney } from '../ui';
import { activateAttack, backToNormal } from '../parts';
import { newAccount } from './Accounts';
import IncomeCard from './Income';
import { catOf } from '../spend';
import { Diff, HBars, SheetTable, SumBoxes, type SRow } from '../sheet';

type View = Cycle | 'year' | `m:${string}`;
const VIEW_LABEL: Record<string, string> = { weekly: 'This week', fortnightly: 'These 2 weeks', monthly: 'This month', year: 'This year' };

export function sectionTotals(secs: Section[]) {
  const t = (k: string, f: 'planned' | 'actual') => secs.find(s => s.key === k)!.rows.reduce((a, r) => a + (f === 'planned' ? r.planned : r.actual ?? (k === 'savings' || k === 'me' ? r.planned : 0)), 0);
  const both = (k: string) => ({ p: t(k, 'planned'), a: t(k, 'actual') });
  const income = both('income');
  const expenses = { p: t('bills', 'planned') + t('spending', 'planned') + t('me', 'planned'), a: t('bills', 'actual') + t('spending', 'actual') + t('me', 'actual') };
  const savings = both('savings');
  const debts = { p: t('debts', 'planned') + t('extra', 'planned'), a: t('debts', 'actual') + t('extra', 'actual') };
  const left = { p: income.p - expenses.p - savings.p - debts.p, a: income.a - expenses.a - savings.a - debts.a };
  return { income, expenses, savings, debts, left };
}

export default function Budget({ state, set, open, update }: { state: State; set: Setter; open: (id: string) => void; update: () => void }) {
  const [view, setView] = useState<View>(state.settings.cycle);
  if (view === 'year') return <><BudgetHead state={state} setS={set} view={view} setView={setView} update={update} /><YearView state={state} /></>;
  const isPast = view.startsWith('m:');
  const w = isPast ? monthWindow(+view.slice(2, 6), +view.slice(7, 9) - 1) : viewWindow(state, view as Cycle);
  return (
    <>
      <BudgetHead state={state} setS={set} view={view} setView={setView} update={update} w={w} />
      <MonthSheet state={state} set={set} open={open} view={isPast ? 'monthly' : view as Cycle} w={w} past={isPast} />
    </>
  );
}

/** Everything for one period on one screen: money in, paid, still to pay, spent, left. Used by Budget and History. */
export function MonthSheet({ state, set, open, view, w, past }: { state: State; set: Setter; open: (id: string) => void; view: Cycle; w: Window; past?: boolean }) {
  const [editIncome, setEditIncome] = useState(false);
  const m = useMoney(state);
  const secs = build(state, view, w);
  const sec = (k: string) => secs.find(s => s.key === k)!;
  const T = sectionTotals(secs);
  const add = (kind: 'bill' | 'nice') => { const a = newAccount(kind); set(st => ({ ...st, accounts: [...st.accounts, a] })); open(a.id); };
  const cols = [{ label: 'Item' }, { label: past ? 'Planned' : 'To pay', right: true }, { label: 'Paid', right: true }, { label: past ? 'Difference' : 'Still to pay', right: true }];
  const rowsOf = (rows: Row[], income = false): SRow[] => rows.map(r => {
    const act = r.actual ?? 0; const open_ = Math.max(0, r.planned - act);
    return {
      key: r.id, onClick: r.accId ? () => open(r.accId!) : undefined, dim: r.status === 'paused' || r.status === 'nc',
      cells: [
        <span>{r.name}{r.sub && <span className="small"> · {r.sub}</span>}</span>,
        <span className="planned">{r.planned ? m(r.planned) : '–'}</span>,
        r.actual === null ? <span className="small">–</span> : act > 0 ? <strong style={{ color: 'var(--green)' }}>{act >= r.planned - 0.5 && r.planned > 0 ? '✓ ' : ''}{m(act)}</strong> : <span className="small">–</span>,
        past ? (r.actual === null ? <span className="small">–</span> : <Diff v={income ? act - r.planned : r.planned - act} m={m} />) : income ? (open_ > 0.5 ? <span>{m(open_)}</span> : <span style={{ color: 'var(--green)' }}>{act > r.planned + 0.5 ? '+' + m(act - r.planned) : 'in'}</span>) : r.actual === null ? <span className="small">set aside</span> : open_ > 0.5 ? <strong>{m(open_)}</strong> : act > r.planned + 0.5 ? <span style={{ color: 'var(--neg)' }}>over {m(act - r.planned)}</span> : <span style={{ color: 'var(--green)' }}>done</span>,
      ],
    };
  });
  const tot = (rows: Row[], income = false) => {
    const p = rows.reduce((a, r) => a + r.planned, 0), act = rows.reduce((a, r) => a + (r.actual ?? 0), 0);
    const open_ = rows.reduce((a, r) => a + (r.actual === null ? 0 : Math.max(0, r.planned - (r.actual ?? 0))), 0);
    return ['Total', m(p), m(act), past ? <Diff v={income ? act - p : p - act} m={m} /> : m(open_)];
  };
  const incomeRows = sec('income').rows;
  const isIns = (r: Row) => { const a = state.accounts.find(x => x.id === r.accId); return !!a && /insur|assur|funeral|medical aid|cover/i.test(a.category + ' ' + a.name); };
  const billRows = sec('bills').rows.filter(r => !isIns(r));
  const insRows = sec('bills').rows.filter(isIns);
  const spendRows = [...sec('spending').rows, ...sec('me').rows];
  const debtRows = [...sec('debts').rows, ...sec('extra').rows.map(r => ({ ...r, name: '★ ' + r.name + ' · strike' }))];
  const outRows = [...billRows, ...insRows, ...spendRows, ...sec('savings').rows, ...debtRows];
  const gotIn = incomeRows.reduce((a, r) => a + (r.actual ?? 0), 0);
  const paidSoFar = outRows.reduce((a, r) => a + (r.actual ?? 0), 0);
  const stillToPay = outRows.reduce((a, r) => a + (r.actual === null ? r.planned : Math.max(0, r.planned - (r.actual ?? 0))), 0);
  const moneyIn = Math.max(gotIn, T.income.p);
  const left = moneyIn - paidSoFar - stillToPay;
  const spentBars = [...billRows, ...sec('spending').rows].map(r => ({ label: r.name, value: (r.actual ?? 0) > 0 ? r.actual! : past ? 0 : r.planned, color: r.id.startsWith('cat:') ? catOf(r.id.slice(4)).color : '#38BDF8' })).sort((a, b) => b.value - a.value).slice(0, 12);
  const anyActual = outRows.some(r => (r.actual ?? 0) > 0);
  const sumOf = (rows: Row[]) => ({ p: rows.reduce((a, r) => a + r.planned, 0), a: rows.reduce((a, r) => a + (r.actual ?? 0), 0) });
  const summary: [string, { p: number; a: number }, boolean][] = [['Money in', T.income, true], ['Bills', sumOf(billRows), false], ['Insurance', sumOf(insRows), false], ['Debts', T.debts, false], ['Savings & goals', T.savings, false], ['Spending & me', sumOf(spendRows), false]];

  return (
    <>
      <SumBoxes items={[
        { label: 'Money in', value: m(moneyIn), sub: gotIn ? <>received {m(gotIn)}</> : 'expected' },
        { label: 'Paid so far', value: m(paidSoFar), sub: 'bills, debts, spending', tone: 'accent' },
        { label: past ? 'Not paid' : 'Still to pay', value: m(stillToPay), sub: past ? 'planned but not logged' : 'rest of this period' },
        { label: 'Left', value: m(left), sub: 'after everything', tone: left < -0.5 ? 'neg' : 'pos' },
      ]} />
      {!past && <div className="small" style={{ color: state.plan.active ? 'var(--accent-text)' : 'var(--mu)', fontWeight: 600 }}>{state.plan.active ? 'Attack Mode is on: debt amounts are the Attack amounts.' : 'Normal mode: debt amounts are your normal payments.'}</div>}

      <div className="sheet-grid">
        <SheetTable title="Money in" cols={[{ label: 'From' }, { label: 'Expected', right: true }, { label: 'Received', right: true }, { label: past ? 'Difference' : 'Still to come', right: true }]} rows={rowsOf(incomeRows, true)} total={tot(incomeRows, true)} empty="Add your income."
          action={!past ? <button type="button" className="link" onClick={() => setEditIncome(v => !v)}>{editIncome ? 'Done' : 'Edit / got paid'}</button> : undefined} />
        {editIncome && <div style={{ gridColumn: '1 / -1' }}><IncomeCard state={state} set={set} view={view} /></div>}
        <SheetTable title="Bills" cols={cols} rows={rowsOf(billRows)} total={tot(billRows)} empty="No bills yet."
          action={!past ? <button type="button" className="link" onClick={() => add('bill')}>+ Add line</button> : undefined} />
        <SheetTable title="Insurance" cols={cols} rows={rowsOf(insRows)} total={tot(insRows)} empty="No insurance yet. Add it on Goals, savings & insurance." />
        <SheetTable title={state.plan.active ? 'Debts · Attack amounts' : 'Debts'} cols={cols} rows={rowsOf(debtRows)} total={tot(debtRows)} empty="No debts." />
        <SheetTable title="Savings & goals" cols={cols} rows={rowsOf(sec('savings').rows)} total={tot(sec('savings').rows)} empty="No savings yet. Add a goal (Goals, savings & insurance)." />
        <SheetTable title="Spending & me money" cols={cols} rows={rowsOf(spendRows)} total={tot(spendRows)} empty="Set budgets for groceries and fuel on the Spending page."
          action={!past ? <button type="button" className="link" onClick={() => add('nice')}>+ Nice-to-have</button> : undefined} />
      </div>
      {past ? (
        <SheetTable title="Summary" cols={[{ label: '' }, { label: 'Planned', right: true }, { label: 'Actual', right: true }, { label: 'Difference', right: true }]}
          rows={summary.map(([n, v, inc]) => ({ key: n, cells: [n, m(v.p), m(v.a), <Diff v={inc ? v.a - v.p : v.p - v.a} m={m} />] }))}
          total={['Left over', m(T.left.p), m(T.left.a), <Diff v={T.left.a - T.left.p} m={m} />]}
          foot={<div className="small" style={{ padding: '6px 2px' }}>Green = better than planned · Red = worse than planned.</div>} />
      ) : (
        <SheetTable title="Summary" cols={[{ label: '' }, { label: 'Plan', right: true }, { label: 'So far', right: true }, { label: 'Still to come', right: true }]}
          rows={summary.map(([n, v]) => ({ key: n, cells: [n, m(v.p), m(v.a), m(Math.max(0, v.p - v.a))] }))}
          total={['Left after everything', m(T.left.p), m(gotIn - paidSoFar), <strong style={{ color: left < -0.5 ? 'var(--neg)' : 'var(--green)' }}>{m(left)}</strong>]}
          foot={<div className="small" style={{ padding: '6px 2px' }}>"So far" fills in when you tap Got paid, tap Paid on Pay day, log spending or import your statement.</div>} />
      )}

      <div className="sheet-grid">
        <HBars title={anyActual ? 'Where my money went' : 'Where my money will go'} items={spentBars} m={m} />
        <NeedsWants secs={secs} income={T.income.p} m={m} />
      </div>
    </>
  );
}

function BudgetHead({ state, setS, view, setView, update, w }: { state: State; setS: Setter; view: View; setView: (v: View) => void; update: () => void; w?: Window }) {
  const range = view === 'year' ? String(new Date().getFullYear()) : view === 'monthly' || view.startsWith('m:') ? w!.start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : `${w!.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${new Date(w!.end.getTime() - 86400000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
  return (
    <div className="page-head">
      <div><h1>Budget</h1><div className="sub">{range}{state.settings.name ? ` · ${state.settings.name}` : ''}</div></div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <label className="sr-only" htmlFor="bview">Show</label>
        <select id="bview" className="view-select" value={view} onChange={e => setView(e.target.value as View)}>
          {Object.keys(VIEW_LABEL).map(v => <option key={v} value={v}>{VIEW_LABEL[v]}</option>)}
          <optgroup label="Past months">{pastMonths(state).map(k => <option key={k} value={'m:' + k}>{new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</option>)}</optgroup>
        </select>
        <ModeSwitch active={state.plan.active} onNormal={() => backToNormal(setS)} onAttack={() => activateAttack(state, setS)} />
        <button type="button" className="btn dark small" onClick={update}>Update balances</button>
      </div>
    </div>
  );
}

/** Past months with any activity (newest first), plus the last 3 months. */
export function pastMonths(state: State): string[] {
  const now = new Date(); const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const ds = [...(state.payments ?? []).map(p => p.date), ...(state.spends ?? []).map(s => s.date), ...state.incomes.flatMap(i => (i.received ?? []).map(r => r.date))].map(d => d.slice(0, 7));
  for (let k = 1; k <= 3; k++) { const d = new Date(now.getFullYear(), now.getMonth() - k, 1); ds.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  return [...new Set(ds)].filter(k => k < cur).sort().reverse();
}

/** Needs / Wants / Debt & savings: our version of the 50/30/20 check. */
function NeedsWants({ secs, income, m }: { secs: Section[]; income: number; m: (n: number) => string }) {
  const tot = (k: string, f?: (r: Row) => boolean) => secs.find(s => s.key === k)!.rows.filter(r => !f || f(r)).reduce((t, r) => t + r.planned, 0);
  const isNeed = (r: Row) => r.id.startsWith('cat:') ? catOf(r.id.slice(4)).need : false;
  const needs = tot('bills') + tot('spending', isNeed);
  const wants = tot('spending', r => !isNeed(r)) + tot('me');
  const debt = tot('debts') + tot('extra') + tot('savings');
  if (income <= 0) return null;
  const rows: [string, number, number, string, string][] = [
    ['Needs', needs, 50, '#38BDF8', 'bills, groceries, fuel'],
    ['Wants', wants, 30, '#A78BFA', 'nice-to-haves, takeaways, me money'],
    ['Debt & savings', debt, 20, '#FF6A2B', 'debt, strike money, goals'],
  ];
  return (
    <section className="sheet-block">
      <div className="sheet-title"><span>Needs · Wants · Debt</span><span className="small">guide 50 / 30 / 20</span></div>
      <div className="col" style={{ gap: 10, padding: '4px 2px' }}>
        {rows.map(([n, v, g, col, sub]) => {
          const pct = v / income * 100; const ok = n === 'Debt & savings' ? pct >= g : pct <= g;
          return (
            <div key={n} className="col" style={{ gap: 4 }}>
              <div className="row" style={{ fontSize: 14 }}><span><strong>{n}</strong> <span className="small">· {sub}</span></span><strong style={{ color: ok ? 'var(--green)' : 'var(--amber)' }}>{Math.round(pct)}%</strong></div>
              <div style={{ position: 'relative', height: 8, borderRadius: 4, background: 'var(--s2)' }}><div style={{ width: Math.min(100, pct) + '%', height: 8, borderRadius: 4, background: col }} /><span style={{ position: 'absolute', left: g + '%', top: -3, width: 2, height: 14, background: 'var(--tx)', opacity: .7 }} /></div>
              <div className="small">{m(v)} · guide {n === 'Debt & savings' ? 'at least' : 'up to'} {g}%</div>
            </div>
          );
        })}
        <div className="small" style={{ lineHeight: 1.45 }}>Income {m(income)}. While paying off debt, a high "Debt & savings" share is good.</div>
      </div>
    </section>
  );
}

export function monthWindow(y: number, i: number): Window {
  const start = new Date(y, i, 1), end = new Date(y, i + 1, 1);
  const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  return { start, end, startIso: f(start), endIso: f(end) };
}

/** Year: month by month (actual), money in vs out chart, spending by category per month. */
export function YearView({ state }: { state: State }) {
  const m = useMoney(state);
  const y = new Date().getFullYear(); const nowM = new Date().getMonth();
  const months = Array.from({ length: 12 }, (_, i) => {
    const w = monthWindow(y, i);
    const secs = build(state, 'monthly', w);
    const T = sectionTotals(secs);
    const got = state.incomes.reduce((a, inc) => a + receivedIn(inc, w), 0);
    const debtPaid = (state.payments ?? []).filter(p => p.date >= w.startIso && p.date < w.endIso && state.accounts.find(a => a.id === p.item.split(':')[0])?.kind === 'debt' || p.item.includes(':arrears') && p.date >= w.startIso && p.date < w.endIso).reduce((a, p) => a + p.amount, 0);
    const billsPaid = (state.payments ?? []).filter(p => p.date >= w.startIso && p.date < w.endIso && !p.item.includes(':') && state.accounts.find(a => a.id === p.item)?.kind !== 'debt').reduce((a, p) => a + p.amount, 0);
    const spent = (state.spends ?? []).filter(p => p.date >= w.startIso && p.date < w.endIso).reduce((a, p) => a + p.amount, 0);
    const saved = (state.goals ?? []).reduce((a, g) => a + (g.history ?? []).filter(h => h.date >= w.startIso && h.date < w.endIso && h.amount > 0).reduce((b, h) => b + h.amount, 0), 0);
    const cats: Record<string, number> = {};
    for (const s of state.spends ?? []) if (s.date >= w.startIso && s.date < w.endIso) cats[s.cat] = (cats[s.cat] ?? 0) + s.amount;
    for (const p of state.payments ?? []) if (p.date >= w.startIso && p.date < w.endIso) { const a = state.accounts.find(x => x.id === p.item.split(':')[0]); if (a && a.kind !== 'debt') cats['acc:' + a.category] = (cats['acc:' + a.category] ?? 0) + p.amount; }
    return { i, name: w.start.toLocaleDateString(undefined, { month: 'long' }), short: w.start.toLocaleDateString(undefined, { month: 'short' }), planIn: T.income.p, got, expenses: billsPaid + spent, saved, debtPaid, left: got - billsPaid - spent - saved - debtPaid, cats, any: got + billsPaid + spent + saved + debtPaid > 0 };
  });
  const sum = (f: (x: typeof months[0]) => number) => months.reduce((a, x) => a + f(x), 0);
  const withData = months.filter(x => x.any).length || 1;
  const catKeys = [...new Set(months.flatMap(x => Object.keys(x.cats)))];
  const catName = (k: string) => k.startsWith('acc:') ? k.slice(4) : catOf(k).label;
  const max = Math.max(1, ...months.map(x => Math.max(x.got || x.planIn, x.expenses + x.debtPaid)));
  return (
    <>
      <SumBoxes items={[
        { label: 'Total money in', value: m(sum(x => x.got)) },
        { label: 'Total spent', value: m(sum(x => x.expenses)) },
        { label: 'Debt paid', value: m(sum(x => x.debtPaid)), tone: 'accent' },
        { label: 'Total left over', value: m(sum(x => x.left)), tone: sum(x => x.left) < 0 ? 'neg' : 'pos' },
      ]} />
      <div className="sheet-grid">
        <SheetTable title="Month by month (actual)" cols={[{ label: 'Month' }, { label: 'Income', right: true }, { label: 'Expenses', right: true }, { label: 'Saved', right: true, hideSm: true }, { label: 'Debt paid', right: true }, { label: 'Left over', right: true }]}
          rows={months.map(x => ({ key: x.name, dim: x.i > nowM, hot: x.i === nowM, cells: [x.name, x.got ? m(x.got) : '–', x.expenses ? m(x.expenses) : '–', x.saved ? m(x.saved) : '–', x.debtPaid ? m(x.debtPaid) : '–', x.any ? <strong style={{ color: x.left < 0 ? 'var(--neg)' : 'var(--green)' }}>{m(x.left)}</strong> : '–'] }))}
          total={['Total', m(sum(x => x.got)), m(sum(x => x.expenses)), m(sum(x => x.saved)), m(sum(x => x.debtPaid)), m(sum(x => x.left))]}
          foot={<div className="small" style={{ padding: '6px 2px' }}>Monthly average: in {m(sum(x => x.got) / withData)}, out {m(sum(x => x.expenses) / withData)} (months with data only).</div>} />
        <section className="sheet-block">
          <div className="sheet-title"><span>Money in vs money out</span><span className="small"><span style={{ color: '#8FB8FF' }}>■</span> in · <span style={{ color: 'var(--orange)' }}>■</span> out</span></div>
          <div className="year-bars">
            {months.map(x => (
              <div key={x.i} className="yb" style={{ opacity: x.i > nowM ? .4 : 1 }}>
                <div className="yb-col"><i style={{ height: ((x.got || 0) / max * 100) + '%', background: '#8FB8FF' }} /><i style={{ height: ((x.expenses + x.debtPaid) / max * 100) + '%', background: 'var(--orange)' }} /></div>
                <span className="small" style={{ fontWeight: x.i === nowM ? 700 : 400 }}>{x.short}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
      <SheetTable title="Spending by category (actual)" cols={[{ label: 'Category' }, ...months.map(x => ({ label: x.short, right: true, hideSm: x.i < nowM - 2 || x.i > nowM })), { label: 'Total', right: true }, { label: 'Average', right: true, hideSm: true }]}
        rows={catKeys.map(k => ({ key: k, cells: [catName(k), ...months.map(x => x.cats[k] ? m(x.cats[k]) : '–'), <strong>{m(sum(x => x.cats[k] ?? 0))}</strong>, m(sum(x => x.cats[k] ?? 0) / withData)] }))}
        total={['Total', ...months.map(x => m(Object.values(x.cats).reduce((a, b) => a + b, 0))), m(sum(x => Object.values(x.cats).reduce((a, b) => a + b, 0))), m(sum(x => Object.values(x.cats).reduce((a, b) => a + b, 0)) / withData)]}
        empty="Your spending by category shows here as you log spending, pay bills or import statements." />
    </>
  );
}
