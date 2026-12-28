const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const puppeteer = require('puppeteer-core');

(async () => {
  const { startEventReceiverPreview } = await import(pathToFileURL(path.resolve(__dirname, '../scripts/preview-event-receivers.mjs')));
  const { server, origin, reads, writes, controls } = await startEventReceiverPreview({ port: 5235 });
  let browser;
  try {
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
    const page = await browser.newPage(), errors = [], external = [];
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', request => {
      if (request.url().startsWith(origin) || request.url().startsWith('data:')) return request.continue();
      external.push(request.url()); return request.abort();
    });
    const click = async text => {
      await page.waitForFunction(text => [...document.querySelectorAll('.event-receiver-settings button')].some(button => button.textContent.trim() === text && !button.disabled), {}, text);
      await page.evaluate(text => [...document.querySelectorAll('.event-receiver-settings button')].find(button => button.textContent.trim() === text && !button.disabled).click(), text);
    };
    const fill = async (text, value) => page.evaluate((text, value) => {
      const label = [...document.querySelectorAll('.event-receiver-form label')].find(label => [...label.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim() === text);
      const input = label?.querySelector('input,select');
      if (!input) throw Error(`Campo ausente: ${text}`);
      const prototype = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
    }, text, value);
    const value = text => page.evaluate(text => {
      const label = [...document.querySelectorAll('.event-receiver-form label')].find(label => [...label.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim() === text);
      return label?.querySelector('input,select')?.value;
    }, text);
    const receiverReads = () => reads.filter(read => read.route === '/event-recipients');
    const goto = async query => { await page.goto(origin + (query || ''), { waitUntil: 'networkidle0' }); };
    const fillBank = async () => {
      await fill('CNPJ do titular', '11.222.333/0001-81'); await fill('Nome do titular no banco', 'Titular de demonstração');
      await fill('Banco (código)', '001'); await fill('Agência sem dígito', '1234');
      await fill('Número da conta', '12345678'); await fill('Dígito da conta', '9');
      await page.click('.event-receiver-consent input');
    };

    for (const query of ['?flags=off', '?role=LEADER', '?role=MEMBER', '?missingOrganization=true']) {
      const before = receiverReads().length;
      await goto(query);
      assert.equal(await page.$('.event-receiver-settings'), null);
      assert.equal(receiverReads().length, before, 'Blocked boundary must not request financial data');
    }
    await goto('?loadFail=once');
    await page.waitForSelector('.event-receiver-settings [role="alert"]');
    assert.equal(await page.$eval('.event-receiver-heading button', element => element.disabled), true);
    await click('Recarregar cadastros'); await page.waitForSelector('.event-receiver-list');
    assert.equal(await page.$eval('.event-receiver-settings .btn-primary', button => {
      const style = getComputedStyle(button);
      return style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== style.color;
    }), true, 'Primary action must retain a visible background and contrasting text');
    assert.ok((await page.$eval('.event-receiver-list', element => element.textContent)).includes('Igreja A — Central'));
    assert.ok(!(await page.$eval('.event-receiver-list', element => element.textContent)).includes('Igreja A — Norte'));
    await click('Adicionar recebedor'); await fill('Identificação do recebedor', 'Novo recebedor local'); await fillBank();
    const beforeSave = writes.length;
    await page.evaluate(() => { const form = document.querySelector('.event-receiver-form'); form.requestSubmit(); form.requestSubmit(); });
    await page.waitForSelector('.event-receiver-form', { hidden: true });
    await page.waitForFunction(() => document.querySelector('.event-receiver-list')?.textContent.includes('Novo recebedor local'));
    const created = writes.at(-1);
    assert.equal(writes.length, beforeSave + 1, 'Repeated submit must produce one write');
    assert.equal(created.body.tax_id, '11222333000181'); assert.equal(created.body.bank_account.owner_document, created.body.tax_id);
    assert.equal(created.body.authorization_confirmed, true);
    assert.equal(created.organization, 'org-a'); assert.equal(created.body.campus_id, 'campus-a'); assert.equal(created.campus, 'campus-a');
    const publicText = await page.$eval('.event-receiver-settings', element => element.textContent);
    assert.ok(!publicText.includes('12345678')); assert.ok(!publicText.includes('11222333000181')); assert.ok(!publicText.includes('Titular de demonstração'));
    assert.ok(publicText.includes('••••78'));

    const recordButton = async (name, text) => page.evaluate((name, text) => {
      const card = [...document.querySelectorAll('.event-receiver-list>li')].find(item => item.querySelector('h3').textContent === name);
      [...card.querySelectorAll('button')].find(button => button.textContent.trim() === text).click();
    }, name, text);
    await recordButton('Novo recebedor local', 'Enviar para revisão');
    await page.waitForFunction(() => [...document.querySelectorAll('.event-receiver-list>li')].find(item => item.querySelector('h3').textContent === 'Novo recebedor local')?.textContent.includes('Enviado para revisão'));
    assert.ok(writes.at(-1).route.endsWith('/submit')); assert.equal(writes.at(-1).body.expected_revision, 1);
    await recordButton('Novo recebedor local', 'Editar cadastro');
    await page.waitForSelector('.event-receiver-form'); assert.equal(await value('CNPJ do titular'), ''); assert.equal(await value('Número da conta'), '');
    await fillBank(); controls.failNextWrite(); await click('Salvar cadastro');
    await page.waitForFunction(() => document.querySelector('.event-receiver-settings [role="alert"]')?.textContent.includes('outra pessoa'));
    assert.equal(await page.$('.event-receiver-form'), null, 'Conflict erases sensitive draft fields');
    await click('Recarregar cadastros'); await page.waitForSelector('.event-receiver-list');

    controls.setReadDelay('org-a', 500);
    await click('Adicionar recebedor'); await fill('Identificação do recebedor', 'Rascunho confidencial'); await fillBank();
    await page.select('[aria-label="Igreja da prévia"]', 'org-b');
    await page.waitForFunction(() => document.querySelector('.event-receiver-list')?.textContent.includes('Igreja B — Central'));
    assert.equal(await page.$('.event-receiver-form'), null);
    assert.ok(!(await page.$eval('.event-receiver-settings', element => element.textContent)).includes('Igreja A'));
    await page.select('[aria-label="Igreja da prévia"]', 'org-a');
    await page.select('[aria-label="Unidade da prévia"]', 'campus-b');
    await page.waitForFunction(() => document.querySelector('.event-receiver-list')?.textContent.includes('Igreja A — Norte'));
    await new Promise(resolve => setTimeout(resolve, 650));
    assert.ok(!(await page.$eval('.event-receiver-list', element => element.textContent)).includes('Igreja A — Central'));
    assert.equal(writes.some(write => write.body.display_name === 'Rascunho confidencial'), false);

    controls.setReadDelay('org-a', 0);
    const screenshots = '/private/tmp/faith-asaas-review-20261226';
    fs.mkdirSync(screenshots, { recursive: true });
    await page.setViewport({ width: 1280, height: 960 });
    await page.screenshot({ path: path.join(screenshots, 'receiver-studio-desktop.png'), fullPage: true });
    await page.setViewport({ width: 360, height: 820 }); await click('Adicionar recebedor');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Mobile must not overflow horizontally');
    await page.screenshot({ path: path.join(screenshots, 'receiver-studio-mobile.png'), fullPage: true });
    await goto('?campus=all'); await click('Adicionar recebedor');
    assert.equal(await value('Unidade'), '');
    assert.equal(await page.$('.event-receiver-form option[value="organization"]'), null, 'A campus operator cannot choose organization-wide banking');
    await goto('?campus=all&organizationAccess=true&role=TREASURER'); await click('Adicionar recebedor');
    assert.equal(await value('Unidade'), 'organization');
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log(JSON.stringify({ passed: true, assertions: ['role and flag boundaries', 'load retry', 'create and masking', 'submit', '409 conflict', 'scope reset and stale response', 'mobile layout', 'organization-wide scope permission'], gatewayCalls: 0 }));
  } finally { if (browser) await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
