import type { Account, Cycle, Income, PaymentLog, State } from './types';

export const countsInBudget = (i: Income) => (i.kind ?? 'fixed') === 'fixed' ? i.count !== false : !!i.count;
import { convert } from './money';
import { compare, linesFrom, minFor, roleOf } from './engine';

export interface Group { title: string; items: { acc: Account; amount: number }[]; total: number }

export function groupBy(accs: Account[], cycle: Cycle, amountOf: (a: Account) => number): Group[] {
  const map = new Map<string, Group>();
  for (const a of accs) {
    const g = map.get(a.category || 'Other') ?? { title: a.category || 'Other', items: [], total: 0 };
    const amount = convert(amountOf(a), a.paymentFreq, cycle);
    g.items.push({ acc: a, amount }); g.total += amount;
    map.set(g.title, g);
  }
  return [...map.values()].sort((x, y) => y.total - x.total);
}

/** Money per period the plan puts on debt beyond normal payments (extra + paused nice-to-haves). */
export function planExtra(state: State): number {
  const cycle = state.settings.cycle;
  const nice = state.plan.level === 'extreme' ? state.accounts.filter(a => a.kind === 'nice' && state.plan.cutNice.includes(a.id)).reduce((s, a) => s + convert(a.payment, a.paymentFreq, cycle), 0) : 0;
  return Math.max(0, state.plan.extra || 0) + nice;
}

/** Which budget period (1 = this one) a date falls in. */
export function stepOf(dateIso: string, cycle: Cycle, from = new Date()): number {
  const d = new Date(dateIso + 'T12:00:00');
  const f = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  if (cycle === 'monthly') return Math.max(1, (d.getFullYear() - f.getFullYear()) * 12 + d.getMonth() - f.getMonth() + 1);
  const days = Math.floor((d.getTime() - f.getTime()) / 86400000);
  return Math.max(1, Math.floor(days / (cycle === 'weekly' ? 7 : 14)) + 1);
}

export function planOpts(state: State) {
  const lumps: Record<number, number> = {};
  for (const o of state.plan.onceOffs ?? []) { const k = stepOf(o.date, state.settings.cycle); lumps[k] = (lumps[k] ?? 0) + Math.max(0, o.amount || 0); }
  return { priority: state.plan.priority ?? 'snowball', order: state.plan.customOrder ?? [], lumps, keep: state.plan.keep };
}

export function planCompare(state: State) {
  const lines = linesFrom(state.accounts, state.settings.cycle);
  return { lines, c: compare(lines, state.plan.level, planExtra(state), state.settings.cycle, planOpts(state)) };
}

/** Per-line payment this period in Attack Mode (per budget cycle), when the plan is active. */
export function attackPayments(state: State): Record<string, number> | null {
  if (!state.plan.active) return null;
  const { c } = planCompare(state);
  return c.attack.schedule[0]?.pays ?? {};
}

export interface Summary {
  cycle: Cycle;
  income: number;
  bills: Group[]; billsTotal: number;
  debts: Group[]; debtsTotal: number;
  protectedTotal: number;
  nice: Group[]; niceTotal: number; nicePaused: number;
  arrearsTotal: number;
  meMoney: number; keep: number; sinking: number; extra: number;
  left: number;
  owed: number; limit: number; available: number;
  missing: Account[];
}

