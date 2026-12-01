import { useEffect, useState } from 'react';
import type { State } from './types';
import { accounts as seedAccounts, SEED_V2_IDS, SEED_VERSION } from './seed';

export const IS_DEMO = (() => { try { return sessionStorage.getItem('debtstrike.demo') === '1'; } catch { return false; } })();
const KEY = IS_DEMO ? 'debtstrike.demo' : 'debtstrike.v1';
export function startDemo() { try { sessionStorage.setItem('debtstrike.demo', '1'); localStorage.removeItem('debtstrike.demo'); } catch { /* ignore */ } location.reload(); }
export function endDemo() { try { sessionStorage.removeItem('debtstrike.demo'); localStorage.removeItem('debtstrike.demo'); } catch { /* ignore */ } location.reload(); }

export const emptyState = (): State => ({
  v: 1,
  settings: { name: '', currency: 'ZAR', locale: 'en-ZA', cycle: 'monthly', meMoney: 0, sinking: 0, lang: 'en', setupDone: false },
  accounts: [],
  incomes: [],
  plan: { level: 'attack', extra: 0, cutNice: [], startedAt: '', active: false },
  ticks: {},
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as State;
      const e = emptyState();
      return migrate({ ...e, ...s, settings: { ...e.settings, ...s.settings }, plan: { ...e.plan, ...s.plan } });
    }
  } catch { /* storage blocked or bad data: start fresh */ }
  return emptyState();
}

/** Test build: add accounts that arrived in a later seed, and repair the 8 -> 800 minimum typing bug. */
/** Fill defaults and repair/upgrade saved data (used for local data and data pulled from the account). */
export function normalize(s: State): State {
  const e = emptyState();
  return migrate({ ...e, ...s, settings: { ...e.settings, ...s.settings }, plan: { ...e.plan, ...s.plan } });
}

function migrate(s: State): State {
  const isTest = s.accounts.some(a => a.id === 'nedbank' || a.id === 'capitec');
  let accounts = s.accounts.map(a => {
    const p = String(a.payment), mi = String(a.minimum);
    return a.kind === 'debt' && a.minimum > 0 && a.minimum < a.payment && a.minimum < 100 && p.startsWith(mi) ? { ...a, minimum: a.payment } : a;
  });
  // old single once-off -> dated once-offs
  if (s.plan.lump && s.plan.lump > 0 && !s.plan.onceOffs?.length) {
    s = { ...s, plan: { ...s.plan, onceOffs: [{ id: 'lump', label: 'Once-off', amount: s.plan.lump, date: new Date().toISOString().slice(0, 10) }], lump: 0 } };
  }
  if (isTest) {
    // 0.9: his Payflex orders are fixed instalments, the car can take extra at the end, groceries R1 200 a week
    accounts = accounts.map(a => a.role ? a : a.id.startsWith('payflex') ? { ...a, role: 'fixed' as const, inAttack: true, safety: 'fixed' as const } : a.id === 'mfc' ? { ...a, role: 'speed' as const, inAttack: true, safety: 'never' as const } : a);
    if (!s.spendBudget?.groceries) s = { ...s, spendBudget: { ...(s.spendBudget ?? {}), groceries: 1200 } };
  }
  if (isTest && (s.settings.seedVersion ?? 1) < SEED_VERSION) {
    const have = new Set(accounts.map(a => a.id));
    accounts = [...accounts, ...seedAccounts.filter(a => SEED_V2_IDS.includes(a.id) && !have.has(a.id))];
    return { ...s, accounts, settings: { ...s.settings, seedVersion: SEED_VERSION } };
  }
  return { ...s, accounts };
}

export function useStore() {
  const [state, setState] = useState<State>(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }, [state]);
  return [state, setState] as const;
}

export function exportJson(state: State) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `debtstrike-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function importJson(file: File): Promise<State> {
  const s = JSON.parse(await file.text()) as State;
  if (!s || s.v !== 1 || !Array.isArray(s.accounts)) throw new Error('This is not a DebtStrike backup file.');
  const e = emptyState();
  return { ...e, ...s, settings: { ...e.settings, ...s.settings }, plan: { ...e.plan, ...s.plan } };
}
