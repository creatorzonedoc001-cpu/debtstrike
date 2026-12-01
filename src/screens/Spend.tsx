import { useRef, useState } from 'react';
import type { Spend, State } from '../types';
import { SPEND_CATS, catOf, guessCat, parseBankCsv, safeToSpend, spentIn, type BankRow } from '../spend';
import { applyPayment, isoDate, payWindow } from '../budget';
import { CYCLE_LABEL, uid } from '../money';
import { Sheet, type Setter, TopBar, useMoney } from '../ui';
import { UpdateBalances } from './Accounts';

const dShort = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Safe-to-spend card, used on Home and Spending. */
export function SafeCard({ state, onSpend, compact }: { state: State; onSpend?: () => void; compact?: boolean }) {
  const m = useMoney(state);
  const s = safeToSpend(state);
  const tone = s.left < 0 ? 'var(--neg)' : s.left < s.plannedSpend * 0.15 ? 'var(--amber)' : 'var(--green)';
  return (
    <div className="card col" style={{ gap: 8, background: `radial-gradient(120% 140% at 100% 0%, color-mix(in srgb, ${tone} 22%, transparent), transparent 55%), var(--s1)` }}>
      <div className="row"><span className="label">Left for food &amp; fuel until {s.win.end.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span>{onSpend && <button type="button" className="btn primary small" onClick={onSpend}>+ Spent</button>}</div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <span className="display" style={{ fontSize: 34, fontWeight: 700, color: tone }}>{m(s.left)}</span>
        <span className="small">{s.left > 0 ? <>about <strong>{m(s.perDay)}</strong> a day · {s.daysLeft} day{s.daysLeft === 1 ? '' : 's'} left</> : 'over for this pay period'}</span>
      </div>
      <div className="bar"><div style={{ width: Math.min(100, s.plannedSpend > 0 ? s.spent / s.plannedSpend * 100 : 100) + '%', background: tone }} /></div>
      {!compact && <div className="small" style={{ lineHeight: 1.5 }}>Income {m(s.income)} − pay day list {m(s.bills)}{s.goals ? ` − goals ${m(s.goals)}` : ''}{s.sinking ? ` − sinking ${m(s.sinking)}` : ''} = <strong>{m(s.plannedSpend)}</strong> for food, fuel and everyday things. Every time you tap + Spent it goes down. Spent so far {m(s.spent)}.</div>}
    </div>
  );
}

/** Quick "I spent" form (amount, category, note). */
export function QuickSpend({ state, set, done }: { state: State; set: Setter; done: () => void }) {
  const m = useMoney(state);
  const [amt, setAmt] = useState(0);
  const [cat, setCat] = useState('groceries');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDate(new Date()));
  const save = () => {
    if (!(amt > 0)) return;
    set(s => ({ ...s, spends: [...(s.spends ?? []), { id: uid(), date, amount: Math.round(amt * 100) / 100, cat, note: note.trim() || undefined }] }));
    done();
  };
  return (
    <div className="col" style={{ gap: 10 }}>
      <label className="field">How much?<input type="number" inputMode="decimal" autoFocus value={amt || ''} onChange={e => setAmt(parseFloat(e.target.value) || 0)} placeholder="0" style={{ fontSize: 24, fontWeight: 700, minHeight: 56 }} /></label>
      <div className="cat-grid" role="group" aria-label="Category">
        {SPEND_CATS.map(c => <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}><span aria-hidden="true">{c.icon}</span>{c.label}</button>)}
      </div>
      <div className="grid2">
        <label className="field">Note (optional)<input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Spar bread & milk" /></label>
        <label className="field">Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      </div>
      <button type="button" className="btn primary full" style={{ padding: 15, fontSize: 16 }} disabled={!(amt > 0)} onClick={save}>Save {amt > 0 ? m(amt, true) : ''} · {catOf(cat).label}</button>
    </div>
  );
}