export function summary(state: State, view?: Cycle): Summary {
  const cycle = view ?? state.settings.cycle;
  const accs = state.accounts;
  const income = state.incomes.filter(countsInBudget).reduce((s, i) => s + convert(i.amount, i.freq, cycle), 0);
  const bills = groupBy(accs.filter(a => a.kind === 'bill'), cycle, a => a.payment);
  const plan = state.plan.active ? attackPayments(state) : null;
  const debtAccs = accs.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005).map(a => ({ ...a, balance: Math.abs(a.balance) }));
  const debts = groupBy(debtAccs, cycle, a => plan && plan[a.id] !== undefined ? convert(plan[a.id], state.settings.cycle, a.paymentFreq) : a.payment);
  const niceAccs = accs.filter(a => a.kind === 'nice');
  const paused = state.plan.active && state.plan.level === 'extreme' ? state.plan.cutNice : [];
  const nice = groupBy(niceAccs, cycle, a => paused.includes(a.id) ? 0 : a.payment);
  const nicePaused = niceAccs.filter(a => paused.includes(a.id)).reduce((s, a) => s + convert(a.payment, a.paymentFreq, cycle), 0);
  const arrearsTotal = accs.reduce((s, a) => s + (a.arrears && a.arrears.amount > 0 ? convert(plan && plan[a.id + ':arrears'] !== undefined ? convert(plan[a.id + ':arrears'], state.settings.cycle, a.paymentFreq) : a.arrears.payment, a.paymentFreq, cycle) : 0), 0);
  const billsTotal = bills.reduce((s, g) => s + g.total, 0);
  const debtsTotal = debts.reduce((s, g) => s + g.total, 0);
  const niceTotal = nice.reduce((s, g) => s + g.total, 0);
  const protectedTotal = debtAccs.filter(a => roleOf(a) === 'keep').reduce((s, a) => s + convert(a.payment, a.paymentFreq, cycle), 0);
  // extra is already inside the attack payments when a plan is active
  const extra = state.plan.active ? 0 : 0;
  const keep = state.plan.active ? convert(planCompare(state).c.keep, state.settings.cycle, cycle) : 0;
  const meMoney = convert(state.settings.meMoney, state.settings.cycle, cycle) + keep, sinking = convert(state.settings.sinking, state.settings.cycle, cycle);
  const left = income - billsTotal - debtsTotal - niceTotal - arrearsTotal - meMoney - sinking - extra;
  const owed = debtAccs.reduce((s, a) => s + a.balance, 0) + accs.reduce((s, a) => s + Math.abs(a.arrears?.amount ?? 0), 0);
  const cards = accs.filter(a => a.kind === 'debt' && a.limit);
  const limit = cards.reduce((s, a) => s + (a.limit ?? 0), 0);
  const available = cards.reduce((s, a) => s + Math.max(0, (a.limit ?? 0) - Math.abs(a.balance)), 0);
  const missing = debtAccs.filter(a => !a.payment);
  return { cycle, income, bills, billsTotal, debts, debtsTotal, protectedTotal, nice, niceTotal, nicePaused, arrearsTotal, meMoney, keep, sinking, extra, left, owed, limit, available, missing };
}

/* ---------------- Pay day ---------------- */

const DAY = 86400000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const atDay = (y: number, mo: number, day: number) => new Date(y, mo, Math.min(day, new Date(y, mo + 1, 0).getDate()));
export const RANK: Record<Cycle, number> = { weekly: 1, fortnightly: 2, monthly: 3 };
export const defaultPayDay = (cycle: Cycle) => cycle === 'monthly' ? 25 : 5;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface Window { start: Date; end: Date; startIso: string; endIso: string }
/** The pay period that contains `today`: from the last pay day up to (not including) the next one. */
export function payWindow(cycle: Cycle, payDay: number | undefined, today = new Date()): Window {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const pd = payDay ?? defaultPayDay(cycle);
  let start: Date, end: Date;
  if (cycle === 'monthly') {
    start = atDay(t.getFullYear(), t.getMonth(), pd);
    if (start > t) start = atDay(t.getFullYear(), t.getMonth() - 1, pd);
    end = atDay(start.getFullYear(), start.getMonth() + 1, pd);
  } else {
    const len = cycle === 'weekly' ? 7 : 14;
    const anchor = new Date(2024, 0, 1 + ((pd - 1 + 7) % 7)); // first pay weekday of 2024
    const n = Math.floor((t.getTime() - anchor.getTime()) / (len * DAY));
    start = new Date(anchor.getTime() + n * len * DAY); start = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + len);
  }
  return { start, end, startIso: iso(start), endIso: iso(end) };
}
/** Calendar window for the budget views (week / 2 weeks follow your pay day, month is the calendar month). */
export function viewWindow(state: State, view: Cycle, today = new Date()): Window {
  if (view === 'monthly') { const s = new Date(today.getFullYear(), today.getMonth(), 1), e = new Date(today.getFullYear(), today.getMonth() + 1, 1); return { start: s, end: e, startIso: iso(s), endIso: iso(e) }; }
  const pd = state.settings.cycle === 'monthly' ? 5 : state.settings.payDay;
  return payWindow(view, pd, today);
}
const inWin = (dIso: string, w: Window) => dIso >= w.startIso && dIso < w.endIso;

