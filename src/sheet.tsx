import type { ReactNode } from 'react';

/** Spreadsheet-style building blocks (in the look of the planner sheets, our colours). */

export function SumBoxes({ items }: { items: { label: string; value: string; sub?: ReactNode; tone?: 'pos' | 'neg' | 'accent' }[] }) {
  return (
    <div className="sum-boxes">
      {items.map(i => (
        <div key={i.label} className="sum-box">
          <div className="sum-label">{i.label}</div>
          <div className="sum-val" style={{ color: i.tone === 'pos' ? 'var(--green)' : i.tone === 'neg' ? 'var(--neg)' : i.tone === 'accent' ? 'var(--accent-text)' : undefined }}>{i.value}</div>
          {i.sub && <div className="small">{i.sub}</div>}
        </div>
      ))}
    </div>
  );
}

export interface Col { label: string; right?: boolean; hideSm?: boolean; width?: string }
export interface SRow { key: string; cells: ReactNode[]; onClick?: () => void; dim?: boolean; hot?: boolean }

export function SheetTable({ title, cols, rows, total, empty, foot, action }: { title?: ReactNode; cols: Col[]; rows: SRow[]; total?: ReactNode[]; empty?: ReactNode; foot?: ReactNode; action?: ReactNode }) {
  return (
    <section className="sheet-block">
      {(title || action) && <div className="row sheet-title"><span>{title}</span>{action}</div>}
      <div className="xt-wrap">
        <table className="xt">
          <colgroup>{cols.map((c, i) => <col key={i} style={c.width ? { width: c.width } : undefined} className={c.hideSm ? 'hide-sm' : undefined} />)}</colgroup>
          <thead><tr>{cols.map((c, i) => <th key={i} className={(c.right ? 'r ' : '') + (c.hideSm ? 'hide-sm' : '')}>{c.label}</th>)}</tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.key} onClick={r.onClick} className={(r.onClick ? 'click ' : '') + (r.dim ? 'dim ' : '') + (r.hot ? 'hot' : '')}>
                {r.cells.map((c, i) => <td key={i} className={(cols[i]?.right ? 'r ' : '') + (cols[i]?.hideSm ? 'hide-sm' : '')}>{c}</td>)}
              </tr>
            ))}
            {!rows.length && empty && <tr><td colSpan={cols.length} className="small" style={{ padding: '10px 8px' }}>{empty}</td></tr>}
          </tbody>
          {total && <tfoot><tr>{total.map((c, i) => <td key={i} className={(cols[i]?.right ? 'r ' : '') + (cols[i]?.hideSm ? 'hide-sm' : '')}>{c}</td>)}</tr></tfoot>}
        </table>
      </div>
      {foot}
    </section>
  );
}

/** Difference cell: green when better than the plan, red when worse. */
export function Diff({ v, m, income }: { v: number; m: (n: number) => string; income?: boolean }) {
  if (Math.abs(v) < 0.5) return <span className="small">–</span>;
  const good = income ? v > 0 : v > 0; // v is already "better" positive
  return <strong style={{ color: good ? 'var(--green)' : 'var(--neg)' }}>{v > 0 ? '' : '−'}{m(Math.abs(v))}</strong>;
}

/** Horizontal bars: "Where my money went". */
export function HBars({ items, m, title }: { items: { label: string; value: number; color?: string }[]; m: (n: number) => string; title: string }) {
  const max = Math.max(1, ...items.map(i => i.value));
  return (
    <section className="sheet-block">
      <div className="sheet-title"><span>{title}</span></div>
      <div className="hbars">
        {items.filter(i => i.value > 0.5).map(i => (
          <div key={i.label} className="hb">
            <span className="hb-l">{i.label}</span>
            <span className="hb-t"><i style={{ width: (i.value / max * 100) + '%', background: i.color ?? 'var(--orange)' }} /></span>
            <span className="hb-v">{m(i.value)}</span>
          </div>
        ))}
        {!items.some(i => i.value > 0.5) && <div className="small">Nothing yet.</div>}
      </div>
    </section>
  );
}
