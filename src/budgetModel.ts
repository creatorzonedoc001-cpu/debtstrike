import type { ReactNode } from 'react';
import type { Account, Cycle, State } from './types';
import { countsInBudget, paidIn, planCompare, receivedIn, type Window } from './budget';
import { linesFrom, minFor } from './engine';
import { convert } from './money';
import { tipsFor } from './tips';
import { SPEND_CATS } from './spend';

export type Status = 'paid' | 'over' | 'part' | 'due' | 'todo' | 'got' | 'short' | 'varies' | 'nc' | 'paused' | 'set';
export interface Row { id: string; name: string; sub?: string; planned: number; actual: number | null; status: Status; tip?: string; accId?: string }
export interface Section { num: string; key: string; title: string; rows: Row[]; income?: boolean; star?: boolean; empty?: ReactNode }
export const STATUS: Record<Status, [string, string]> = {
  paid: ['Paid', 'var(--green)'], over: ['Over', 'var(--neg)'], part: ['Part paid', 'var(--amber)'], due: ['Due', 'var(--amber)'], todo: ['To pay', 'var(--mu)'],
  got: ['Received', 'var(--green)'], short: ['Still to come', 'var(--amber)'], varies: ['Varies', 'var(--amber)'], nc: ['Not counted', 'var(--mu)'], paused: ['Paused', 'var(--mu)'], set: ['Set aside', 'var(--mu)'],
};


export function status(planned: number, actual: number, a?: Account, w?: Window): Status {
  if (planned <= 0.005 && actual <= 0.005) return 'todo';
  if (actual > planned + 0.5) return 'over';
  if (actual >= planned - 0.5) return 'paid';
  if (actual > 0.005) return 'part';
  if (a?.dueDay && w) { const d = new Date(w.start.getFullYear(), w.start.getMonth(), a.dueDay); if (d >= w.start && d < w.end) return 'due'; }
  return 'todo';
}

