import type { Cycle, Spend, State } from './types';
import { convert } from './money';
import { payItems, payWindow, type Window } from './budget';

export interface SpendCat { id: string; label: string; icon: string; color: string; need: boolean; words: string[] }
export const SPEND_CATS: SpendCat[] = [
  { id: 'groceries', label: 'Groceries', icon: '🛒', color: '#34D399', need: true, words: ['shoprite', 'checkers', 'spar', 'pick n pay', 'pnp', 'woolworths', 'woolies', 'boxer', 'usave', 'food lover', 'makro', 'game ', 'superspar', 'kwikspar', 'ok food', 'save more', 'cambridge', 'choppies'] },
  { id: 'fuel', label: 'Fuel', icon: '⛽', color: '#FBBF24', need: true, words: ['engen', 'shell', 'sasol', 'bp ', 'caltex', 'astron', 'total ', 'totalenergies', 'fuel', 'garage'] },
  { id: 'airtime', label: 'Airtime & data', icon: '📶', color: '#38BDF8', need: true, words: ['airtime', 'vodacom', 'mtn', 'cell c', 'telkom', 'rain ', 'data bundle', 'prepaid'] },
  { id: 'household', label: 'Household', icon: '🏠', color: '#2DD4BF', need: true, words: ['builders', 'cashbuild', 'hardware', 'clicks', 'dis-chem', 'dischem', 'pep home', 'mr price home', 'electricity', 'prepaid elec'] },
  { id: 'kids', label: 'Kids & school', icon: '🎒', color: '#A78BFA', need: true, words: ['school', 'stationery', 'cna', 'uniform'] },
  { id: 'health', label: 'Health', icon: '💊', color: '#FB7185', need: true, words: ['pharmacy', 'doctor', 'dr ', 'clinic', 'medical', 'apteek'] },
  { id: 'transport', label: 'Transport', icon: '🚕', color: '#F97316', need: true, words: ['taxi', 'uber', 'bolt', 'bus ', 'toll', 'parking'] },
  { id: 'takeaways', label: 'Takeaways', icon: '🍔', color: '#F472B6', need: false, words: ['kfc', 'steers', 'nandos', "nando's", 'debonairs', 'mcd', 'mcdonald', 'wimpy', 'spur', 'romans', 'fishaways', 'chicken licken', 'burger', 'pizza', 'mr d', 'uber eats'] },
  { id: 'clothing', label: 'Clothing', icon: '👕', color: '#818CF8', need: false, words: ['pep ', 'ackermans', 'mr price', 'jet ', 'edgars', 'truworths', 'markham', 'sportscene', 'totalsports', 'legit', 'shein', 'temu'] },
  { id: 'fun', label: 'Fun & treats', icon: '🎉', color: '#E879F9', need: false, words: ['liquor', 'tops', 'bottle', 'cinema', 'ster-kinekor', 'nu metro', 'betway', 'hollywoodbets', 'netflix', 'showmax', 'spotify', 'dstv', 'takealot'] },
  { id: 'other', label: 'Other', icon: '•', color: '#94A3B8', need: false, words: [] },
];
export const catOf = (id: string) => SPEND_CATS.find(c => c.id === id) ?? SPEND_CATS[SPEND_CATS.length - 1];
export function guessCat(desc: string): string {
  const d = ' ' + desc.toLowerCase() + ' ';
  for (const c of SPEND_CATS) if (c.words.some(w => d.includes(w))) return c.id;
  return 'other';
}

const inWin = (d: string, w: Window) => d >= w.startIso && d < w.endIso;
export const spentIn = (state: State, w: Window, cat?: string) => (state.spends ?? []).filter(s => inWin(s.date, w) && (!cat || s.cat === cat)).reduce((t, s) => t + s.amount, 0);

/** Money per pay period that goes into savings goals. */
export function goalsPerCycle(state: State, cycle: Cycle = state.settings.cycle): number {
  return (state.goals ?? []).filter(g => g.saved < g.target).reduce((t, g) => t + Math.max(0, g.perPay ?? 0), 0) * (convert(1, state.settings.cycle, cycle));
}

/** Safe to spend until the next pay day: income − everything on the pay day list − goals − sinking funds − already spent. */
export function safeToSpend(state: State, today = new Date()) {
  const cycle = state.settings.cycle;
  const win = payWindow(cycle, state.settings.payDay, today);
  const income = state.incomes.filter(i => (i.kind ?? 'fixed') === 'fixed' ? i.count !== false : !!i.count).reduce((t, i) => t + convert(i.amount, i.freq, cycle), 0);
  const attack = state.plan.active;
  const { items } = payItems(state, today, 'current');
  const bills = items.reduce((t, i) => t + (attack ? i.attack : i.normal), 0);
  const goals = goalsPerCycle(state);
  const sinking = state.settings.sinking || 0;
  const spent = spentIn(state, win);
  const plannedSpend = income - bills - goals - sinking;
  const left = plannedSpend - spent;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysLeft = Math.max(1, Math.round((win.end.getTime() - t.getTime()) / 86400000));
  return { win, income, bills, goals, sinking, spent, plannedSpend, left, daysLeft, perDay: left / daysLeft };
}

