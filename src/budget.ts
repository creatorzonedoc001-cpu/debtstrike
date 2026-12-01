import type { Account, Cycle, Income, State } from './types';

export const countsInBudget = (i: Income) => (i.kind ?? 'fixed') === 'fixed' ? i.count !== false : !!i.count;
import { convert } from './money';
import { compare, linesFrom } from './engine';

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
  return { priority: state.plan.priority ?? 'snowball', order: state.plan.customOrder ?? [], lumps };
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
  meMoney: number; sinking: number; extra: number;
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
  const debts = groupBy(debtAccs, cycle, a => plan && a.inAttack ? convert(plan[a.id] ?? 0, state.settings.cycle, a.paymentFreq) : a.payment);
  const niceAccs = accs.filter(a => a.kind === 'nice');
  const paused = state.plan.active && state.plan.level === 'extreme' ? state.plan.cutNice : [];
  const nice = groupBy(niceAccs, cycle, a => paused.includes(a.id) ? 0 : a.payment);
  const nicePaused = niceAccs.filter(a => paused.includes(a.id)).reduce((s, a) => s + convert(a.payment, a.paymentFreq, cycle), 0);
  const arrearsTotal = accs.reduce((s, a) => s + (a.arrears && a.arrears.amount > 0 ? convert(plan && plan[a.id + ':arrears'] !== undefined ? convert(plan[a.id + ':arrears'], state.settings.cycle, a.paymentFreq) : a.arrears.payment, a.paymentFreq, cycle) : 0), 0);
  const billsTotal = bills.reduce((s, g) => s + g.total, 0);
  const debtsTotal = debts.reduce((s, g) => s + g.total, 0);
  const niceTotal = nice.reduce((s, g) => s + g.total, 0);
  const protectedTotal = debtAccs.filter(a => !a.inAttack).reduce((s, a) => s + convert(a.payment, a.paymentFreq, cycle), 0);
  // extra is already inside the attack payments when a plan is active
  const extra = state.plan.active ? 0 : 0;
  const meMoney = convert(state.settings.meMoney, state.settings.cycle, cycle), sinking = convert(state.settings.sinking, state.settings.cycle, cycle);
  const left = income - billsTotal - debtsTotal - niceTotal - arrearsTotal - meMoney - sinking - extra;
  const owed = debtAccs.reduce((s, a) => s + a.balance, 0) + accs.reduce((s, a) => s + Math.abs(a.arrears?.amount ?? 0), 0);
  const cards = accs.filter(a => a.kind === 'debt' && a.limit);
  const limit = cards.reduce((s, a) => s + (a.limit ?? 0), 0);
  const available = cards.reduce((s, a) => s + Math.max(0, (a.limit ?? 0) - Math.abs(a.balance)), 0);
  const missing = debtAccs.filter(a => !a.payment);
  return { cycle, income, bills, billsTotal, debts, debtsTotal, protectedTotal, nice, niceTotal, nicePaused, arrearsTotal, meMoney, sinking, extra, left, owed, limit, available, missing };
}
