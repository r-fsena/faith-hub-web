const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

(async () => {
  const { startEventStudioPreview } = await import(pathToFileURL(path.resolve(__dirname, '../scripts/preview-event-studio.mjs')));
  const { server, origin, writes, reads } = await startEventStudioPreview({ port: 5221 });
  let browser;
  try {
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.setRequestInterception(true);
    page.on('request', request => request.url().startsWith(origin) || request.url().startsWith('data:') ? request.continue() : request.abort());
    const click = async (text, selector = '.event-workspace button') => {
      await page.waitForFunction((text, selector) => [...document.querySelectorAll(selector)].some(button => button.textContent.trim() === text && !button.disabled), {}, text, selector);
      await page.evaluate((text, selector) => [...document.querySelectorAll(selector)].find(button => button.textContent.trim() === text && !button.disabled).click(), text, selector);
    };
    const fill = async (labelText, value) => {
      await page.evaluate((labelText, value) => {
        const label = [...document.querySelectorAll('.event-workspace label')].find(label => [...label.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim() === labelText);
        const input = label?.querySelector('input,textarea,select');
        if (!input) throw Error(`Missing field: ${labelText}`);
        const prototype = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, labelText, value);
    };
    const value = async labelText => page.evaluate(labelText => {
      const label = [...document.querySelectorAll('.event-workspace label')].find(label => [...label.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim() === labelText);
      return label?.querySelector('input,textarea,select')?.value;
    }, labelText);
    const eventSaves = () => writes.filter(write => write.route === '/events' && write.method === 'POST');
    const openNew = async (query = '') => {
      await page.goto(origin + query, { waitUntil: 'networkidle0' });
      await page.waitForSelector('.portal-card');
      await click('Criar Evento ou Curso', 'button');
      await page.waitForSelector('.event-workspace[aria-label="Criar evento"]');
    };
    const fillRequired = async title => { await fill('Nome oficial', title); await fill('Local', 'Salão de teste local'); await fill('Data de início', '2027-02-10'); await fill('Data de término', '2027-02-11'); };
    const waitSaved = () => page.waitForFunction(() => document.querySelector('.event-workspace [role="status"]')?.textContent.includes('condições de venda salvas'));
    const expectError = text => page.waitForFunction(text => document.querySelector('.event-workspace [role="alert"]')?.textContent.includes(text), {}, text);
    const savedRecord = async id => (await (await fetch(`${origin}/__events-preview/events/${id}`)).json()).data;

    // The actual Events parent deliberately passes null for a new record.
    await openNew();
    assert.equal(await value('Nome oficial'), '');
    assert.equal(await page.$eval('.event-workspace-header h2', element => element.textContent), 'Novo evento');
    const beforeInvalid = eventSaves().length;
    await click('Salvar evento'); await expectError('Preencha nome, local e datas');
    assert.equal(eventSaves().length, beforeInvalid, 'Empty form must never submit');
    await click('Página pública', '.event-workspace-tabs button');
    assert.ok((await page.$eval('.event-workspace', element => element.textContent)).includes('Salve o evento para preparar sua página pública.'));
    assert.equal(reads.some(read => /\/events\/(?:null|undefined)?\/page/.test(read.route)), false, 'Unsaved records must not request a page');
    await click('Informações', '.event-workspace-tabs button');
    await fillRequired('Novo encontro de teste');
    await fill('Data de término', '2027-02-09'); await click('Salvar evento'); await expectError('fim do evento');
    assert.equal(eventSaves().length, beforeInvalid, 'Invalid date order must never submit');
    await fill('Data de término', '2027-02-11');
    await click('Ingressos e lotes', '.event-workspace-tabs button');
    assert.equal(await value('Categoria'), 'Geral');
    await fill('Início de vendas', '2027-02-01T09:00');
    await click('Salvar evento'); await waitSaved();
    const created = eventSaves().at(-1), firstId = (await (await fetch(`${origin}/__events-preview/events`)).json()).data.find(event => event.title === 'Novo encontro de teste').id;
    assert.equal(created.body.id, ''); assert.equal(created.body.organization_id, 'org_preview'); assert.equal(created.body.campus_id, 'campus_preview');
    assert.equal(created.body.lots[0].sales_start_date, '2027-02-01T12:00:00.000Z');
    assert.ok((await savedRecord(firstId)).lots.every(lot => lot.id));
    assert.ok(reads.some(read => read.route === `/events/${firstId}`), 'Creation reloads the canonical record');
    await click('Página pública', '.event-workspace-tabs button'); await page.waitForSelector('.event-page-grid');
    assert.equal(await page.$eval('.event-page-preview h1', element => element.textContent), 'Novo encontro de teste');
    await click('Publicar página'); await page.waitForFunction(() => document.querySelector('.event-workspace [role="status"]')?.textContent.includes('Página publicada'));
    assert.equal(writes.at(-1).route, `/events/${firstId}/page/publish`);
    await click('Inscrições', '.event-workspace-tabs button');
    await page.waitForFunction(() => document.querySelector('.event-workspace')?.textContent.includes('Exibindo 0 pedidos'));
    assert.ok(reads.some(read => read.route === `/events/${firstId}/orders`));
    await click('Fechar'); await page.waitForSelector('.event-workspace', { hidden: true });
    await page.waitForFunction(() => [...document.querySelectorAll('.portal-card')].some(card => card.textContent.includes('Novo encontro de teste')));
    await page.evaluate(() => [...document.querySelectorAll('.portal-card')].find(card => card.textContent.includes('Novo encontro de teste')).click());
    await page.waitForSelector('.event-workspace[aria-label="Gerenciar evento"]');
    assert.equal(await value('Nome oficial'), 'Novo encontro de teste');
    await fill('Nome oficial', 'Novo encontro revisado'); await click('Salvar evento'); await waitSaved();
    assert.equal(eventSaves().at(-1).body.id, firstId);
    assert.ok(eventSaves().at(-1).body.lots.every(lot => lot.id), 'Second save reuses canonical lot identifiers');
    assert.equal((await savedRecord(firstId)).lots.length, 1, 'Editing never duplicates the initial lot');

    // Cancelling an unsaved new record preserves it until the user confirms discard.
    await openNew(); await fill('Nome oficial', 'Rascunho para descartar');
    page.once('dialog', dialog => dialog.dismiss()); await click('Fechar'); assert.ok(await page.$('.event-workspace'));
    const beforeDiscard = eventSaves().length;
    page.once('dialog', dialog => dialog.accept()); await click('Fechar'); await page.waitForSelector('.event-workspace', { hidden: true });
    assert.equal(eventSaves().length, beforeDiscard);
    await click('Criar Evento ou Curso', 'button'); await page.waitForSelector('.event-workspace'); assert.equal(await value('Nome oficial'), '');

    // A missing optional event is also safe at the component boundary.
    await page.goto(origin + '?view=workspace-undefined', { waitUntil: 'networkidle0' }); await page.waitForSelector('.event-workspace');
    assert.equal(await value('Nome oficial'), '');
    await openNew('?pages=off');
    assert.equal(await page.$$eval('.event-workspace-tabs button', buttons => buttons.some(button => button.textContent === 'Página pública')), false);
    await fillRequired('Evento sem página pública'); await click('Salvar evento'); await waitSaved();

    // Global visibility requires a real unit before any write; the selected unit scopes reads/writes.
    await openNew('?campus=all'); await fillRequired('Evento da unidade auxiliar');
    const beforeNoUnit = eventSaves().length; await click('Salvar evento'); await expectError('Selecione a unidade');
    assert.equal(eventSaves().length, beforeNoUnit);
    await fill('Unidade', 'campus_aux'); await click('Salvar evento'); await waitSaved();
    const scoped = eventSaves().at(-1); assert.equal(scoped.body.campus_id, 'campus_aux'); assert.equal(scoped.campusId, 'campus_aux'); assert.equal(scoped.organizationId, 'org_preview');
    const auxiliaryId = (await (await fetch(`${origin}/__events-preview/events`)).json()).data.find(event => event.title === 'Evento da unidade auxiliar').id;
    assert.ok(reads.some(read => read.route === `/events/${auxiliaryId}` && read.campusId === 'campus_aux'));

    // A confirmed POST followed by failed reload only retries GET, never creates another event.
    await openNew('?eventReloadFail=once'); await fillRequired('Evento com recarga interrompida');
    const beforeReloadFailure = eventSaves().length; await click('Salvar evento'); await expectError('confirmar os lotes');
    assert.equal(eventSaves().length, beforeReloadFailure + 1);
    assert.equal(await page.$eval('button[form="event-workspace-form"]', button => button.disabled), true);
    await click('Recarregar dados do evento'); await page.waitForFunction(() => document.querySelector('.event-workspace [role="status"]')?.textContent.includes('Dados atualizados'));
    assert.equal(eventSaves().length, beforeReloadFailure + 1, 'Recovery must not issue another POST');
    await click('Salvar evento'); await waitSaved(); assert.ok(eventSaves().at(-1).body.id); assert.ok(eventSaves().at(-1).body.lots.every(lot => lot.id));

    // A known failed server write leaves the form available for a normal retry.
    await openNew('?saveFail=once'); await fillRequired('Evento com tentativa rejeitada');
    const beforeSaveFailure = eventSaves().length; await click('Salvar evento'); await expectError('Falha temporária simulada ao salvar');
    await click('Salvar evento'); await waitSaved(); assert.equal(eventSaves().length, beforeSaveFailure + 2);
    const result = (await (await fetch(`${origin}/__events-preview/events`)).json()).data;
    assert.equal(result.filter(event => event.title === 'Evento com tentativa rejeitada').length, 1);

    // The existing legacy editor remains available while the new journey is disabled.
    await page.goto(origin + '?flags=off', { waitUntil: 'networkidle0' }); await page.waitForSelector('.portal-card');
    await click('Criar Evento ou Curso', 'button'); await page.waitForSelector('.modal-studio-container');
    assert.equal(await page.$('.event-workspace'), null);
    assert.deepEqual(errors, []);
    console.log('Events creation browser: null/undefined, validation, canonical create/edit, public page, inscriptions, discard, scope, recovery/retry and legacy flag fallback passed.');
  } finally { await browser?.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