/* ---------------- Bank statement CSV ---------------- */
export interface BankRow { date: string; desc: string; amount: number; key: string }

function splitCsv(text: string): string[][] {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  const sample = lines.slice(0, 10).join('\n');
  const sep = (sample.match(/;/g)?.length ?? 0) > (sample.match(/,/g)?.length ?? 0) ? ';' : (sample.match(/\t/g)?.length ?? 0) > (sample.match(/,/g)?.length ?? 0) ? '\t' : ',';
  return lines.map(l => {
    const out: string[] = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === sep && !q) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim()); return out;
  });
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function parseDate(s: string): string | null {
  const t = s.trim().replace(/['"]/g, '');
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; // SA: day first
  m = t.match(/^(\d{1,2})[ -]([A-Za-z]{3})[A-Za-z]*[ -](\d{2,4})/);
  if (m) { const mo = MONTHS.indexOf(m[2].toLowerCase()); if (mo >= 0) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${String(mo + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  m = t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
export function parseAmount(s: string): number | null {
  if (!s) return null;
  let t = s.replace(/[R$\s ]/g, '').replace(/['"]/g, '');
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  if (/cr$/i.test(t)) t = t.replace(/cr$/i, '');
  if (/dr$/i.test(t)) { neg = true; t = t.replace(/dr$/i, ''); }
  if (/,\d{1,2}$/.test(t) && !/\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const n = parseFloat(t);
  if (!Number.isFinite(n)) return null;
  return neg ? -Math.abs(n) : n;
}
/** Reads most South African bank CSV exports: finds the date, description and amount (or debit/credit) columns. */
export function parseBankCsv(text: string): { rows: BankRow[]; error?: string } {
  const grid = splitCsv(text);
  let head = -1, cDate = -1, cDesc = -1, cAmt = -1, cDebit = -1, cCredit = -1;
  for (let r = 0; r < Math.min(grid.length, 30); r++) {
    const cells = grid[r].map(c => c.toLowerCase());
    const d = cells.findIndex(c => /date/.test(c));
    const a = cells.findIndex(c => /^amount|amount$|bedrag|^value/.test(c));
    const de = cells.findIndex(c => /debit|money out|withdraw/.test(c));
    const cr = cells.findIndex(c => /credit|money in|deposit/.test(c));
    if (d >= 0 && (a >= 0 || de >= 0 || cr >= 0)) {
      head = r; cDate = d; cAmt = a; cDebit = de; cCredit = cr;
      cDesc = cells.findIndex(c => /desc|narr|detail|reference|transaction|beskrywing|payee|memo/.test(c) && !/date|amount/.test(c));
      break;
    }
  }
  const rows: BankRow[] = [];
  const start = head >= 0 ? head + 1 : 0;
  for (let r = start; r < grid.length; r++) {
    const g = grid[r];
    let date: string | null, desc: string, amount: number | null;
    if (head >= 0) {
      date = parseDate(g[cDate] ?? '');
      desc = cDesc >= 0 ? g[cDesc] ?? '' : g.filter((_, i) => i !== cDate && i !== cAmt && i !== cDebit && i !== cCredit).find(c => /[a-z]/i.test(c)) ?? '';
      if (cAmt >= 0) amount = parseAmount(g[cAmt] ?? '');
      else { const dv = parseAmount(g[cDebit] ?? ''), cv = parseAmount(g[cCredit] ?? ''); amount = cv && cv !== 0 ? Math.abs(cv) : dv ? -Math.abs(dv) : null; }
    } else {
      // no header: first date-like cell, first text cell, first number after it
      date = null; desc = ''; amount = null;
      for (const c of g) { if (!date && parseDate(c)) { date = parseDate(c); continue; } if (!desc && /[a-z]{3}/i.test(c) && !parseDate(c)) { desc = c; continue; } if (date && amount === null && /\d/.test(c) && parseAmount(c) !== null) amount = parseAmount(c); }
    }
    if (!date || amount === null || amount === 0) continue;
    rows.push({ date, desc: desc.replace(/\s+/g, ' ').trim(), amount, key: `${date}|${amount.toFixed(2)}|${desc.toLowerCase().replace(/\s+/g, '').slice(0, 24)}` });
  }
  if (!rows.length) return { rows, error: "Couldn't find dates and amounts in this file. Download the statement as CSV from your bank's app or online banking and try again." };
  return { rows };
}

export const SPEND_LIMIT_DEFAULT = (s: State) => s.spendBudget ?? {};
export type { Spend };
