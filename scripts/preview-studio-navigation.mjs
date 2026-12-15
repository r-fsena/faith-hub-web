import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const roles = ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER', 'LEADER', 'VOLUNTEER', 'MEMBER'];
const authModule = 'virtual:studio-navigation-preview-auth';

/** Isolated local preview: real UI, synthetic session/data and no cloud API URL. */
export async function startNavigationPreview({ port = 5194, layout = 'current' } = {}) {
  if (!['current', 'flyout'].includes(layout)) throw Error('UNKNOWN_PREVIEW_LAYOUT');
  const origin = `http://127.0.0.1:${port}`;
  const flags = Object.fromEntries([...readFileSync(path.join(root, 'src/config/studioDestinations.ts'), 'utf8').matchAll(/featureFlag: '([^']+)'/g)].map(match => [match[1], true]));
  for (const key of ['intelligence.overview', 'intelligence.alerts', 'intelligence.alerts_advanced', 'intelligence.actions', 'intelligence.capacities', 'intelligence.operations', 'intelligence.calendar', 'intelligence.history', 'intelligence.reports', 'intelligence.activation', 'intelligence.member_journey', 'intelligence.goals', 'intelligence.finance', 'intelligence.multicampus', 'financial.accounts_ledger']) flags[key] = true;
  flags['studio.two_level_navigation'] = true;
  flags['studio.global_search'] = true;
  flags['studio.guided_onboarding'] = false;
  flags['studio.personalized_navigation'] = false;
  flags['cell_groups.offerings'] = false;
  const organization = { id: 'org_preview', name: 'Igreja de demonstração', slug: 'previa-local', plan: 'ENTERPRISE', status: 'ACTIVE' };
  const campuses = [{ id: 'preview_sede', name: 'Sede', is_headquarters: true }, { id: 'preview_unidade', name: 'Unidade de demonstração' }];
  const members = [1, 2, 3].map(id => ({ id: `preview_${id}`, name: `Cadastro demonstrativo ${id}`, email: `exemplo${id}@example.test`, role: 'MEMBER', status: 'ACTIVE', account_status: 'ACTIVE', campus_id: 'preview_sede', campus_name: 'Sede', campus_ids: ['preview_sede'] }));
  const server = await createServer({
    root, configFile: false, envFile: false,
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(`${origin}/__studio-preview`) },
    resolve: { alias: { 'aws-amplify/auth': authModule } },
    server: { host: '127.0.0.1', port, strictPort: true },
    plugins: [react(), {
      name: 'studio-isolated-navigation-preview',
      resolveId(id) { if (id === authModule) return '\0' + authModule; },
      load(id) {
        if (id !== '\0' + authModule) return;
        return `
          const params=new URLSearchParams(location.search);
          const role=params.get('role')||'ADMIN',mode=params.get('navigation')||'on',scope=params.get('scope')||'all';
          export async function getCurrentUser(){if(sessionStorage.getItem('previewSignedOut'))throw Error('Preview signed out');return {username:'preview-user',signInDetails:{loginId:'preview@example.test'}};}
          export async function fetchUserAttributes(){return {email:'preview@example.test'};}
          export async function fetchAuthSession(){return {tokens:{idToken:{toString:()=> 'preview:'+role+':'+mode+':'+scope}}};}
          export async function signOut(){sessionStorage.setItem('previewSignedOut','true');}
          export async function signIn(){sessionStorage.removeItem('previewSignedOut');return {isSignedIn:true};}
          export async function signInWithRedirect(){}
          export async function confirmSignIn(){return {};}
        `;
      },
      transformIndexHtml(html) {
        const label = layout === 'flyout' ? 'PRÉVIA LOCAL · MENU FLUTUANTE · DADOS FICTÍCIOS · ALTERAÇÕES BLOQUEADAS' : 'PRÉVIA LOCAL · DADOS FICTÍCIOS · ALTERAÇÕES BLOQUEADAS';
        return html.replace('</head>', `<style>body:before{content:"${label}";display:block;padding:8px 12px;background:#e0f2eb;color:#115e59;text-align:center;font:600 11px system-ui;letter-spacing:.05em}</style></head>`);
      },
      configureServer(vite) {
        vite.middlewares.use('/__studio-preview', (req, res) => {
          res.setHeader('Content-Type', 'application/json');
          if (req.method !== 'GET') { res.statusCode = 405; res.end(JSON.stringify({ error: 'PREVIEW_READ_ONLY', message: 'Esta prévia usa apenas dados fictícios e não salva alterações.' })); return; }
          const [, requestedRole, mode, scope] = String(req.headers.authorization || '').replace('Bearer ', '').split(':');
          const role = roles.includes(requestedRole) ? requestedRole : 'ADMIN';
          const url = new URL(req.url, origin), route = url.pathname;
          let payload = { data: [] };
          if (route === '/members/me') payload = { data: { id: 'preview_admin', name: 'Usuário de demonstração', email: 'preview@example.test', role, organization_id: organization.id, campus_ids: ['preview_sede','preview_unidade'], operational_permissions: [] } };
          else if (route === '/organizations/org_preview') payload = organization;
          else if (route === '/feature-flags') {
            const enabled = { ...flags, 'studio.two_level_navigation': mode !== 'off' };
            if (scope === 'kids') for (const key of Object.keys(enabled)) if (key.endsWith('.module_enabled') && key !== 'kids.module_enabled') enabled[key] = false;
            const configuredMode = url.searchParams.get('preview_mode') || (layout === 'flyout' ? 'flyout' : 'sidebar');
            payload = { flags: enabled, catalog: [], configs: { 'studio.two_level_navigation': { navigation_mode: configuredMode } }, plan: 'ENTERPRISE' };
          }
          else if (route === '/campuses') payload = { data: campuses };
          else if (route === '/kids/sessions') payload = { sessions: [], has_more: false };
          else if (route === '/members') payload = { data: members };
          else if (route === '/cell-groups' || route === '/pdv/orders') payload = [];
          else if (route === '/broadcasts/active') payload = null;
          else if (route === '/studio/preferences') payload = { onboarding_steps: [], onboarding_dismissed: true, favorite_tabs: [], recent_tabs: [] };
          else if (route === '/intelligence/reports/options') payload = { models: [], schedule_manage_allowed: false };
          else if (route === '/intelligence/reports') payload = { reports: [], has_more: false };
          else if (route === '/intelligence/overview') payload = { period: { start: '2026-12-01', end: '2026-12-14', previousStart: '2026-11-01', previousEnd: '2026-11-14', comparison: 'dias equivalentes', timezone: 'America/Sao_Paulo' }, updated_at: '2026-12-14T12:00:00Z', scope: { leader_groups_only: role === 'LEADER', restricted_campuses: null }, metrics: [], insights: [], usage: { modules: [], daily: [] }, quality: { collection_enabled: false, measurement_started_at: null, last_event_at: null, last_processed_at: null, eligible_adults: 0, authorized_adults: 0, minimum_sample: 10, retention_days: 180, errors: [], notes: [] } };
          res.end(JSON.stringify(payload));
        });
      }
    }]
  });
  await server.listen();
  return { server, origin };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const flyout = process.argv.includes('--flyout');
  const { origin } = await startNavigationPreview({ port: flyout ? 5196 : 5194, layout: flyout ? 'flyout' : 'current' });
  console.log(`Prévia local: ${origin}/?tab=membros`);
}
