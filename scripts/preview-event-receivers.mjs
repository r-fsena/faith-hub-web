import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { createEventFinancePreviewApi } from './event-finance-preview-api.mjs';

/** Local-only fixture. Never reads .env, connects to a database or calls a gateway. */
export async function startEventReceiverPreview({ port = 5234 } = {}) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const origin = `http://127.0.0.1:${port}`;
  const entry = 'virtual:event-receiver-preview.tsx', auth = 'virtual:event-receiver-auth';
  const reads = [], writes = [], failures = new Set(), delays = new Map();
  let conflict = false, number = 1;
  const sample = (organization, campus) => ({
    id: `recipient-${organization}-${campus}`, organization_id: organization, campus_id: campus,
    environment: 'development', display_name: `Igreja ${organization === 'org-a' ? 'A' : 'B'} — ${campus === 'campus-a' ? 'Central' : 'Norte'}`,
    tax_id_masked: '**.***.***/****-81', revision: 1, status: 'DRAFT',
    provider_status: 'NOT_PROVISIONED', payouts_enabled: false, submitted_at: null,
    bank_account: { bank_code: '001', owner_name_masked: 'I••••', owner_document_masked: '**.***.***/****-81', agency_masked: '••••34', account_masked: '••••76', account_type: 'CHECKING' },
  });
  const records = new Map([sample('org-a', 'campus-a'), sample('org-a', 'campus-b'), sample('org-b', 'campus-a')].map(record => [record.id, record]));
  const finance = createEventFinancePreviewApi({ records, reads, writes, consumeConflict: () => { const result = conflict; conflict = false; return result; } });
  const server = await createServer({ root, configFile: false, envFile: false,
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(`${origin}/__receiver-preview`) },
    resolve: { alias: { 'aws-amplify/auth': auth } },
    server: { host: '127.0.0.1', port, strictPort: true },
    plugins: [react(), {
      name: 'event-receiver-local-fixture',
      transform: { order: 'pre', handler(code, id) {
        if (!id.split('?')[0].replaceAll('\\', '/').endsWith('/src/index.css')) return null;
        return { code: code.replace(/@import\s+url\(['"]?https:\/\/fonts\.googleapis\.com[^)]*\)\s*;/g, ''), map: null };
      } },
      resolveId(id) { if ([entry, auth].includes(id)) return '\0' + id; },
      load(id) {
        if (id === '\0' + auth) return `export async function fetchAuthSession(){return {tokens:{idToken:{toString:()=> 'local-only-fixture'}}};}`;
        if (id === '\0' + entry) return `
          import React,{useState}from'react';import{createRoot}from'react-dom/client';
          import EventReceiverSettings from'/src/modules/event-studio/EventReceiverSettings.tsx';
          import{FeatureFlagProvider}from'/src/context/FeatureFlagContext.tsx';import'/src/index.css';import'/src/App.css';
          const q=new URLSearchParams(location.search);
          const e=React.createElement;
          function Fixture(){const[organization,setOrganization]=useState(q.get('organization')||'org-a');const[campus,setCampus]=useState(q.get('campus')||'campus-a');
            return e('main',{style:{padding:20,maxWidth:1100,margin:'auto'}},
              e('aside',{style:{marginBottom:20,display:'flex',gap:10,flexWrap:'wrap'}},e('p',{style:{width:'100%',margin:0}},'PRÉVIA LOCAL · DADOS FICTÍCIOS · SEM PAGAMENTOS REAIS'),
                e('label',null,'Igreja da prévia',e('select',{'aria-label':'Igreja da prévia',value:organization,onChange:event=>setOrganization(event.target.value)},e('option',{value:'org-a'},'Igreja A'),e('option',{value:'org-b'},'Igreja B'))),
                e('label',null,'Unidade da prévia',e('select',{'aria-label':'Unidade da prévia',value:campus,onChange:event=>setCampus(event.target.value)},e('option',{value:'campus-a'},'Central'),e('option',{value:'campus-b'},'Norte'),e('option',{value:'all'},'Todas')))),
              e(FeatureFlagProvider,{organizationId:organization,campusId:campus},e(EventReceiverSettings,{organizationId:q.get('missingOrganization')==='true'?'':organization,campusId:campus,campuses:[{id:'campus-a',name:'Central'},{id:'campus-b',name:'Norte'}],userRole:q.get('role')||'ADMIN',canManageOrganizationRecipients:q.get('organizationAccess')==='true'})))}
          createRoot(document.getElementById('root')).render(e(Fixture));`;
      },
      transformIndexHtml(html) { return html.replace('/src/main.tsx', `/@id/${entry}`); },
      configureServer(vite) {
        vite.middlewares.use((_req, res, next) => {
          res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:${port}; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'`);
          next();
        });
        vite.middlewares.use('/__receiver-preview', async (req, res) => {
          const url = new URL(req.url, origin), route = url.pathname;
          const referer = new URL(req.headers.referer || origin);
          const organization = url.searchParams.get('organization_id');
          res.setHeader('Content-Type', 'application/json');
          if (route === '/feature-flags') {
            reads.push({ route, organization });
            const enabled = referer.searchParams.get('finance') === 'on';
            res.end(JSON.stringify({ flags: { 'events.receiver_registry': referer.searchParams.get('flags') !== 'off', 'events.recipient_onboarding': enabled, 'events.financial_bindings': enabled }, catalog: [] })); return;
          }
          if (!route.startsWith('/event-recipients') && !route.startsWith('/event-finance/')) { res.statusCode = 404; res.end('{}'); return; }
          const chunks = []; for await (const chunk of req) chunks.push(chunk);
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          if (req.headers['x-organization-id'] !== organization) { res.statusCode = 403; res.end('{}'); return; }
          if (await finance.handle(req, res, { route, url, body, organization, referer })) return;
          if (req.method === 'GET') {
            const campus = url.searchParams.get('campus_id');
            reads.push({ route, organization, campus });
            const data = [...records.values()].filter(record => record.organization_id === organization && (campus === 'all' || record.campus_id === campus));
            if (delays.get(organization)) await new Promise(resolve => setTimeout(resolve, delays.get(organization)));
            if (referer.searchParams.get('loadFail') === 'once' && !failures.has('load')) { failures.add('load'); res.statusCode = 503; res.end(JSON.stringify({ message: 'Falha temporária na consulta dos cadastros.' })); return; }
            res.end(JSON.stringify({ data, environment: 'development' })); return;
          }
          writes.push({ route, method: req.method, body, organization, campus: req.headers['x-campus-id'] });
          if (conflict) { conflict = false; res.statusCode = 409; res.end(JSON.stringify({ message: 'Conflito simulado.' })); return; }
          if (body.organization_id !== organization) { res.statusCode = 400; res.end('{}'); return; }
          const parts = route.split('/').filter(Boolean), existing = records.get(parts[1]);
          if (existing && (existing.organization_id !== organization || existing.campus_id !== body.campus_id)) { res.statusCode = 404; res.end('{}'); return; }
          if (req.method !== 'POST' && req.method !== 'PUT') { res.statusCode = 405; res.end('{}'); return; }
          if (parts.length > 1 && !existing) { res.statusCode = 404; res.end('{}'); return; }
          if ((existing?.revision || 0) !== body.expected_revision) { res.statusCode = 409; res.end('{}'); return; }
          if (parts[2] === 'submit') {
            existing.status = 'SUBMITTED'; existing.revision++; existing.submitted_at = new Date().toISOString();
            res.end(JSON.stringify({ data: existing })); return;
          }
          const id = existing?.id || `recipient-created-${number++}`;
          const record = { ...sample(organization, body.campus_id), id, display_name: body.display_name, tax_id_masked: '**.***.***/****-' + body.tax_id.slice(-2),
            campus_id: body.campus_id, revision: (existing?.revision || 0) + 1,
            bank_account: { bank_code: body.bank_account.bank_code, owner_name_masked: body.bank_account.owner_name[0] + '••••', owner_document_masked: '**.***.***/****-' + body.tax_id.slice(-2), agency_masked: '••••' + (body.bank_account.agency.length > 3 ? body.bank_account.agency.slice(-2) : ''), account_masked: '••••' + (body.bank_account.account.length > 3 ? body.bank_account.account.slice(-2) : ''), account_type: body.bank_account.account_type },
          };
          records.set(id, record); res.statusCode = existing ? 200 : 201; res.end(JSON.stringify({ data: record }));
        });
      },
    }],
  });
  await server.listen();
  return { server, origin, reads, writes, controls: { ...finance.controls, failNextWrite() { conflict = true; }, setReadDelay(organization, delay) { delays.set(organization, delay); } } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { origin } = await startEventReceiverPreview();
  console.log(`Prévia local de recebedores (dados fictícios): ${origin}`);
}
