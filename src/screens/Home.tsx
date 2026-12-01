import type { State } from '../types';
import { payItems, planCompare, summary, type PayItem } from '../budget';
import { roleOf, shortLabel, stepDate } from '../engine';
import { CYCLE_LABEL, moneyShort } from '../money';
import { ModeSwitch, useMoney, type Setter } from '../ui';
import { SafeCard } from './Spend';
import { shareWhatsApp } from './Report';
import { Donut, Legend, PayoffBars, Ring, Spark } from '../charts';
import { SuggestionList, activateAttack, backToNormal, baseOf, categoryColors, suggestions } from '../parts';

const DEBT_COLORS = ['#FF6A2B', '#A78BFA', '#38BDF8', '#34D399', '#FBBF24', '#F472B6', '#2DD4BF', '#FB7185', '#818CF8', '#94A3B8'];

function countdown(to: Date) {
  const now = new Date();
  let months = (to.getFullYear() - now.getFullYear()) * 12 + to.getMonth() - now.getMonth();
  if (to.getDate() < now.getDate()) months--;
  months = Math.max(0, months);
  const weeks = Math.max(0, Math.round((to.getTime() - now.getTime()) / (7 * 86400000)));
  return { years: Math.floor(months / 12), months: months % 12, weeks };
}

function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

