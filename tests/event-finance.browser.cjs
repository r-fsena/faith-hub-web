const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const puppeteer = require('puppeteer-core');

(async () => {
  const { startEventReceiverPreview } = await import(pathToFileURL(path.resolve(__dirname, '../scripts/preview-event-receivers.mjs')));
  const { server, origin, reads, writes, controls } = await startEventReceiverPreview({ port: 5236 });
  let browser;
  try {
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
    const page = await browser.newPage(), errors = [], external = [];
    let blockRegistryEdit = false;
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', request => {
      if (blockRegistryEdit && request.method() === 'PUT' && new URL(request.url()).pathname.endsWith('/event-recipients/recipient-org-a-campus-a')) {
        blockRegistryEdit = false;
        return request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: 'RECIPIENT_ONBOARDING_LOCKED', message: 'Atualização assistida necessária.' }) });
      }
      if (request.url().startsWith(origin) || request.url().startsWith('data:')) return request.continue();
      external.push(request.url()); return request.abort();
    });
    const goto = query => page.goto(origin + query, { waitUntil: 'networkidle0' });
    const click = async (text, selector = 'body') => {
      await page.waitForFunction((text, selector) => [...document.querySelectorAll(`${selector} button`)].some(button => button.textContent.trim() === text && !button.disabled), {}, text, selector);
      await page.evaluate((text, selector) => [...document.querySelectorAll(`${selector} button`)].find(button => button.textContent.trim() === text && !button.disabled).click(), text, selector);
    };
    const fill = (labelText, value) => page.evaluate((labelText, value) => {
      const label = [...document.querySelectorAll('.event-onboarding-profile label')].find(item => [...item.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim() === labelText);
      const input = label?.querySelector('input,select');
      if (!input) throw Error(`Campo ausente: ${labelText}`);
      Object.getOwnPropertyDescriptor(input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
    }, labelText, value);
    const profile = async () => {
      await fill('Razão social', 'Associação de demonstração'); await fill('E-mail do titular', 'cadastro-local@example.test');
      await fill('Celular com DDD', '(11) 99999-9999'); await fill('Faturamento mensal estimado (R$)', '5000,01');
      await fill('CEP', '01234-567'); await fill('Endereço', 'Rua de demonstração');
      await fill('Número', '100'); await fill('Bairro', 'Centro');
      await page.click('.event-onboarding-profile input[type="checkbox"]');
    };
    const onboardPanel = '[aria-label="Credenciamento de Igreja A — Central"]';
    const bindingPanel = '[aria-label="Vínculo financeiro dos eventos"]';

    for (const query of ['?finance=on&flags=off', '?finance=on&role=LEADER', '?finance=on&role=MEMBER']) {
      const before = reads.length;
      await goto(query);
      assert.equal(await page.$('[aria-label^="Credenciamento de"]'), null);
      assert.equal(await page.$(bindingPanel), null);
      assert.equal(reads.slice(before).some(read => read.route.includes('/onboarding') || read.route.startsWith('/event-finance')), false);
    }
    await goto('?finance=on');
    await page.waitForSelector('.event-receiver-list');
    await click('Enviar para revisão', '.event-receiver-list');
    await page.waitForFunction(() => document.querySelector('.event-receiver-list')?.textContent.includes('Enviado para revisão'));
    await click('Credenciamento', '.event-receiver-list');
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Ainda não credenciado'), {}, onboardPanel);
    assert.equal(await page.evaluate(selector => [...document.querySelectorAll(`${selector} button`)].some(button => button.textContent === 'Solicitar credenciamento'), onboardPanel), false);
    await click('Preencher perfil de credenciamento', onboardPanel); await profile();
    await click('Salvar perfil de credenciamento', onboardPanel);
    await page.waitForSelector('.event-onboarding-profile', { hidden: true });
    const saved = writes.findLast(write => write.route.endsWith('/onboarding'));
    assert.equal(saved.body.profile.income_value_cents, 500001);
    assert.equal(saved.body.authorization_confirmed, true);
    assert.equal(saved.body.campus_id, 'campus-a'); assert.equal(saved.body.organization_id, 'org-a');
    assert.equal('tax_id' in saved.body.profile, false);
    assert.ok(!(await page.$eval(onboardPanel, element => element.textContent)).includes('cadastro-local@example.test'));

    controls.setPlatformReady(false); await click('Recarregar credenciamento', onboardPanel);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Aguardando a configuração da conta principal PJ'), {}, onboardPanel);
    assert.equal(await page.evaluate(selector => [...document.querySelectorAll(`${selector} button`)].some(button => button.textContent === 'Solicitar credenciamento'), onboardPanel), false);
    assert.equal(await page.evaluate(selector => [...document.querySelectorAll(`${selector} button`)].some(button => button.textContent === 'Substituir perfil de credenciamento' && !button.disabled), onboardPanel), true);
    assert.equal(writes.filter(write => write.route.endsWith('/provision')).length, 0);
    assert.ok(!(await page.$eval(onboardPanel, element => element.textContent)).includes('O cadastro foi atualizado.'));
    controls.setPlatformReady(true); await click('Recarregar credenciamento', onboardPanel);
    await page.waitForFunction(selector => [...document.querySelectorAll(`${selector} button`)].some(button => button.textContent === 'Solicitar credenciamento' && !button.disabled), {}, onboardPanel);
    await page.evaluate(selector => { const button = [...document.querySelectorAll(`${selector} button`)].find(button => button.textContent === 'Solicitar credenciamento'); button.click(); button.click(); }, onboardPanel);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Conta criada'), {}, onboardPanel);
    assert.equal(writes.filter(write => write.route.endsWith('/provision')).length, 1);
    assert.ok((await page.$eval(onboardPanel, element => element.textContent)).includes('Aguardando conclusão do credenciamento'));
    const documentLink = await page.$eval(`${onboardPanel} a`, anchor => ({ href: anchor.href, rel: anchor.rel, target: anchor.target }));
    assert.equal(new URL(documentLink.href).hostname, 'onboarding.asaas.com');
    assert.ok(documentLink.rel.includes('noreferrer')); assert.equal(documentLink.target, '_blank');
    assert.equal(await page.$eval(`${bindingPanel} select`, select => [...select.options].filter(option => option.value).every(option => option.disabled)), true);

    controls.approveRecipient('recipient-org-a-campus-a');
    await click('Atualizar situação no Asaas', onboardPanel);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Recebedor apto para vinculação financeira'), {}, onboardPanel);
    await click('Recarregar vínculo', bindingPanel);
    await page.waitForFunction(selector => [...(document.querySelector(`${selector} select`)?.options || [])].some(option => option.value === 'recipient-org-a-campus-a' && !option.disabled), {}, bindingPanel);
    await page.select(`${bindingPanel} select`, 'recipient-org-a-campus-a');
    await page.click(`${bindingPanel} input[type="checkbox"]`);
    await click('Salvar vínculo financeiro', bindingPanel);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Vínculo financeiro salvo'), {}, bindingPanel);
    const bindingWrite = writes.findLast(write => write.route === '/event-finance/bindings');
    assert.equal(bindingWrite.body.recipient_id, 'recipient-org-a-campus-a');
    assert.equal(bindingWrite.body.event_id, null); assert.equal(bindingWrite.body.expected_revision, 0);
    assert.equal('walletId' in bindingWrite.body, false); assert.equal('api_key' in bindingWrite.body, false);
    controls.failNextWrite(); await page.click(`${bindingPanel} input[type="checkbox"]`); await click('Salvar vínculo financeiro', bindingPanel);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Os dados foram atualizados'), {}, bindingPanel);
    assert.equal(await page.$(`${bindingPanel} form`), null);
    await click('Recarregar vínculo', bindingPanel); await page.waitForSelector(`${bindingPanel} form`);

    const screenshots = '/private/tmp/faith-asaas-review-20261226'; fs.mkdirSync(screenshots, { recursive: true });
    await page.setViewport({ width: 1280, height: 960 });
    await page.screenshot({ path: path.join(screenshots, 'event-finance-phase2-desktop.png'), fullPage: true });
    await page.setViewport({ width: 360, height: 820 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(screenshots, 'event-finance-phase2-mobile.png'), fullPage: true });

    // A provisioned-account edit must explain the maintenance boundary and clear reentered private data.
    await click('Editar cadastro', '.event-receiver-list');
    await page.waitForSelector('.event-receiver-form');
    await page.evaluate(() => {
      const values = { 'CNPJ do titular': '11222333000181', 'Nome do titular no banco': 'Titular sintético', 'Banco (código)': '001', 'Agência sem dígito': '1234', 'Número da conta': '987654321', 'Dígito da conta': '1' };
      for (const [labelText, value] of Object.entries(values)) {
        const label = [...document.querySelectorAll('.event-receiver-form label')].find(item => item.textContent.trim() === labelText);
        const input = label.querySelector('input');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await page.click('.event-receiver-form input[type="checkbox"]');
    blockRegistryEdit = true; await click('Salvar cadastro', '.event-receiver-form');
    await page.waitForSelector('.event-receiver-form', { hidden: true });
    const lockedText = await page.$eval('.event-receiver-settings', element => element.textContent);
    assert.ok(lockedText.includes('precisam de atualização assistida'));
    assert.ok(!lockedText.includes('atualizado por outra pessoa'));
    assert.ok(!lockedText.includes('987654321')); assert.equal(blockRegistryEdit, false);

    await goto('?finance=on&organization=org-b&provision=uncertain');
    await page.waitForSelector('.event-receiver-list'); await click('Enviar para revisão', '.event-receiver-list');
    await page.waitForFunction(() => document.querySelector('.event-receiver-list')?.textContent.includes('Enviado para revisão'));
    await click('Credenciamento', '.event-receiver-list');
    const uncertainPanel = '[aria-label="Credenciamento de Igreja B — Central"]';
    await click('Preencher perfil de credenciamento', uncertainPanel); await profile(); await click('Salvar perfil de credenciamento', uncertainPanel);
    await page.waitForSelector('.event-onboarding-profile', { hidden: true }); await click('Solicitar credenciamento', uncertainPanel);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Envio em conferência'), {}, uncertainPanel);
    assert.equal(await page.evaluate(selector => [...document.querySelectorAll(`${selector} button`)].some(button => button.textContent === 'Solicitar credenciamento'), uncertainPanel), false);
    await click('Recarregar credenciamento', uncertainPanel);
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('Envio em conferência'), {}, uncertainPanel);
    assert.equal(writes.filter(write => write.organization === 'org-b' && write.route.endsWith('/provision')).length, 1);
    await page.select('[aria-label="Igreja da prévia"]', 'org-a'); await page.waitForSelector('.event-receiver-list');
    assert.equal(await page.$('[aria-label^="Credenciamento de"]'), null);
    assert.ok(!(await page.$eval('.event-receiver-settings', element => element.textContent)).includes('Igreja B'));
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log(JSON.stringify({ passed: true, coverage: ['flags and roles', 'profile privacy', 'principal PJ pending preserves preparation and blocks provisioning', 'single provision request', 'provider status separate from eligibility', 'document links', 'financial binding', 'revision conflict', 'provisioned registry edit guard', 'uncertain provisioning recovery guard', 'scope reset', 'mobile 360px'], gatewayCalls: 0 }));
  } finally { if (browser) await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