/** Next date on/after `from` with this day of the month. */
function dueDate(day: number, w: Window): Date | null {
  for (let k = -1; k <= 1; k++) { const d = atDay(w.start.getFullYear(), w.start.getMonth() + k, day); if (d >= w.start && d < w.end) return d; }
  return null;
}
function nextDue(day: number, after: Date): Date { let d = atDay(after.getFullYear(), after.getMonth(), day); if (d < after) d = atDay(after.getFullYear(), after.getMonth() + 1, day); return d; }

export interface PayItem {
  id: string;              // account id, or id:arrears
  accId: string;
  name: string;
  group: 'debt' | 'bill' | 'nice';
  owed?: number;
  normal: number;          // pay this pay day in Normal mode
  attack: number;          // pay this pay day in Attack mode
  base: number;            // regular part in Attack (without strike money)
  strike: number;          // strike money on top (Attack)
  due: boolean;            // regular payment due in this pay period
  dueOn?: Date;            // its due date (this period, or the next one when not due now)
  noDueDay: boolean;
  role?: string;
  paused?: boolean;
  target?: boolean;
  paid: number;            // logged this period
  regular: number;         // its own regular payment (own frequency)
  acc?: Account;
}

/** The pay day the Pay day screen is about: today if it is pay day, otherwise the next one. which='last' gives the one before. */
export function payDayWindow(state: State, which: 'next' | 'last' = 'next', today = new Date()): Window {
  const cycle = state.settings.cycle;
  const cur = payWindow(cycle, state.settings.payDay, today);
  const t = iso(today);
  if (which === 'last') return cur.startIso === t ? payWindow(cycle, state.settings.payDay, new Date(cur.start.getTime() - DAY)) : cur;
  return cur.startIso === t ? cur : payWindow(cycle, state.settings.payDay, cur.end);
}
const forWin = (p: PaymentLog, w: Window) => p.period ? p.period === w.startIso : inWin(p.date, w);

