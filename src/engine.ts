import type { Account, Cycle, Level, Priority, Role, Safety } from './types';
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
  role: Role;          // lower | strike | speed (keep lines are left out)
  floor: number;       // Extreme: lowest for the first floorSteps periods
  floorSteps: number;
  speed: number;       // fixed extra in Attack (role speed)
}

/** The account's Attack Mode role (older saved data has only inAttack + safety). */
export function roleOf(a: Pick<Account, 'role' | 'inAttack' | 'safety'>): Role {
  if (a.role) return a.role;
  if (!a.inAttack) return 'keep';
  return a.safety === 'flex' || a.safety === 'under' ? 'lower' : 'strike';
}
/** Fields to save when the role changes, so older code paths agree. */
export function rolePatch(role: Role): Pick<Account, 'role' | 'inAttack' | 'safety'> {
  return { role, inAttack: role !== 'keep', safety: role === 'lower' ? 'flex' : role === 'fixed' ? 'fixed' : 'never' };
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
  keep: number;                       // per period kept for me (Attack)
  interestBy: Record<string, number>; // interest paid per line
}

const CAP = 52 * 30;

export function linesFrom(accounts: Account[], cycle: Cycle): Line[] {
  const lines: Line[] = [];
  const floorSteps = Math.round(PER_YEAR[cycle] / 4); // about 3 months
  for (const a of accounts) {
    const role = roleOf(a);
    if (a.kind === 'debt') {
      const bal = Math.abs(a.balance || 0);
      const normal = convert(a.payment, a.paymentFreq, cycle);
      if (role !== 'keep' && bal > 0.005) {
        let min = Math.min(normal, convert(a.minimum || a.payment, a.paymentFreq, cycle));
        if (role === 'lower' && a.lowerBy && a.lowerBy > 0) min = Math.min(normal, Math.max(min, normal - convert(a.lowerBy, a.paymentFreq, cycle)));
        const floor = Math.min(min, a.floor ? convert(a.floor, a.paymentFreq, cycle) : min);
        lines.push({ id: a.id, name: a.name, balance: bal, normal, min, apr: a.apr || 0, safety: a.safety, role, floor, floorSteps, speed: role === 'speed' ? convert(a.speedExtra || 0, a.paymentFreq, cycle) : 0 });
      }
    }
    if (a.arrears && Math.abs(a.arrears.amount) > 0.005 && a.arrears.inAttack) {
      const normal = convert(a.arrears.payment, a.paymentFreq, cycle);
      const r: Role = a.arrears.safety === 'flex' || a.arrears.safety === 'under' ? 'lower' : 'strike';
      lines.push({ id: a.id + ':arrears', name: a.name + ' arrears', balance: Math.abs(a.arrears.amount), normal, min: normal, apr: 0, safety: a.arrears.safety, role: r, floor: normal, floorSteps, speed: 0 });
    }
  }
  return lines;
}

/** What a line gets before the strike money, in period k (1 = this period). */
export function minFor(l: Line, level: Level | 'normal', k = 1): number {
  if (level === 'normal') return l.normal;
  if (l.role === 'speed') return l.normal + l.speed;
  if (l.role !== 'lower') return l.normal;
  if (level === 'help') return Math.round((l.normal + l.min) / 2 * 100) / 100;
  if (level === 'extreme' && k <= l.floorSteps) return l.floor;
  return l.min;
}

function addInterest(lines: Line[], ppy: number, by?: Record<string, number>) {
  let t = 0;
  for (const l of lines) if (l.balance > 0.005) { const i = l.balance * l.apr / 100 / ppy; l.balance += i; t += i; if (by) by[l.id] = (by[l.id] ?? 0) + i; }
  return t;
}

