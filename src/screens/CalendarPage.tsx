import { useState } from 'react';
import { uid } from '../money';
import type { State } from '../types';
import { defaultPayDay, isoDate, payItems } from '../budget';
import { type Setter, TopBar, useMoney } from '../ui';

interface Ev { name: string; amount?: number; kind: 'pay' | 'bill' | 'debt' | 'goal' | 'once' | 'payday' | 'note'; note?: string; id?: string; done?: boolean }
const COLORS: Record<Ev['kind'], string> = { payday: 'var(--green)', bill: '#38BDF8', debt: 'var(--orange)', goal: '#A78BFA', once: 'var(--amber)', pay: '#94A3B8', note: '#F472B6' };

function isPayDay(state: State, d: Date) {
  const c = state.settings.cycle, pd = state.settings.payDay ?? defaultPayDay(c);
  if (c === 'monthly') return d.getDate() === Math.min(pd, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
  if (d.getDay() !== pd) return false;
  if (c === 'weekly') return true;
  const anchor = new Date(2024, 0, 1 + ((pd - 1 + 7) % 7));
  return Math.round((d.getTime() - anchor.getTime()) / 86400000 / 7) % 2 === 0;
}

function eventsOn(state: State, d: Date): Ev[] {
  const out: Ev[] = [];
  const day = d.getDate(), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const iso = isoDate(d);
  if (isPayDay(state, d)) {
    out.push({ name: 'Pay day', kind: 'payday' });
    const weekly = state.accounts.filter(a => a.paymentFreq !== 'monthly' && (a.kind !== 'debt' || Math.abs(a.balance) > 0.005));
    if (weekly.length) out.push({ name: `${weekly.length} weekly payments`, kind: 'pay', amount: weekly.reduce((t, a) => t + a.payment, 0) });
  }
  for (const a of state.accounts) {
    if (a.paymentFreq !== 'monthly' || (a.kind === 'debt' && Math.abs(a.balance) <= 0.005)) continue;
    const due = Math.min(a.dueDay || 1, last);
    if (due === day) out.push({ name: a.name, amount: a.payment, kind: a.kind === 'debt' ? 'debt' : 'bill', note: a.dueDay ? undefined : 'due day not set' });
  }
  for (const g of state.goals ?? []) if (g.date === iso) out.push({ name: `${g.name} needed`, amount: g.target, kind: 'goal' });
  for (const o of state.plan.onceOffs ?? []) if (o.date === iso) out.push({ name: o.label, amount: o.amount, kind: 'once' });
  for (const r of state.reminders ?? []) if (r.date === iso) out.push({ name: r.text, amount: r.amount, kind: 'note', id: r.id, done: r.done });
  return out;
}

/** Calendar file (.ics) with monthly due-day reminders and pay day reminders, for the phone's own calendar. */
function icsFor(state: State, m: (n: number) => string): string {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ymd = (d: Date) => isoDate(d).replace(/-/g, '');
  const esc = (t: string) => t.replace(/[,;\\]/g, x => '\\' + x).replace(/\n/g, '\\n');
  const ev: string[] = [];
  const add = (uid: string, start: Date, title: string, rrule: string, desc: string) => ev.push([
    'BEGIN:VEVENT', `UID:${uid}@debtstrike`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(start)}`, `RRULE:${rrule}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  for (const a of state.accounts) {
    if (a.paymentFreq !== 'monthly' || (a.kind === 'debt' && Math.abs(a.balance) <= 0.005)) continue;
    const day = a.dueDay || 1;
    const start = new Date(now.getFullYear(), now.getMonth(), Math.min(day, 28));
    add(`bill-${a.id}`, start, `Pay ${a.name} · ${m(a.payment)}`, `FREQ=MONTHLY;BYMONTHDAY=${day > 28 ? -1 : day}`, 'Reminder from DebtStrike. Open the app to tick it off.');
  }
  for (const r of state.reminders ?? []) {
    if (r.done || r.date < isoDate(now)) continue;
    ev.push(['BEGIN:VEVENT', `UID:note-${r.id}@debtstrike`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${r.date.replace(/-/g, '')}`, `SUMMARY:${esc(r.text + (r.amount ? ' · ' + m(r.amount) : ''))}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(r.text)}`, 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  }
  const c = state.settings.cycle, pd = state.settings.payDay ?? defaultPayDay(c);
  const { items } = payItems(state);
  const total = items.reduce((t, i) => t + (state.plan.active ? i.attack : i.normal), 0);
  if (c === 'monthly') add('payday', new Date(now.getFullYear(), now.getMonth(), Math.min(pd, 28)), 'Pay day: open DebtStrike', `FREQ=MONTHLY;BYMONTHDAY=${pd}`, `About ${m(total)} to pay. Tap each payment in the app.`);
  else {
    const s = new Date(now); while (!isPayDay(state, s)) s.setDate(s.getDate() + 1);
    add('payday', s, 'Pay day: open DebtStrike', `FREQ=WEEKLY;INTERVAL=${c === 'weekly' ? 1 : 2};BYDAY=${['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][pd]}`, `About ${m(total)} to pay. Tap each payment in the app.`);
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DebtStrike//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:DebtStrike bills', ...ev, 'END:VCALENDAR'].join('\r\n');
}

export default function CalendarPage({ state, set, close, open }: { state: State; set: Setter; close?: () => void; open: (id: string) => void }) {
  const m = useMoney(state);
  const [note, setNote] = useState('');
  const [noteAmt, setNoteAmt] = useState(0);
  const addNote = () => { if (!note.trim()) return; set(s => ({ ...s, reminders: [...(s.reminders ?? []), { id: uid(), date: sel, text: note.trim(), amount: noteAmt > 0 ? noteAmt : undefined }] })); setNote(''); setNoteAmt(0); };
  const toggleNote = (id: string) => set(s => ({ ...s, reminders: (s.reminders ?? []).map(r => r.id === id ? { ...r, done: !r.done } : r) }));
  const delNote = (id: string) => set(s => ({ ...s, reminders: (s.reminders ?? []).filter(r => r.id !== id) }));
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(() => isoDate(new Date()));
  const first = (month.getDay() + 6) % 7; // Monday first
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const today = isoDate(new Date());
  const selDate = new Date(sel + 'T12:00:00');
  const selEv = eventsOn(state, selDate);
  const monthEv = Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)).flatMap(d => eventsOn(state, d).filter(e => e.kind === 'bill' || e.kind === 'debt').map(e => ({ ...e, d })));
  const noDue = state.accounts.filter(a => a.paymentFreq === 'monthly' && !a.dueDay && (a.kind !== 'debt' || Math.abs(a.balance) > 0.005));
  const download = () => {
    const blob = new Blob([icsFor(state, n => m(n))], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'debtstrike-reminders.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };

  return (
    <>
      <TopBar title="Calendar" onBack={close} />
      <div className="card col" style={{ gap: 10 }}>
        <div className="row">
          <button type="button" className="icon-btn" style={{ background: 'var(--s2)' }} aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
          <strong style={{ fontSize: 17 }}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <button type="button" className="icon-btn" style={{ background: 'var(--s2)' }} aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
        </div>
        <div className="cal">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <span key={d} className="cal-h">{d}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const ev = eventsOn(state, d); const iso = isoDate(d);
            return (
              <button key={i} type="button" className="cal-d" aria-pressed={sel === iso} data-today={iso === today || undefined} onClick={() => setSel(iso)} aria-label={`${d.getDate()}: ${ev.map(e => e.name).join(', ') || 'nothing due'}`}>
                <span>{d.getDate()}</span>
                <span className="cal-dots">{ev.slice(0, 4).map((e, j) => <i key={j} style={{ background: COLORS[e.kind] }} />)}</span>
              </button>
            );
          })}
        </div>
        <div className="row small" style={{ justifyContent: 'flex-start', gap: 12, flexWrap: 'wrap' }}>{([['payday', 'Pay day'], ['bill', 'Bill'], ['debt', 'Debt'], ['goal', 'Goal'], ['once', 'Once-off'], ['note', 'Reminder']] as [Ev['kind'], string][]).map(([k, l]) => <span key={k} style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}><i style={{ width: 8, height: 8, borderRadius: 4, background: COLORS[k], display: 'inline-block' }} />{l}</span>)}</div>
      </div>

      <div className="card col" style={{ gap: 0 }}>
        <div className="label" style={{ paddingBottom: 6 }}>{selDate.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        {!selEv.length && <div className="small">Nothing due.</div>}
        {selEv.map((e, i) => <div key={i} className="row" style={{ borderTop: '1px solid var(--line)', padding: '8px 0', fontSize: 14 }}><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{e.kind === 'note' ? <input type="checkbox" checked={!!e.done} onChange={() => toggleNote(e.id!)} aria-label={`Done: ${e.name}`} style={{ width: 18, height: 18, accentColor: 'var(--orange)' }} /> : <i style={{ width: 10, height: 10, borderRadius: 5, background: COLORS[e.kind], display: 'inline-block' }} />}<span className={e.done ? 'struck' : ''}>{e.name}</span>{e.note ? <span className="small" style={{ color: 'var(--amber)' }}> · {e.note}</span> : null}</span><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{e.amount ? <strong>{m(e.amount)}</strong> : null}{e.kind === 'note' && <button type="button" className="icon-btn" aria-label="Delete reminder" style={{ width: 30, height: 30, color: 'var(--mu)' }} onClick={() => delNote(e.id!)}>×</button>}</span></div>)}
        <div className="col" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 10, marginTop: 4 }}>
          <div className="label">Add a reminder for this day</div>
          <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label className="field" style={{ flex: 2, minWidth: 180 }}>What<input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Cancel Adobe, phone Capitec" onKeyDown={e => { if (e.key === 'Enter') addNote(); }} /></label>
            <label className="field" style={{ flex: 1, minWidth: 100 }}>Amount (optional)<input type="number" inputMode="decimal" value={noteAmt || ''} onChange={e => setNoteAmt(parseFloat(e.target.value) || 0)} /></label>
            <button type="button" className="btn primary" disabled={!note.trim()} onClick={addNote}>Add</button>
          </div>
        </div>
      </div>

      <div className="card col" style={{ gap: 0 }}>
        <div className="label" style={{ paddingBottom: 6 }}>Monthly bills & debts in {month.toLocaleDateString(undefined, { month: 'long' })}</div>
        {monthEv.map((e, i) => <div key={i} className="row" style={{ borderTop: '1px solid var(--line)', padding: '8px 0', fontSize: 14 }}><span><strong style={{ display: 'inline-block', width: 34 }}>{e.d.getDate()}</strong>{e.name}</span><strong>{e.amount ? m(e.amount) : ''}</strong></div>)}
        {!monthEv.length && <div className="small">No monthly bills. Weekly ones are paid on each pay day.</div>}
      </div>

      {noDue.length > 0 && (
        <div className="card note col" style={{ gap: 6, fontSize: 14 }}>
          <strong>{noDue.length} monthly item{noDue.length > 1 ? 's have' : ' has'} no due day</strong>
          <span>They show on the 1st until you set the real day.</span>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 6, flexWrap: 'wrap' }}>{noDue.map(a => <button key={a.id} type="button" className="btn soft small" onClick={() => open(a.id)}>Set for {a.name}</button>)}</div>
        </div>
      )}

      <div className="card col" style={{ gap: 8 }}>
        <div className="label">Reminders on your phone</div>
        <div style={{ fontSize: 14, lineHeight: 1.5 }}>Add your bill due days, pay day and your reminders to your phone's own calendar. You get a reminder the evening before, even when the app is closed.</div>
        <button type="button" className="btn primary" onClick={download}>Add reminders to my calendar</button>
        <div className="small">Downloads a calendar file: open it and tap "Add all". When bills change, add it again.</div>
      </div>
    </>
  );
}
