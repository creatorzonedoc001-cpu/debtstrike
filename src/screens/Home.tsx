import type { State } from '../types';
import { planCompare, summary } from '../budget';
import { stepDate } from '../engine';
import { CYCLE_LABEL } from '../money';
import { useMoney, type Setter } from '../ui';
import { Ring } from '../charts';
import { PayList, SuggestionList, baseOf, suggestions } from '../parts';

function countdown(to: Date) {
  const now = new Date();
  let months = (to.getFullYear() - now.getFullYear()) * 12 + to.getMonth() - now.getMonth();
  if (to.getDate() < now.getDate()) months--;
  months = Math.max(0, months);
  const weeks = Math.max(0, Math.round((to.getTime() - now.getTime()) / (7 * 86400000)));
  return { years: Math.floor(months / 12), months: months % 12, weeks };
}

export default function Home({ state, set, go }: { state: State; set: Setter; go: (tab: string) => void }) {
  const m = useMoney(state);
  const s = summary(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const { lines, c } = planCompare(state);
  const sim = state.plan.active ? c.attack : c.normal;
  const freeDate = sim.finished ? stepDate(sim.steps, cycle) : null;
  const cd = freeDate ? countdown(freeDate) : null;
  const debts = state.accounts.filter(a => a.kind === 'debt');
  const base = debts.reduce((t, a) => t + baseOf(a), 0);
  const now = debts.reduce((t, a) => t + Math.abs(a.balance), 0);
  const struck = Math.max(0, base - now);
  const pct = base ? struck / base : 0;
  const tips = suggestions(state, lines, c, set, n => m(n));

  return (
    <>
      <div className="card dark col" style={{ gap: 10 }}>
        <div className="row"><span className="label" style={{ color: '#FF8A5B' }}>Debt-free countdown</span><button type="button" className="pill" onClick={() => go('plan')} style={{ border: 0, cursor: 'pointer', background: state.plan.active ? '#FF5A1F' : '#334155', color: state.plan.active ? '#0F1B2D' : '#fff' }}>{state.plan.active ? 'Attack · active' : 'Normal mode'}</button></div>
        {debts.length === 0 ? <div className="mid">Add your debts to start</div> : cd ? (
          <>
            <div className="sub" style={{ color: '#C9D1DC' }}>{freeDate!.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
            <div style={{ display: 'flex', gap: 18, alignItems: 'baseline' }}>
              {cd.years > 0 && <span><span className="big" style={{ fontSize: 40 }}>{cd.years}</span> <span className="small">year{cd.years > 1 ? 's' : ''}</span></span>}
              <span><span className="big" style={{ fontSize: 40 }}>{cd.months}</span> <span className="small">month{cd.months === 1 ? '' : 's'}</span></span>
              {cd.years === 0 && <span><span className="big" style={{ fontSize: 40 }}>{cd.weeks}</span> <span className="small">weeks</span></span>}
            </div>
            {!state.plan.active && c.attack.finished && c.normal.finished && c.stepsSooner > 0 && <button type="button" className="btn primary" onClick={() => go('plan')}>Attack Mode could make it {stepDate(c.attack.steps, cycle).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} →</button>}
          </>
        ) : (
          <>
            <div className="mid">Not on track yet</div>
            <div className="small">Some debts have no payment set, so they never finish. Add payments on the Debts tab{c.attack.finished ? ', or try Attack Mode' : ''}.</div>
            <button type="button" className="btn primary" onClick={() => go(c.attack.finished ? 'plan' : 'debts')}>{c.attack.finished ? 'See Attack Mode' : 'Go to Debts'}</button>
          </>
        )}
      </div>

      {debts.length > 0 && (
        <div className="card row" style={{ gap: 16 }}>
          <Ring pct={pct} size={112} label={`${Math.round(pct * 100)}%`} sub="struck" />
          <div className="col" style={{ flex: 1, gap: 6 }}>
            <div><div className="small">Paid off so far</div><div className="mid pos">{m(struck)}</div></div>
            <div><div className="small">Still owe</div><div className="mid neg">{m(now)}</div></div>
          </div>
        </div>
      )}

      <div className="grid2">
        <Tile label={`Income / ${per}`} value={m(s.income)} />
        <Tile label="Going out" value={m(s.income - s.left)} />
        <Tile label={s.left < 0 ? 'Short' : 'Surplus'} value={m(s.left)} tone={s.left < 0 ? 'neg' : 'pos'} onClick={() => go('budget')} />
        <Tile label="Me money" value={m(s.meMoney)} sub={s.meMoney ? 'protected' : 'set in Settings'} />
      </div>

      {s.limit > 0 && <div className="card" style={{ fontSize: 14 }}><strong>{m(s.available)}</strong> still open on your cards: <strong>borrowed money, not yours</strong>. Leave it unused.</div>}

      {lines.length > 0 && <PayList state={state} lines={lines} c={c} m={n => m(n)} limit={5} />}
      <SuggestionList items={tips} max={2} />
    </>
  );
}

function Tile({ label, value, sub, tone, onClick }: { label: string; value: string; sub?: string; tone?: 'pos' | 'neg'; onClick?: () => void }) {
  const inner = <><div className="small">{label}</div><div className={'mid ' + (tone ?? '')}>{value}</div>{sub && <div className="small">{sub}</div>}</>;
  return onClick
    ? <button type="button" className="card" onClick={onClick} style={{ border: 0, textAlign: 'left', cursor: 'pointer' }}>{inner}</button>
    : <div className="card">{inner}</div>;
}
