import { destinationFor } from '../config/studioDestinations';
import { normalizeRole } from '../config/userRoles';

/** Studio v2 is the standard interface, independent of the tenant's module entitlements. */
export const STUDIO_VERSION = 'v2' as const;

export function canonicalStudioUrl(href: string): URL {
  const url = new URL(href);
  // Keep the destination, proposal, preview and campaign parameters from old links.
  url.searchParams.delete('studio');
  return url;
}

export const TWO_LEVEL_NAVIGATION_FLAG = 'studio.two_level_navigation';

export interface StudioArea {
  tab: string;
  category: string;
  sections: string[];
}

export const STUDIO_AREAS: StudioArea[] = [
  { tab: 'dashboard', category: 'Geral', sections: [] },
  { tab: 'intelligence', category: 'Geral', sections: [] },
  { tab: 'people_workspace', category: 'Áreas de trabalho', sections: ['membros', 'visitantes', 'pastoral_radar', 'celulas', 'oracoes'] },
  { tab: 'ministries_workspace', category: 'Áreas de trabalho', sections: ['ministerios', 'escalas', 'kids_workspace', 'kids_salas', 'kids_checkin', 'kids_chamados', 'kids_familias', 'kids_config_salas', 'kids_relatorios'] },
  { tab: 'secretariat_workspace', category: 'Áreas de trabalho', sections: ['secretariat_overview', 'secretariat_records', 'secretariat_movements', 'secretariat_documents', 'secretariat_baptisms', 'secretariat_templates'] },
  { tab: 'content_workspace', category: 'Áreas de trabalho', sections: ['eventos', 'transmissoes', 'devocionais', 'estudos', 'bible_config'] },
  { tab: 'operations_workspace', category: 'Áreas de trabalho', sections: ['pdv_produtos', 'pdv_estoque', 'pdv_pedidos'] },
  { tab: 'finance_workspace', category: 'Áreas de trabalho', sections: ['financial_treasury', 'financial_projects', 'pagarme_financeiro'] },
  { tab: 'administration_workspace', category: 'Organização', sections: ['campuses', 'church_branding', 'feature_flags', 'my_subscription', 'security_audit', 'configuracoes'] }
];

export function normalizeStudioTab(tab: string): string {
  return tab === 'kids_ministerio' ? 'kids_salas' : tab;
}

export function studioAreaFor(tab: string): StudioArea | undefined {
  const canonical = normalizeStudioTab(tab);
  return STUDIO_AREAS.find(area => area.tab === canonical || area.sections.includes(canonical));
}

/** UI availability only: backend authorization and tenant/campus scope remain authoritative. */
export function canAccessStudioDestination(tab: string, role: string, enabled: (key: string) => boolean): boolean {
  const canonical = normalizeStudioTab(tab);
  const destination = destinationFor(canonical);
  if (!destination || destination.roles && !destination.roles.includes(normalizeRole(role))) return false;
  const area = STUDIO_AREAS.find(item => item.tab === canonical);
  if (area?.sections.length && !['operations_workspace', 'finance_workspace', 'secretariat_workspace', 'administration_workspace'].includes(canonical)) {
    return area.sections.some(child => canAccessStudioDestination(child, role, enabled));
  }
  const parentFlags = canonical.startsWith('kids_') ? ['kids.module_enabled']
    : canonical.startsWith('secretariat_') ? ['secretariat.module_enabled']
    : ['operations_workspace', 'pdv_produtos', 'pdv_estoque', 'pdv_pedidos'].includes(canonical) ? ['pdv.module_enabled']
    : ['finance_workspace', 'financial_treasury', 'financial_projects', 'pagarme_financeiro'].includes(canonical) ? ['financial.module_enabled'] : [];
  return [...parentFlags, ...(destination.featureFlag ? [destination.featureFlag] : [])].every(key => enabled(key));
}

export function studioLocation(tab: string) {
  const canonical = normalizeStudioTab(tab);
  const area = studioAreaFor(canonical);
  const destination = destinationFor(canonical);
  return {
    area: destinationFor(area?.tab || '')?.label || 'Studio',
    title: canonical === 'dashboard' ? 'Visão geral' : canonical === 'intelligence' ? 'Visões e acompanhamento' : canonical.endsWith('_workspace') ? (canonical === 'kids_workspace' ? 'Ministério Infantil' : 'Visão geral') : destination?.label || 'Área de trabalho'
  };
}
