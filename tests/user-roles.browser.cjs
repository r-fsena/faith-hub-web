const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process');
const assert = require('node:assert/strict'), puppeteer = require('puppeteer-core');
const root = path.resolve(__dirname, '..'), port = 5193, origin = `http://127.0.0.1:${port}`, prefix = '.user-roles-smoke';
const files = ['html', 'tsx', 'config.mjs'].map(ext => path.join(root, `${prefix}.${ext}`));
const writes = [], errors = []; let server, browser, log = '';
(async () => {
  fs.writeFileSync(files[0], `<html><body><div id="root"></div><script type="module" src="/${prefix}.tsx"></script></body></html>`);
  fs.writeFileSync(files[1], `import React from 'react';import {createRoot} from 'react-dom/client';import './src/index.css';import Members from './src/modules/Members';import {FeatureFlagProvider} from './src/context/FeatureFlagContext';const role=new URLSearchParams(location.search).get('role')||'PASTOR';createRoot(document.getElementById('root')!).render(<FeatureFlagProvider organizationId="org-a"><Members selectedCampusId="a1" selectedOrganization={{id:'org-a',name:'Igreja A'}} userRole={role}/></FeatureFlagProvider>);`);
  fs.writeFileSync(files[2], `import {defineConfig} from 'vite';import react from '@vitejs/plugin-react';export default defineConfig({plugins:[react()],server:{hmr:false,watch:null}});`);
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--config', files[2]], { cwd: root, stdio: 'pipe', env: { ...process.env, VITE_API_URL: 'https://roles-api.example.test' } });
  server.stdout.on('data', d => log += d); server.stderr.on('data', d => log += d);
  for (let i = 0; i < 60; i++) { try { if ((await fetch(origin)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const page = await browser.newPage(); page.setDefaultTimeout(20000); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.setRequestInterception(true);
  page.on('request', req => {
    const url = new URL(req.url()); if (url.origin === origin || url.protocol === 'data:') return void req.continue();
    if (url.hostname !== 'roles-api.example.test') return void req.abort();
    let body = { data: [] };
    if (req.method() === 'POST' || req.method() === 'PUT') { writes.push({ path: url.pathname, body: JSON.parse(req.postData() || '{}') }); body = { message: 'Salvo' }; }
    else if (url.pathname === '/feature-flags') body = { flags: {} };
    else if (url.pathname === '/campuses') body = { data: [{ id: 'a1', name: 'Sede' }, { id: 'a2', name: 'Filial' }] };
    else if (url.pathname === '/cell-groups') body = [{ id: 'cell-a', name: 'Grupo A' }];
    else if (url.pathname === '/members') body = { data: [
      { id: 'pastor', name: 'Pastor Teste', email: 'pastor@example.test', role: 'PASTOR', status: 'ACTIVE', campus_id: 'a1', campus_ids: ['a1'], cell_group_id: 'cell-a' },
      { id: 'legacy', name: 'Pastor Legado', email: 'legacy@example.test', role: 'Pastor de Unidade', status: 'ACTIVE', campus_id: 'a1', campus_ids: ['a1'] },
      { id: 'unknown', name: 'Perfil Antigo', email: 'unknown@example.test', role: 'EDUCADOR', status: 'ACTIVE', campus_id: 'a1', campus_ids: ['a1'] }
    ] };
    void req.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,authorization,x-organization-id', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS' }, body: JSON.stringify(body) });
  });
  const open = async role => { await page.goto(`${origin}/${prefix}.html?role=${role}`, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('tbody tr'); };
  const edit = async name => { await page.$$eval('tbody tr', (rows, label) => rows.find(row => row.textContent.includes(label)).click(), name); await page.waitForSelector('select[name="role"]'); };
  const save = async () => { await page.click('button[type="submit"]'); await page.waitForFunction(() => !document.querySelector('select[name="role"]')); };
  await open('PASTOR'); await edit('Pastor Teste');
  assert.equal(await page.$eval('select[name="role"]', el => el.value), 'PASTOR');
  await save(); assert.equal(writes.at(-1).body.role, 'PASTOR'); assert.equal(writes.at(-1).body.cellGroupId, 'cell-a'); assert.deepEqual(writes.at(-1).body.campus_ids, ['a1']);
  await edit('Pastor Legado'); assert.equal(await page.$eval('select[name="role"]', el => el.value), 'PASTOR'); await save(); assert.equal(writes.at(-1).body.role, 'PASTOR');
  await edit('Perfil Antigo'); assert.equal(await page.$eval('select[name="role"]', el => el.value), 'EDUCADOR'); await save(); assert.equal('role' in writes.at(-1).body, false);
  await page.select('select.select-pill', 'PASTOR'); assert.equal(await page.$$eval('tbody tr', rows => rows.length), 2);
  await open('PASTOR');
  await page.$$eval('button', buttons => buttons.find(b => b.textContent.includes('Convidar Membro / Líder')).click());
  await page.waitForSelector('input[placeholder="Ex: Pr. João Victor"]');
  await page.type('input[placeholder="Ex: Pr. João Victor"]', 'Novo Voluntario');
  await page.type('.modal-studio-container input[type="email"]', 'volunteer@example.test');
  await page.type('input[placeholder="(00) 00000-0000"]', '11999999999');
  const inviteRole = await page.$('.modal-studio-container select');
  await inviteRole.select('VOLUNTEER');
  await page.$$eval('.modal-studio-container div', divs => divs.find(d => d.textContent.trim() === 'Todas as Unidades').parentElement.parentElement.click());
  await page.$$eval('.modal-studio-footer button', buttons => buttons.find(b => b.textContent.includes('Disparar Convite')).click());
  await page.waitForFunction(() => !document.querySelector('input[placeholder="Ex: Pr. João Victor"]'));
  assert.equal(writes.at(-1).body.role, 'VOLUNTEER');
  assert.deepEqual(writes.at(-1).body.campus_ids, ['a1', 'a2']); assert.equal(writes.at(-1).body.campus_id, 'a1');
  await open('LEADER'); await edit('Pastor Teste');
  const options = await page.$$eval('select[name="role"] option', options => options.map(o => o.value));
  assert.ok(options.includes('VOLUNTEER')); assert.ok(!options.includes('ADMIN')); assert.ok(!options.includes('SUPERADMIN'));
  assert.equal(await page.$eval('select[name="role"]', el => el.value), 'PASTOR');
  assert.deepEqual(errors, []);
  console.log('PASS: canonical/legacy profiles stay selected, unknown roles are preserved, group/unit links survive edits, filters normalize aliases and delegation options stay bounded. Synthetic APIs only.');
})().catch(e => { console.error(e); console.error(log.slice(-1000)); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); if (server) server.kill(); for (const file of files) fs.rmSync(file, { force: true }); });
