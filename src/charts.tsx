// Small hand-made SVG charts: no chart library, works offline.

export const PALETTE = ['#FF6A2B', '#A78BFA', '#38BDF8', '#34D399', '#FBBF24', '#F472B6', '#2DD4BF', '#FB7185', '#818CF8', '#94A3B8'];

export function Ring({ pct, size = 120, stroke = 12, label, sub, dark }: { pct: number; size?: number; stroke?: number; label: string; sub?: string; dark?: boolean }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label} ${sub ?? ''}`}>
      <defs><linearGradient id="ds-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF6A2B" /><stop offset="1" stopColor="#FBBF24" /></linearGradient></defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? 'rgba(255,255,255,.12)' : 'var(--s2)'} strokeWidth={stroke} />
      {p > 0.002 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ds-grad)" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      <text x="50%" y={sub ? '47%' : '53%'} textAnchor="middle" fontFamily="Space Grotesk, Inter, sans-serif" fontWeight="700" fontSize={size * 0.22} fill={dark ? '#FFFFFF' : 'var(--tx)'}>{label}</text>
      {sub && <text x="50%" y="64%" textAnchor="middle" fontSize={size * 0.1} fill={dark ? '#C9D1DC' : 'var(--mu)'}>{sub}</text>}
    </svg>
  );
}

export function Donut({ parts, size = 150, stroke = 24, center, centerSub }: { parts: { label: string; value: number; color: string }[]; size?: number; stroke?: number; center?: string; centerSub?: string }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={parts.map(p => `${p.label} ${Math.round(p.value / total * 100)}%`).join(', ')}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
      {parts.filter(p => p.value > 0).map((p, i) => {
        const len = p.value / total * c; const gap = parts.length > 1 ? Math.min(2, len / 3) : 0;
        const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke}
          strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`} />;
        acc += len; return el;
      })}
      {center && <text x="50%" y={centerSub ? '49%' : '54%'} textAnchor="middle" fontFamily="Space Grotesk, Inter, sans-serif" fontWeight="700" fontSize={size * 0.13} fill="var(--tx)">{center}</text>}
      {centerSub && <text x="50%" y="62%" textAnchor="middle" fontSize={size * 0.08} fill="var(--mu)">{centerSub}</text>}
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
          <span style={{ color: 'var(--mu)', width: 34, textAlign: 'right' }}>{Math.round(p.value / total * 100)}%</span>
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
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 560, display: 'block', margin: '0 auto' }} role="img" aria-label="Debt left over time: Normal versus Attack">
      {[0, 0.5, 1].map(f => <line key={f} x1={L} x2={W - R} y1={T + f * (H - T - B)} y2={T + f * (H - T - B)} stroke="var(--line)" />)}
      <path d={path(normal, first)} fill="none" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="5 4" />
      <path d={path(attack, first)} fill="none" stroke="#FF6A2B" strokeWidth="3" strokeLinejoin="round" />
      <text x={W - R} y={T + 10} fontSize="11" fill="var(--mu)" textAnchor="end">start {fmt(max)}</text>
      {ticks.map(t => <text key={t} x={Math.min(W - R - 2, Math.max(L, x(t)))} y={H - 6} fontSize="11" fill="var(--mu)" textAnchor={t === 0 ? 'start' : t === n ? 'end' : 'middle'}>{t === 0 ? 'Now' : labelAt(t)}</text>)}
    </svg>
  );
}

export function Spark({ points, color, w = 90, h = 30 }: { points: number[]; color: string; w?: number; h?: number }) {
  if (points.length < 2) return null;
  const mx = Math.max(...points), mn = Math.min(...points);
  const pts = points.map((p, i) => `${(i * w / (points.length - 1)).toFixed(1)},${(h - 2 - (p - mn) / ((mx - mn) || 1) * (h - 4)).toFixed(1)}`).join(' ');
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><polyline points={pts} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** Stacked bars: debt left per period, one colour per debt (Tiller-style). */
export function PayoffBars({ start, steps, ids, colors, labelAt, fmt, maxBars = 13, compact }: {
  start: Record<string, number>; steps: Record<string, number>[]; ids: string[]; colors: Record<string, string>;
  labelAt: (k: number) => string; fmt: (n: number) => string; maxBars?: number; compact?: boolean;
}) {
  const W = compact ? 360 : 720, H = compact ? 210 : 240, L = compact ? 48 : 58, B = 22, T = 10;
  const every = Math.max(1, Math.ceil(steps.length / (maxBars - 1)));
  const picked: { k: number; bal: Record<string, number> }[] = [{ k: 0, bal: start }];
  for (let k = every; k <= steps.length; k += every) picked.push({ k, bal: steps[k - 1] });
  if (picked[picked.length - 1].k !== steps.length && steps.length) picked.push({ k: steps.length, bal: steps[steps.length - 1] });
  const max = Math.max(1, ...picked.map(p => ids.reduce((t, id) => t + (p.bal[id] ?? 0), 0)));
  const n = picked.length, gap = compact ? 5 : 8, bw = (W - L - 6 - gap * (n - 1)) / n;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Debt left over time, by debt">
      {[0, 0.5, 1].map(f => { const y = T + (H - T - B) * (1 - f); return <g key={f}><line x1={L} x2={W} y1={y} y2={y} stroke="var(--line)" strokeDasharray="3 4" /><text x={L - 8} y={y + 4} textAnchor="end" fontSize="12" fill="var(--mu)">{fmt(max * f)}</text></g>; })}
      {picked.map((p, i) => {
        const x = L + 4 + i * (bw + gap); let y = H - B;
        return (
          <g key={i}>
            {ids.map(id => { const v = p.bal[id] ?? 0; if (v <= 0.5) return null; const hh = v / max * (H - T - B); y -= hh; return <rect key={id} x={x} y={y} width={bw} height={Math.max(0.5, hh - 1.5)} rx="3" fill={colors[id]} />; })}
            {(n <= 8 || i % 2 === 0) && <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--mu)">{i === 0 ? 'Now' : labelAt(p.k)}</text>}
          </g>
        );
      })}
    </svg>
  );
}
