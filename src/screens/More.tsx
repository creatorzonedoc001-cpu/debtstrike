import { useRef, useState } from 'react';
import type { State } from '../types';
import { CURRENCIES, CYCLE_LABEL, convert, uid } from '../money';
import { planCompare, summary } from '../budget';
import { stepLabel } from '../engine';
import { exportJson, importJson, emptyState } from '../store';
import { laurenceState, HAS_TEST_DATA } from '../seed';
import { tipsFor } from '../tips';
import { NumField, Seg, type Setter, TopBar, useMoney } from '../ui';

export const VERSION = '0.3.0';
const LANGS = [['en', 'English'], ['af', 'Afrikaans'], ['es', 'Español'], ['pt', 'Português'], ['fr', 'Français'], ['de', 'Deutsch'], ['hi', 'हिन्दी'], ['id', 'Bahasa Indonesia'], ['ar', 'العربية'], ['sw', 'Kiswahili'], ['zu', 'isiZulu']];

export default function More({ state, set, close }: { state: State; set: Setter; close: () => void }) {
  const m = useMoney(state);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const st = state.settings;
  const up = (p: Partial<State['settings']>) => set(s => ({ ...s, settings: { ...s.settings, ...p } }));
  const bills = state.accounts.filter(a => a.kind !== 'debt').map(a => ({ a, t: tipsFor(a.name, a.category) })).filter(x => x.t)
    .sort((x, y) => convert(y.a.payment, y.a.paymentFreq, 'monthly') - convert(x.a.payment, x.a.paymentFreq, 'monthly'));
  const shown = new Set<string>();

  const copyForAI = async () => {
    const s = summary(state);
    const { c } = planCompare(state);
    const per = CYCLE_LABEL[st.cycle];
    const text = [
      `I use a budgeting app. Please act as a friendly money coach. Give practical suggestions only; I make the decisions. Answer in ${LANGS.find(l => l[0] === st.lang)?.[1] ?? 'English'}.`,
      `Currency: ${st.currency}. Budget cycle: per ${per}.`,
      `Income per ${per}: ${m(s.income)}. Fixed bills: ${m(s.billsTotal)}. Debt payments: ${m(s.debtsTotal)}. Nice-to-have: ${m(s.niceTotal)}. Me money: ${m(s.meMoney)}. Surplus: ${m(s.left)}.`,
      'Debts:', ...state.accounts.filter(a => a.kind === 'debt').map(a => `- ${a.category}: balance ${m(a.balance, true)}, pays ${m(a.payment)}/${CYCLE_LABEL[a.paymentFreq]}, minimum ${m(a.minimum)}, interest ${a.apr || 'unknown'}%${a.limit ? `, limit ${m(a.limit)}` : ''}${a.inAttack ? '' : ' (protected)'}`),
      'Bills:', ...state.accounts.filter(a => a.kind !== 'debt').map(a => `- ${a.category}: ${m(a.payment)}/${CYCLE_LABEL[a.paymentFreq]}`),
      `Attack plan (${state.plan.level}, extra ${m(state.plan.extra)}/${per}): debt-free ${c.attack.finished ? stepLabel(c.attack.steps, st.cycle) : 'never'} vs ${c.normal.finished ? stepLabel(c.normal.steps, st.cycle) : 'never'} on normal payments.`,
      'Questions: 1) Is my plan realistic? 2) In what order and with what extra amounts should I pay to be debt-free fastest while keeping some money for myself? 3) Where can I save on my bills? 4) What should I watch out for?',
    ].join('\n');
    try { await navigator.clipboard.writeText(text); setMsg('Copied. Paste it into Claude or ChatGPT.'); }
    catch { setMsg('Could not copy on this device.'); }
    setTimeout(() => setMsg(''), 3000);
  };

  const onImport = async (f?: File) => {
    if (!f) return;
    try { const s = await importJson(f); set(() => s); setMsg('Backup restored.'); }
    catch (e) { setMsg((e as Error).message); }
    setTimeout(() => setMsg(''), 3000);
  };

  return (
    <>
      <TopBar title="Settings" onBack={close} />

      <div className="card col">
        <div className="label">AI coach</div>
        <div style={{ fontSize: 14 }}>Copies a summary of your budget (no names or account numbers) so you can ask Claude or ChatGPT for advice. Built-in AI comes later.</div>
        <button type="button" className="btn dark" onClick={copyForAI}>Copy my summary for AI</button>
      </div>

      {bills.length > 0 && (
        <div className="card col">
          <div className="label">Saving tips for your bills</div>
          {bills.filter(x => { if (shown.has(x.t!.title)) return false; shown.add(x.t!.title); return true; }).slice(0, 5).map(({ a, t }) => (
            <details key={a.id}>
              <summary style={{ cursor: 'pointer', minHeight: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 600 }}>{t!.title}<span className="small">{m(convert(a.payment, a.paymentFreq, 'monthly'))}/month</span></summary>
              <ul style={{ margin: '4px 0 8px', paddingLeft: 20, fontSize: 14, lineHeight: 1.5 }}>{t!.tips.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </details>
          ))}
        </div>
      )}

      <div className="card col">
        <div className="label">Income</div>
        {state.incomes.map(i => (
          <div key={i.id} className="grid2" style={{ alignItems: 'end' }}>
            <label className="field">Name<input value={i.name} onChange={e => set(s => ({ ...s, incomes: s.incomes.map(x => x.id === i.id ? { ...x, name: e.target.value } : x) }))} /></label>
            <div className="row" style={{ alignItems: 'end' }}>
              <NumField label={`Per ${CYCLE_LABEL[i.freq]}`} value={i.amount} onChange={n => set(s => ({ ...s, incomes: s.incomes.map(x => x.id === i.id ? { ...x, amount: n } : x) }))} />
              <button type="button" className="btn soft small" aria-label={`Remove ${i.name}`} onClick={() => set(s => ({ ...s, incomes: s.incomes.filter(x => x.id !== i.id) }))}>✕</button>
            </div>
          </div>
        ))}
        <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => set(s => ({ ...s, incomes: [...s.incomes, { id: uid(), name: 'Income', amount: 0, freq: s.settings.cycle }] }))}>+ Add income</button>
      </div>

      <div className="card col">
        <div className="label">My budget</div>
        <label className="field">Name<input value={st.name} onChange={e => up({ name: e.target.value })} /></label>
        <div className="small">I get paid / budget per</div>
        <Seg value={st.cycle} onChange={v => up({ cycle: v })} options={[{ v: 'weekly', label: 'Week' }, { v: 'fortnightly', label: '2 weeks' }, { v: 'monthly', label: 'Month' }]} />
        <div className="grid2">
          <NumField label={`Me money per ${CYCLE_LABEL[st.cycle]}`} value={st.meMoney} onChange={n => up({ meMoney: n })} step="50" />
          <NumField label={`Sinking funds per ${CYCLE_LABEL[st.cycle]}`} value={st.sinking} onChange={n => up({ sinking: n })} step="50" />
        </div>
        <label className="field">Currency<select value={st.currency} onChange={e => { const c = CURRENCIES.find(x => x.code === e.target.value)!; up({ currency: c.code, locale: c.locale }); }}>
          {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}</select></label>
        <label className="field">Language<select value={st.lang} onChange={e => up({ lang: e.target.value })}>
          {LANGS.map(([v, l]) => <option key={v} value={v}>{l}{v === 'en' ? '' : ' (coming soon)'}</option>)}</select></label>
      </div>

      <div className="card col">
        <div className="label">Backup</div>
        <div className="small">Your data is saved on this device only (login and cloud sync come next). Make a backup often.</div>
        <div className="grid2">
          <button type="button" className="btn dark" onClick={() => exportJson(state)}>Download backup</button>
          <button type="button" className="btn soft" onClick={() => fileRef.current?.click()}>Restore backup</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => onImport(e.target.files?.[0])} />
        {HAS_TEST_DATA && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => { if (confirm('Replace everything with the latest test data?')) set(() => laurenceState(emptyState())); }}>Reload latest test data</button>}
        <button type="button" className="link" style={{ alignSelf: 'flex-start', color: '#991B1B' }} onClick={() => { if (confirm('Delete everything on this device and start again?')) set(() => emptyState()); }}>Start again (delete all data)</button>
      </div>

      <div className="small" style={{ lineHeight: 1.5 }}>DebtStrike {VERSION}. DebtStrike is a budgeting and planning tool. It only makes suggestions: it is not financial advice, debt counselling or legal advice. Check payment changes with each company first.</div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </>
  );
}
