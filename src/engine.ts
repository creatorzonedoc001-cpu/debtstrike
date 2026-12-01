import type { Account, Cycle, Level, Priority, Safety } from './types';
import { convert } from './money';

/** One thing to pay off: a debt account, or the arrears of any account. Amounts are per budget period (week/2 weeks/month). */
export interface Line {
  id: string;
  name: string;
  balance: number;
  normal: number;
  min: number;
  apr: number;
  safety: Safety;
}

export const PER_YEAR: Record<Cycle, number> = { weekly: 52, fortnightly: 26, monthly: 12 };

export interface Event { step: number; lineId: string; name: string; rolled: number }
export interface StepPlan { step: number; pays: Record<string, number>; target?: string }
export interface SimResult {
  clear: Record<string, number>;      // lineId -> step (1-based) it reached zero
  interest: number;
  steps: number;
  finished: boolean;
  events: Event[];
  budget: number;                     // money per period going to these debts
  ladder: { name: string; power: number }[];
  schedule: StepPlan[];               // first periods, payment per line
  totals: number[];                   // balance left after each step
  balances: Record<string, number>[]; // per-line balance after each step (first 260)
}

const CAP = 52 * 30;

export function linesFrom(accounts: Account[], cycle: Cycle): Line[] {
  const lines: Line[] = [];
  for (const a of accounts) {
    if (a.kind === 'debt') {
      const bal = Math.abs(a.balance || 0);
      const normal = convert(a.payment, a.paymentFreq, cycle);
      if (a.inAttack && bal > 0.005) {
        lines.push({ id: a.id, name: a.name, balance: bal, normal, min: Math.min(normal, convert(a.minimum || a.payment, a.paymentFreq, cycle)), apr: a.apr || 0, safety: a.safety });
      }
    }
    if (a.arrears && Math.abs(a.arrears.amount) > 0.005 && a.arrears.inAttack) {
      const normal = convert(a.arrears.payment, a.paymentFreq, cycle);
      lines.push({ id: a.id + ':arrears', name: a.name + ' arrears', balance: Math.abs(a.arrears.amount), normal, min: normal, apr: 0, safety: a.arrears.safety });
    }
  }
  return lines;
}

export function minFor(l: Line, level: Level | 'normal'): number {
  if (level === 'normal' || level === 'help') return l.normal;
  return l.safety === 'flex' || l.safety === 'under' ? l.min : l.normal;
}

function addInterest(lines: Line[], ppy: number) {
  let t = 0;
  for (const l of lines) if (l.balance > 0.005) { const i = l.balance * l.apr / 100 / ppy; l.balance += i; t += i; }
  return t;
}

/** Normal: every line gets its normal payment; finished payments are not rolled on. */
export function simulateNormal(input: Line[], ppy: number): SimResult {
  const lines = input.map(l => ({ ...l }));
  const clear: Record<string, number> = {}; const events: Event[] = []; const totals: number[] = []; const balances: Record<string, number>[] = [];
  let interest = 0, k = 0;
  while (lines.some(l => l.balance > 0.005) && k < CAP) {
    k++; interest += addInterest(lines, ppy);
    let paid = 0;
    for (const l of lines) {
      if (l.balance <= 0.005) continue;
      const p = Math.min(l.normal, l.balance); l.balance -= p; paid += p;
      if (l.balance <= 0.005 && clear[l.id] === undefined) { clear[l.id] = k; events.push({ step: k, lineId: l.id, name: l.name, rolled: 0 }); }
    }
    totals.push(lines.reduce((s, l) => s + Math.max(0, l.balance), 0));
    if (balances.length < 260) balances.push(Object.fromEntries(lines.map(l => [l.id, Math.max(0, l.balance)])));
    if (paid <= 0.005) break;
  }
  return { clear, interest, steps: k, finished: lines.every(l => l.balance <= 0.005), events, budget: input.reduce((s, l) => s + l.normal, 0), ladder: [], schedule: [], totals, balances };
}

/**
 * Attack: the same money (plus any extra) every period. Safe lines drop to their minimum,
 * everything left goes to the smallest balance; a cleared line's payment rolls on.
 * `lump` is a once-off amount added in the first period.
 */
export interface AttackOpts { priority?: Priority; order?: string[]; lumps?: Record<number, number> }

export function orderLines(live: Line[], priority: Priority = 'snowball', order: string[] = []): Line[] {
  const byBal = (a: Line, b: Line) => a.balance - b.balance;
  if (priority === 'avalanche') return [...live].sort((a, b) => (b.apr - a.apr) || byBal(a, b));
  if (priority === 'custom') {
    const idx = (l: Line) => { const i = order.indexOf(l.id); return i < 0 ? 1e6 + l.balance : i; };
    return [...live].sort((a, b) => idx(a) - idx(b));
  }
  return [...live].sort(byBal);
}