export function payItems(state: State, today = new Date(), which: 'next' | 'last' | 'current' = 'next'): { items: PayItem[]; win: Window } {
  const cycle = state.settings.cycle;
  const win = which === 'current' ? payWindow(cycle, state.settings.payDay, today) : payDayWindow(state, which, today);
  const { c } = planCompare(state);
  const lines = linesFrom(state.accounts, cycle);
  const pays = c.attack.schedule[0]?.pays ?? {};
  const target = c.attack.ladder[0]?.name;
  const level = state.plan.level;
  const paused = state.plan.level === 'extreme' ? state.plan.cutNice : [];
  const logs = (state.payments ?? []).filter(p => forWin(p, win));
  const paidOf = (id: string) => logs.filter(p => p.item === id).reduce((t, p) => t + p.amount, 0);
  const items: PayItem[] = [];

  const make = (a: Account, id: string, name: string, group: PayItem['group'], payment: number, owed?: number) => {
    const longer = a.paymentFreq === 'monthly' && cycle !== 'monthly'; // paid once a month, on its due day
    let due = true, dueOn: Date | undefined, normal = convert(payment, a.paymentFreq, cycle);
    if (longer) {
      const day = a.dueDay || 1;
      const d = dueDate(day, win);
      due = !!d;
      dueOn = d ?? nextDue(day, win.end);
      normal = due ? payment : 0;
    } else if (a.dueDay && a.paymentFreq === 'monthly') dueOn = dueDate(a.dueDay, win) ?? undefined;
    const line = lines.find(l => l.id === id);
    let base = normal, strike = 0;
    if (line) {
      const min = minFor(line, level, 1);
      base = longer ? (due ? convert(min, cycle, a.paymentFreq) : 0) : min;
      strike = Math.max(0, (pays[id] ?? 0) - min);
    }
    const cap = (n: number) => owed !== undefined ? Math.min(n, owed) : n;
    const isPaused = group === 'nice' && paused.includes(a.id);
    items.push({
      id, accId: a.id, name, group, owed,
      normal: cap(Math.round(normal * 100) / 100), base: cap(Math.round(base * 100) / 100), strike: Math.round(strike * 100) / 100,
      attack: isPaused ? 0 : cap(Math.round((base + strike) * 100) / 100),
      due, dueOn, noDueDay: longer && !a.dueDay, role: roleOf(a), paused: isPaused, target: !!line && line.name === target && strike > 0.5, paid: paidOf(id), regular: payment, acc: a,
    });
  };
  for (const a of state.accounts) {
    if (a.kind === 'debt' && Math.abs(a.balance) > 0.005) make(a, a.id, a.name, 'debt', a.payment, Math.abs(a.balance));
    if (a.arrears && Math.abs(a.arrears.amount) > 0.005) make(a, a.id + ':arrears', a.name + ' arrears', 'debt', a.arrears.payment, Math.abs(a.arrears.amount));
    if (a.kind === 'bill' || a.kind === 'nice') make(a, a.id, a.name, a.kind, a.payment);
  }
  return { items, win };
}

/** Log a payment: debts and arrears go down, everything is kept in the payments list (for undo and the budget). */
export function applyPayment(s: State, item: string, amount: number, mode: PaymentLog['mode'], date = iso(new Date()), period?: string): State {
  const [accId, part] = item.split(':');
  const log: PaymentLog = { id: Math.random().toString(36).slice(2, 10), item, date, amount, mode, period };
  const accounts = s.accounts.map(a => {
    if (a.id !== accId) return a;
    if (part === 'arrears' && a.arrears) return { ...a, arrears: { ...a.arrears, amount: Math.max(0, +(Math.abs(a.arrears.amount) - amount).toFixed(2)) } };
    if (a.kind === 'debt') { const nb = Math.max(0, +(Math.abs(a.balance) - amount).toFixed(2)); return { ...a, balance: nb, history: [...a.history, { date, balance: nb, note: `Paid ${amount.toFixed(2)}` }] }; }
    return a;
  });
  return { ...s, accounts, payments: [...(s.payments ?? []), log] };
}
export function undoPayment(s: State, logId: string): State {
  const log = (s.payments ?? []).find(p => p.id === logId);
  if (!log) return s;
  const [accId, part] = log.item.split(':');
  const accounts = s.accounts.map(a => {
    if (a.id !== accId) return a;
    if (part === 'arrears' && a.arrears) return { ...a, arrears: { ...a.arrears, amount: +(Math.abs(a.arrears.amount) + log.amount).toFixed(2) } };
    if (a.kind === 'debt') { const nb = +(Math.abs(a.balance) + log.amount).toFixed(2); return { ...a, balance: nb, history: [...a.history, { date: iso(new Date()), balance: nb, note: 'Payment undone' }] }; }
    return a;
  });
  return { ...s, accounts, payments: (s.payments ?? []).filter(p => p.id !== logId) };
}
export function paidIn(state: State, item: string, w: Window): number {
  return (state.payments ?? []).filter(p => p.item === item && inWin(p.date, w)).reduce((t, p) => t + p.amount, 0);
}
export function receivedIn(i: Income, w: Window): number {
  return (i.received ?? []).filter(r => inWin(r.date, w)).reduce((t, r) => t + r.amount, 0);
}
export const isoDate = iso;
export const paymentsFor = (state: State, item: string, w: Window) => (state.payments ?? []).filter(p => p.item === item && forWin(p, w));
