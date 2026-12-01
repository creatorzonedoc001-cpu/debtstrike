import { SIDE } from '../App';
import { Icon, TopBar } from '../ui';

export type Page = string;
export default function MoreMenu({ go }: { go: (p: string) => void }) {
  const items = SIDE.filter(i => !['home', 'budget', 'payday', 'progress'].includes(i.id));
  return (
    <>
      <TopBar title="More" />
      <div className="more-grid">
        {items.map(i => (
          <button key={i.id} type="button" className="card col more-tile" onClick={() => go(i.id)}>
            <span className="more-ic" aria-hidden="true"><Icon name={i.icon} size={24} /></span>
            <strong style={{ fontSize: 16 }}>{i.label}</strong>
            <span className="small" style={{ lineHeight: 1.4 }}>{i.text}</span>
          </button>
        ))}
      </div>
    </>
  );
}
