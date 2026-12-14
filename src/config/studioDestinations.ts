export interface StudioDestination {
  tab: string;
  label: string;
  area: string;
  description: string;
  icon: string;
  keywords: string;
  featureFlag?: string;
  roles?: string[];
}

export const STUDIO_DESTINATIONS: StudioDestination[] = [
  { tab: 'intelligence', label: 'Inteligência', area: 'Inteligência', description: 'Indicadores, comparação de períodos, uso do PWA e qualidade dos dados.', icon: '↗', keywords: 'inteligencia mom analytics uso dados métricas indicadores', featureFlag: 'intelligence.overview', roles: ['SUPERADMIN','PASTOR','ADMIN','TREASURER','LEADER'] },
  { tab: 'dashboard', label: 'Início', area: 'Geral', description: 'Indicadores e visão geral da igreja.', icon: '⌂', keywords: 'dashboard inicio resumo' },
  { tab: 'people_workspace', label: 'Pessoas', area: 'Pessoas', description: 'Área de trabalho de pessoas e comunidade.', icon: '👥', keywords: 'pessoas membros comunidade' },
  { tab: 'membros', label: 'Membros', area: 'Pessoas', description: 'Cadastros, perfis, convites e permissões.', icon: '👤', keywords: 'membro pessoa cadastrar importar convidar', featureFlag: 'members.module_enabled' },
  { tab: 'visitantes', label: 'Visitantes & acolhimento', area: 'Pessoas', description: 'Jornada de visitantes e integração.', icon: '🤝', keywords: 'visitante acolhimento integração', featureFlag: 'visitors.module_enabled' },
  { tab: 'pastoral_radar', label: 'Cuidado pastoral', area: 'Pessoas', description: 'Radar de atenção e retenção.', icon: '❤️', keywords: 'pastoral cuidado evasão retenção', featureFlag: 'pastoral.module_enabled' },
  { tab: 'celulas', label: 'Células & redes', area: 'Pessoas', description: 'Grupos, líderes e participantes.', icon: '🏠', keywords: 'celula rede grupo líder', featureFlag: 'cell_groups.module_enabled' },
  { tab: 'oracoes', label: 'Orações & intercessão', area: 'Pessoas', description: 'Pedidos, cuidado e acompanhamento pastoral.', icon: '🙏', keywords: 'oração pedido intercessão cuidado pessoa', featureFlag: 'prayers.module_enabled' },
  { tab: 'ministries_workspace', label: 'Equipes & Ministérios', area: 'Equipes', description: 'Área de trabalho de equipes e voluntários.', icon: '🙌', featureFlag: 'ministries.module_enabled', keywords: 'equipe ministério voluntário escala' },
  { tab: 'ministerios', label: 'Ministérios & voluntários', area: 'Equipes', description: 'Ministérios, líderes, funções e equipes.', icon: '🙌', keywords: 'ministério voluntário equipe função convidar', featureFlag: 'ministries.module_enabled' },
  { tab: 'escalas', label: 'Escalas', area: 'Equipes', description: 'Planejamento, alocação e confirmação das equipes.', icon: '📅', keywords: 'escala culto programação confirmação troca', featureFlag: 'volunteers.module_enabled' },
  { tab: 'kids_workspace', label: 'Ministério Infantil', area: 'Equipes', description: 'Central de operação do Kids.', icon: '🧸', keywords: 'kids criança infantil', featureFlag: 'kids.module_enabled' },
  { tab: 'kids_checkin', label: 'Check-in Kids', area: 'Ministério Infantil', description: 'Entrada segura de crianças.', icon: '✅', keywords: 'kids checkin entrada criança', featureFlag: 'kids.express_kiosk_checkin' },
  { tab: 'kids_salas', label: 'Salas Kids ao vivo', area: 'Ministério Infantil', description: 'Presença, ocupação e chamados.', icon: '🚸', keywords: 'kids sala presença chamado', featureFlag: 'kids.live_rooms_dashboard' },
  { tab: 'kids_chamados', label: 'Chamados', area: 'Ministério Infantil', description: 'Contato com pais e responsáveis.', icon: '🔔', keywords: 'kids chamado pais responsável', featureFlag: 'kids.emergency_parent_call' },
  { tab: 'kids_familias', label: 'Famílias & crianças', area: 'Ministério Infantil', description: 'Vínculos familiares e cadastros.', icon: '👨‍👩‍👧', keywords: 'kids familia criança responsável', featureFlag: 'kids.module_enabled' },
  { tab: 'kids_config_salas', label: 'Configurar salas Kids', area: 'Ministério Infantil', description: 'Capacidade e faixas etárias.', icon: '🏫', keywords: 'kids configurar sala capacidade idade', featureFlag: 'kids.module_enabled' },
  { tab: 'kids_relatorios', label: 'Relatórios', area: 'Ministério Infantil', description: 'Histórico e exportações da operação.', icon: '📊', keywords: 'kids relatório exportação histórico', featureFlag: 'kids.reports_export' },
  { tab: 'secretariat_workspace', label: 'Secretaria', area: 'Secretaria', description: 'Área de trabalho da Secretaria.', icon: '🗂️', keywords: 'secretaria eclesiástica documento', featureFlag: 'secretariat.module_enabled' },
  { tab: 'secretariat_overview', label: 'Painel detalhado', area: 'Secretaria', description: 'Indicadores e pendências da Secretaria.', icon: '📊', keywords: 'secretaria painel indicador pendência', featureFlag: 'secretariat.module_enabled' },
  { tab: 'secretariat_records', label: 'Prontuários eclesiásticos', area: 'Secretaria', description: 'Registros e situação eclesiástica.', icon: '👤', keywords: 'prontuario cadastro registro', featureFlag: 'secretariat.member_registry' },
  { tab: 'secretariat_movements', label: 'Transferências', area: 'Secretaria', description: 'Movimentações internas e externas.', icon: '↔️', keywords: 'transferencia movimentação carta', featureFlag: 'secretariat.transfers' },
  { tab: 'secretariat_documents', label: 'Documentos & certificados', area: 'Secretaria', description: 'Solicitações, emissão e histórico.', icon: '📄', keywords: 'documento certificado carta emitir', featureFlag: 'secretariat.documents' },
  { tab: 'secretariat_baptisms', label: 'Batismos', area: 'Secretaria', description: 'Registros e certificados de batismo.', icon: '💧', keywords: 'batismo certificado', featureFlag: 'secretariat.baptisms' },
  { tab: 'secretariat_templates', label: 'Modelos de documentos', area: 'Secretaria', description: 'Editor, design e aprovação de modelos.', icon: '🎨', keywords: 'template modelo documento design', featureFlag: 'secretariat.template_editor' },
  { tab: 'content_workspace', label: 'Conteúdo & Comunicação', area: 'Conteúdo', description: 'Área de publicações e comunicação.', icon: '📣', keywords: 'conteúdo comunicação publicar' },
  { tab: 'eventos', label: 'Eventos & jornadas', area: 'Conteúdo', description: 'Programações, inscrições e ingressos.', icon: '📅', keywords: 'evento curso inscrição ingresso', featureFlag: 'events.module_enabled' },
  { tab: 'transmissoes', label: 'Cultos & transmissões', area: 'Conteúdo', description: 'Lives e conteúdos ao vivo.', icon: '🔴', keywords: 'live culto transmissão vivo', featureFlag: 'broadcasts.module_enabled' },
  { tab: 'devocionais', label: 'Devocionais', area: 'Conteúdo', description: 'Conteúdo diário do PWA.', icon: '☀️', keywords: 'devocional conteúdo diário', featureFlag: 'devotionals.module_enabled' },
  { tab: 'estudos', label: 'Estudos & mídias', area: 'Conteúdo', description: 'Biblioteca de ensino.', icon: '📚', keywords: 'estudo ensino mídia', featureFlag: 'studies.module_enabled' },
  { tab: 'bible_config', label: 'Bíblia', area: 'Conteúdo', description: 'Versões e experiência bíblica.', icon: '📖', keywords: 'biblia versão sagrada', featureFlag: 'bible.module_enabled' },
  { tab: 'operations_workspace', label: 'Loja & Operações', area: 'Operações', description: 'Área de trabalho do PDV.', icon: '🛍️', keywords: 'loja pdv operação pedido', featureFlag: 'pdv.module_enabled' },
  { tab: 'pdv_produtos', label: 'Produtos', area: 'Operações', description: 'Catálogo, preços, grupos e disponibilidade comercial.', icon: '🛍️', keywords: 'produto catálogo preço sku código barras' },
  { tab: 'pdv_estoque', label: 'Estoque', area: 'Operações', description: 'Saldos, reservas, entradas, saídas e ajustes.', icon: '📦', keywords: 'estoque saldo entrada saída ajuste mínimo inventário', featureFlag: 'pdv.stock_inventory', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'] },
  { tab: 'pdv_pedidos', label: 'Monitor de pedidos', area: 'Operações', description: 'Fluxo de pedidos em tempo real.', icon: '🧾', keywords: 'pedido venda kanban pdv', featureFlag: 'pdv.order_kanban_monitor' },
  { tab: 'finance_workspace', label: 'Finanças', area: 'Finanças', description: 'Área de trabalho financeira.', icon: '💳', keywords: 'financeiro tesouraria dinheiro', featureFlag: 'financial.module_enabled', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'] },
  { tab: 'financial_treasury', label: 'Tesouraria & DRE', area: 'Finanças', description: 'Entradas, saídas, saldo e relatórios.', icon: '📈', keywords: 'dre tesouraria entrada saída saldo', featureFlag: 'financial.cashflow_ledger', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'] },
  { tab: 'financial_projects', label: 'Campanhas & projetos', area: 'Finanças', description: 'Metas e arrecadações.', icon: '🎯', keywords: 'campanha projeto meta arrecadação', featureFlag: 'financial.special_projects', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'] },
  { tab: 'pagarme_financeiro', label: 'Gateway de pagamento', area: 'Finanças', description: 'Pix, cartões e conexão financeira.', icon: '🔐', keywords: 'gateway pagarme pix cartão', featureFlag: 'financial.credit_card_gateway', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'] },
  { tab: 'administration_workspace', label: 'Administração', area: 'Administração', description: 'Configurações gerais da organização.', icon: '🏛️', keywords: 'administração configuração igreja', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN'] },
  { tab: 'campuses', label: 'Igreja & unidades', area: 'Administração', description: 'Sede, filiais e congregações.', icon: '🏢', keywords: 'campus unidade filial congregação sede', featureFlag: 'system.multicampus_enabled', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN'] },
  { tab: 'church_branding', label: 'Marca & PWA', area: 'Administração', description: 'Logotipo, cores e identidade.', icon: '🎨', keywords: 'marca logo cor pwa identidade', featureFlag: 'system.custom_theme_colors', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN'] },
  { tab: 'feature_flags', label: 'Módulos da plataforma', area: 'Administração', description: 'Recursos disponíveis para a igreja.', icon: '✨', keywords: 'módulo feature flag recurso', featureFlag: 'system.saas_subscription_portal', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN'] },
  { tab: 'my_subscription', label: 'Assinatura Faith-Hub', area: 'Administração', description: 'Plano, cobrança e situação.', icon: '💎', keywords: 'assinatura plano cobrança saas', featureFlag: 'system.saas_subscription_portal', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN'] },
  { tab: 'security_audit', label: 'Auditoria & LGPD', area: 'Administração', description: 'Segurança e rastreabilidade.', icon: '🛡️', keywords: 'auditoria segurança lgpd log', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN'] },
  { tab: 'configuracoes', label: 'Configurações avançadas', area: 'Administração', description: 'Infraestrutura e integrações técnicas.', icon: '🔧', keywords: 'configuração integração infraestrutura', roles: ['SUPERADMIN', 'PASTOR', 'ADMIN'] }
];

export function destinationFor(tab: string): StudioDestination | undefined {
  return STUDIO_DESTINATIONS.find(item => item.tab === tab);
}

