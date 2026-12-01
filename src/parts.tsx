import type { Account, Cycle, State } from './types';
import { compare, linesFrom, minFor, stepLabel, type Compare, type Line } from './engine';
import { CYCLE_LABEL } from './money';
import { planExtra, planOpts, summary } from './budget';
import { Icon, type Setter } from './ui';
import { PALETTE } from './charts';

export interface Suggestion { title: string; body: string; action?: { label: string; run: () => void } }

const today = () => new Date().toISOString().slice(0, 10);

/** Rule-based coach: works offline. Built-in AI adds to these later. */
export function suggestions(state: State, lines: Line[], c: Compare, set: Setter, m: (n: number) => string): Suggestion[] {
  const out: Suggestion[] = [];
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const s = summary(state);
  const plan = state.plan;
  const spare = Math.max(0, s.left - (plan.extra || 0));
  const lumpNow = (plan.onceOffs ?? []).filter(o => o.date <= today()).reduce((t, o) => t + o.amount, 0);
  const sorted = [...lines].sort((a, b) => a.balance - b.balance);
  const setPlan = (p: Partial<State['plan']>) => set(st => ({ ...st, plan: { ...st.plan, ...p } }));

  const small = sorted.find(l => l.balance > 0 && l.balance - minFor(l, plan.level) <= spare + lumpNow);
  const need = small ? Math.ceil(small.balance - minFor(small, plan.level)) : 0;
  if (small && need > lumpNow && need > 0) {
    const add = need - lumpNow;
    out.push({
      title: `Finish ${small.name} this ${per}`,
      body: `Pay ${m(add)} once-off on top of the normal ${m(minFor(small, plan.level))}. It's gone now, and its ${m(small.normal)} a ${per} rolls straight to the next debt. Check that they allow early payment.`,
      action: { label: `Add ${m(add)} once-off`, run: () => setPlan({ onceOffs: [...(plan.onceOffs ?? []), { id: Math.random().toString(36).slice(2, 8), label: `Finish ${small.name}`, amount: add, date: today() }] }) },
    });
  }
  if (spare > 50 && (plan.extra || 0) === 0) {
    const extra = Math.floor(spare * 0.5 / 50) * 50;
    if (extra > 0) {
      const t = compare(lines, plan.level, extra + planExtra(state), cycle, planOpts(state));
      out.push({
        title: `Put ${m(extra)} a ${per} of your surplus on debt`,
        body: `That's half of what's left over (${m(spare)}); the rest stays yours. Debt-free ${t.attack.finished ? stepLabel(t.attack.steps, cycle) : 'later'} instead of ${c.attack.finished ? stepLabel(c.attack.steps, cycle) : 'never'}.`,
        action: { label: `Use ${m(extra)} a ${per}`, run: () => setPlan({ extra }) },
      });
    }
  }
  const pri = plan.priority ?? 'snowball';
  const withApr = lines.filter(l => l.apr > 0);
  if (pri === 'snowball' && withApr.length >= 2) {
    const av = compare(lines, plan.level, planExtra(state), cycle, { ...planOpts(state), priority: 'avalanche' });
    const saved = c.attack.interest - av.attack.interest;
    if (saved > 200) out.push({ title: 'Avalanche saves more interest', body: `Paying the highest interest rate first would save about ${m(saved)} in interest, but your first debt takes longer to disappear. Snowball keeps the quick wins.`, action: { label: 'Try Avalanche', run: () => setPlan({ priority: 'avalanche' }) } });
  }
  const sameMin = lines.filter(l => (l.safety === 'flex' || l.safety === 'under') && l.min >= l.normal - 0.5 && l.balance > 5000);
  if (plan.level !== 'help' && sameMin.length) out.push({ title: 'Find out your real minimums', body: `${sameMin.map(l => l.name).join(', ')}: the minimum is set the same as what you pay. The real minimum is on the statement. Paying the minimum there frees money to finish small debts faster.` });
  const noApr = lines.filter(l => !l.apr && !l.id.includes(':arrears') && l.balance > 3000);
  if (noApr.length) out.push({ title: 'Add interest rates', body: `${noApr.map(l => l.name).join(', ')} have no interest rate, so dates are a bit early and interest shows R0. The rate is on each statement.` });
  if (s.available > 0) out.push({ title: 'Keep the cards in the drawer', body: `${m(s.available)} is still open on your cards. That's borrowed money, not yours: using it undoes the plan. Ask the banks to lower the limits as each card is paid down.` });
  return out;
}

