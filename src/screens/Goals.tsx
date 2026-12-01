import { useState } from 'react';
import type { Asset, Goal, State } from '../types';
import { CYCLE_LABEL, convert, uid } from '../money';
import { isoDate } from '../budget';
import { NumField, Sheet, type Setter, TopBar, useMoney } from '../ui';
import { Ring } from '../charts';
import { SheetTable } from '../sheet';

const ICONS = ['🎯', '🎄', '🎒', '🚗', '🏠', '🛟', '✈️', '🎁', '💍', '📱'];

export default function Goals({ state, set, close, open }: { state: State; set: Setter; close?: () => void; open?: (id: string) => void }) {
  const m = useMoney(state);
  const per = CYCLE_LABEL[state.settings.cycle];
  const goals = state.goals ?? [];
  const assets = state.assets ?? [];
  const [edit, setEdit] = useState<Goal | null>(null);
  const [adding, setAdding] = useState<Goal | null>(null);
  const [amt, setAmt] = useState(0);
  const upGoal = (g: Goal) => set(s => ({ ...s, goals: (s.goals ?? []).some(x => x.id === g.id) ? (s.goals ?? []).map(x => x.id === g.id ? g : x) : [...(s.goals ?? []), g] }));
  const upAsset = (a: Asset) => set(s => ({ ...s, assets: (s.assets ?? []).map(x => x.id === a.id ? a : x) }));
  const owed = state.accounts.filter(a => a.kind === 'debt').reduce((t, a) => t + Math.abs(a.balance), 0) + state.accounts.reduce((t, a) => t + Math.abs(a.arrears?.amount ?? 0), 0);
  const have = assets.reduce((t, a) => t + (a.value || 0), 0) + goals.reduce((t, g) => t + g.saved, 0);
  const net = have - owed;
  const pace = (g: Goal) => {
    if (g.saved >= g.target) return 'Reached! 🎉';
    if (!g.perPay) return g.date ? `Put away about ${m(needPer(g))} a ${per} to make it by ${new Date(g.date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}` : 'Set an amount per pay day';
    const n = Math.ceil((g.target - g.saved) / g.perPay);
    const d = new Date(); d.setDate(d.getDate() + n * (state.settings.cycle === 'weekly' ? 7 : state.settings.cycle === 'fortnightly' ? 14 : 30.4));
    const late = g.date && d > new Date(g.date);
    return `${m(g.perPay)} a ${per} → ready ${d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}${late ? ' (after your date)' : ''}`;
  };
  const needPer = (g: Goal) => {
    if (!g.date) return 0;
    const days = Math.max(7, (new Date(g.date).getTime() - Date.now()) / 86400000);
    const periods = days / (state.settings.cycle === 'weekly' ? 7 : state.settings.cycle === 'fortnightly' ? 14 : 30.4);
    return Math.max(0, (g.target - g.saved) / periods);
  };
  const newGoal = (): Goal => ({ id: uid(), name: '', target: 0, saved: 0, icon: '🎯', history: [] });

  return (
    <>
      <TopBar title="Goals, savings & insurance" onBack={close} right={<button type="button" className="btn primary small" onClick={() => setEdit(newGoal())}>+ New goal</button>} />
      {!goals.length && (
        <div className="card col" style={{ gap: 8 }}>
          <strong>Save for the things you know are coming</strong>
          <div className="small" style={{ lineHeight: 1.5 }}>School fees in January, a car service, Christmas, an emergency fund. Put a little away every pay day so it doesn't become debt.</div>
          <div className="row" style={{ justifyContent: 'flex-start', gap: 6, flexWrap: 'wrap' }}>
            {[['🛟', 'Emergency fund', 5000], ['🎒', 'School fees January', 3000], ['🎄', 'Christmas', 2000], ['🚗', 'Car service', 2500]].map(([i, n, t]) => (
              <button key={n as string} type="button" className="btn soft small" onClick={() => upGoal({ ...newGoal(), icon: i as string, name: n as string, target: t as number })}>{i} {n}</button>
            ))}
          </div>
        </div>
      )}
      {goals.length > 0 && (
        <SheetTable title="Savings goals" cols={[{ label: 'Goal' }, { label: 'Target', right: true }, { label: 'Saved', right: true }, { label: 'Progress', right: true }, { label: 'Still needed', right: true, hideSm: true }, { label: 'Want it by', right: true, hideSm: true }, { label: `Save / ${per}`, right: true }]}
          rows={goals.map(g => ({ key: g.id, onClick: () => setEdit(g), cells: [<span>{g.icon} <strong>{g.name}</strong></span>, m(g.target), m(g.saved), <strong style={{ color: g.saved >= g.target ? 'var(--green)' : undefined }}>{Math.round(Math.min(1, g.saved / (g.target || 1)) * 100)}%</strong>, m(Math.max(0, g.target - g.saved)), g.date ? new Date(g.date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '–', g.perPay ? m(g.perPay) : g.date ? <span style={{ color: 'var(--amber)' }}>{m(needPer(g))}?</span> : '–'] }))}
          total={['Total', m(goals.reduce((t, g) => t + g.target, 0)), m(goals.reduce((t, g) => t + g.saved, 0)), Math.round(goals.reduce((t, g) => t + g.saved, 0) / (goals.reduce((t, g) => t + g.target, 0) || 1) * 100) + '%', m(goals.reduce((t, g) => t + Math.max(0, g.target - g.saved), 0)), '', m(goals.reduce((t, g) => t + (g.perPay ?? 0), 0))]} />
      )}
      <div className="grid-goals">
        {goals.map(g => {
          const pct = g.target ? Math.min(1, g.saved / g.target) : 0;
          return (
            <div key={g.id} className="card col" style={{ gap: 10 }}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ fontSize: 26 }} aria-hidden="true">{g.icon ?? '🎯'}</span><span><strong style={{ fontSize: 16 }}>{g.name || 'New goal'}</strong><div className="small">{m(g.saved)} of {m(g.target)}</div></span></span>
                <button type="button" className="link" onClick={() => setEdit(g)}>Edit</button>
              </div>
              <div className="row" style={{ justifyContent: 'flex-start', gap: 14 }}>
                <Ring pct={pct} size={76} stroke={9} label={`${Math.round(pct * 100)}%`} />
                <div className="small" style={{ lineHeight: 1.45, flex: 1 }}>{pace(g)}{g.target - g.saved > 0 ? <div>Still need <strong>{m(g.target - g.saved)}</strong></div> : null}</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button type="button" className="btn primary small" style={{ flex: 1 }} onClick={() => { setAdding(g); setAmt(g.perPay || 0); }}>+ Add money</button>
                {g.saved > 0 && <button type="button" className="btn soft small" onClick={() => { const v = parseFloat(prompt(`Take out how much from ${g.name}?`, '') || '0'); if (v > 0) upGoal({ ...g, saved: Math.max(0, g.saved - v), history: [...(g.history ?? []), { date: isoDate(new Date()), amount: -v }] }); }}>Use money</button>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="card col" style={{ gap: 8, borderColor: 'color-mix(in srgb, var(--green) 45%, var(--line))' }}>
        <div className="label" style={{ color: 'var(--green)' }}>Tip: keep savings in a separate account</div>
        <div style={{ fontSize: 14, lineHeight: 1.5 }}>Open a free <strong>separate savings account</strong> (most banks have a "save" or "goal" pocket) and move your goal money there every pay day. Money you can't see in your main account doesn't get spent. Use it for:</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.55 }}>
          <li><strong>Strike pot:</strong> extra money for debts you can't pay extra on weekly (like Payflex). When the pot is big enough, settle the whole debt at once.</li>
          <li><strong>Emergency fund:</strong> so a surprise doesn't go on a credit card.</li>
          <li><strong>School fees, Christmas, car service:</strong> things you know are coming.</li>
        </ul>
        {!goals.some(g => /strike/i.test(g.name)) && <button type="button" className="btn soft small" style={{ alignSelf: 'flex-start' }} onClick={() => upGoal({ ...newGoal(), icon: '⚡', name: 'Strike pot', target: 2000 })}>+ Add a Strike pot goal</button>}
      </div>

      <Insurance state={state} set={set} open={open} />

      <div className="card col">
        <div className="row"><div className="label">Net worth</div><span className="small">what you own − what you owe</span></div>
        <div className="display" style={{ fontSize: 30, fontWeight: 700, color: net < 0 ? 'var(--neg)' : 'var(--green)' }}>{m(net)}</div>
        <div className="row small"><span>Own (things + savings goals)</span><strong>{m(have)}</strong></div>
        <div className="row small"><span>Owe (all debts)</span><strong>{m(owed)}</strong></div>
        <div className="small" style={{ lineHeight: 1.45 }}>Add what you own at today's value: house, car, bakkie, cattle, cash savings. Every debt you strike makes this number go up.</div>
        {assets.map(a => (
          <div key={a.id} className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
            <label className="field" style={{ flex: 1.3 }}>Thing<input value={a.name} onChange={e => upAsset({ ...a, name: e.target.value })} /></label>
            <div style={{ flex: 1 }}><NumField label="Worth" value={a.value} onChange={n => upAsset({ ...a, value: n })} step="100" /></div>
            <button type="button" className="icon-btn" aria-label={`Remove ${a.name}`} style={{ width: 40, height: 46, color: 'var(--mu)' }} onClick={() => set(s => ({ ...s, assets: (s.assets ?? []).filter(x => x.id !== a.id) }))}>×</button>
          </div>
        ))}
        <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => set(s => ({ ...s, assets: [...(s.assets ?? []), { id: uid(), name: '', value: 0 }] }))}>+ Add something you own</button>
      </div>

      {edit && (
        <Sheet label="Goal" onClose={() => setEdit(null)}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>{goals.some(g => g.id === edit.id) ? 'Edit goal' : 'New goal'}</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-start' }}>{ICONS.map(i => <button key={i} type="button" aria-pressed={edit.icon === i} className="emoji-btn" onClick={() => setEdit({ ...edit, icon: i })}>{i}</button>)}</div>
          <label className="field">Name<input value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. School fees January" /></label>
          <div className="grid2">
            <NumField label="Target" value={edit.target} onChange={n => setEdit({ ...edit, target: n })} step="100" />
            <NumField label="Saved so far" value={edit.saved} onChange={n => setEdit({ ...edit, saved: n })} step="100" />
          </div>
          <div className="grid2">
            <label className="field">Need it by (optional)<input type="date" value={edit.date ?? ''} onChange={e => setEdit({ ...edit, date: e.target.value || undefined })} /></label>
            <NumField label={`Put away per ${per}`} value={edit.perPay ?? 0} onChange={n => setEdit({ ...edit, perPay: n || undefined })} step="50" />
          </div>
          {edit.date && edit.target > edit.saved && <button type="button" className="btn soft small" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit({ ...edit, perPay: Math.ceil(needPer(edit) / 10) * 10 })}>Use {m(Math.ceil(needPer(edit) / 10) * 10)} a {per} to make the date</button>}
          <div className="small">The amount per {per} is taken off your safe-to-spend and shows in Budget → Savings.</div>
          <button type="button" className="btn primary full" disabled={!edit.name || !(edit.target > 0)} onClick={() => { upGoal(edit); setEdit(null); }}>Save goal</button>
          {goals.some(g => g.id === edit.id) && <button type="button" className="btn ghost full" style={{ color: 'var(--neg)' }} onClick={() => { if (confirm(`Delete ${edit.name}?`)) { set(s => ({ ...s, goals: (s.goals ?? []).filter(x => x.id !== edit.id) })); setEdit(null); } }}>Delete goal</button>}
        </Sheet>
      )}
      {adding && (
        <Sheet label="Add money" onClose={() => setAdding(null)}>
          <div className="display" style={{ fontSize: 22, fontWeight: 700 }}>{adding.icon} Add to {adding.name}</div>
          <NumField label="Amount" value={amt} onChange={setAmt} step="50" />
          <button type="button" className="btn primary full" disabled={!(amt > 0)} onClick={() => { upGoal({ ...adding, saved: adding.saved + amt, history: [...(adding.history ?? []), { date: isoDate(new Date()), amount: amt }] }); setAdding(null); }}>Add {m(amt || 0)}</button>
        </Sheet>
      )}
    </>
  );
}

