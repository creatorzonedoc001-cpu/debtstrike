// Small hand-made SVG charts: no chart library, works offline.

export const PALETTE = ['#FF5A1F', '#0F1B2D', '#0EA5E9', '#16A34A', '#A855F7', '#F59E0B', '#64748B', '#EC4899', '#14B8A6', '#94A3B8'];

export function Ring({ pct, size = 120, stroke = 12, label, sub, dark }: { pct: number; size?: number; stroke?: number; label: string; sub?: string; dark?: boolean }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label} ${sub ?? ''}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? '#334155' : '#E2E8F0'} strokeWidth={stroke} />
      {p > 0.002 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#FF5A1F" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      <text x="50%" y={sub ? '47%' : '53%'} textAnchor="middle" fontFamily="Space Grotesk, Inter, sans-serif" fontWeight="700" fontSize={size * 0.22} fill={dark ? '#FFFFFF' : '#0F1B2D'}>{label}</text>
      {sub && <text x="50%" y="64%" textAnchor="middle" fontSize={size * 0.1} fill={dark ? '#C9D1DC' : '#4B5768'}>{sub}</text>}
    </svg>
  );
}

export function Donut({ parts, size = 150, stroke = 24, center, centerSub }: { parts: { label: string; value: number; color: string }[]; size?: number; stroke?: number; center?: string; centerSub?: string }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={parts.map(p => `${p.label} ${Math.round(p.value / total * 100)}%`).join(', ')}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF1F5" strokeWidth={stroke} />
      {parts.filter(p => p.value > 0).map((p, i) => {
        const len = p.value / total * c; const gap = parts.length > 1 ? Math.min(2, len / 3) : 0;
        const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke}
          strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`} />;
        acc += len; return el;
      })}
      {center && <text x="50%" y={centerSub ? '49%' : '54%'} textAnchor="middle" fontFamily="Space Grotesk, Inter, sans-serif" fontWeight="700" fontSize={size * 0.13} fill="#0F1B2D">{center}</text>}
      {centerSub && <text x="50%" y="62%" textAnchor="middle" fontSize={size * 0.08} fill="#4B5768">{centerSub}</text>}
    </svg>
  );
}

export function Legend({ parts, fmt }: { parts: { label: string; value: number; color: string }[]; fmt: (n: number) => string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, flex: 1, minWidth: 0 }}>
      {parts.map(p => (
        <div key={p.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: p.color, flex: 'none' }} />
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.label}</span>
          <strong style={{ whiteSpace: 'nowrap' }}>{fmt(p.value)}</strong>
          <span style={{ color: '#4B5768', width: 34, textAlign: 'right' }}>{Math.round(p.value / total * 100)}%</span>
        </div>
      ))}
    </div>
  );
}

/** Two falling lines: debt left per period, Normal vs Attack. */
export function PayoffChart({ normal, attack, labelAt, fmt, startTotal }: { normal: number[]; attack: number[]; labelAt: (k: number) => string; fmt: (n: number) => string; startTotal: number }) {
  const W = 340, H = 170, L = 8, R = 8, T = 12, B = 24;
  const start = Math.max(startTotal, normal[0] ?? 0, attack[0] ?? 0);
  const n = Math.max(normal.length, attack.length, 2);
  const max = Math.max(start, ...normal.slice(0, 1), 1);
  const x = (k: number) => L + (k / (n)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const path = (arr: number[], first: number) => [`M ${x(0)} ${y(first)}`, ...arr.map((v, i) => `L ${x(i + 1)} ${y(v)}`)].join(' ');
  const first = start;
  const ticks = [0, Math.round(n / 2), n];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Debt left over time: Normal versus Attack">
      {[0, 0.5, 1].map(f => <line key={f} x1={L} x2={W - R} y1={T + f * (H - T - B)} y2={T + f * (H - T - B)} stroke="#EEF1F5" />)}
      <path d={path(normal, first)} fill="none" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="5 4" />
      <path d={path(attack, first)} fill="none" stroke="#FF5A1F" strokeWidth="3" />
      <text x={L} y={T + 10} fontSize="11" fill="#4B5768">{fmt(max)}</text>
      {ticks.map(t => <text key={t} x={Math.min(W - R - 2, Math.max(L, x(t)))} y={H - 6} fontSize="11" fill="#4B5768" textAnchor={t === 0 ? 'start' : t === n ? 'end' : 'middle'}>{t === 0 ? 'Now' : labelAt(t)}</text>)}
    </svg>
  );
}
