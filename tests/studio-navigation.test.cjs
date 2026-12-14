const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { canAccessStudioDestination: allowed, studioAreaFor, STUDIO_AREAS } = require('../src/services/studioNavigation.ts');
const { STUDIO_DESTINATIONS } = require('../src/config/studioDestinations.ts');
const { availableIntelligenceViews: views, selectedIntelligenceView } = require('../src/config/intelligenceNavigation.ts');
const enabled = (...keys) => key => keys.includes(key);

test('every destination belongs to one first-level area, including legacy Kids links', () => {
  assert.equal(STUDIO_AREAS.length, 9);
  assert.equal(new Set(STUDIO_DESTINATIONS.map(item => item.tab)).size, STUDIO_DESTINATIONS.length);
  for (const destination of STUDIO_DESTINATIONS) assert.ok(studioAreaFor(destination.tab), destination.tab);
  assert.equal(studioAreaFor('kids_ministerio').tab, 'ministries_workspace');
});
test('areas remain reachable when only visitors, pastoral care or Kids are available', () => {
  for (const flag of ['visitors.module_enabled', 'pastoral.module_enabled']) assert.equal(allowed('people_workspace', 'ADMIN', enabled(flag)), true);
  assert.equal(allowed('ministries_workspace', 'ADMIN', enabled('kids.module_enabled')), true);
  assert.equal(allowed('ministries_workspace', 'ADMIN', enabled('volunteers.module_enabled')), true);
  assert.equal(allowed('people_workspace', 'ADMIN', enabled()), false);
});
test('submenus require the parent module and explicit role without rank inheritance', () => {
  assert.equal(allowed('kids_checkin', 'ADMIN', enabled('kids.express_kiosk_checkin')), false);
  assert.equal(allowed('pdv_produtos', 'ADMIN', enabled()), false);
  assert.equal(allowed('financial_treasury', 'TREASURER', enabled('financial.cashflow_ledger')), false);
  for (const role of ['LEADER', 'VOLUNTEER', 'MEMBER', 'UNKNOWN']) {
    assert.equal(allowed('pdv_estoque', role, () => true), false);
    assert.equal(allowed('administration_workspace', role, () => true), false);
  }
  assert.equal(allowed('pdv_estoque', 'Tesouraria', () => true), true);
});
test('intelligence views honor combined dependencies and finance-only access', () => {
  assert.equal(views('ADMIN', () => true).length, 15);
  assert.equal(views('MEMBER', () => true).length, 0);
  assert.equal(views('ADMIN', enabled('intelligence.overview', 'intelligence.calendar', 'cell_groups.module_enabled')).some(v => v.id === 'calendar'), false);
  const treasury = views('TREASURER', () => true).map(v => v.id);
  for (const key of ['finance','reports','actions','alerts','units']) assert.ok(treasury.includes(key));
  for (const key of ['usage','community','operations','capacities','calendar']) assert.ok(!treasury.includes(key));
  assert.equal(selectedIntelligenceView('usage', 'TREASURER', () => true).id, 'finance');
  assert.equal(selectedIntelligenceView('not-a-view', 'ADMIN', () => true).id, 'overview');
});