/** The budget in sections (income, bills, spending, savings, debts, strike, me money) for one view window. */
export function build(state: State, view: Cycle, w: Window): Section[] {
  const cycle = state.settings.cycle;
  const active = state.plan.active;
  const lines = linesFrom(state.accounts, cycle);
  const { c } = planCompare(state);
  const pays = c.attack.schedule[0]?.pays ?? {};
  const paused = active && state.plan.level === 'extreme' ? state.plan.cutNice : [];
  const due = (a: Account) => a.dueDay ? `due on the ${a.dueDay}` : undefined;

  const income: Row[] = state.incomes.map(i => {
    const planned = countsInBudget(i) ? convert(i.amount, i.freq, view) : 0;
    const got = receivedIn(i, w);
    const st: Status = !countsInBudget(i) ? 'nc' : got >= planned - 0.5 && got > 0 ? 'got' : (i.kind ?? 'fixed') === 'varies' ? 'varies' : 'short';
    return { id: i.id, name: i.name || 'Income', sub: !countsInBudget(i) ? `about ${convert(i.amount, i.freq, view).toFixed(0)} when it comes` : undefined, planned, actual: got, status: st };
  });
  const acc = (a: Account, kind: 'bill' | 'nice'): Row => {
    const isP = kind === 'nice' && paused.includes(a.id);
    const planned = isP ? 0 : convert(a.payment, a.paymentFreq, view);
    const actual = paidIn(state, a.id, w);
    return { id: a.id, accId: a.id, name: a.name || 'Item', sub: due(a), planned, actual, status: isP ? 'paused' : status(planned, actual, a, w), tip: kind === 'bill' ? tipsFor(a.name, a.category)?.tips[0] : undefined };
  };
  const debtRows: Row[] = []; const extraRows: Row[] = [];
  const addDebt = (a: Account, id: string, name: string, payment: number) => {
    const line = lines.find(l => l.id === id);
    const regular = active && line ? convert(minFor(line, state.plan.level, 1), cycle, view) : convert(payment, a.paymentFreq, view);
    const strike = active && line ? convert(Math.max(0, (pays[id] ?? 0) - minFor(line, state.plan.level, 1)), cycle, view) : 0;
    const paid = paidIn(state, id, w);
    const regPaid = Math.min(paid, regular);
    debtRows.push({ id, accId: a.id, name, sub: line ? undefined : 'keep normal', planned: regular, actual: regPaid, status: status(regular, regPaid, a, w), tip: active && line && regular < convert(payment, a.paymentFreq, view) - 0.5 ? 'Lowered by Attack Mode' : undefined });
    if (strike > 0.5) extraRows.push({ id: id + ':x', accId: a.id, name, planned: strike, actual: Math.max(0, paid - regular), status: status(strike, Math.max(0, paid - regular)), tip: 'Strike money: the target debt' });
  };
  for (const a of state.accounts) {
    if (a.kind === 'debt' && Math.abs(a.balance) > 0.005) addDebt(a, a.id, a.name, a.payment);
    if (a.arrears && Math.abs(a.arrears.amount) > 0.005) addDebt(a, a.id + ':arrears', a.name + ' arrears', a.arrears.payment);
  }
  const keep = active ? convert(c.keep, cycle, view) : 0;
  const me: Row[] = [];
  if (state.settings.meMoney) me.push({ id: 'me', name: 'Yours to enjoy', planned: convert(state.settings.meMoney, cycle, view), actual: null, status: 'set' });
  if (keep > 0.5) me.push({ id: 'keep', name: 'Kept from Attack Mode', planned: keep, actual: null, status: 'set', tip: 'Your keep-for-me choice' });
  const sav: Row[] = state.settings.sinking ? [{ id: 'sink', name: 'Sinking funds', sub: 'school, car service, Christmas…', planned: convert(state.settings.sinking, cycle, view), actual: null, status: 'set' }] : [];
  for (const g of state.goals ?? []) {
    if (g.saved >= g.target && !g.perPay) continue;
    const planned = g.saved >= g.target ? 0 : convert(g.perPay ?? 0, cycle, view);
    const actual = (g.history ?? []).filter(h => h.date >= w.startIso && h.date < w.endIso && h.amount > 0).reduce((t, h) => t + h.amount, 0);
    sav.push({ id: 'goal:' + g.id, name: `${g.icon ?? '🎯'} ${g.name}`, sub: `${Math.round(g.saved / (g.target || 1) * 100)}% of goal`, planned, actual, status: g.saved >= g.target ? 'paid' : status(planned, actual) });
  }
  const spendRows: Row[] = [];
  const budgets = state.spendBudget ?? {};
  for (const c of SPEND_CATS) {
    const planned = convert(budgets[c.id] ?? 0, cycle, view);
    const actual = (state.spends ?? []).filter(x => x.cat === c.id && x.date >= w.startIso && x.date < w.endIso).reduce((t, x) => t + x.amount, 0);
    if (planned <= 0 && actual <= 0) continue;
    spendRows.push({ id: 'cat:' + c.id, name: `${c.icon} ${c.label}`, planned, actual, status: planned <= 0 ? 'over' : actual > planned + 0.5 ? 'over' : actual > 0 ? 'part' : 'todo', tip: planned <= 0 ? 'No budget set (Spending page)' : actual > planned ? `${(actual - planned).toFixed(0)} over` : undefined });
  }

  return [
    { num: '1', key: 'income', title: 'Income', rows: income, income: true, empty: 'Add your salary and other income on the Income tab.' },
    { num: '2', key: 'bills', title: 'Fixed bills', rows: state.accounts.filter(a => a.kind === 'bill').map(a => acc(a, 'bill')), empty: 'No fixed bills yet.' },
    { num: '3', key: 'spending', title: 'Everyday & nice-to-have', rows: [...spendRows, ...state.accounts.filter(a => a.kind === 'nice').map(a => acc(a, 'nice'))], empty: 'Set budgets for groceries, fuel and more on the Spending page so the left over is real.' },
    { num: '4', key: 'savings', title: 'Savings & goals', rows: sav, empty: 'Add a savings goal (More → Goals) for school fees, Christmas or emergencies.' },
    { num: '5', key: 'debts', title: 'Debt payments', rows: debtRows, empty: 'No debts. 🎉' },
    { num: '★', key: 'extra', title: 'Extra toward debt', rows: extraRows, star: true, empty: active ? 'No strike money this period.' : 'Switch on Attack Mode (Plan tab) to send extra to one debt at a time.' },
    { num: '6', key: 'me', title: 'Me money', rows: me, empty: 'Set your me money in Settings. It is protected in every plan.' },
  ];
}

