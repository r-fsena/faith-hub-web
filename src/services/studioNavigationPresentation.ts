import { destinationFor } from '../config/studioDestinations';
import { availableIntelligenceViews, selectedIntelligenceView } from '../config/intelligenceNavigation';
import { canAccessStudioDestination, normalizeStudioTab, studioAreaFor } from './studioNavigation';

export type StudioNavigationPresentation = 'legacy' | 'sidebar' | 'flyout';

export function resolveStudioNavigationPresentation(enabled: boolean, config: unknown): StudioNavigationPresentation {
  if (!enabled) return 'legacy';
  return config !== null && typeof config === 'object' && !Array.isArray(config)
    && 'navigation_mode' in config && config.navigation_mode === 'flyout' ? 'flyout' : 'sidebar';
}

export function studioNavigationItems(areaTab: string, role: string, enabled: (key: string) => boolean) {
  const area = studioAreaFor(areaTab);
  if (!area || area.tab !== areaTab || !canAccessStudioDestination(areaTab, role, enabled)) return [];
  return areaTab === 'intelligence'
    ? availableIntelligenceViews(role, enabled).map(view => ({ key: view.id, label: view.label, group: '' }))
    : [area.tab, ...area.sections].filter(tab => canAccessStudioDestination(tab, role, enabled)).map(tab => ({
      key: tab,
      label: tab === area.tab ? 'Visão geral' : destinationFor(tab)!.label,
      group: tab.startsWith('kids_') ? 'Ministério Infantil' : ''
    }));
}

export function selectedStudioNavigationItem(areaTab: string, activeTab: string, view: string, role: string, enabled: (key: string) => boolean) {
  return areaTab === 'intelligence' ? selectedIntelligenceView(view, role, enabled)?.id : normalizeStudioTab(activeTab);
}