export default function Home({ state, set, go, open, update, spend }: { state: State; set: Setter; go: (tab: string) => void; open: (id: string) => void; update: () => void; spend: () => void }) {
  const m = useMoney(state);
  const s = summary(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const { lines, c } = planCompare(state);
  const sim = state.plan.active ? c.attack : c.normal;
  const freeDate = sim.finished ? stepDate(sim.steps, cycle) : null;
  const cd = freeDate ? countdown(freeDate) : null;
  const debts = state.accounts.filter(a => a.kind === 'debt');
  const open_ = debts.filter(a => Math.abs(a.balance) > 0.005).sort((a, b) => Math.abs(a.balance) - Math.abs(b.balance));
  const base = debts.reduce((t, a) => t + baseOf(a), 0);
  const now = debts.reduce((t, a) => t + Math.abs(a.balance), 0);
  const struck = Math.max(0, base - now);
  const pct = base ? struck / base : 0;
  const tips = suggestions(state, lines, c, set, n => m(n));
  const lineColors = Object.fromEntries(lines.map((l, i) => [l.id, DEBT_COLORS[i % DEBT_COLORS.length]]));
  const catColors = categoryColors(debts);
  const byCat = new Map<string, number>();
  for (const a of open_) byCat.set(a.category || 'Other', (byCat.get(a.category || 'Other') ?? 0) + Math.abs(a.balance));
  const catParts = [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, color: catColors[label] }));
  const proj = (state.plan.active ? c.attack : c.normal).totals;
  const projSpark = [lines.reduce((t, l) => t + l.balance, 0), ...proj.filter((_, i) => i % Math.max(1, Math.ceil(proj.length / 12)) === 0)];
  const startBal = Object.fromEntries(lines.map(l => [l.id, l.balance]));
  const firstGone = Object.entries(sim.clear).sort((a, b) => a[1] - b[1])[0];
  const firstGoneName = firstGone ? lines.find(l => l.id === firstGone[0])?.name : null;
  const empty = debts.length === 0 && state.incomes.length === 0;
  const pd = payItems(state);
  const pay = Object.fromEntries(pd.items.map(i => [i.id, i]));
  const payWhen = pd.win.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  if (empty) return <Welcome go={go} name={state.settings.name} />;

  return (
    <>
      <div className="dash-head">
        <div><h1 style={{ fontSize: 26 }}>{greeting()}{state.settings.name ? ', ' + state.settings.name : ''}</h1><div className="sub">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · your money at a glance</div></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <ModeSwitch active={state.plan.active} onNormal={() => backToNormal(set)} onAttack={() => activateAttack(state, set)} />
          <button type="button" className="btn dark small" onClick={update}>Update balances</button>
        </div>
      </div>

      <div className="dash-kpis">
        <Kpi label={`Income / ${per}`} value={m(s.income)} sub="in your budget" dot="#2DD4BF" />
        <Kpi label="Going out" value={m(s.income - s.left)} sub="bills, debt, you" dot="#38BDF8" />
        <Kpi label={s.left < 0 ? 'Short' : 'Surplus'} value={m(s.left)} sub="left to give a job" dot="#34D399" tone={s.left < 0 ? 'neg' : 'pos'} onClick={() => go('budget')} />
        <Kpi label="Still owe" value={m(now)} sub={state.plan.active ? 'on the strike plan' : 'all debts'} dot="#FF6A2B" spark={<Spark points={projSpark} color="#FF6A2B" w={84} h={28} />} onClick={() => go('debts')} />
        <Kpi label="Debt-free" value={freeDate ? freeDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : 'Not yet'} sub={cd ? (cd.years ? `${cd.years}y ${cd.months}m to go` : `${cd.months} months to go`) : 'add payments'} dot="#FBBF24" tone="amber" onClick={() => go('plan')} />
      </div>

      <div className="dash-row even">
        <PayDayCard state={state} go={go} />
        <SafeCard state={state} onSpend={spend} compact />
      </div>

      {debts.length > 0 && (
        <div className="dash-row">
          <div className="card col" style={{ gap: 8 }}>
            <div className="row"><div className="label">{state.plan.active ? 'Strike plan' : 'Payoff'} · debt left over time</div>{freeDate && <span className="small" style={{ color: 'var(--green)', fontWeight: 700 }}>Debt-free {freeDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>}</div>
            {sim.balances.length > 0
              ? <PayoffBars start={startBal} steps={sim.balances} ids={[...lines].sort((a, b) => b.balance - a.balance).map(l => l.id)} colors={lineColors} labelAt={k => shortLabel(k, cycle)} fmt={n => moneyShort(n, state.settings.currency, state.settings.locale)} compact={typeof window !== 'undefined' && window.innerWidth < 600} maxBars={typeof window !== 'undefined' && window.innerWidth < 600 ? 7 : 13} />
              : <div className="small">Add payments to see the chart.</div>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
              {lines.map(l => <span key={l.id} className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: lineColors[l.id] }} />{l.name}</span>)}
            </div>
            {!state.plan.active && c.attack.finished && c.normal.finished && c.stepsSooner > 0 && <button type="button" className="btn primary" onClick={() => go('plan')}>Attack Mode: debt-free {stepDate(c.attack.steps, cycle).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} instead →</button>}
          </div>
          <div className="card hero col" style={{ gap: 12 }}>
            <div className="row"><span className="label" style={{ color: '#FFB08A' }}>Debt-free countdown</span><button type="button" className="pill" onClick={() => go('plan')} style={{ border: 0, cursor: 'pointer', background: state.plan.active ? 'var(--orange)' : 'rgba(255,255,255,.12)', color: state.plan.active ? 'var(--on-accent)' : '#fff' }}>{state.plan.active ? 'Attack · active' : 'Normal'}</button></div>
            <div className="row" style={{ justifyContent: 'flex-start', gap: 16 }}>
              <Ring pct={pct} size={124} stroke={13} label={`${Math.round(pct * 100)}%`} sub="struck" dark />
              <div className="col" style={{ gap: 6 }}>
                {cd ? <div><span className="big" style={{ fontSize: 44, color: '#fff' }}>{cd.years ? cd.years : cd.months}</span> <span style={{ color: '#C9D1DC' }}>{cd.years ? `year${cd.years > 1 ? 's' : ''} ${cd.months} mo` : 'months'}</span></div> : <div className="mid" style={{ color: '#fff' }}>Not on track</div>}
                <div style={{ fontSize: 14, color: '#C9D1DC' }}>Paid off <strong style={{ color: '#34D399' }}>{m(struck)}</strong></div>
                <div style={{ fontSize: 14, color: '#C9D1DC' }}>Still owe <strong style={{ color: '#FF8A5B' }}>{m(now)}</strong></div>
              </div>
            </div>
            {firstGoneName && firstGone && <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(52,211,153,.14)', color: '#34D399', fontSize: 14, fontWeight: 600 }}>Next win: {firstGoneName} gone {stepDate(firstGone[1], cycle).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</div>}
            {!cd && <div style={{ fontSize: 14, color: '#C9D1DC' }}>Some debts have no payment set, so they never finish.</div>}
          </div>
        </div>
      )}

      {open_.length > 0 && (
        <div className="dash-row">
          <div className="card col" style={{ gap: 4 }}>
            <div className="row"><div className="label">Your debts</div><span className="small">{state.plan.active ? <strong style={{ color: 'var(--accent-text)' }}>Attack amounts</strong> : 'Normal amounts'} · smallest first</span></div>
            <table className="dtable">
              <thead><tr><th>Debt</th><th className="hide-sm">Category</th><th className="r">Balance</th><th className="r" title={"Pay day " + payWhen}>Pay now</th><th className="r hide-sm">Rate</th><th className="hide-sm">Progress</th><th className="r">Gone</th></tr></thead>
              <tbody>
                {open_.map(a => {
                  const col = lineColors[a.id] ?? '#94A3B8'; const b = baseOf(a); const p = b ? (b - Math.abs(a.balance)) / b : 0; const k = sim.clear[a.id];
                  return (
                    <tr key={a.id} onClick={() => open(a.id)} style={{ cursor: 'pointer' }}>
                      <td><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span className="dot" style={{ background: col }} /><strong>{a.name}</strong></span></td>
                      <td className="hide-sm"><span className="pill" style={{ background: catColors[a.category] + '26', color: catColors[a.category] }}>{a.category}</span></td>
                      <td className="r"><span className="bal">{m(Math.abs(a.balance))}</span></td>
                      <td className="r"><PayCell it={pay[a.id]} attack={state.plan.active} m={m} /></td>
                      <td className="r hide-sm small">{a.apr ? a.apr + '%' : '—'}</td>
                      <td className="hide-sm" style={{ width: 130 }}><div className="bar" style={{ height: 7 }}><div style={{ width: Math.max(2, p * 100) + '%', background: col }} /></div><div className="small">{Math.round(p * 100)}% paid</div></td>
                      <td className="r" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{k ? shortLabel(k, cycle) : roleOf(a) === 'keep' ? 'keep normal' : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="card col">
            <div className="label">Balance by category</div>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '6px 0' }}><Donut parts={catParts} size={168} stroke={24} center={m(now)} centerSub="still owe" /></div>
            <Legend parts={catParts} fmt={n => m(n)} />
          </div>
        </div>
      )}

      {s.limit > 0 && <div className="card" style={{ fontSize: 14 }}><strong>{m(s.available)}</strong> still open on your cards: <strong>borrowed money, not yours</strong>. Leave it unused.</div>}

      <div className="dash-row even">
        <SuggestionList items={tips} max={3} />
      </div>
    </>
  );
}

function PayCell({ it, attack, m }: { it?: PayItem; attack: boolean; m: (n: number) => string }) {
  if (!it) return <span className="small">—</span>;
  const amt = attack ? it.attack : it.normal;
  const diff = it.attack - it.normal;
  if (amt <= 0.005) return <span className="small">{it.dueOn ? 'due ' + it.dueOn.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—'}</span>;
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.2 }}>
      <strong style={{ color: attack && diff > 0.5 ? 'var(--accent-text)' : undefined, whiteSpace: 'nowrap' }}>{it.paid >= amt - 0.5 && it.paid > 0 ? '✓ ' : ''}{m(amt)}</strong>
      {attack && Math.abs(diff) > 0.5 && <span className="small" style={{ whiteSpace: 'nowrap' }}><span className="struck-amt">{m(it.normal)}</span> {diff > 0 ? '+strike' : 'lowered'}</span>}
    </span>
  );
}

function PayDayCard({ state, go }: { state: State; go: (t: string) => void }) {
  const m = useMoney(state);
  const attack = state.plan.active;
  const { items, win } = payItems(state);
  const amt = (i: { normal: number; attack: number }) => attack ? i.attack : i.normal;
  const now = items.filter(i => amt(i) > 0.005 || i.paid > 0.005);
  const total = now.reduce((t, i) => t + amt(i), 0), paid = now.reduce((t, i) => t + i.paid, 0);
  const done = now.filter(i => i.paid > 0 && i.paid >= amt(i) - 0.5).length;
  const target = now.find(i => i.target);
  return (
    <div className="card col" style={{ gap: 10 }}>
      <div className="row"><div className="label">Pay day · {win.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</div><span className="pill" style={attack ? { background: 'var(--orange)', color: '#0B1220' } : undefined}>{attack ? 'Attack' : 'Normal'}</span></div>
      <div className="row" style={{ alignItems: 'baseline' }}><span className="mid">{m(total - paid)}</span><span className="small">still to pay · {done} of {now.length} done</span></div>
      <div className="bar"><div style={{ width: (total ? Math.min(100, paid / total * 100) : 0) + '%', background: 'var(--green)' }} /></div>
      {target && attack && <div className="small">🎯 Strike: <strong style={{ color: 'var(--accent-text)' }}>{m(target.attack)}</strong> on {target.name}</div>}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn primary" style={{ flex: 1 }} onClick={() => go('plan')}>Open pay day · tap to pay</button>
        <button type="button" className="btn soft" aria-label="Share on WhatsApp" onClick={() => shareWhatsApp(state, n => m(n))}>Share</button>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, dot, tone, spark, onClick }: { label: string; value: string; sub: string; dot: string; tone?: 'pos' | 'neg' | 'amber'; spark?: React.ReactNode; onClick?: () => void }) {
  const color = tone === 'pos' ? 'var(--green)' : tone === 'neg' ? 'var(--neg)' : tone === 'amber' ? 'var(--amber)' : 'var(--tx)';
  const inner = (
    <>
      <div className="row"><span className="label">{label}</span><span className="dot" style={{ width: 8, height: 8, background: dot }} /></div>
      <div className="kpi-val" style={{ color }}>{value}</div>
      <div className="row" style={{ alignItems: 'flex-end' }}><span className="small">{sub}</span>{spark}</div>
    </>
  );
  return onClick
    ? <button type="button" className="card kpi" onClick={onClick}>{inner}</button>
    : <div className="card kpi">{inner}</div>;
}

function Welcome({ go, name }: { go: (t: string) => void; name: string }) {
  const steps = [['1', 'Add your income', 'Salary, rent, side business: weekly, monthly or "sometimes".', 'budget'], ['2', 'Add your debts', 'Cards, store accounts, loans, arrears. A minus from the bank is fine.', 'debts'], ['3', 'See your plan', 'Your debt-free date, then let Attack Mode find the fastest way.', 'plan']];
  return (
    <>
      <div className="card hero col" style={{ gap: 10, padding: 22 }}>
        <div className="label" style={{ color: '#FFB08A' }}>Welcome{name ? ', ' + name : ''}</div>
        <div className="big" style={{ color: '#fff', fontSize: 30 }}>Strike your debt, one account at a time.</div>
        <div style={{ color: '#C9D1DC', fontSize: 15, lineHeight: 1.5 }}>Three steps and DebtStrike shows your debt-free date and the smartest way to get there. Everything is saved to your account and syncs between your phone and PC.</div>
      </div>
      <div className="dash-row even three">
        {steps.map(([n, t, d, tab]) => (
          <button key={n} type="button" className="card col" onClick={() => go(tab)} style={{ textAlign: 'left', cursor: 'pointer', gap: 8 }}>
            <span style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(255,106,43,.18)', color: 'var(--orange)', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
            <strong style={{ fontSize: 16 }}>{t}</strong><span className="small" style={{ lineHeight: 1.45 }}>{d}</span>
            <span className="link" style={{ textDecoration: 'none' }}>Start →</span>
          </button>
        ))}
      </div>
    </>
  );
}
