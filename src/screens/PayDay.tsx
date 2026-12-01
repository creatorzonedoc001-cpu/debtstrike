import { useState } from 'react';
import type { State } from '../types';
import { applyPayment, payItems, undoPayment, WEEKDAYS, defaultPayDay, type PayItem } from '../budget';
import { ModeSwitch, NumField, RolePill, Sheet, type Setter, useMoney } from '../ui';
import { activateAttack, backToNormal } from '../parts';

const dShort = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** Pay day: everything to pay this pay period, with the Normal and Attack amount on every line. One tap to pay. */
export default function PayDay({ state, set, open, compact }: { state: State; set: Setter; open: (id: string) => void; compact?: boolean }) {
  const m = useMoney(state);
  const attack = state.plan.active;
  const { items, win } = payItems(state);
  const [ask, setAsk] = useState<PayItem | null>(null);
  const [other, setOther] = useState<number | null>(null);
  const [undo, setUndo] = useState<PayItem | null>(null);
  const [allAsk, setAllAsk] = useState(false);
  const [showLater, setShowLater] = useState(false);
  const [toast, setToast] = useState('');
  const say = (t: string) => { setToast(t); setTimeout(() => setToast(''), 3200); };

  const amt = (i: PayItem) => attack ? i.attack : i.normal;
  const now = items.filter(i => amt(i) > 0.005 || i.paid > 0.005);
  const later = items.filter(i => !(amt(i) > 0.005 || i.paid > 0.005));
  const order = (g: PayItem['group']) => now.filter(i => i.group === g).sort((a, b) => Number(b.target) - Number(a.target) || b.strike - a.strike || (b.owed ?? 0) - (a.owed ?? 0));
  const groups: [string, PayItem[]][] = [['Debts', order('debt')], ['Bills', order('bill')], ['Nice-to-haves', order('nice')]];
  const total = now.reduce((t, i) => t + amt(i), 0);
  const paidTotal = now.reduce((t, i) => t + i.paid, 0);
  const isPaid = (i: PayItem) => i.paid >= amt(i) - 0.5 && i.paid > 0;
  const nPaid = now.filter(isPaid).length;
  const unpaid = now.filter(i => !isPaid(i) && amt(i) - i.paid > 0.005);
  const normalTotal = now.reduce((t, i) => t + i.normal, 0), attackTotal = now.reduce((t, i) => t + i.attack, 0);
  const payDay = state.settings.payDay ?? defaultPayDay(state.settings.cycle);
  const pdText = state.settings.cycle === 'monthly' ? `the ${payDay}${['th', 'st', 'nd', 'rd'][payDay % 10 > 3 || [11, 12, 13].includes(payDay) ? 0 : payDay % 10]}` : WEEKDAYS[payDay] + 's';

  const pay = (i: PayItem, a: number) => {
    if (!(a > 0)) return;
    set(s => applyPayment(s, i.id, a, attack ? 'attack' : 'normal'));
    const left = i.owed !== undefined ? i.owed - a : null;
    say(left !== null && left <= 0.005 ? `${i.name} is paid off. Well done!` : left !== null ? `Paid. ${i.name}: ${m(left, true)} left.` : `${i.name} marked paid.`);
    setAsk(null); setOther(null);
  };
  const undoIt = (i: PayItem) => {
    const logs = (state.payments ?? []).filter(p => p.item === i.id && p.date >= win.startIso && p.date < win.endIso);
    set(s => logs.reduce((st, l) => undoPayment(st, l.id), s));
    setUndo(null); say(`${i.name}: payment undone.`);
  };
  const markAll = () => {
    set(s => unpaid.reduce((st, i) => applyPayment(st, i.id, Math.round((amt(i) - i.paid) * 100) / 100, attack ? 'attack' : 'normal'), s));
    setAllAsk(false); say(`${unpaid.length} payments saved.`);
  };

  return (
    <>
      <div className="card col" style={{ gap: 10 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div><div className="label">Pay day</div><div className="mid">{dShort(win.start)}</div><div className="small">Next pay day {dShort(win.end)} · you get paid on {pdText}</div></div>
          {<span className={'pill ' + (attack ? '' : 'p-fixed')} style={attack ? { background: 'var(--orange)', color: '#0B1220' } : undefined}>{attack ? 'Attack amounts' : 'Normal amounts'}</span>}
        </div>
        {!compact && <ModeSwitch big active={attack} onNormal={() => backToNormal(set)} onAttack={() => activateAttack(state, set)} />}
        <div className="small" style={{ lineHeight: 1.45 }}>
          {Math.abs(attackTotal - normalTotal) < 1
            ? <>Same <strong>{m(total)}</strong> in both modes: Attack only moves where it goes.</>
            : <>Normal <strong>{m(normalTotal)}</strong> · Attack <strong>{m(attackTotal)}</strong> this pay day{attackTotal < normalTotal ? ' (the difference is your keep-for-me money)' : ''}.</>}
        </div>
        <div className="row" style={{ alignItems: 'baseline' }}><span className="small">{nPaid} of {now.length} paid</span><strong>{m(paidTotal)} of {m(total)}</strong></div>
        <div className="bar" aria-label={`${nPaid} of ${now.length} paid`}><div style={{ width: (total ? Math.min(100, paidTotal / total * 100) : 0) + '%', background: 'var(--green)' }} /></div>
      </div>

      {groups.map(([title, list]) => list.length > 0 && (
        <div key={title} className="card col" style={{ gap: 0, padding: '6px 16px' }}>
          <div className="label" style={{ padding: '8px 0 4px' }}>{title}</div>
          {list.map(i => <PayRow key={i.id} i={i} attack={attack} m={m} paid={isPaid(i)} onPay={() => { setAsk(i); setOther(null); }} onPaid={() => setUndo(i)} onDueDay={() => open(i.accId)} />)}
        </div>
      ))}
      {!now.length && <div className="card">Nothing to pay this pay day. Add your debts and bills first.</div>}

      {unpaid.length > 1 && <button type="button" className="btn dark full" onClick={() => setAllAsk(true)}>Mark all {unpaid.length} paid · {m(unpaid.reduce((t, i) => t + amt(i) - i.paid, 0))}</button>}

      {later.length > 0 && (
        <div className="card col" style={{ gap: 0 }}>
          <button type="button" className="row" onClick={() => setShowLater(v => !v)} style={{ background: 'none', border: 0, color: 'var(--tx)', cursor: 'pointer', padding: '4px 0', minHeight: 40 }} aria-expanded={showLater}>
            <span className="label">Not due this pay day · {later.length}</span><span className="small">{showLater ? 'Hide ▴' : 'Show ▾'}</span>
          </button>
          {showLater && later.map(i => (
            <div key={i.id} className="row" style={{ borderTop: '1px solid var(--line)', padding: '8px 0', fontSize: 14 }}>
              <span>{i.name}<div className="small">{i.paused ? 'Paused in Extreme' : i.dueOn ? `Due ${dShort(i.dueOn)}` : ''}{i.noDueDay ? ' · due day not set' : ''}</div></span>
              <span className="small">{i.paused ? '—' : m(i.regular)}</span>
            </div>
          ))}
        </div>
      )}

      {ask && (
        <Sheet label={`Pay ${ask.name}`} onClose={() => { setAsk(null); setOther(null); }}>
          <div className="small">{ask.name} · this pay day</div>
          <div className="display" style={{ fontSize: 24, fontWeight: 700 }}>Did you pay {m(amt(ask) - ask.paid, true)}?</div>
          <div className="small" style={{ lineHeight: 1.45 }}>
            {attack && ask.strike > 0.5 ? <>{m(ask.base)} regular + <strong style={{ color: 'var(--accent-text)' }}>{m(ask.strike)} strike money</strong>. </> : null}
            {ask.owed !== undefined ? <>Balance goes from {m(ask.owed, true)} to <strong>{m(Math.max(0, ask.owed - (other ?? amt(ask) - ask.paid)), true)}</strong>.</> : null}
          </div>
          {other === null ? <>
            <button type="button" className="btn primary full" style={{ padding: 15, fontSize: 16 }} onClick={() => pay(ask, Math.round((amt(ask) - ask.paid) * 100) / 100)}>Yes, I paid {m(amt(ask) - ask.paid, true)}</button>
            <button type="button" className="btn soft full" onClick={() => setOther(Math.round((amt(ask) - ask.paid) * 100) / 100)}>I paid a different amount</button>
          </> : <>
            <NumField label="Amount I paid" value={other} onChange={setOther} />
            <div className="row" style={{ gap: 6, justifyContent: 'flex-start', flexWrap: 'wrap' }}>
              {ask.normal > 0 && <button type="button" className="btn soft small" onClick={() => setOther(ask.normal)}>Normal {m(ask.normal)}</button>}
              {ask.attack > 0 && Math.abs(ask.attack - ask.normal) > 0.5 && <button type="button" className="btn soft small" onClick={() => setOther(ask.attack)}>Attack {m(ask.attack)}</button>}
              {ask.owed !== undefined && <button type="button" className="btn soft small" onClick={() => setOther(ask.owed!)}>Settle {m(ask.owed, true)}</button>}
            </div>
            <button type="button" className="btn primary full" disabled={!(other > 0)} onClick={() => pay(ask, other)}>Save {m(other || 0, true)}</button>
          </>}
          <button type="button" className="btn ghost full" onClick={() => { setAsk(null); setOther(null); }}>Cancel</button>
        </Sheet>
      )}
      {undo && (
        <Sheet label={`Undo ${undo.name}`} onClose={() => setUndo(null)}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>{undo.name}: paid {m(undo.paid, true)}</div>
          <div className="small">Saved this pay day. Undo it if you tapped by mistake; the balance goes back up.</div>
          {amt(undo) - undo.paid > 0.5 && <button type="button" className="btn primary full" onClick={() => { setAsk(undo); setUndo(null); }}>Pay the rest {m(amt(undo) - undo.paid, true)}</button>}
          <button type="button" className="btn soft full" style={{ color: 'var(--neg)' }} onClick={() => undoIt(undo)}>Undo payment</button>
          <button type="button" className="btn ghost full" onClick={() => setUndo(null)}>Close</button>
        </Sheet>
      )}
      {allAsk && (
        <Sheet label="Mark all paid" onClose={() => setAllAsk(false)}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>Mark {unpaid.length} payments paid?</div>
          <div className="col" style={{ gap: 4 }}>{unpaid.map(i => <div key={i.id} className="row" style={{ fontSize: 14 }}><span>{i.name}</span><strong>{m(amt(i) - i.paid, true)}</strong></div>)}</div>
          <button type="button" className="btn primary full" onClick={markAll}>Yes, all paid · {m(unpaid.reduce((t, i) => t + amt(i) - i.paid, 0), true)}</button>
          <button type="button" className="btn ghost full" onClick={() => setAllAsk(false)}>Cancel</button>
        </Sheet>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

function PayRow({ i, attack, m, paid, onPay, onPaid, onDueDay }: { i: PayItem; attack: boolean; m: (n: number, c?: boolean) => string; paid: boolean; onPay: () => void; onPaid: () => void; onDueDay: () => void }) {
  const a = attack ? i.attack : i.normal;
  const diff = i.attack - i.normal;
  const same = Math.abs(diff) < 0.5;
  return (
    <div className="payrow">
      <div className="who">
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 15 }}>{i.name}</strong>
          {i.target && attack && <span className="pill" style={{ background: 'var(--orange)', color: '#0B1220' }}>🎯 Target</span>}
          {i.group === 'debt' && i.role === 'keep' && <RolePill role="keep" />}
          {i.paused && <span className="pill p-fixed">Paused</span>}
        </div>
        <div className="amts">
          {i.group === 'debt' && !same
            ? (attack
              ? <>Normal <span className="struck-amt">{m(i.normal)}</span> → Attack <strong style={{ color: 'var(--tx)' }}>{m(i.attack)}</strong> · {diff > 0 ? <span style={{ color: 'var(--accent-text)', fontWeight: 600 }}>+{m(diff)} strike</span> : <span style={{ color: 'var(--green)' }}>−{m(-diff)} freed</span>}</>
              : <>Normal <strong style={{ color: 'var(--tx)' }}>{m(i.normal)}</strong> · in Attack: {m(i.attack)}</>)
            : <>{'Same in both modes'}{i.dueOn && i.due ? ` · due ${i.dueOn.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}</>}
          {i.owed !== undefined && <> · owe {m(i.owed, true)}</>}
          {i.noDueDay && i.due && <> · <button type="button" className="link" style={{ fontSize: 13, color: 'var(--amber)' }} onClick={onDueDay}>set due day</button></>}
        </div>
      </div>
      {paid
        ? <button type="button" className="paybtn done" onClick={onPaid} aria-label={`${i.name} paid ${m(i.paid)}. Undo or change`}>✓ Paid</button>
        : <button type="button" className={'paybtn' + (i.target && attack ? ' hot' : '')} onClick={onPay}>{i.paid > 0 ? `Pay rest ${m(a - i.paid)}` : `Pay ${m(a)}`}</button>}
    </div>
  );
}
