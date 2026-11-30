import { lazy, Suspense, useState } from 'react';
import '../../../features/customize/skills/ui/skills.css';

const SkillsPage = lazy(() => import('../../../features/customize/skills/ui/SkillsPage').then((m) => ({ default: m.SkillsPage })));
const PluginsPage = lazy(() => import('../../../features/customize/plugins/ui/PluginsPage').then((m) => ({ default: m.PluginsPage })));
const ConnectorsPage = lazy(() => import('../../../features/customize/connectors/ui/ConnectorsPage').then((m) => ({ default: m.ConnectorsPage })));
const UrlDiscoverPage = lazy(() => import('../../../features/customize/url-discover/ui/UrlDiscoverPage').then((m) => ({ default: m.UrlDiscoverPage })));
const ApiManagementPage = lazy(() => import('../../../features/system/api-management/ui/ApiManagementPage').then((m) => ({ default: m.ApiManagementPage })));

type CustomizeTab = 'skills' | 'plugins' | 'connectors' | 'url-discover' | 'api-management';

const TABS: Array<{ id: CustomizeTab; label: string }> = [
  { id: 'skills', label: 'Skills' },
  { id: 'plugins', label: 'Plugins' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'url-discover', label: 'URL Discover' },
  { id: 'api-management', label: 'API Management' },
];

export function CustomizePage() {
  const [tab, setTab] = useState<CustomizeTab>('skills');

  return (
    <section className="s08-page" aria-label="Customize">
      <div className="s08-tabs" role="tablist" aria-label="Customize sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'active' : ''}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <Suspense fallback={<p className="s08-muted" role="status">Loading...</p>}>
        {tab === 'skills' && <SkillsPage />}
        {tab === 'plugins' && <PluginsPage />}
        {tab === 'connectors' && <ConnectorsPage />}
        {tab === 'url-discover' && <UrlDiscoverPage />}
        {tab === 'api-management' && <ApiManagementPage />}
      </Suspense>
    </section>
  );
}
