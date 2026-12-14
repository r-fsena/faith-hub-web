import { normalizeRole } from './userRoles';

export const INTELLIGENCE_VIEWS = [
  { id: 'overview', label: 'Resumo executivo' },
  { id: 'usage', label: 'Uso do PWA' },
  { id: 'alerts', label: 'Alertas' },
  { id: 'capacities', label: 'Capacidades históricas' },
  { id: 'calendar', label: 'Agenda e participação' },
  { id: 'reports', label: 'Relatórios' },
  { id: 'history', label: 'Histórico' },
  { id: 'activation', label: 'Ativação' },
  { id: 'community', label: 'Comunidade' },
  { id: 'actions', label: 'Ações' },
  { id: 'goals', label: 'Metas' },
  { id: 'finance', label: 'Finanças' },
  { id: 'operations', label: 'Operação' },
  { id: 'units', label: 'Unidades' },
  { id: 'quality', label: 'Qualidade e definições' }
] as const;
export type IntelligenceView = typeof INTELLIGENCE_VIEWS[number]['id'];

export function selectedIntelligenceView(requested: string, role: string, enabled: (key: string, fallback?: boolean) => boolean) {
  const available = availableIntelligenceViews(role, enabled);
  return available.find(view => view.id === requested) ||
    (normalizeRole(role) === 'TREASURER' ? available.find(view => view.id === 'finance') : undefined) || available[0];
}

/** Same visibility for the second level and the corresponding page content. */
export function availableIntelligenceViews(role: string, enabled: (key: string, fallback?: boolean) => boolean) {
  const normalized = normalizeRole(role);
  const management = ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'].includes(normalized);
  const treasurer = normalized === 'TREASURER';
  const has = (...keys: string[]) => keys.every(key => enabled(key, false));
  if (!['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER', 'LEADER'].includes(normalized) || !has('intelligence.overview')) return [];
  return INTELLIGENCE_VIEWS.filter(({ id }) => {
    switch (id) {
      case 'overview': case 'usage': case 'quality': return !treasurer;
      case 'finance': return management && has('intelligence.finance', 'financial.module_enabled', 'financial.cashflow_ledger');
      case 'operations': return management && !treasurer && has('intelligence.operations');
      case 'units': return management && has('intelligence.multicampus', 'system.multicampus_enabled');
      case 'alerts': case 'actions': return has(`intelligence.${id}`, ...(id === 'alerts' ? ['intelligence.actions'] : [])) &&
        (!treasurer || has('intelligence.alerts_advanced', 'intelligence.alerts', 'intelligence.actions', 'intelligence.finance', 'financial.module_enabled', 'financial.accounts_ledger'));
      case 'capacities': return !treasurer && management && has('intelligence.capacities', 'intelligence.operations');
      case 'calendar': return !treasurer && has('intelligence.calendar', 'cell_groups.module_enabled', 'intelligence.history', 'members.module_enabled');
      case 'reports': return has('intelligence.reports');
      case 'history': return !treasurer && has('intelligence.history', 'members.module_enabled');
      case 'activation': return !treasurer && has('intelligence.activation', 'members.module_enabled');
      case 'community': return !treasurer && has('intelligence.member_journey', 'visitors.module_enabled');
      case 'goals': return !treasurer && has('intelligence.goals');
    }
  });
}
