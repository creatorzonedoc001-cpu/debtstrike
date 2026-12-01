export type Cycle = 'weekly' | 'fortnightly' | 'monthly';
export type Kind = 'debt' | 'bill' | 'nice';
export type Safety = 'flex' | 'under' | 'never' | 'fixed';
export type Level = 'help' | 'attack' | 'extreme';
export type Priority = 'snowball' | 'avalanche' | 'custom';
/** What Attack Mode may do to an account. keep = never touched; lower = may drop to minimum, then gets struck;
 *  strike = keeps normal payment until its turn; speed = never lowered, gets your fixed extra and the rolled money last. */
export type Role = 'keep' | 'lower' | 'strike' | 'speed' | 'fixed';
export interface PaymentLog { id: string; item: string; date: string; amount: number; mode: 'normal' | 'attack'; period?: string } // period: pay day it belongs to (yyyy-mm-dd)
export interface OnceOff { id: string; label: string; amount: number; date: string } // date: ISO yyyy-mm-dd

export interface Arrears {
  amount: number;      // built-up amount still owed
  payment: number;     // agreed catch-up payment, in the account's paymentFreq
  safety: Safety;      // can this arrears payment be lowered?
  inAttack: boolean;   // include as its own strike target
}

export interface BalancePoint { date: string; balance: number; note?: string }

export interface Account {
  id: string;
  name: string;
  kind: Kind;
  category: string;
  balance: number;       // outstanding (debts only)
  payment: number;       // normal payment, per paymentFreq
  paymentFreq: Cycle;
  minimum: number;       // minimum allowed, per paymentFreq (debts)
  safety: Safety;
  apr: number;           // yearly interest %, 0 if none/unknown
  limit?: number;        // credit limit (cards), optional
  dueDay?: number;
  inAttack: boolean;     // false = protected (e.g. car), keeps normal payment (old; role wins)
  role?: Role;
  floor?: number;        // lowest payment for a short time (Extreme), per paymentFreq
  speedExtra?: number;   // fixed extra on top in Attack Mode (role speed), per paymentFreq
  lowerBy?: number;      // Attack: pay this much less (role lower), per paymentFreq; empty = down to the minimum
  arrears?: Arrears;
  history: BalancePoint[];
  note?: string;
}

export type IncomeKind = 'fixed' | 'sometimes' | 'varies';
export interface Income {
  id: string; name: string; amount: number; freq: Cycle;
  kind?: IncomeKind;        // fixed = always comes
  count?: boolean;          // counts in the budget (default: fixed only)
  received?: { date: string; amount: number }[];
}

export interface Settings {
  name: string;
  currency: string;
  locale: string;
  cycle: Cycle;
  meMoney: number;   // per cycle
  sinking: number;   // per cycle
  lang: string;
  setupDone: boolean;
  theme?: 'dark' | 'light';
  seedVersion?: number;
  payDay?: number;
  accent?: Accent;   // weekly/2 weeks: 0-6 (Sun-Sat); monthly: day of month
}

export interface Plan {
  level: Level;
  extra: number;          // extra per cycle put on debt (Help level and up)
  lump?: number;          // (old) once-off amount this period, migrated into onceOffs
  onceOffs?: OnceOff[];
  priority?: Priority;
  customOrder?: string[]; // line ids, first = pay first
  cutNice: string[];      // nice-to-have ids paused in Extreme
  startedAt: string;      // ISO date
  startTotal?: number;    // total owed on lines when activated
  startBalances?: Record<string, number>;
  active: boolean;
  keep?: { mode: 'pct' | 'amount'; value: number }; // keep some freed money for me
}

export interface Spend { id: string; date: string; amount: number; cat: string; note?: string; key?: string } // key: bank import duplicate check
export interface Goal { id: string; name: string; target: number; saved: number; date?: string; perPay?: number; icon?: string; history?: { date: string; amount: number }[] }
export interface Reminder { id: string; date: string; text: string; amount?: number; done?: boolean }
export interface Asset { id: string; name: string; value: number }
export type Accent = 'orange' | 'blue' | 'green' | 'purple' | 'pink';

export interface Ticks { [periodKey: string]: { [itemId: string]: boolean } }

export interface State {
  v: 1;
  settings: Settings;
  accounts: Account[];
  incomes: Income[];
  plan: Plan;
  ticks: Ticks;
  payments?: PaymentLog[];
  spends?: Spend[];
  spendBudget?: Record<string, number>; // per budget cycle
  goals?: Goal[];
  assets?: Asset[];
  reminders?: Reminder[];
}
