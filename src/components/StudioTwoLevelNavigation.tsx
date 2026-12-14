import { useState, type ReactNode } from 'react';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { destinationFor } from '../config/studioDestinations';
import { availableIntelligenceViews, selectedIntelligenceView } from '../config/intelligenceNavigation';
import { canAccessStudioDestination, normalizeStudioTab, studioAreaFor, studioLocation, TWO_LEVEL_NAVIGATION_FLAG } from '../services/studioNavigation';
import './studio-two-level.css';

export function StudioNavigationMode({ preferenceKey, children }: { preferenceKey: string; children: (enabled: boolean, collapsed: boolean, toggle: () => void) => ReactNode }) {
  const { isFeatureEnabled, isLoading } = useFeatureFlags();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(preferenceKey) !== 'expanded'; } catch { return true; }
  });
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(preferenceKey, next ? 'collapsed' : 'expanded'); } catch { /* Optional local preference. */ }
  };
  return children(!isLoading && isFeatureEnabled(TWO_LEVEL_NAVIGATION_FLAG, false), collapsed, toggle);
}

export function StudioLocationTitle({ activeTab, view, role }: { activeTab: string; view: string; role: string }) {
  const { isFeatureEnabled } = useFeatureFlags();
  return activeTab === 'intelligence' ? selectedIntelligenceView(view, role, isFeatureEnabled)?.label || 'Visões e acompanhamento' : studioLocation(activeTab).title;
}

interface Props {
  activeTab: string;
  role: string;
  intelligenceView: string;
  onNavigate: (tab: string) => void;
  onIntelligenceView: (view: string) => void;
}

export function StudioTwoLevelNavigation({ activeTab, role, intelligenceView, onNavigate, onIntelligenceView }: Props) {
  const { isFeatureEnabled, isLoading } = useFeatureFlags();
  const area = studioAreaFor(activeTab);
  if (isLoading || !area || !canAccessStudioDestination(area.tab, role, isFeatureEnabled)) return null;
  const intelligence = area.tab === 'intelligence';
  const items = intelligence
    ? availableIntelligenceViews(role, isFeatureEnabled).map(view => ({ key: view.id, label: view.label, group: '' }))
    : [area.tab, ...area.sections].filter(tab => canAccessStudioDestination(tab, role, isFeatureEnabled)).map(tab => ({
      key: tab,
      label: tab === area.tab ? 'Visão geral' : destinationFor(tab)!.label,
      group: tab.startsWith('kids_') ? 'Ministério Infantil' : ''
    }));
  if (!items.length) return null;
  const selected = intelligence ? selectedIntelligenceView(intelligenceView, role, isFeatureEnabled)?.id : normalizeStudioTab(activeTab);
  const navigate = (key: string) => intelligence ? onIntelligenceView(key) : onNavigate(key);
  const label = destinationFor(area.tab)!.label;
  return (
    <aside className="studio-secondary" aria-label={`Submenus de ${label}`}>
      <div className="studio-secondary-heading"><span>Área de trabalho</span><h2>{label}</h2></div>
      <label className="studio-secondary-mobile" htmlFor="studio-secondary-select">
        Navegar em {label}
        <select id="studio-secondary-select" value={selected} onChange={event => navigate(event.target.value)}>
          {items.map(item => <option key={item.key} value={item.key}>{item.group ? `Kids · ${item.label}` : item.label}</option>)}
        </select>
      </label>
      <nav className="studio-secondary-items" aria-label={`Seções de ${label}`}>
        {items.map((item, index) => (
          <div key={item.key}>
            {item.group && item.group !== items[index - 1]?.group && <h3 className="studio-secondary-group">{item.group}</h3>}
            <button type="button" className="studio-secondary-item" aria-current={selected === item.key ? 'page' : undefined} onClick={() => navigate(item.key)}>
              <span>{item.label}</span>
              {selected === item.key && <span aria-hidden="true" className="studio-secondary-dot" />}
            </button>
          </div>
        ))}
      </nav>
    </aside>
  );
}
