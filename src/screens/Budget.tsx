import { useState } from 'react';
import type { Account, Cycle, State } from '../types';
import { countsInBudget, summary, type Group } from '../budget';
import { CYCLE_LABEL, convert } from '../money';
import { Seg, type Setter, useMoney } from '../ui';
import { Donut, Legend } from '../charts';
import { periodKey } from '../parts';
import { newAccount } from './Accounts';
import IncomeCard from './Income';

export default function Budget({ state, set, open }: { state: State; set: Setter; open: (id: string) => void }) {
  const [view, setView] = useState<Cycle>(state.settings.cycle);
  const s = summary(state, view);
  const m = useMoney(state);
  const per = CYCLE_LABEL[view];
  const pk = periodKey(state.settings.cycle);
  const ticks = state.ticks[pk] ?? {};
  const tick = (id: string, v: boolean) => set(st => ({ ...st, ticks: { [pk]: { ...(st.ticks[pk] ?? {}), [id]: v } } }));
  const bills: Account[] = state.accounts.filter(a => a.kind === 'bill' || a.kind === 'nice');
  const paidCount = bills.filter(a => ticks[a.id]).length;
  const add = (kind: 'bill' | 'nice') => { const a = newAccount(kind); set(st => ({ ...st, accounts: [...st.accounts, a] })); open(a.id); };
  const flow = [
    { label: 'Bills', value: s.billsTotal, color: '#38BDF8' },
    { label: 'Debt payments', value: s.debtsTotal + s.arrearsTotal, color: 'var(--orange)' },
    { label: 'Nice-to-have', value: s.niceTotal, color: '#A855F7' },
    { label: 'Me money', value: s.meMoney, color: 'var(--green)' },
    { label: 'Sinking funds', value: s.sinking, color: '#0EA5E9' },
    { label: s.left < 0 ? 'Short' : 'Surplus', value: Math.max(0, s.left), color: '#CBD5E1' },
  ].filter(p => p.value > 0.5);

  const section = (title: string, groups: Group[], total: number, extra?: (id: string) => string | null) => (
    <>
      <tr className="sec-head"><td colSpan={2}>{title}</td></tr>
      {groups.map(g => (
        <GroupRows key={g.title} g={g} m={m} extra={extra} />
      ))}
      <tr><td><strong>Total {title.toLowerCase()}</strong></td><td className="amount">{m(total)}</td></tr>
    </>
  );

  return (
    <>
      <div className="row"><h1>Budget</h1>{state.plan.active && <span className="pill p-under">Attack Mode amounts</span>}</div>
      <Seg value={view} onChange={setView} options={[{ v: 'weekly', label: 'Week' }, { v: 'fortnightly', label: '2 weeks' }, { v: 'monthly', label: 'Month' }]} />

      <div className={'card ' + (s.left < -0.5 ? 'warn' : 'dark')}>
        <div className="small">{s.left < -0.5 ? 'Short this ' + per : 'Surplus this ' + per + ' (left to give a job)'}</div>
        <div className="big">{m(s.left)}</div>
        <div className="small">Income {m(s.income)} · going out {m(s.income - s.left)}</div>
      </div>

      <div className="card col" style={{ gap: 0 }}>
        <div className="row" style={{ paddingBottom: 6 }}><div className="label">What I still owe</div><span className="small">pay per {per} · time left</span></div>
        {[...state.accounts.filter(a => a.kind === 'debt' && Math.abs(a.balance) > 0.005).map(a => ({ name: a.name, owed: Math.abs(a.balance), pay: convert(a.payment, a.paymentFreq, view), monthly: convert(a.payment, a.paymentFreq, 'monthly'), prot: !a.inAttack })),
          ...state.accounts.filter(a => a.arrears && Math.abs(a.arrears.amount) > 0.005).map(a => ({ name: a.name + ' arrears', owed: Math.abs(a.arrears!.amount), pay: convert(a.arrears!.payment, a.paymentFreq, view), monthly: convert(a.arrears!.payment, a.paymentFreq, 'monthly'), prot: false }))]
          .sort((x, y) => x.owed - y.owed).map(d => (
          <div key={d.name} className="item" style={{ borderTop: '1px solid var(--line)' }}>
            <div className="row"><strong>{d.name}</strong><span className="amount">{m(d.owed, true)}</span></div>
            <div className="row small"><span>{d.pay ? m(d.pay) + ' per ' + per : 'No payment set'}{d.prot ? ' · protected' : ''}</span><span>{d.monthly ? timeLeft(d.owed / d.monthly) : '—'}</span></div>
          </div>
        ))}
        <div className="row" style={{ borderTop: '2px solid var(--line-strong)', paddingTop: 8, marginTop: 2 }}><strong>Total owed</strong><span className="amount">{m(s.owed, true)}</span></div>
        <div className="small" style={{ marginTop: 4 }}>Time left is at today's payment, before interest.</div>
      </div>

      <IncomeCard state={state} set={set} view={view} />

      <div className="card row" style={{ gap: 14 }}>
        <Donut size={128} stroke={20} parts={flow} center={m(s.income)} centerSub={`income / ${per}`} />
        <Legend parts={flow} fmt={n => m(n)} />
      </div>

      <div className="card col" style={{ gap: 0 }}>
        <div className="row" style={{ paddingBottom: 6 }}><div className="label">Bills this {CYCLE_LABEL[state.settings.cycle]}</div><span className="small">{paidCount} of {bills.length} paid</span></div>
        {bills.map(a => {
          const done = !!ticks[a.id];
          return (
            <div key={a.id} className="row" style={{ borderTop: '1px solid var(--line)', padding: '6px 0' }}>
              <button type="button" role="checkbox" aria-checked={done} aria-label={`${a.name} paid`} onClick={() => tick(a.id, !done)}
                style={{ width: 30, height: 30, borderRadius: 8, border: done ? 0 : '2px solid var(--line-strong)', background: done ? 'var(--green)' : 'transparent', color: '#fff', cursor: 'pointer', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{done ? '✓' : ''}</button>
              <button type="button" onClick={() => open(a.id)} style={{ flex: 1, background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', padding: '4px 0', minHeight: 40 }}>
                <span className={done ? 'struck' : ''} style={{ fontSize: 15 }}>{a.name}</span><div className="small">{a.category}{a.kind === 'nice' ? ' · nice-to-have' : ''}</div>
              </button>
              <span className="amount" style={{ fontSize: 14 }}>{m(convertAmt(a.payment, a.paymentFreq, state.settings.cycle))}</span>
            </div>
          );
        })}
        <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
          <button type="button" className="link" onClick={() => add('bill')}>+ Add bill</button>
          <button type="button" className="link" onClick={() => add('nice')}>+ Add nice-to-have</button>
        </div>
      </div>

      {s.missing.length > 0 && (
        <div className="card note" style={{ fontSize: 14 }}>
          <strong>Missing payment:</strong> {s.missing.map(a => a.name).join(', ')}. Add the monthly payment so the surplus is right.
        </div>
      )}

      <div className="card">
        <table className="table">
          <tbody>
            <tr className="sec-head"><td colSpan={2}>Income</td></tr>
            {state.incomes.filter(countsInBudget).map(i => <tr key={i.id}><td className="indent">{i.name}</td><td className="amount">{m(convertAmt(i.amount, i.freq, view))}</td></tr>)}
            <tr><td><strong>Total income</strong></td><td className="amount">{m(s.income)}</td></tr>
            {section('Fixed bills', s.bills, s.billsTotal)}
            {section('Debt payments', s.debts, s.debtsTotal, id => {
              const a = state.accounts.find(x => x.id === id);
              return a ? 'owe ' + m(Math.abs(a.balance)) : null;
            })}
            {s.arrearsTotal > 0 && <tr><td className="indent">Arrears catch-up</td><td className="amount">{m(s.arrearsTotal)}</td></tr>}
            {section('Nice-to-have', s.nice, s.niceTotal)}
            <tr className="sec-head"><td colSpan={2}>For you &amp; later</td></tr>
            <tr><td className="indent">Me money</td><td className="amount">{m(s.meMoney)}</td></tr>
            <tr><td className="indent">Sinking funds</td><td className="amount">{m(s.sinking)}</td></tr>
            <tr className="total"><td>{s.left < -0.5 ? 'Short' : 'Surplus'}</td><td className={'amount ' + (s.left < -0.5 ? 'neg' : 'pos')}>{m(s.left)}</td></tr>
          </tbody>
        </table>
      </div>

      <div className="card col">
        <div className="label">Debt overview</div>
        <div className="row"><span>Total owed</span><span className="amount">{m(s.owed, true)}</span></div>
        {s.limit > 0 && <>
          <div className="row"><span>Card limits</span><span className="amount">{m(s.limit, true)}</span></div>
          <div className="row"><span>Available on cards</span><span className="amount">{m(s.available, true)}</span></div>
          <div className="bar" aria-label="Card limit used"><div style={{ width: Math.min(100, (1 - s.available / s.limit) * 100) + '%' }} /></div>
          <div className="small">{Math.round((1 - s.available / s.limit) * 100)}% of your card limits used</div>
        </>}
      </div>
    </>
  );
}

function convertAmt(a: number, f: Cycle, t: Cycle) { return convert(a, f, t); }
function timeLeft(months: number) { if (months <= 1) return 'last payment'; if (months < 3) return '≈' + Math.ceil(months * 52 / 12) + ' weeks'; if (months < 24) return '≈' + Math.ceil(months) + ' months'; return '≈' + (Math.round(months / 12 * 10) / 10) + ' years'; }

function GroupRows({ g, m, extra }: { g: Group; m: (n: number, c?: boolean) => string; extra?: (id: string) => string | null }) {
  return (
    <>
      <tr><td className="indent" style={{ fontWeight: 600 }}>{g.title}</td><td className="amount">{m(g.total)}</td></tr>
      {g.items.map(({ acc, amount }) => (
        <tr key={acc.id}>
          <td className="indent" style={{ paddingLeft: 24, color: 'var(--mu)' }}>{acc.name}{extra && extra(acc.id) ? <span className="small"> · {extra(acc.id)}</span> : null}{acc.kind === 'debt' && !acc.payment ? <span className="small" style={{ color: 'var(--neg)' }}> · no payment set</span> : null}</td>
          <td style={{ color: 'var(--mu)' }}>{m(amount)}</td>
        </tr>
      ))}
    </>
  );
}
