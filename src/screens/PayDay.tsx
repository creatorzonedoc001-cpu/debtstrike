import { useState } from 'react';
import type { State } from '../types';
import { applyPayment, countsInBudget, isoDate, payItems, paymentsFor, undoPayment, type PayItem } from '../budget';
import { convert } from '../money';
import { activateAttack, backToNormal } from '../parts';
import { ModeSwitch, RolePill, Sheet, type Setter, TopBar, useMoney } from '../ui';

const dLong = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** Pay day: what to pay on the next pay day, one "Paid" button per line, and a pop-up to confirm or change the amount. */
export default function PayDay({ state, set, open }: { state: State; set: Setter; open: (id: string) => void }) {
  const m = useMoney(state);
  const attack = state.plan.active;
  const [which, setWhich] = useState<'next' | 'last'>('next');
  const { items, win } = payItems(state, new Date(), which);
  const other = payItems(state, new Date(), which === 'next' ? 'last' : 'next').win;
  const [ask, setAsk] = useState<PayItem | null>(null);
  const [amt, setAmt] = useState(0);
  const [undo, setUndo] = useState<PayItem | null>(null);
  const [allAsk, setAllAsk] = useState(false);
  const [toast, setToast] = useState('');
  const say = (t: string) => { setToast(t); setTimeout(() => setToast(''), 3000); };

  const due = (i: PayItem) => attack ? i.attack : i.normal;
  const left = (i: PayItem) => Math.max(0, Math.round((due(i) - i.paid) * 100) / 100);
  const isPaid = (i: PayItem) => i.paid > 0 && i.paid >= due(i) - 0.5;
  const list = items.filter(i => due(i) > 0.005 || i.paid > 0.005);
  const later = items.filter(i => !(due(i) > 0.005 || i.paid > 0.005) && !i.paused);
  const sort = (a: PayItem, b: PayItem) => Number(isPaid(a)) - Number(isPaid(b)) || Number(b.target) - Number(a.target) || due(b) - due(a);
  const groups: [string, PayItem[]][] = [['Debts', list.filter(i => i.group === 'debt').sort(sort)], ['Bills', list.filter(i => i.group === 'bill').sort(sort)], ['Nice-to-haves', list.filter(i => i.group === 'nice').sort(sort)]];
  const total = list.reduce((t, i) => t + due(i), 0), paid = list.reduce((t, i) => t + Math.min(i.paid, due(i)), 0);
  const unpaid = list.filter(i => !isPaid(i) && left(i) > 0);
  const nPaid = list.filter(isPaid).length;

  const openPay = (i: PayItem) => { setAsk(i); setAmt(left(i) || due(i)); };
  const pay = () => {
    if (!ask || !(amt > 0)) return;
    set(s => applyPayment(s, ask.id, Math.round(amt * 100) / 100, attack ? 'attack' : 'normal', isoDate(new Date()), win.startIso));
    const bal = ask.owed !== undefined ? ask.owed - amt : null;
    say(bal !== null && bal <= 0.005 ? `${ask.name} is paid off!` : `${ask.name}: ${m(amt, true)} paid${bal !== null ? ` · ${m(bal, true)} left` : ''}`);
    setAsk(null);
  };
  const undoIt = (i: PayItem) => { const logs = paymentsFor(state, i.id, win); set(s => logs.reduce((st, l) => undoPayment(st, l.id), s)); setUndo(null); say(`${i.name}: payment undone`); };
  const markAll = () => { set(s => unpaid.reduce((st, i) => applyPayment(st, i.id, left(i), attack ? 'attack' : 'normal', isoDate(new Date()), win.startIso), s)); setAllAsk(false); say(`${unpaid.length} payments saved`); };

  return (
    <>
      <div className="pd-switch" role="group" aria-label="Which pay day">
        <button type="button" aria-pressed={which === 'last'} onClick={() => setWhich('last')}><span className="small">Last pay day</span><strong>{dLong(which === 'last' ? win.start : other.start)}</strong></button>
        <button type="button" aria-pressed={which === 'next'} onClick={() => setWhich('next')}><span className="small">{which === 'next' && isoDate(win.start) === isoDate(new Date()) ? 'Today is pay day' : 'Next pay day'}</span><strong>{dLong(which === 'next' ? win.start : other.start)}</strong></button>
      </div>

      <div className="card col" style={{ gap: 10, borderColor: attack ? 'color-mix(in srgb, var(--orange) 55%, transparent)' : undefined }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div><div className="label">To pay on {dLong(win.start)}</div><div className="display" style={{ fontSize: 32, fontWeight: 700 }}>{m(total - paid)}</div><div className="small">{nPaid} of {list.length} paid · {m(paid)} done</div></div>
          <span className="pill" style={attack ? { background: 'var(--orange)', color: '#0B1220' } : { background: 'var(--s2)', color: 'var(--tx)' }}>{attack ? 'Attack amounts' : 'Normal amounts'}</span>
        </div>
        <div className="bar"><div style={{ width: (total ? Math.min(100, paid / total * 100) : 0) + '%', background: 'var(--green)' }} /></div>
        {unpaid.length > 1 && <button type="button" className="btn soft" onClick={() => setAllAsk(true)}>Mark all {unpaid.length} paid</button>}
      </div>

      {(() => {
        const income = state.incomes.filter(countsInBudget).reduce((t, x) => t + convert(x.amount, x.freq, state.settings.cycle), 0);
        const short = total - income;
        if (short <= 0.5) return income > 0 ? <div className="small" style={{ color: 'var(--green)', fontWeight: 600 }}>✓ It fits: you get {m(income)}, this list is {m(total)}. {m(income - total)} left for food and fuel.</div> : null;
        const ideas: string[] = [];
        for (const i of list) if (i.group === 'debt' && (i.role === 'lower') && i.acc && i.acc.minimum > 0 && i.acc.minimum < due(i) - 0.5) ideas.push(`Pay the minimum on ${i.name}: R${Math.round(due(i) - i.acc.minimum)} less`);
        for (const i of list) if (i.group === 'nice') ideas.push(`Skip ${i.name} this time: R${Math.round(due(i))}`);
        return (
          <div className="card col" style={{ gap: 6, borderColor: 'var(--neg)', background: 'var(--neg-bg)' }}>
            <strong style={{ color: 'var(--neg)', fontSize: 16 }}>{m(short)} short on this pay day</strong>
            <span className="small" style={{ lineHeight: 1.45 }}>You get {m(income)}, but this list is {m(total)}. Ways to make it fit (tap Paid and change the amount):</span>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.55 }}>{ideas.slice(0, 5).map(t => <li key={t}>{t}</li>)}{!ideas.length && <li>Phone the company first and ask to pay less this time. The rest moves to next week.</li>}</ul>
          </div>
        );
      })()}

      {groups.map(([title, rows]) => rows.length > 0 && (
        <div key={title} className="card col" style={{ gap: 0, padding: '6px 16px' }}>
          <div className="row" style={{ padding: '8px 0 4px' }}><span className="label">{title}</span><span className="small">{m(rows.reduce((t, i) => t + due(i), 0))}</span></div>
          {rows.map(i => {
            const paidNow = isPaid(i); const diff = i.attack - i.normal;
            return (
              <div key={i.id} className={'pd-row' + (paidNow ? ' done' : '')}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 15 }}>{i.name}</strong>
                    {i.target && attack && <span className="pill" style={{ background: 'var(--orange)', color: '#0B1220' }}>🎯 Target</span>}
                    {i.group === 'debt' && i.role === 'keep' && <RolePill role="keep" />}
                  </div>
                  <div className="small" style={{ marginTop: 2 }}>
                    {attack && Math.abs(diff) > 0.5 ? <>was <span className="struck-amt">{m(i.normal)}</span> · {diff > 0 ? <span style={{ color: 'var(--accent-text)', fontWeight: 600 }}>+{m(diff)} strike money</span> : <span style={{ color: 'var(--green)' }}>lowered {m(-diff)}</span>}</>
                      : !attack && Math.abs(diff) > 0.5 ? <>Attack would be {m(i.attack)}</> : i.dueOn && i.due && i.group !== 'debt' ? <>due {i.dueOn.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</> : null}
                    {i.owed !== undefined && <>{Math.abs(diff) > 0.5 || (i.dueOn && i.due && i.group !== 'debt') ? ' · ' : ''}owe {m(i.owed, true)}</>}
                    {i.noDueDay && <> · <button type="button" className="link" style={{ fontSize: 13, color: 'var(--amber)' }} onClick={() => open(i.accId)}>set due day</button></>}
                  </div>
                </div>
                <div className="pd-amt">{m(due(i))}{i.paid > 0 && !paidNow && <div className="small">{m(i.paid)} paid</div>}</div>
                {paidNow
                  ? <button type="button" className="paybtn done" onClick={() => setUndo(i)} aria-label={`${i.name} paid. Change`}>✓ Paid</button>
                  : <button type="button" className={'paybtn' + (i.target && attack ? ' hot' : '')} onClick={() => openPay(i)}>Paid</button>}
              </div>
            );
          })}
        </div>
      ))}
      {!list.length && <div className="card">Nothing to pay on this pay day.</div>}

      {later.length > 0 && (
        <details className="card">
          <summary style={{ cursor: 'pointer', minHeight: 36, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><span className="label">Not due on this pay day · {later.length}</span><span className="small">show ▾</span></summary>
          {later.map(i => <div key={i.id} className="row" style={{ borderTop: '1px solid var(--line)', padding: '8px 0', fontSize: 14 }}><span>{i.name}<div className="small">{i.dueOn ? 'due ' + dLong(i.dueOn) : ''}{i.noDueDay ? ' · due day not set' : ''}</div></span><span className="small">{m(i.regular)}</span></div>)}
        </details>
      )}

      {ask && (
        <Sheet label={`Paid ${ask.name}`} onClose={() => setAsk(null)}>
          <div className="small">{ask.name} · pay day {dLong(win.start)}</div>
          <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>How much did you pay?</div>
          <input type="number" inputMode="decimal" className="big-amt" aria-label="Amount paid" value={amt || ''} onChange={e => setAmt(parseFloat(e.target.value) || 0)} autoFocus />
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
            {ask.normal > 0 && <button type="button" className="btn soft small" aria-pressed={Math.abs(amt - ask.normal) < 0.01} onClick={() => setAmt(ask.normal)}>Normal {m(ask.normal)}</button>}
            {Math.abs(ask.attack - ask.normal) > 0.5 && ask.attack > 0 && <button type="button" className="btn soft small" onClick={() => setAmt(ask.attack)}>Attack {m(ask.attack)}</button>}
            {ask.owed !== undefined && <button type="button" className="btn soft small" onClick={() => setAmt(ask.owed!)}>Pay it off {m(ask.owed, true)}</button>}
          </div>
          {ask.owed !== undefined && <div className="small">Balance goes from {m(ask.owed, true)} to <strong>{m(Math.max(0, ask.owed - amt), true)}</strong>.</div>}
          <button type="button" className="btn primary full" style={{ padding: 15, fontSize: 16 }} disabled={!(amt > 0)} onClick={pay}>Save · paid {m(amt || 0, true)}</button>
          <button type="button" className="btn ghost full" onClick={() => setAsk(null)}>Cancel</button>
        </Sheet>
      )}
      {undo && (
        <Sheet label={`Change ${undo.name}`} onClose={() => setUndo(null)}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>{undo.name}: paid {m(undo.paid, true)}</div>
          <div className="small">Tapped by mistake or paid a different amount? Undo it and the balance goes back up, then tap Paid again.</div>
          <button type="button" className="btn soft full" style={{ color: 'var(--neg)' }} onClick={() => undoIt(undo)}>Undo payment</button>
          <button type="button" className="btn ghost full" onClick={() => setUndo(null)}>Close</button>
        </Sheet>
      )}
      {allAsk && (
        <Sheet label="Mark all paid" onClose={() => setAllAsk(false)}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>Mark {unpaid.length} payments paid?</div>
          <div className="col" style={{ gap: 4 }}>{unpaid.map(i => <div key={i.id} className="row" style={{ fontSize: 14 }}><span>{i.name}</span><strong>{m(left(i), true)}</strong></div>)}</div>
          <button type="button" className="btn primary full" onClick={markAll}>Yes, all paid · {m(unpaid.reduce((t, i) => t + left(i), 0), true)}</button>
          <button type="button" className="btn ghost full" onClick={() => setAllAsk(false)}>Cancel</button>
        </Sheet>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

/** Pay day as its own page (menu item). */
export function PayDayPage({ state, set, open }: { state: State; set: Setter; open: (id: string) => void }) {
  return (
    <>
      <TopBar title="Pay day" right={<ModeSwitch active={state.plan.active} onNormal={() => backToNormal(set)} onAttack={() => activateAttack(state, set)} />} />
      <PayDay state={state} set={set} open={open} />
    </>
  );
}
