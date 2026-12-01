import type { ReactNode } from 'react';
import type { Role, Safety, State } from './types';
import { money } from './money';

export type Setter = (fn: (s: State) => State) => void;

export const SAFETY_LABEL: Record<Safety, string> = { flex: 'Flexible', under: 'Can go under', never: 'Never touch', fixed: 'Fixed' };

export const ROLE_INFO: Record<Role, { label: string; short: string; text: string; color: string; icon: string }> = {
  lower: { label: 'Can lower', short: 'Can lower', icon: '⬇', color: '#FBBF24', text: 'Attack may pay less on this one (by an amount you choose, never below the minimum). The money saved goes to the target debt.' },
  strike: { label: 'Normal, can take extra', short: 'Takes extra', icon: '🎯', color: '#FF6A2B', text: 'Keeps its normal payment. When it is its turn, it gets the extra money to finish sooner.' },
  speed: { label: 'Fixed, extra at the end', short: 'Extra last', icon: '🚗', color: '#34D399', text: 'Its payment can\'t be lowered (like a car). Once the other debts are gone, all the rolled-over money goes here to finish it sooner.' },
  fixed: { label: 'Fixed instalments', short: 'Fixed', icon: '🔒', color: '#38BDF8', text: 'Fixed amounts that can\'t change (like Payflex). It just gets paid as normal; when it finishes, its payment rolls on to the next debt.' },
  keep: { label: 'Leave out of Attack', short: 'Left out', icon: '🛡', color: '#94A3B8', text: 'Never changed and never gets extra money. When it finishes, its payment is yours again.' },
};
export function RolePill({ role }: { role: Role }) {
  const r = ROLE_INFO[role];
  return <span className="pill" style={{ background: r.color + '26', color: r.color }}>{r.icon} {r.short}</span>;
}

export function Pill({ k, children }: { k: Safety | 'behind'; children?: ReactNode }) {
  return <span className={`pill p-${k}`}>{children ?? (k === 'behind' ? 'Behind' : SAFETY_LABEL[k])}</span>;
}

export function Switch({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => onChange(!on)}>
      <span>{children}</span><span className="track" aria-hidden="true" />
    </button>
  );
}

export function Seg<T extends string>({ value, options, onChange, orange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; orange?: boolean }) {
  return (
    <div className={'seg' + (orange ? ' orange' : '')}>
      {options.map(o => <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>)}
    </div>
  );
}

const PATHS: Record<string, ReactNode> = {
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  budget: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></>,
  accounts: <path d="M4 6h16M4 12h16M4 18h10" />,
  debts: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h4" /></>,
  plan: <><path d="M5 19L19 5" /><path d="M5 8h6M13 16h6" /></>,
  track: <><path d="M4 19V5" /><path d="M4 19h16" /><path d="M8 15l4-4 3 3 5-6" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>,
  attack: <><path d="M5 19L19 5" /><path d="M5 8h6M13 16h6" /></>,
  more: <><circle cx="6" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="18" cy="12" r="1.5" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12l4 4 10-10" />,
  warn: <><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17v.5" /></>,
  chat: <path d="M5 5h14v10H9l-4 4z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></>,
  cart: <><path d="M3 4h2l2.4 11h11L21 7H6.2" /><circle cx="9" cy="19" r="1.5" /><circle cx="17" cy="19" r="1.5" /></>,
  goal: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" /></>,
  cal: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  report: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
};
export function Icon({ name, size = 22, color = 'currentColor' }: { name: keyof typeof PATHS | string; size?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}

export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="top-bar">
      {onBack && <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}><Icon name="back" /></button>}
      <h1 style={{ flex: 1, fontSize: 21 }}>{title}</h1>
      {right}
    </div>
  );
}

export function useMoney(state: State) {
  return (n: number, cents = false) => money(n, state.settings.currency, state.settings.locale, cents);
}

export function NumField({ label, value, onChange, step = '0.01', hint }: { label: string; value: number; onChange: (n: number) => void; step?: string; hint?: string }) {
  return (
    <label className="field">{label}
      <input type="number" inputMode="decimal" step={step} value={Number.isFinite(value) ? value : 0}
        onChange={e => onChange(e.target.value === '' ? 0 : parseFloat(e.target.value))} />
      {hint && <span className="small">{hint}</span>}
    </label>
  );
}

/** Always-visible Normal | Attack switch. */
export function ModeSwitch({ active, onNormal, onAttack, big }: { active: boolean; onNormal: () => void; onAttack: () => void; big?: boolean }) {
  return (
    <div className={'mode-switch' + (big ? ' big' : '')} role="group" aria-label="Payment mode">
      <button type="button" aria-pressed={!active} onClick={() => { if (active) onNormal(); }}>Normal</button>
      <button type="button" aria-pressed={active} className="atk" onClick={() => { if (!active) onAttack(); }}>Attack</button>
    </div>
  );
}

/** Bottom sheet dialog. */
export function Sheet({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()}>
        <span className="sheet-grip" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