export function simulateAttack(input: Line[], level: Level, extra: number, ppy: number, opts: AttackOpts = {}): SimResult {
  const lines = input.map(l => ({ ...l }));
  const clear: Record<string, number> = {}; const events: Event[] = []; const totals: number[] = [];
  const ladder: { name: string; power: number }[] = []; const schedule: StepPlan[] = []; const balances: Record<string, number>[] = [];
  const budget = lines.reduce((s, l) => s + l.normal, 0) + Math.max(0, extra);
  let interest = 0, k = 0;
  const lumps = opts.lumps ?? {};
  const anyLump = Object.values(lumps).some(v => v > 0);
  while (lines.some(l => l.balance > 0.005) && k < CAP && (budget > 0.005 || anyLump && k < Math.max(0, ...Object.keys(lumps).map(Number)))) {
    k++; interest += addInterest(lines, ppy);
    const live = orderLines(lines.filter(l => l.balance > 0.005), opts.priority, opts.order);
    let pool = budget + Math.max(0, lumps[k] ?? 0);
    const pays: Record<string, number> = {};
    for (const l of live) { const p = Math.min(minFor(l, level), l.balance); pays[l.id] = p; l.balance -= p; pool -= p; }
    const target = live.find(l => l.balance > 0.005);
    if (target) {
      const power = budget - live.filter(l => l !== target).reduce((t, l) => t + (pays[l.id] ?? 0), 0);
      if (!ladder.length || ladder[ladder.length - 1].name !== target.name) ladder.push({ name: target.name, power: Math.round(power) });
    }
    for (const l of live) { if (pool <= 0.005) break; if (l.balance <= 0.005) continue; const p = Math.min(pool, l.balance); l.balance -= p; pool -= p; pays[l.id] = (pays[l.id] ?? 0) + p; }
    for (const l of live) if (l.balance <= 0.005 && clear[l.id] === undefined) { clear[l.id] = k; events.push({ step: k, lineId: l.id, name: l.name, rolled: Math.round(minFor(l, level)) }); }
    if (schedule.length < 12) schedule.push({ step: k, pays, target: target?.name });
    totals.push(lines.reduce((s, l) => s + Math.max(0, l.balance), 0));
    if (balances.length < 260) balances.push(Object.fromEntries(lines.map(l => [l.id, Math.max(0, l.balance)])));
  }
  return { clear, interest, steps: k, finished: lines.every(l => l.balance <= 0.005), events, budget, ladder, schedule, totals, balances };
}

export interface Compare {
  normal: SimResult; attack: SimResult;
  stepsSooner: number; interestSaved: number;
  goneEarlyNormal: number; goneEarlyAttack: number; earlySteps: number;
  lowered: { name: string; from: number; to: number }[]; freed: number;
}

export function compare(lines: Line[], level: Level, extra: number, cycle: Cycle, opts: AttackOpts = {}): Compare {
  const ppy = PER_YEAR[cycle];
  const normal = simulateNormal(lines, ppy);
  const attack = simulateAttack(lines, level, extra, ppy, opts);
  const lowered = level === 'help' ? [] : lines.filter(l => (l.safety === 'flex' || l.safety === 'under') && l.min < l.normal - 0.5).map(l => ({ name: l.name, from: l.normal, to: l.min }));
  const earlySteps = Math.round(ppy / 3); // about 4 months
  const gone = (r: SimResult) => Object.values(r.clear).filter(s => s <= earlySteps).length;
  return {
    normal, attack,
    stepsSooner: normal.finished && attack.finished ? normal.steps - attack.steps : 0,
    interestSaved: normal.interest - attack.interest,
    goneEarlyNormal: gone(normal), goneEarlyAttack: gone(attack), earlySteps,
    lowered, freed: lowered.reduce((s, l) => s + l.from - l.to, 0) + extra,
  };
}

/** Date of the end of budget period k (1 = this period). */
export function stepDate(k: number, cycle: Cycle, from = new Date()): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  if (cycle === 'monthly') return new Date(d.getFullYear(), d.getMonth() + k - 1, 1);
  d.setDate(d.getDate() + (k - 1) * (cycle === 'weekly' ? 7 : 14));
  return d;
}
export function stepLabel(k: number, cycle: Cycle, from?: Date): string {
  const d = stepDate(k, cycle, from);
  if (cycle === 'monthly') return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  if (k === 1) return 'This week'.replace('week', cycle === 'weekly' ? 'week' : 'fortnight');
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
}
export function shortLabel(k: number, cycle: Cycle): string {
  const d = stepDate(k, cycle);
  return d.toLocaleDateString(undefined, { month: 'short' }) + (d.getMonth() === 0 ? ' ' + String(d.getFullYear()).slice(2) : '');
}
export function durationLabel(steps: number, cycle: Cycle): string {
  if (cycle === 'monthly') return steps === 1 ? '1 month' : `${steps} months`;
  const weeks = cycle === 'weekly' ? steps : steps * 2;
  if (weeks < 9) return weeks === 1 ? '1 week' : `${weeks} weeks`;
  return `${Math.round(weeks / 4.33)} months`;
}
