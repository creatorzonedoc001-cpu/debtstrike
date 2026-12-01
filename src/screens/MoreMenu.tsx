import type { State } from '../types';
import { TopBar } from '../ui';

export type Page = 'spend' | 'goals' | 'calendar' | 'report' | 'settings' | 'debts' | 'history';
const ITEMS: { id: Page; icon: string; title: string; text: string }[] = [
  { id: 'spend', icon: '🛒', title: 'Spending', text: 'Safe to spend, + Spent, categories, bank statement import' },
  { id: 'goals', icon: '🎯', title: 'Goals & net worth', text: 'Save for school fees, Christmas, emergencies' },
  { id: 'calendar', icon: '📅', title: 'Bill calendar', text: 'Due days, pay days and phone reminders' },
  { id: 'report', icon: '📄', title: 'Report', text: 'Print or save as PDF, share on WhatsApp' },
  { id: 'debts', icon: '💳', title: 'Debt payoff plan', text: 'Every debt: owe, pay, paid off by' },
  { id: 'history', icon: '🗂️', title: 'History', text: 'Past months: what you paid where' },
  { id: 'settings', icon: '⚙️', title: 'Settings', text: 'Account, pay day, look, PIN lock, backup' },
];
export default function MoreMenu({ go }: { state: State; go: (p: Page) => void }) {
  return (
    <>
      <TopBar title="More" />
      <div className="more-grid">
        {ITEMS.map(i => (
          <button key={i.id} type="button" className="card col more-tile" onClick={() => go(i.id)}>
            <span className="more-ic" aria-hidden="true">{i.icon}</span>
            <strong style={{ fontSize: 16 }}>{i.title}</strong>
            <span className="small" style={{ lineHeight: 1.4 }}>{i.text}</span>
          </button>
        ))}
      </div>
    </>
  );
}
