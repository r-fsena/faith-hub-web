import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

function localPreviewUrl(value, allowPath = false) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password || url.search || url.hash || (!allowPath && url.pathname !== '/')) throw Error('LOCAL_PREVIEW_URL_REQUIRED');
  return allowPath ? url.href.replace(/\/$/, '') : url.origin;
}

/** Local simulation only: fixture mode by default; an explicit loopback API can share session state. */
export async function startEventStudioPreview({ port = 5204, apiOrigin, publicOrigin = 'http://127.0.0.1:5206', demoOrigin = 'http://127.0.0.1:5203' } = {}) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const origin = `http://127.0.0.1:${port}`;
  const apiUrl = apiOrigin === undefined ? `${origin}/__events-preview` : localPreviewUrl(apiOrigin, true);
  const publicUrl = localPreviewUrl(publicOrigin), demoUrl = localPreviewUrl(demoOrigin);
  const publicEventUrl = `${publicUrl}/e/igreja-preview/encontro-preview`;
  const entry = 'virtual:event-studio-preview.tsx', auth = 'virtual:event-studio-auth';
  const baseEvent = { id: 'event-preview', organization_id: 'org_preview', campus_id: 'campus_preview', title: 'Encontro da comunidade', description: 'Um encontro para aprender, compartilhar e caminhar juntos.', start_date: '2027-01-23', end_date: '2027-01-23', location: 'Centro de encontros', status: 'PUBLISHED', type: 0, sales_timezone: 'America/Sao_Paulo', caravan_enabled: true, caravan_min_size: 2, caravan_max_size: 50, caravan_max_per_buyer: 100, caravan_discount_bps: 0, lots: [{ id: 'lot-preview', name: 'Primeiro lote', price: 50, total_capacity: 100, available_capacity: 78, category_id: 'Geral', sort_order: 0, status: 'ACTIVE', sales_window_version: 2, sales_start_date: '2026-12-15T13:00:00Z', sales_end_date: '2027-01-23T03:00:00Z' }] };
  let event = structuredClone(baseEvent), page = { revision: 0, published_revision: null, document: null, published_document: null, public_url: publicEventUrl };
  const uploads = new Map(); let uploadNumber = 0; let pageFailureIssued = false;
  const writes = [], reads = [], createdEvents = new Map(), createdPages = new Map(), failures = new Set();
  let eventNumber = 0;
  let policy = { revision: 0, enabled: false, platform_fee_bps: null, environment: 'development', gateway_cost_bearer: 'PLATFORM', payout_mode: 'MANUAL' };
  const server = await createServer({ root, configFile: false, envFile: false, define: { 'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl) }, resolve: { alias: { 'aws-amplify/auth': auth } }, server: { host: '127.0.0.1', port, strictPort: true }, plugins: [react(), {
    name: 'event-studio-local-fixture',
    // Rewrites only the local preview response; production source and stored HTTPS URLs stay intact.
    transform: {
      order: 'pre',
      handler(code, id) {
        if (apiOrigin === undefined) return null;
        const pathname = id.split('?')[0].replaceAll('\\', '/');
        if (pathname.endsWith('.css')) {
          const css = code.replace(/@import\s+(?:url\([^)]*fonts\.googleapis\.com[^)]*\)|['"][^'"]*fonts\.googleapis\.com[^'"]*['"])\s*;/gi, '');
          return css === code ? null : { code: css, map: null };
        }
        if (!pathname.endsWith('/src/modules/Events.tsx') && !['EventWorkspace.tsx', 'EventHeroCarousel.tsx', 'EventHeroImagesEditor.tsx', 'EventPagePreview.tsx'].some(name => pathname.endsWith('/src/modules/event-studio/' + name))) return null;
        const transformed = code.replace(/(<img\b[^>]*\bsrc=)\{([^{}]+)\}/g, '$1{__previewImage($2)}');
        if (transformed === code) return null;
        const helper = `\nfunction __previewImage(value) {\n  if (typeof value !== 'string') return value;\n  try { const url = new URL(value); if (url.protocol === 'https:' && url.hostname === 'preview-media.faithhubs.test' && !url.username && !url.password && !url.port) return ${JSON.stringify(apiUrl + '/demo-media')} + url.pathname; } catch {}\n  return value;\n}\n`;
        return { code: transformed + helper, map: null };
      },
    },
    resolveId(id) { if ([entry, auth].includes(id)) return '\0' + id; },
    load(id) {
      if (id === '\0' + auth) return apiOrigin === undefined
        ? `export async function fetchAuthSession(){return {tokens:{idToken:{toString:()=> 'local-event-preview'}}};}`
        : `export async function fetchAuthSession(){return {tokens:{idToken:{toString:()=> 'demoAdmin-token:'+(new URLSearchParams(window.location.search).get('role')||'ADMIN')}}};}`;
      if (id === '\0' + entry) return `import React from 'react';import{createRoot}from'react-dom/client';import Events from '/src/modules/Events.tsx';import EventPlatformSettings from '/src/modules/event-studio/EventPlatformSettings.tsx';import EventWorkspace from '/src/modules/event-studio/EventWorkspace.tsx';import{FeatureFlagProvider}from'/src/context/FeatureFlagContext.tsx';import'/src/index.css';import'/src/App.css';const role=new URLSearchParams(location.search).get('role')||'ADMIN';createRoot(document.getElementById('root')).render(React.createElement(FeatureFlagProvider,{organizationId:'org_preview',campusId:'campus_preview'},React.createElement('div',{style:{padding:32}},React.createElement('div',{style:{display:'flex',flexWrap:'wrap',gap:16,alignItems:'center',marginBottom:20}},React.createElement('p',{style:{color:'#0f766e',fontWeight:700,margin:0}},'PRÉVIA LOCAL · DADOS FICTÍCIOS · SEM PAGAMENTOS REAIS'),React.createElement('a',{href:${JSON.stringify(demoUrl)},style:{color:'#0f766e',fontWeight:600}},'Central da simulação'),React.createElement('a',{href:${JSON.stringify(publicEventUrl)},target:'_blank',rel:'noreferrer',style:{color:'#0f766e',fontWeight:600}},'Abrir página pública')),new URLSearchParams(location.search).get('view')==='workspace-undefined'?React.createElement(EventWorkspace,{event:undefined,organizationId:'org_preview',campusId:'campus_preview',apiUrl:${JSON.stringify(apiUrl)},userRole:role,getHeaders:async()=>({'Content-Type':'application/json'}),onClose:()=>{},onSaved:()=>{},onPortaria:()=>{}}):new URLSearchParams(location.search).get('view')==='policy'?React.createElement(EventPlatformSettings,{userRole:role}):React.createElement(Events,{selectedCampusId:new URLSearchParams(location.search).get('campus')==='all'?'all':'campus_preview',campuses:[{id:'campus_preview',name:'Unidade preview'},{id:'campus_aux',name:'Unidade auxiliar'}],selectedOrganization:{id:'org_preview',name:'Igreja de demonstração'},userRole:role}))));`;
    },
    transformIndexHtml(html) { return html.replace('/src/main.tsx', `/@id/${entry}`); },
    configureServer(vite) {
      if (apiOrigin !== undefined) {
        const apiLoopback = new URL(apiUrl).origin;
        const csp = [
          "default-src 'self'", "script-src 'self' 'unsafe-inline'",
          `connect-src 'self' ${apiLoopback} ws://127.0.0.1:${port} ws://localhost:${port}`,
          `img-src 'self' data: blob: ${apiLoopback}`, "frame-src 'none'",
          "font-src 'self' data:", "style-src 'self' 'unsafe-inline'",
          "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
        ].join('; ');
        vite.middlewares.use((_req, res, next) => { res.setHeader('Content-Security-Policy', csp); next(); });
        return;
      }
      vite.middlewares.use('/__events-preview', async (req, res) => {
        const url = new URL(req.url, origin), route = url.pathname;
        res.setHeader('Content-Type', 'application/json');
        if (req.method === 'GET') reads.push({ route, organizationId: url.searchParams.get('organization_id'), campusId: req.headers['x-campus-id'] });
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        if (route.startsWith('/demo-uploads/') && req.method === 'PUT') {
          const upload = uploads.get(route.split('/').at(-1));
          writes.push({ route, method: 'PUT', body: { bytes: bytes.length } });
          if (!upload) { res.statusCode = 404; res.end('{}'); return; }
          upload.bytes = bytes; res.end('{}'); return;
        }
        const raw = bytes.toString('utf8');
        let body; try { body = JSON.parse(raw || '{}'); } catch { res.statusCode = 400; res.end('{}'); return; }
        if (req.method !== 'GET') writes.push({ route, method: req.method, body, organizationId: req.headers['x-organization-id'], campusId: req.headers['x-campus-id'] });
        if (route === '/feature-flags') {
          const referer = new URL(req.headers.referer || origin);
          const off = referer.searchParams.get('flags') === 'off';
          const flags = Object.fromEntries(['events.commerce_v2', 'events.public_pages', 'events.page_builder', 'events.caravan_sales', 'events.lot_auto_transition', 'events.hero_carousel', 'events.caravan_individual_signup'].map(key => [key, true]));
          if (referer.searchParams.get('carousel') === 'off') flags['events.hero_carousel'] = false;
          if (referer.searchParams.get('pages') === 'off') { flags['events.public_pages'] = false; flags['events.page_builder'] = false; }
          res.end(JSON.stringify({ flags: off ? {} : flags, catalog: [] })); return;
        }
        if (route === '/event-platform/settings') {
          if (req.headers['x-organization-id'] !== 'global') { res.statusCode = 403; res.end('{}'); return; }
          if (req.method === 'PUT') {
            if (body.expected_revision !== policy.revision) { res.statusCode = 409; res.end('{}'); return; }
            policy = { ...policy, enabled: body.enabled, platform_fee_bps: body.platform_fee_bps, revision: policy.revision + 1 };
          }
          res.end(JSON.stringify({ data: policy })); return;
        }
        if (route === '/upload-url' && req.method === 'GET') {
          const filename = url.searchParams.get('filename') || '';
          if (filename.includes('falha')) { res.statusCode = 500; res.end(JSON.stringify({ message: 'Falha simulada no envio.' })); return; }
          const uploadId = String(++uploadNumber), imageUrl = `https://preview-media.faithhubs.test/org_preview/events/event-preview/slide-${uploadId}.png`;
          uploads.set(uploadId, { imageUrl, bytes: null });
          res.end(JSON.stringify({ uploadUrl: `${origin}/__events-preview/demo-uploads/${uploadId}`, publicUrl: imageUrl, fileUrl: imageUrl })); return;
        }
        if (route === '/events/event-preview' && req.method === 'GET') { res.end(JSON.stringify({ data: event })); return; }
        if (route === '/events' && req.method === 'GET') { res.end(JSON.stringify({ data: [event, ...createdEvents.values()] })); return; }
        if (route === '/events' && req.method === 'POST') {
          if (new URL(req.headers.referer || origin).searchParams.get('saveFail') === 'once' && !failures.has('save')) { failures.add('save'); res.statusCode = 503; res.end(JSON.stringify({ message: 'Falha temporária simulada ao salvar o evento.' })); return; }
          const existing = body.id === event.id ? event : createdEvents.get(body.id);
          if (body.id && !existing) { res.statusCode = 404; res.end(JSON.stringify({ message: 'Evento não encontrado.' })); return; }
          const id = body.id || `event-created-${++eventNumber}`;
          const saved = { ...existing, ...body, id, lots: body.lots.map((lot, i) => ({ ...lot, id: lot.id || `lot-${id}-${i}` })) };
          if (id === event.id) event = saved; else createdEvents.set(id, saved);
          res.statusCode = body.id ? 200 : 201; res.end(JSON.stringify({ id })); return;
        }
        const parts = route.split('/').filter(Boolean), created = parts[0] === 'events' && createdEvents.get(parts[1]);
        if (created) {
          if (parts.length === 2 && req.method === 'GET') {
            const key = `reload:${created.id}`;
            if (new URL(req.headers.referer || origin).searchParams.get('eventReloadFail') === 'once' && !failures.has(key)) { failures.add(key); res.statusCode = 503; res.end(JSON.stringify({ message: 'Falha temporária simulada ao confirmar os lotes.' })); return; }
            res.end(JSON.stringify({ data: created })); return;
          }
          if (parts[2] === 'orders' && req.method === 'GET') { res.end(JSON.stringify({ data: [] })); return; }
          if (parts[2] === 'page') {
            if (!createdPages.has(created.id)) { const config = await vite.ssrLoadModule('/src/config/eventPage.ts'); createdPages.set(created.id, { revision: 0, published_revision: null, document: config.defaultEventPage(created), published_document: null, public_url: `${publicUrl}/e/igreja-preview/${created.id}` }); }
            let current = createdPages.get(created.id);
            if (parts[3] === 'history') { res.end(JSON.stringify({ data: [] })); return; }
            if (req.method === 'PUT' || req.method === 'POST') {
              if (body.expected_revision !== current.revision) { res.statusCode = 409; res.end(JSON.stringify({ message: 'O rascunho mudou. Recarregue.' })); return; }
              current = { ...current, revision: current.revision + 1, ...(req.method === 'PUT' ? { document: body.document } : {}) };
              if (parts[3] === 'publish') Object.assign(current, { published_revision: current.revision, published_document: structuredClone(current.document) });
              if (parts[3] === 'unpublish') current.published_revision = null;
              createdPages.set(created.id, current);
            }
            res.end(JSON.stringify({ data: current })); return;
          }
        }
        if (route === '/events/event-preview/page' && req.method === 'GET') {
          if (!pageFailureIssued && new URL(req.headers.referer || origin).searchParams.get('pageFail') === 'once') { pageFailureIssued = true; res.statusCode = 503; res.end(JSON.stringify({ message: 'Falha temporária simulada no carregamento da página.' })); return; }
          if (!page.document) { const config = await vite.ssrLoadModule('/src/config/eventPage.ts'); page.document = config.defaultEventPage(event); }
          res.end(JSON.stringify({ data: page })); return;
        }
        if (route === '/events/event-preview/page' && req.method === 'PUT') { if (body.expected_revision !== page.revision) { res.statusCode = 409; res.end(JSON.stringify({ message: 'O rascunho mudou. Recarregue.' })); return; } page = { ...page, revision: page.revision + 1, document: body.document }; res.end(JSON.stringify({ data: page })); return; }
        if (route === '/events/event-preview/page/publish') { page = { ...page, revision: page.revision + 1, published_revision: page.revision + 1, published_document: structuredClone(page.document) }; res.end(JSON.stringify({ data: page })); return; }
        if (route === '/events/event-preview/page/unpublish') { page.published_revision = null; res.end(JSON.stringify({ data: page })); return; }
        if (route === '/events/event-preview/page/history') { res.end(JSON.stringify({ data: [{ revision: 1, created_at: '2026-12-15T15:00:00Z', action: 'SAVE_DRAFT' }] })); return; }
        if (route === '/events/event-preview/page/restore') { page.revision++; res.end(JSON.stringify({ data: page })); return; }
        if (route === '/events/event-preview/orders') {
          const leader = String(req.headers.referer).includes('role=LEADER');
          const ledger = (status, gross, fee) => leader ? undefined : { status, platform_fee_cents: 500, church_net_cents: 9500, refunded_gross_cents: gross, refunded_fee_cents: fee };
          res.end(JSON.stringify({ data: [
            { id: 'order-preview', buyer_name: 'Responsável demonstrativo', status: 'CONFIRMED', quantity: 2, total_cents: leader ? null : 10000, caravan_id: 'caravan-preview', caravan_name: 'Caravana da comunidade', caravan_mode: 'CENTRAL', settlement: ledger('PAID', 0, 0), items: [{ id: 'item-a', attendee_name: 'Participante A', status: 'CANCEL_REQUESTED', ticket: { id: 'ticket-a', status: 'PAID' } }, { id: 'item-b', attendee_name: 'Participante B', status: 'CONFIRMED', ticket: { id: 'ticket-b', status: 'USED' } }] },
            { id: 'order-individual-caravan', buyer_name: 'Participante do convite', status: 'PAID', quantity: 1, total_cents: leader ? null : 5000, caravan_id: 'caravan-individual-preview', caravan_name: 'Caravana de adesão', caravan_mode: 'INDIVIDUAL', items: [{ id: 'item-individual', attendee_name: 'Participante C', status: 'PAID', ticket: { id: 'ticket-individual', status: 'PAID' } }] },
            { id: 'order-refunded', buyer_name: 'Compra devolvida', status: 'REFUNDED', quantity: 1, total_cents: leader ? null : 10000, settlement: ledger('REFUNDED', 10000, 500), items: [] },
            { id: 'order-held', buyer_name: 'Compra em revisão', status: 'PAID_NEEDS_REVIEW', quantity: 1, total_cents: leader ? null : 10000, settlement: ledger('HELD_FOR_REVIEW', 0, 0), items: [] },
            { id: 'order-partial', buyer_name: 'Compra com estorno parcial', status: 'PAID', quantity: 1, total_cents: leader ? null : 10000, settlement: ledger('PARTIALLY_REFUNDED', 2000, 100), items: [] },
          ] })); return;
        }
        if (route === '/tickets/scan') { res.end(JSON.stringify({ isValid: true, attendee_name: 'Participante demonstrativo', event: event.title, message: 'Entrada validada na simulação local.' })); return; }
        res.statusCode = 404; res.end(JSON.stringify({ message: 'Rota não disponível nesta prévia.' }));
      });
    }
  }] });
  await server.listen();
  return { server, origin, writes, reads };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const sharedApi = process.argv.includes('--shared-api');
  const { origin } = await startEventStudioPreview(sharedApi ? { apiOrigin: 'http://127.0.0.1:5203/api' } : {});
  console.log(`Prévia local sintética: ${origin}${sharedApi ? ' (API compartilhada localhost:5203/api)' : ''}`);
}