export function SuggestionList({ items, max }: { items: Suggestion[]; max?: number }) {
  const list = max ? items.slice(0, max) : items;
  if (!list.length) return null;
  return (
    <div className="card col">
      <div className="row"><div className="label">Smart suggestions</div><span className="small">you decide</span></div>
      {list.map((t, i) => (
        <div key={i} className="col" style={{ gap: 6, borderTop: i ? '1px solid var(--line)' : 0, paddingTop: i ? 10 : 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><Icon name="chat" size={20} color="var(--accent-text)" /><strong style={{ fontSize: 15 }}>{t.title}</strong></div>
          <div style={{ fontSize: 14, lineHeight: 1.45 }}>{t.body}</div>
          {t.action && <button type="button" className="btn dark small" style={{ alignSelf: 'flex-start' }} onClick={t.action.run}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

export function PayList({ state, lines, c, m, limit }: { state: State; lines: Line[]; c: Compare; m: (n: number) => string; limit?: number }) {
  const per = CYCLE_LABEL[state.settings.cycle];
  const pays = (state.plan.active ? c.attack.schedule[0]?.pays : undefined);
  const rows = [...lines].sort((a, b) => a.balance - b.balance);
  const shown = limit ? rows.slice(0, limit) : rows;
  const total = rows.reduce((t, l) => t + (pays ? pays[l.id] ?? 0 : Math.min(l.normal, l.balance)), 0);
  return (
    <div className="card col">
      <div className="row"><div className="label">Pay this {per}</div><span className="small">{state.plan.active ? 'Attack plan' : 'normal'} · {m(total)}</span></div>
      {shown.map(l => {
        const p = pays ? pays[l.id] ?? 0 : Math.min(l.normal, l.balance);
        const extra = pays ? p - minFor(l, state.plan.level) : 0;
        const done = pays ? c.attack.clear[l.id] === 1 : l.balance <= l.normal;
        return (
          <div key={l.id} className="row" style={{ fontSize: 14, alignItems: 'flex-start' }}>
            <span>{l.name}{done ? <span className="pill p-flex" style={{ marginLeft: 6 }}>paid off!</span> : null}<div className="small">owe {m(l.balance)}</div></span>
            <span style={{ textAlign: 'right' }}><strong>{p > 0 ? m(p) : '—'}</strong>{extra > 0.5 ? <div className="small" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>+{m(extra)} extra</div> : null}</span>
          </div>
        );
      })}
      {limit && rows.length > limit && <div className="small">+ {rows.length - limit} more on the Plan tab</div>}
    </div>
  );
}

/** Starting point of a debt: its first recorded balance. */
export function baseOf(a: Account) { return Math.max(Math.abs(a.history[0]?.balance ?? a.balance), Math.abs(a.balance)); }

export function categoryColors(accounts: Account[]): Record<string, string> {
  const cats = [...new Set(accounts.map(a => a.category || 'Other'))];
  return Object.fromEntries(cats.map((c, i) => [c, PALETTE[i % PALETTE.length]]));
}

export function periodKey(cycle: Cycle, d = new Date()): string {
  if (cycle === 'monthly') return `m:${d.getFullYear()}-${d.getMonth() + 1}`;
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const anchor = new Date(2024, 0, 1); // a Monday
  const days = Math.floor((day.getTime() - anchor.getTime()) / 86400000);
  return cycle === 'weekly' ? `w:${Math.floor(days / 7)}` : `f:${Math.floor(days / 14)}`;
}

/** Switch to Attack Mode (asks first). */
export function activateAttack(state: State, set: Setter) {
  const lines = linesFromState(state);
  if (!lines.length) { alert('Add a debt with a balance first (Debts tab).'); return; }
  if (!confirm('Switch to Attack Mode?\n\nYour pay day list changes to the Attack amounts. "Keep normal" accounts stay the same. You can go back to Normal any time.')) return;
  set(st => ({ ...st, plan: { ...st.plan, active: true, startedAt: new Date().toISOString(), startTotal: lines.reduce((t, l) => t + l.balance, 0), startBalances: Object.fromEntries(lines.map(l => [l.id, l.balance])) } }));
}
export function backToNormal(set: Setter) {
  if (confirm('Go back to Normal mode?\n\nNormal payments come back on your pay day list. Paid-off debts stay paid off, and your plan settings are kept.')) set(st => ({ ...st, plan: { ...st.plan, active: false } }));
}
function linesFromState(state: State) { return linesFrom(state.accounts, state.settings.cycle); }