export default function SpendPage({ state, set, close }: { state: State; set: Setter; close?: () => void }) {
  const m = useMoney(state);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [editBudgets, setEditBudgets] = useState(false);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const win = payWindow(cycle, state.settings.payDay);
  const budgets = state.spendBudget ?? {};
  const spends = [...(state.spends ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const cats = SPEND_CATS.map(c => ({ c, spent: spentIn(state, win, c.id), budget: budgets[c.id] ?? 0 })).filter(x => x.spent > 0 || x.budget > 0 || editBudgets);
  const del = (sp: Spend) => { if (confirm(`Delete ${m(sp.amount, true)} ${catOf(sp.cat).label}?`)) set(s => ({ ...s, spends: (s.spends ?? []).filter(x => x.id !== sp.id) })); };

  if (updating) return <UpdateBalances state={state} set={set} close={() => setUpdating(false)} />;
  if (importing) return <Import state={state} set={set} close={() => setImporting(false)} />;

  return (
    <>
      <TopBar title="Spending" onBack={close} right={<button type="button" className="btn dark small" onClick={() => setImporting(true)}>Import bank statement</button>} />
      <SafeCard state={state} onSpend={() => setAdding(true)} />

      <div className="card col">
        <div className="row"><div className="label">This pay period by category</div><button type="button" className="link" onClick={() => setEditBudgets(v => !v)}>{editBudgets ? 'Done' : 'Set budgets'}</button></div>
        {editBudgets && <div className="small">How much you plan to spend per {per} on each. Shows in Budget → Everyday.</div>}
        {!cats.length && <div className="small">Nothing spent yet this pay period. Tap <strong>+ Spent</strong> when you buy something, or import your bank statement.</div>}
        {cats.map(({ c, spent, budget }) => (
          <div key={c.id} className="col" style={{ gap: 4 }}>
            <div className="row" style={{ fontSize: 14 }}>
              <span>{c.icon} {c.label}</span>
              {editBudgets
                ? <input type="number" inputMode="decimal" aria-label={`${c.label} budget per ${per}`} value={budget || ''} placeholder="0" onChange={e => { const v = parseFloat(e.target.value) || 0; set(s => ({ ...s, spendBudget: { ...(s.spendBudget ?? {}), [c.id]: v } })); }} className="mini-input" />
                : <span><strong style={{ color: budget && spent > budget ? 'var(--neg)' : undefined }}>{m(spent)}</strong>{budget ? <span className="small"> of {m(budget)}</span> : null}</span>}
            </div>
            {!editBudgets && budget > 0 && <div className="bar" style={{ height: 6 }}><div style={{ width: Math.min(100, spent / budget * 100) + '%', background: spent > budget ? 'var(--neg)' : c.color }} /></div>}
          </div>
        ))}
      </div>

      <div className="card col" style={{ gap: 0 }}>
        <div className="label" style={{ paddingBottom: 6 }}>Recent spending</div>
        {!spends.length && <div className="small">Your spending shows here.</div>}
        {spends.slice(0, 40).map(sp => (
          <div key={sp.id} className="row" style={{ borderTop: '1px solid var(--line)', padding: '8px 0', fontSize: 14 }}>
            <span style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}><span style={{ width: 34, height: 34, borderRadius: 10, background: catOf(sp.cat).color + '26', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{catOf(sp.cat).icon}</span>
              <span style={{ minWidth: 0 }}>{sp.note || catOf(sp.cat).label}<div className="small">{dShort(sp.date)} · {catOf(sp.cat).label}{sp.key ? ' · from bank' : ''}</div></span></span>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><strong>{m(sp.amount, true)}</strong><button type="button" className="icon-btn" aria-label="Delete" onClick={() => del(sp)} style={{ width: 32, height: 32, color: 'var(--mu)' }}>×</button></span>
          </div>
        ))}
      </div>

      <div className="card col">
        <div className="label">Statements in?</div>
        <div style={{ fontSize: 14 }}>Type the new outstanding amounts for all your debts on one screen.</div>
        <button type="button" className="btn dark" onClick={() => setUpdating(true)}>Update all balances</button>
      </div>

      {adding && <Sheet label="I spent" onClose={() => setAdding(false)}><div className="display" style={{ fontSize: 22, fontWeight: 700 }}>I spent…</div><QuickSpend state={state} set={set} done={() => setAdding(false)} /></Sheet>}
    </>
  );
}

/* ---------------- Bank statement import ---------------- */
type Dest = { kind: 'spend'; cat: string } | { kind: 'pay'; item: string } | { kind: 'income'; id: string } | { kind: 'skip' };
interface Pending extends BankRow { dest: Dest; note?: string; on: boolean }

const GENERIC = new Set(['credit', 'card', 'account', 'order', 'loan', 'bank', 'the', 'and', 'payment', 'contract', 'finance', 'vehicle', 'wages', 'fees']);
const tokens = (name: string) => name.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !GENERIC.has(w));

function classify(state: State, r: BankRow): Pending {
  const d = r.desc.toLowerCase();
  if ((state.spends ?? []).some(s => s.key === r.key)) return { ...r, dest: { kind: 'skip' }, on: false, note: 'Already imported' };
  if (r.amount > 0) {
    const inc = state.incomes.find(i => tokens(i.name).some(t => d.includes(t)) || /salary|salaris|wage/.test(d) && /salary|wage/i.test(i.name));
    if (inc) return { ...r, dest: { kind: 'income', id: inc.id }, on: !(inc.received ?? []).some(x => x.date === r.date && Math.abs(x.amount - r.amount) < 1) };
    return { ...r, dest: { kind: 'skip' }, on: false, note: 'Money in' };
  }
  const out = Math.abs(r.amount);
  const acc = state.accounts.find(a => tokens(a.name).some(t => d.includes(t)));
  if (acc) {
    const dup = (state.payments ?? []).some(p => p.item === acc.id && Math.abs(p.amount - out) < 1 && Math.abs(new Date(p.date).getTime() - new Date(r.date).getTime()) <= 4 * 86400000);
    return { ...r, dest: { kind: 'pay', item: acc.id }, on: !dup, note: dup ? 'Already ticked on Pay day' : undefined };
  }
  return { ...r, dest: { kind: 'spend', cat: guessCat(r.desc) }, on: true };
}

function Import({ state, set, close }: { state: State; set: Setter; close: () => void }) {
  const m = useMoney(state);
  const file = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Pending[] | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const read = async (f: File) => {
    setErr(''); setMsg('');
    const { rows: r, error } = parseBankCsv(await f.text());
    if (error) { setErr(error); setRows(null); return; }
    setRows(r.map(x => classify(state, x)).sort((a, b) => b.date.localeCompare(a.date)));
  };
  const destVal = (d: Dest) => d.kind === 'spend' ? 's:' + d.cat : d.kind === 'pay' ? 'p:' + d.item : d.kind === 'income' ? 'i:' + d.id : 'skip';
  const toDest = (v: string): Dest => v.startsWith('s:') ? { kind: 'spend', cat: v.slice(2) } : v.startsWith('p:') ? { kind: 'pay', item: v.slice(2) } : v.startsWith('i:') ? { kind: 'income', id: v.slice(2) } : { kind: 'skip' };
  const upd = (i: number, p: Partial<Pending>) => setRows(rs => rs!.map((r, j) => j === i ? { ...r, ...p } : r));
  const chosen = (rows ?? []).filter(r => r.on && r.dest.kind !== 'skip');
  const go = () => {
    set(s => {
      let st = s;
      for (const r of chosen) {
        const amt = Math.abs(r.amount);
        if (r.dest.kind === 'spend') st = { ...st, spends: [...(st.spends ?? []), { id: uid(), date: r.date, amount: amt, cat: r.dest.cat, note: r.desc.slice(0, 40), key: r.key }] };
        else if (r.dest.kind === 'pay') st = applyPayment(st, r.dest.item, amt, st.plan.active ? 'attack' : 'normal', r.date);
        else if (r.dest.kind === 'income') { const id = r.dest.id; st = { ...st, incomes: st.incomes.map(i => i.id === id ? { ...i, received: [...(i.received ?? []), { date: r.date, amount: amt }] } : i) }; }
      }
      return st;
    });
    setMsg(`${chosen.length} lines imported.`); setRows(null);
  };

  return (
    <>
      <TopBar title="Import bank statement" onBack={close} />
      <div className="card col" style={{ gap: 8 }}>
        <div style={{ fontSize: 15, lineHeight: 1.5 }}>Download your statement as a <strong>CSV file</strong> from your bank's app or online banking (Capitec, FNB, Nedbank, Absa, Standard Bank, TymeBank, Discovery…), then choose it here.</div>
        <div className="small" style={{ lineHeight: 1.5 }}>DebtStrike never connects to your bank and never asks for your banking login. Spending is sorted for you, payments to your debts and bills are matched, and lines already in the app are skipped.</div>
        <input ref={file} type="file" accept=".csv,text/csv,.txt" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
        <button type="button" className="btn primary" onClick={() => file.current?.click()}>Choose CSV file</button>
        {err && <div className="card note" style={{ fontSize: 14 }}>{err}</div>}
        {msg && <div className="card info" style={{ fontSize: 14 }}>✓ {msg}</div>}
      </div>
      {rows && (
        <div className="card col" style={{ gap: 0 }}>
          <div className="row" style={{ paddingBottom: 8 }}><div className="label">{rows.length} lines found · {chosen.length} to import</div><span className="small">check the arrows</span></div>
          {rows.map((r, i) => (
            <div key={i} className="imp-row" style={{ opacity: r.on ? 1 : .55 }}>
              <input type="checkbox" checked={r.on} aria-label={`Import ${r.desc}`} onChange={e => upd(i, { on: e.target.checked })} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="row" style={{ gap: 8 }}><span style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.desc || '—'}</span><strong style={{ color: r.amount > 0 ? 'var(--green)' : undefined, whiteSpace: 'nowrap' }}>{r.amount > 0 ? '+' : ''}{m(r.amount, true)}</strong></div>
                <div className="row" style={{ gap: 8, marginTop: 4 }}>
                  <span className="small">{dShort(r.date)}{r.note ? ' · ' + r.note : ''}</span>
                  <select className="role-select" style={{ width: 'auto', minHeight: 36, fontSize: 13, maxWidth: 190 }} value={destVal(r.dest)} onChange={e => upd(i, { dest: toDest(e.target.value), on: e.target.value !== 'skip' })} aria-label="Goes to">
                    <optgroup label="Spending">{SPEND_CATS.map(c => <option key={c.id} value={'s:' + c.id}>→ {c.icon} {c.label}</option>)}</optgroup>
                    <optgroup label="Payment to">{state.accounts.map(a => <option key={a.id} value={'p:' + a.id}>→ {a.name}</option>)}</optgroup>
                    <optgroup label="Income">{state.incomes.map(x => <option key={x.id} value={'i:' + x.id}>→ {x.name}</option>)}</optgroup>
                    <option value="skip">Skip</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
          <button type="button" className="btn primary full" style={{ marginTop: 10 }} disabled={!chosen.length} onClick={go}>Import {chosen.length} lines</button>
        </div>
      )}
    </>
  );
}
