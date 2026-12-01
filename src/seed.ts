import type { Account, Income, State } from './types';

// Private test data lives in src/seed.local.json, which is NOT committed to git (see .gitignore)
// and is only bundled when building with VITE_TEST_DATA=1. Public builds ship with no personal data.
const TEST = import.meta.env.VITE_TEST_DATA === '1';
const files = TEST ? import.meta.glob<{ accounts: Account[]; incomes: Income[] }>('./seed.local.json', { eager: true, import: 'default' }) : {};
const data = Object.values(files)[0];

export const HAS_TEST_DATA = TEST && !!data;
export const SEED_VERSION = 2;
export const SEED_V2_IDS = ['rcs', 'tfg', 'fines', 'payflex1', 'payflex2'];
export const accounts: Account[] = data?.accounts ?? [];
const incomes: Income[] = data?.incomes ?? [];

export function laurenceState(base: State): State {
  const today = new Date().toISOString().slice(0, 10);
  return {
    ...base,
    settings: { ...base.settings, name: 'Laurence', currency: 'ZAR', locale: 'en-ZA', cycle: 'weekly', setupDone: true, seedVersion: SEED_VERSION },
    accounts: accounts.map(a => ({ ...a, history: a.kind === 'debt' ? [{ date: today, balance: a.balance, note: 'Starting balance' }] : [] })),
    incomes,
  };
}