/** Normal: every line gets its normal payment; finished payments are not rolled on. */
export function simulateNormal(input: Line[], ppy: number): SimResult {
  const lines = input.map(l => ({ ...l }));
  const clear: Record<string, number> = {}; const events: Event[] = []; const totals: number[] = []; const balances: Record<string, number>[] = [];
  let interest = 0, k = 0; const interestBy: Record<string, number> = {};
  while (lines.some(l => l.balance > 0.005) && k < CAP) {
    k++; interest += addInterest(lines, ppy, interestBy);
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
  return { clear, interest, steps: k, finished: lines.every(l => l.balance <= 0.005), events, budget: input.reduce((s, l) => s + l.normal, 0), ladder: [], schedule: [], totals, balances, keep: 0, interestBy };
}

/**
 * Attack: the same money (plus any extra) every period. Safe lines drop to their minimum,
 * everything left goes to the smallest balance; a cleared line's payment rolls on.
 * `lump` is a once-off amount added in the first period.
 */
export interface AttackOpts { priority?: Priority; order?: string[]; lumps?: Record<number, number>; keep?: { mode: 'pct' | 'amount'; value: number } }

/** Money freed per period at this level (lowered payments + extra), before keep-for-me. */
export function freedBy(lines: Line[], level: Level, extra: number): number {
  return lines.reduce((t, l) => t + Math.max(0, l.normal - minFor(l, level, 1 + 1e6)), 0) + Math.max(0, extra);
}
export function keepAmount(lines: Line[], level: Level, extra: number, keep?: AttackOpts['keep']): number {
  if (!keep || !(keep.value > 0)) return 0;
  const freed = freedBy(lines, level, extra);
  return Math.max(0, Math.min(freed, keep.mode === 'pct' ? freed * Math.min(100, keep.value) / 100 : keep.value));
}

export function orderLines(live: Line[], priority: Priority = 'snowball', order: string[] = []): Line[] {
  const byBal = (a: Line, b: Line) => a.balance - b.balance;
  const last = (l: Line) => l.role === 'speed' ? 1 : 0; // speed-up accounts (e.g. the car) get the strike money last
  if (priority === 'avalanche') return [...live].sort((a, b) => (last(a) - last(b)) || (b.apr - a.apr) || byBal(a, b));
  if (priority === 'custom') {
    const idx = (l: Line) => { const i = order.indexOf(l.id); return i < 0 ? 1e6 + l.balance : i; };
    return [...live].sort((a, b) => (last(a) - last(b)) || idx(a) - idx(b));
  }
  return [...live].sort((a, b) => (last(a) - last(b)) || byBal(a, b));
}

export function simulateAttack(input: Line[], level: Level, extra: number, ppy: number, opts: AttackOpts = {}): SimResult {
  const lines = input.map(l => ({ ...l }));
  const clear: Record<string, number> = {}; const events: Event[] = []; const totals: number[] = [];
  const ladder: { name: string; power: number }[] = []; const schedule: StepPlan[] = []; const balances: Record<string, number>[] = [];
  const keep = keepAmount(input, level, extra, opts.keep);
  const budget = lines.reduce((s, l) => s + l.normal + l.speed, 0) + Math.max(0, extra) - keep;
  let interest = 0, k = 0; const interestBy: Record<string, number> = {};
  const lumps = opts.lumps ?? {};
  const anyLump = Object.values(lumps).some(v => v > 0);
  while (lines.some(l => l.balance > 0.005) && k < CAP && (budget > 0.005 || anyLump && k < Math.max(0, ...Object.keys(lumps).map(Number)))) {
    k++; interest += addInterest(lines, ppy, interestBy);
    const live = orderLines(lines.filter(l => l.balance > 0.005), opts.priority, opts.order);
    let pool = budget + Math.max(0, lumps[k] ?? 0);
    const pays: Record<string, number> = {};
    for (const l of live) { const p = Math.min(minFor(l, level, k), l.balance); pays[l.id] = p; l.balance -= p; pool -= p; }
    const target = live.find(l => l.balance > 0.005 && l.role !== 'fixed');
    if (target) {
      const power = budget - live.filter(l => l !== target).reduce((t, l) => t + (pays[l.id] ?? 0), 0);
      if (!ladder.length || ladder[ladder.length - 1].name !== target.name) ladder.push({ name: target.name, power: Math.round(power) });
    }
    for (const l of live) { if (pool <= 0.005) break; if (l.balance <= 0.005 || l.role === 'fixed') continue; const p = Math.min(pool, l.balance); l.balance -= p; pool -= p; pays[l.id] = (pays[l.id] ?? 0) + p; }
    for (const l of live) if (l.balance <= 0.005 && clear[l.id] === undefined) { clear[l.id] = k; events.push({ step: k, lineId: l.id, name: l.name, rolled: Math.round(minFor(l, level, k)) }); }
    if (schedule.length < 12) schedule.push({ step: k, pays, target: target?.name });
    totals.push(lines.reduce((s, l) => s + Math.max(0, l.balance), 0));
    if (balances.length < 260) balances.push(Object.fromEntries(lines.map(l => [l.id, Math.max(0, l.balance)])));
  }
  return { clear, interest, steps: k, finished: lines.every(l => l.balance <= 0.005), events, budget, ladder, schedule, totals, balances, keep, interestBy };
}

export interface Compare {
  normal: SimResult; attack: SimResult;
  stepsSooner: number; interestSaved: number;
  goneEarlyNormal: number; goneEarlyAttack: number; earlySteps: number;
  lowered: { name: string; from: number; to: number }[]; freed: number; keep: number;
}

export function compare(lines: Line[], level: Level, extra: number, cycle: Cycle, opts: AttackOpts = {}): Compare {
  const ppy = PER_YEAR[cycle];
  const normal = simulateNormal(lines, ppy);
  const attack = simulateAttack(lines, level, extra, ppy, opts);
  const lowered = lines.filter(l => minFor(l, level, 1) < l.normal - 0.5).map(l => ({ name: l.name, from: l.normal, to: minFor(l, level, 1) }));
  const earlySteps = Math.round(ppy / 3); // about 4 months: shown as 'Paid off by <month>'
  const gone = (r: SimResult) => Object.values(r.clear).filter(s => s <= earlySteps).length;
  return {
    normal, attack,
    stepsSooner: normal.finished && attack.finished ? normal.steps - attack.steps : 0,
    interestSaved: normal.interest - attack.interest,
    goneEarlyNormal: gone(normal), goneEarlyAttack: gone(attack), earlySteps,
    lowered, freed: freedBy(lines, level, extra), keep: attack.keep,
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
