import type { State } from '../types';
import { countsInBudget, receivedIn } from '../budget';
import { CYCLE_LABEL, convert } from '../money';
import { type Setter, TopBar, useMoney } from '../ui';
import { SheetTable, SumBoxes } from '../sheet';
import IncomeCard from './Income';
import { monthWindow } from './Budget';

const KIND: Record<string, string> = { fixed: 'Fixed', sometimes: 'Sometimes', varies: 'Varies' };

/** Income: all income streams, what is counted in the budget, what came in this month, and "Got paid". */
export default function IncomePage({ state, set }: { state: State; set: Setter }) {
  const m = useMoney(state);
  const cycle = state.settings.cycle; const per = CYCLE_LABEL[cycle];
  const now = new Date(); const w = monthWindow(now.getFullYear(), now.getMonth());
  const counted = state.incomes.filter(countsInBudget);
  const perCycle = counted.reduce((t, i) => t + convert(i.amount, i.freq, cycle), 0);
  const perMonth = counted.reduce((t, i) => t + convert(i.amount, i.freq, 'monthly'), 0);
  const got = state.incomes.reduce((t, i) => t + receivedIn(i, w), 0);
  return (
    <>
      <TopBar title="Income" />
      <SumBoxes items={[
        { label: `Per ${per}`, value: m(perCycle), sub: 'counted in your budget' },
        { label: 'Per month', value: m(perMonth), sub: 'about' },
        { label: 'Received this month', value: m(got), tone: 'pos', sub: 'tap "Got paid" to add' },
        { label: 'Not counted', value: m(state.incomes.filter(i => !countsInBudget(i)).reduce((t, i) => t + convert(i.amount, i.freq, 'monthly'), 0)), sub: 'per month, "sometimes" income' },
      ]} />
      <SheetTable title="Your income" cols={[{ label: 'Income' }, { label: 'Type', hideSm: true }, { label: 'Amount', right: true }, { label: `Per ${per}`, right: true }, { label: 'This month', right: true }]}
        rows={state.incomes.map(i => ({ key: i.id, dim: !countsInBudget(i), cells: [<strong>{i.name || 'Income'}</strong>, KIND[i.kind ?? 'fixed'] + (countsInBudget(i) ? '' : ' · not counted'), `${m(i.amount)}/${CYCLE_LABEL[i.freq]}`, m(convert(i.amount, i.freq, cycle)), receivedIn(i, w) ? <strong style={{ color: 'var(--green)' }}>{m(receivedIn(i, w))}</strong> : '–'] }))}
        total={['Total counted', '', '', m(perCycle), m(got)]} empty="No income yet. Add it below." />
      <IncomeCard state={state} set={set} view={cycle} />
    </>
  );
}
