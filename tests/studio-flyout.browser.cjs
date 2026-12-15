const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync } = require('node:fs');
const puppeteer = require('puppeteer-core');

(async () => {
  const { startNavigationPreview } = await import(pathToFileURL(path.resolve(__dirname, '../scripts/preview-studio-navigation.mjs')));
  const { server, origin } = await startNavigationPreview({ port: 5197, layout: 'flyout' });
  let browser;
  try {
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, timeout: 60000 });
    const page = await browser.newPage(), errors = [];
    let configOverride;
    page.on('pageerror', error => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', async request => {
      try {
        if (request.url().startsWith(origin)) {
          const url = new URL(request.url());
          if (url.pathname === '/__studio-preview/feature-flags' && configOverride !== undefined) {
            const response = await fetch(request.url(), { headers: request.headers() });
            const payload = await response.json();
            payload.configs['studio.two_level_navigation'] = configOverride;
            await request.respond({ status: response.status, contentType: 'application/json', body: JSON.stringify(payload) });
          } else await request.continue();
        } else if (request.url().startsWith('data:')) await request.continue();
        else await request.abort();
      } catch (error) {
        errors.push(`Request interception: ${error.message}`);
        if (!request.isInterceptResolutionHandled()) await request.abort();
      }
    });
    const area = label => `.sidebar-nav button[aria-label="${label}"]`;
    const panel = '.studio-flyout-panel';
    const settleFocus = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const waitClosed = () => page.waitForFunction(() => !document.querySelector('.studio-flyout-panel'));
    const open = async (query, mode = 'flyout') => {
      await page.goto(`${origin}/?${query}`, { waitUntil: 'networkidle0' });
      await page.waitForSelector('.sidebar-nav');
      await page.waitForFunction(expected => expected === 'flyout'
        ? !!document.querySelector('.studio-flyout-mode')
        : expected === 'sidebar'
          ? !!document.querySelector('.studio-secondary') && !document.querySelector('.studio-flyout-mode')
          : !document.querySelector('.studio-two-level'), {}, mode);
    };
    const choose = async (tab, keyboard = false) => {
      const target = `[data-flyout-destination="${tab}"]`;
      if (keyboard) { await page.focus(target); await page.keyboard.press('Enter'); }
      else await page.click(target);
      await waitClosed();
      await settleFocus();
    };
    const escape = async expectedTrigger => {
      await page.keyboard.press('Escape');
      await waitClosed();
      await settleFocus();
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), expectedTrigger);
    };
    const output = process.env.STUDIO_NAV_SCREENSHOTS || '/private/tmp/faith-studio-flyout';
    mkdirSync(output, { recursive: true });

    await page.setViewport({ width: 1440, height: 1000 });
    await open('tab=membros');
    assert.equal(await page.$('.studio-secondary'), null);
    assert.equal(await page.$('.studio-primary-collapse'), null);
    assert.ok((await page.$eval('.sidebar', el => el.getBoundingClientRect().width)) <= 85);
    await page.hover(area('Pessoas'));
    await page.waitForSelector('[role="tooltip"]');
    assert.equal(await page.$eval('[role="tooltip"]', el => el.textContent), 'Pessoas');
    await page.hover('[role="tooltip"]');
    await settleFocus();
    assert.equal(await page.$eval('[role="tooltip"]', el => el.textContent), 'Pessoas', 'The pointer may move into the tooltip without dismissing it');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="tooltip"]'));
    await page.focus(area('Pessoas'));
    await page.waitForSelector('[role="tooltip"]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="tooltip"]'));
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Pessoas', 'Dismissing a tooltip keeps keyboard focus');
    const originalUrl = page.url();
    await page.focus(area('Pessoas'));
    await page.keyboard.press('Enter');
    await page.waitForSelector(panel);
    assert.equal(page.url(), originalUrl, 'Opening an area must not navigate before selection');
    assert.equal(await page.$eval(`${panel} h2`, el => el.textContent), 'Pessoas');
    assert.equal(await page.$eval(panel, el => el.getAttribute('aria-modal')), null);
    assert.equal(await page.$eval('.app-container', el => el.inert), false);
    await escape('Pessoas');
    await page.click(area('Pessoas'));
    await choose('membros', true);
    assert.equal(page.url(), originalUrl, 'Selecting the current section must close without duplicate navigation');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'studio-main-content');
    await page.click(area('Pessoas'));
    await choose('celulas');
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'celulas');
    await page.click(area('Equipes & Ministérios'));
    await page.waitForSelector('.studio-flyout-group');
    assert.equal(await page.$eval('.studio-flyout-group', el => el.textContent), 'Ministério Infantil');
    await choose('kids_checkin');
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'kids_checkin');
    await page.click(area('Inteligência'));
    await choose('usage');
    assert.equal(new URL(page.url()).searchParams.get('view'), 'usage');
    await page.reload({ waitUntil: 'networkidle0' });
    await page.click(area('Inteligência'));
    assert.equal(await page.$eval(`${panel} [aria-current="page"]`, el => el.getAttribute('data-flyout-destination')), 'usage');
    await choose('quality');
    await page.goBack();
    await page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'usage');
    await page.goForward();
    await page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'quality');
    await page.click(area('Pessoas'));
    await page.click(area('Inteligência'));
    assert.equal(await page.$eval(`${panel} h2`, el => el.textContent), 'Inteligência');
    await page.mouse.click(900, 700);
    await waitClosed();
    await page.click(area('Pessoas'));
    await page.focus('#studio-main-content');
    await waitClosed();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'studio-main-content', 'Desktop focus may leave the nonmodal panel');
    await page.click(area('Início'));
    await page.waitForFunction(() => new URL(location.href).searchParams.get('tab') === 'dashboard');
    assert.equal(await page.$(panel), null, 'An area without submenus navigates directly');

    // Current mode and expansion preference remain usable after a flyout rollback.
    const preferenceKey = 'faithhub_studio_navigation:org_preview:preview_admin';
    await page.evaluate(key => localStorage.setItem(key, 'expanded'), preferenceKey);
    configOverride = { navigation_mode: 'sidebar' };
    await open('tab=membros', 'sidebar');
    assert.equal(await page.$('.studio-primary-collapsed'), null);
    assert.ok((await page.$eval('.sidebar', el => el.getBoundingClientRect().width)) >= 190);
    configOverride = undefined;
    await open('tab=membros');
    assert.ok(await page.$('.studio-primary-collapsed'));
    assert.equal(await page.evaluate(key => localStorage.getItem(key), preferenceKey), 'expanded');
    configOverride = { navigation_mode: 'sidebar' };
    await open('tab=membros', 'sidebar');
    assert.equal(await page.$('.studio-primary-collapsed'), null, 'Flyout must not overwrite expansion preference');
    for (const invalid of [null, 'flyout', [{ navigation_mode: 'flyout' }], { navigation_mode: 'unknown' }]) {
      configOverride = invalid;
      await open('tab=membros', 'sidebar');
    }
    configOverride = undefined;
    await open('tab=membros&navigation=off', 'legacy');
    assert.equal(await page.$('.studio-flyout-mode'), null);
    assert.equal(await page.$(panel), null);

    for (const role of ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER', 'LEADER', 'VOLUNTEER', 'MEMBER']) {
      await open(`tab=membros&role=${role}`);
      const financial = ['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'].includes(role);
      const administration = ['SUPERADMIN', 'PASTOR', 'ADMIN'].includes(role);
      assert.equal(!!await page.$(area('Finanças')), financial, `${role}: finance visibility`);
      assert.equal(!!await page.$(area('Administração')), administration, `${role}: administration visibility`);
      if (role === 'TREASURER') {
        await page.click(area('Inteligência'));
        assert.equal(await page.$('[data-flyout-destination="usage"]'), null);
        assert.ok(await page.$('[data-flyout-destination="finance"]'));
        await escape('Inteligência');
      }
    }
    await open('tab=ministries_workspace&scope=kids');
    await page.click(area('Equipes & Ministérios'));
    assert.equal(await page.$('[data-flyout-destination="ministerios"]'), null);
    await choose('kids_familias');
    await open('tab=membros');

    // Changing a real UI context invalidates the open panel and requests new flags.
    await page.click(area('Pessoas'));
    await page.click('.studio-campus-trigger');
    await waitClosed();
    const campusRequest = page.waitForRequest(request => {
      const url = new URL(request.url());
      return url.pathname === '/__studio-preview/feature-flags' && url.searchParams.get('campus_id') === 'preview_unidade';
    });
    assert.equal(await page.$$eval('.studio-campus-options button', buttons => {
      const button = buttons.find(item => item.textContent.includes('Unidade de demonstração'));
      button?.click();
      return !!button;
    }), true);
    await campusRequest;
    await page.waitForFunction(() => document.querySelector('.studio-campus-trigger')?.getAttribute('aria-label')?.includes('Unidade de demonstração'));
    await waitClosed();
    assert.equal(await page.$('.nav-item-btn[aria-expanded="true"]'), null);
    await page.screenshot({ path: path.join(output, 'desktop-closed.png'), fullPage: true });
    await page.click(area('Pessoas'));
    await page.screenshot({ path: path.join(output, 'desktop-open.png'), fullPage: true });
    await escape('Pessoas');

    await page.setViewport({ width: 1280, height: 800 });
    await open('tab=membros');
    await page.click(area('Equipes & Ministérios'));
    assert.ok(await page.$eval(panel, el => {
      const box = el.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
    }));
    await escape('Equipes & Ministérios');

    for (const width of [1024, 390, 360]) {
      await page.setViewport({ width, height: 844 });
      await open('tab=membros');
      const previousOverflow = await page.evaluate(() => document.body.style.overflow);
      await page.click('.hamburger-btn');
      await page.waitForSelector('.sidebar.mobile-open');
      await page.click(area('Pessoas'));
      await page.waitForSelector(`${panel}[aria-modal="true"]`);
      assert.ok(await page.$eval(panel, el => {
        const box = el.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
      }));
      assert.equal(await page.$eval('.app-container', el => el.inert), true);
      assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
      await page.focus('.studio-flyout-close');
      await page.keyboard.down('Shift');
      await page.keyboard.press('Tab');
      await page.keyboard.up('Shift');
      assert.equal(await page.evaluate(() => document.activeElement === [...document.querySelectorAll('.studio-flyout-panel button')].at(-1)), true);
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.classList.contains('studio-flyout-close')), true);
      await escape('Pessoas');
      assert.equal(await page.$eval('.app-container', el => el.inert), false);
      assert.equal(await page.evaluate(() => document.body.style.overflow), previousOverflow);
      assert.ok(await page.$('.sidebar.mobile-open'), 'Closing a section returns to the primary mobile drawer');
      await page.click(area('Pessoas'));
      if (width === 390) await page.screenshot({ path: path.join(output, 'mobile-open.png'), fullPage: true });
      await choose('membros', true);
      assert.equal(await page.$('.sidebar.mobile-open'), null);
      assert.equal(await page.$eval('.app-container', el => el.inert), false);
      assert.equal(await page.evaluate(() => document.body.style.overflow), previousOverflow);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'studio-main-content');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    const response = await page.evaluate(async origin => (await fetch(origin + '/__studio-preview/members', { method: 'POST', body: '{}' })).status, origin);
    assert.equal(response, 405);
    await page.setViewport({ width: 1440, height: 1000 });
    await open('tab=membros');
    await page.click(area('Pessoas'));
    await page.waitForSelector(panel);
    await page.click('.studio-sign-out');
    await page.waitForFunction(() => sessionStorage.getItem('previewSignedOut') === 'true' && !document.querySelector('.app-container'));
    assert.equal(await page.$(panel), null, 'Signing out removes the open navigation and session context');
    assert.equal(await page.evaluate(() => document.body.style.overflow), '');
    assert.deepEqual(errors, []);
    console.log('OK: definitive flyout, hoverable/dismissible labels, focus/keyboard, modal mobile, context/logout, URL/history, 7 roles, Kids/Intelligence, fallback/preference and read-only fixtures.');
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
