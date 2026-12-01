import type { Account, State } from './types';
import { emptyState } from './store';

/** Sample household for the free demo (made-up numbers). */
export function demoState(): State {
  const e = emptyState();
  const t = new Date(); const iso = (d: Date) => d.toISOString().slice(0, 10);
  const ago = (n: number) => { const d = new Date(t); d.setDate(d.getDate() - n); return iso(d); };
  const acc = (p: Partial<Account> & Pick<Account, 'id' | 'name' | 'kind'>): Account => ({ category: 'Other', balance: 0, payment: 0, paymentFreq: 'monthly', minimum: 0, safety: 'fixed', apr: 0, inAttack: false, history: [], ...p });
  const debt = (id: string, name: string, category: string, balance: number, payment: number, minimum: number, apr: number, dueDay: number, role: Account['role']) =>
    acc({ id, name, kind: 'debt', category, balance, payment, minimum, apr, dueDay, role, inAttack: role !== 'keep', safety: role === 'lower' ? 'flex' : 'never', history: [{ date: ago(60), balance: Math.round(balance * 1.08), note: 'Starting balance' }] });
  return {
    ...e,
    settings: { ...e.settings, name: 'Sam', currency: 'ZAR', locale: 'en-ZA', cycle: 'monthly', payDay: 25, meMoney: 600, sinking: 0, setupDone: true },
    accounts: [
      debt('d1', 'Clothing account', 'Store accounts', 1832, 400, 300, 21, 7, 'lower'),
      debt('d2', 'Furniture account', 'Store accounts', 9450, 650, 550, 21, 10, 'lower'),
      debt('d3', 'Fashion account', 'Store accounts', 3200, 450, 350, 21, 15, 'lower'),
      debt('d4', 'Credit card', 'Credit cards', 18700, 1500, 900, 19.5, 20, 'lower'),
      debt('d5', 'Family loan', 'Loans', 2500, 500, 250, 0, 1, 'strike'),
      debt('d6', 'Car finance', 'Vehicle', 148000, 4200, 4200, 12.5, 1, 'keep'),
      acc({ id: 'b1', name: 'Rent', kind: 'bill', category: 'Home', payment: 6500, dueDay: 1 }),
      acc({ id: 'b2', name: 'Power (electricity)', kind: 'bill', category: 'Household', payment: 1400, dueDay: 26 }),
      acc({ id: 'b3', name: 'Water & rates', kind: 'bill', category: 'Household', payment: 450, dueDay: 7 }),
      acc({ id: 'b4', name: 'School fees', kind: 'bill', category: 'Schooling', payment: 1500, dueDay: 3 }),
      acc({ id: 'b5', name: 'Car insurance', kind: 'bill', category: 'Insurance', payment: 690, dueDay: 15 }),
      acc({ id: 'b6', name: 'Wifi', kind: 'bill', category: 'Communication', payment: 499, dueDay: 2 }),
      acc({ id: 'n1', name: 'Streaming', kind: 'nice', category: 'Entertainment', payment: 199, dueDay: 12 }),
      acc({ id: 'n2', name: 'Gym', kind: 'nice', category: 'Entertainment', payment: 350, dueDay: 1 }),
    ],
    incomes: [
      { id: 'i1', name: 'Salary', amount: 24000, freq: 'monthly', kind: 'fixed', received: [{ date: ago(6), amount: 24000 }] },
      { id: 'i2', name: 'Side business', amount: 3500, freq: 'monthly', kind: 'varies', count: true, received: [] },
      { id: 'i3', name: 'Flat rent (when let)', amount: 3000, freq: 'monthly', kind: 'sometimes', received: [] },
    ],
    spendBudget: { groceries: 3600, fuel: 1500, airtime: 300, takeaways: 400, kids: 300, other: 300 },
    spends: [
      { id: 's1', date: ago(5), amount: 1240.5, cat: 'groceries', note: 'Month-end shop' },
      { id: 's2', date: ago(4), amount: 650, cat: 'fuel', note: 'Fill-up' },
      { id: 's3', date: ago(3), amount: 189.9, cat: 'takeaways', note: 'Friday chicken' },
      { id: 's4', date: ago(2), amount: 99, cat: 'airtime' },
      { id: 's5', date: ago(1), amount: 312.4, cat: 'groceries', note: 'Bread, milk, meat' },
    ],
    goals: [
      { id: 'g1', name: 'School fees January', icon: '🎒', target: 3000, saved: 1200, perPay: 600, date: `${t.getFullYear() + (t.getMonth() >= 11 ? 1 : 0)}-01-15`, history: [] },
      { id: 'g2', name: 'Emergency fund', icon: '🛟', target: 5000, saved: 750, perPay: 250, history: [] },
    ],
    assets: [{ id: 'a1', name: 'Car (today’s value)', value: 165000 }],
    plan: { ...e.plan, level: 'attack', extra: 0, active: true, startedAt: new Date().toISOString(), priority: 'snowball' },
  };
}
