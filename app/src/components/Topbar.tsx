import { KillSwitch } from './KillSwitch';
import type { Page } from '../types';
import { AVATAR_SRC } from '../avatar';

const PAGE_META: Record<Page, { title: string; subtitle: string; searchPlaceholder: string }> = {
  home: { title: 'Home', subtitle: 'Your personal space, ready when you are.', searchPlaceholder: 'Search anything...' },
  chat: { title: 'Chat', subtitle: 'Seedha JARVIS se baat karo.', searchPlaceholder: 'Search chat...' },
  today: { title: 'Today', subtitle: 'Aaj ke tasks aur reminders, ek jagah.', searchPlaceholder: 'Search anything...' },
  tasks: { title: 'Tasks', subtitle: 'Tasks aur reminders manage karo.', searchPlaceholder: 'Search anything...' },
  memory: { title: 'Memory', subtitle: 'Yaadein, notes, files aur projects — private items alag.', searchPlaceholder: 'Search normal content...' },
  safety: { title: 'Safety Center', subtitle: 'Kill switch, power levels aur safe audit history.', searchPlaceholder: 'Search powers...' },
  approvals: { title: 'Approvals', subtitle: 'One-time automation approvals, exact definition hash ke saath.', searchPlaceholder: 'Search approvals...' },
  insights: { title: 'Insights', subtitle: 'Aapke tasks aur progress ka saaf summary.', searchPlaceholder: 'Search anything...' },
  boards: { title: 'Boards', subtitle: 'Tasks ko columns mein organize karo.', searchPlaceholder: 'Search anything...' },
  history: { title: 'History', subtitle: 'Purani baatein aur activity timeline.', searchPlaceholder: 'Search history...' },
  customize: { title: 'Customize', subtitle: 'Skills, plugins, connectors, URL check aur API keys.', searchPlaceholder: 'Search customize...' },
  more: { title: 'More', subtitle: 'Everything Jarvis can do, organized in one place.', searchPlaceholder: 'Search features...' },
};

export function Topbar({ page, query, onQuery }: { page: Page; query: string; onQuery: (q: string) => void }) {
  const meta = PAGE_META[page];
  return (
<header className="topbar"><div className="crumb"><div><h1 id="page-title">{meta.title}</h1><p id="page-subtitle">{meta.subtitle}</p></div></div><div className="search"><span className="sico"><svg className="i " aria-hidden="true"><use href="#i-search" /></svg></span><input id="global-search" placeholder={meta.searchPlaceholder} aria-label="Search" value={query} onChange={(e) => onQuery(e.target.value)} /></div><KillSwitch readOnly={page === 'safety' || page === 'approvals'} /><button className="top-icon t-blue" aria-label="Notifications"><svg className="i " aria-hidden="true"><use href="#i-bell" /></svg><i className="dot" /></button><img className="top-avatar" src={AVATAR_SRC} alt="Amit's profile" /></header>
  );
}
