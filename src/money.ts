import type { Cycle } from './types';

const PER_YEAR: Record<Cycle, number> = { weekly: 52, fortnightly: 26, monthly: 12 };

/** Convert an amount paid every `from` into the same money every `to`. */
export function convert(amount: number, from: Cycle, to: Cycle): number {
  if (from === to) return amount;
  return (amount * PER_YEAR[from]) / PER_YEAR[to];
}
export const toMonthly = (a: number, f: Cycle) => convert(a, f, 'monthly');

export const CYCLE_LABEL: Record<Cycle, string> = { weekly: 'week', fortnightly: '2 weeks', monthly: 'month' };

export const CURRENCIES: { code: string; locale: string; label: string }[] = [
  { code: 'ZAR', locale: 'en-ZA', label: 'South African rand (R)' },
  { code: 'USD', locale: 'en-US', label: 'US dollar ($)' },
  { code: 'EUR', locale: 'de-DE', label: 'Euro (€)' },
  { code: 'GBP', locale: 'en-GB', label: 'British pound (£)' },
  { code: 'AUD', locale: 'en-AU', label: 'Australian dollar' },
  { code: 'CAD', locale: 'en-CA', label: 'Canadian dollar' },
  { code: 'NZD', locale: 'en-NZ', label: 'New Zealand dollar' },
  { code: 'NGN', locale: 'en-NG', label: 'Nigerian naira (₦)' },
  { code: 'KES', locale: 'en-KE', label: 'Kenyan shilling' },
  { code: 'GHS', locale: 'en-GH', label: 'Ghanaian cedi' },
  { code: 'BWP', locale: 'en-BW', label: 'Botswana pula' },
  { code: 'NAD', locale: 'en-NA', label: 'Namibian dollar' },
  { code: 'INR', locale: 'en-IN', label: 'Indian rupee (₹)' },
  { code: 'PHP', locale: 'en-PH', label: 'Philippine peso' },
  { code: 'IDR', locale: 'id-ID', label: 'Indonesian rupiah' },
  { code: 'BRL', locale: 'pt-BR', label: 'Brazilian real' },
  { code: 'MXN', locale: 'es-MX', label: 'Mexican peso' },
  { code: 'AED', locale: 'en-AE', label: 'UAE dirham' },
  { code: 'JPY', locale: 'ja-JP', label: 'Japanese yen (¥)' },
];

let fmtCache: { key: string; f0: Intl.NumberFormat; f2: Intl.NumberFormat } | null = null;
function fmts(currency: string, locale: string) {
  const key = currency + locale;
  if (!fmtCache || fmtCache.key !== key) {
    let f0: Intl.NumberFormat, f2: Intl.NumberFormat;
    try {
      f0 = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0, minimumFractionDigits: 0 });
      f2 = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    } catch {
      f0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
      f2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    }
    fmtCache = { key, f0, f2 };
  }
  return fmtCache;
}
export function money(n: number, currency: string, locale: string, cents = false): string {
  const v = Number.isFinite(n) ? n : 0;
  return (cents ? fmts(currency, locale).f2 : fmts(currency, locale).f0).format(Math.abs(v) < 0.005 ? 0 : v);
}

export function moneyShort(n: number, currency: string, locale: string): string {
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 0 }).format(n); }
  catch { return Math.round(n / 1000) + 'k'; }
}

export function monthName(offset: number, start = new Date()): string {
  const d = new Date(start.getFullYear(), start.getMonth() + offset, 1);
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export const uid = () => Math.random().toString(36).slice(2, 10);