function Insurance({ state, set, open }: { state: State; set: Setter; open?: (id: string) => void }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const ins = state.accounts.filter(a => a.kind !== 'debt' && /insur|assur|funeral|medical aid|cover/i.test(a.category + ' ' + a.name));
  const add = () => { const a = { id: uid(), name: '', kind: 'bill' as const, category: 'Insurance', balance: 0, payment: 0, paymentFreq: 'monthly' as const, minimum: 0, safety: 'fixed' as const, apr: 0, inAttack: false, history: [] }; set(s => ({ ...s, accounts: [...s.accounts, a] })); open?.(a.id); };
  return (
    <SheetTable title="Insurance & cover" cols={[{ label: 'Cover' }, { label: 'Premium', right: true }, { label: 'Due', right: true }, { label: `Per ${per}`, right: true }]}
      rows={ins.map(a => ({ key: a.id, onClick: open ? () => open(a.id) : undefined, cells: [<strong>{a.name}</strong>, `${m(a.payment)}/${CYCLE_LABEL[a.paymentFreq]}`, a.dueDay ? String(a.dueDay) : '–', m(convert(a.payment, a.paymentFreq, cycle))] }))}
      total={['Total', '', '', m(ins.reduce((t, a) => t + convert(a.payment, a.paymentFreq, cycle), 0))]}
      action={<button type="button" className="link" onClick={add}>+ Add cover</button>}
      empty="No insurance added. Car, funeral, life, medical aid and household cover go here."
      foot={<div className="small" style={{ padding: '6px 2px' }}>Insurance is never touched by Attack Mode. Once a year, ask for a better quote: it often saves more than you think.</div>} />
  );
}
