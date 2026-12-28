const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const root = path.resolve(__dirname, '..');
const workspaceFile = path.join(root, 'src/modules/event-studio/EventWorkspace.tsx');
const flagContextFile = path.join(root, 'src/context/FeatureFlagContext.tsx');

// Load the real component and its pure TypeScript dependencies without changing
// global require hooks. Only the feature flag boundary and CSS are substituted.
function loadWorkspace(flagsEnabled) {
  const cache = new Map();
  function load(filename) {
    if (filename === flagContextFile) return { useFeatureFlags: () => ({ isFeatureEnabled: () => flagsEnabled }) };
    if (filename.endsWith('.css')) return {};
    if (cache.has(filename)) return cache.get(filename).exports;
    assert.ok(filename.startsWith(path.join(root, 'src') + path.sep), 'Only local component dependencies may be transpiled');
    const source = fs.readFileSync(filename, 'utf8');
    const output = ts.transpileModule(source, { fileName: filename, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText;
    const module = { exports: {} };
    cache.set(filename, module);
    const localRequire = createRequire(filename);
    const request = name => {
      if (!name.startsWith('.')) return localRequire(name);
      const candidate = path.resolve(path.dirname(filename), name);
      const resolved = path.extname(candidate) ? candidate
        : [candidate + '.ts', candidate + '.tsx'].find(file => fs.existsSync(file));
      assert.ok(resolved, `Missing local dependency ${name}`);
      return load(resolved);
    };
    const noNetwork = () => { throw Error('Rendering an unsaved event must not perform network requests'); };
    new Function('require', 'module', 'exports', 'fetch', output)(request, module, module.exports, noNetwork);
    return module.exports;
  }
  return load(workspaceFile).default;
}

const components = new Map([true, false].map(enabled => [enabled, loadWorkspace(enabled)]));
const campuses = [{ id: 'campus-a', name: 'Unidade A' }, { id: 'campus-b', name: 'Unidade B' }];
const savedEvent = {
  id: 'event-a', campus_id: 'campus-a', title: 'Encontro existente',
  description: 'Descrição já cadastrada', location: 'Auditório',
  start_date: '2027-01-23', end_date: '2027-01-23', status: 'DRAFT',
  lots: [{ id: 'lot-a', name: 'Lote existente', price: 0, total_capacity: 50, available_capacity: 30, sales_window_version: 2 }],
};

function render(event, flagsEnabled, campusId = 'campus-a', userRole = 'ADMIN') {
  return renderToStaticMarkup(React.createElement(components.get(flagsEnabled), {
    event, organizationId: 'org-a', campusId, campuses, userRole,
    apiUrl: 'https://unused.example.test',
    getHeaders: async () => { throw Error('Rendering must not request credentials'); },
    onClose() {}, onSaved() {}, onPortaria() {},
  }));
}

for (const flagsEnabled of [true, false]) {
  for (const event of [null, undefined]) {
    test(`new event renders with ${event === null ? 'null' : 'undefined'} input and page flags ${flagsEnabled ? 'enabled' : 'disabled'}`, () => {
      const html = render(event, flagsEnabled);
      assert.ok(html.includes('aria-label="Criar evento"'));
      assert.ok(html.includes('<h2>Novo evento</h2>'));
      assert.ok(html.includes('Nome oficial'));
      assert.ok(html.includes('1º lote'));
      assert.equal(html.includes('>Página pública</button>'), flagsEnabled);
      assert.ok(!html.includes('Encontro existente'));
    });
  }
  test(`existing event retains its title, description and canonical lot with page flags ${flagsEnabled ? 'enabled' : 'disabled'}`, () => {
    const html = render(savedEvent, flagsEnabled);
    assert.ok(html.includes('aria-label="Gerenciar evento"'));
    assert.ok(html.includes('<h2>Encontro existente</h2>'));
    assert.ok(html.includes('Descrição já cadastrada'));
    assert.ok(html.includes('<legend>Lote existente</legend>'));
    assert.ok(!html.includes('<h2>Novo evento</h2>'));
  });
}

test('new event in all-units view exposes the authorized units and requires an explicit selection', () => {
  const html = render(null, true, 'all');
  assert.match(html, /<label>Unidade<select required="">/);
  assert.match(html, /<option value="" selected="">Selecione uma unidade<\/option>/);
  for (const campus of campuses) assert.ok(html.includes(`<option value="${campus.id}">${campus.name}</option>`));
  assert.ok(!html.includes('campus_sede'));
});

test('editing an existing unit-scoped event from all-units view does not offer an accidental unit transfer', () => {
  const html = render(savedEvent, true, 'all');
  assert.ok(html.includes('<h2>Encontro existente</h2>'));
  assert.ok(!html.includes('Selecione uma unidade'));
});

test('financial binding tab requires a saved event, financial role and rollout flag', () => {
  for (const userRole of ['ADMIN', 'TREASURER', 'SUPERADMIN', 'PASTOR']) assert.ok(render(savedEvent, true, 'campus-a', userRole).includes('>Financeiro</button>'));
  for (const userRole of ['LEADER', 'MEMBER', 'VOLUNTEER']) assert.ok(!render(savedEvent, true, 'campus-a', userRole).includes('>Financeiro</button>'));
  assert.ok(!render(null, true).includes('>Financeiro</button>'));
  assert.ok(!render(savedEvent, false).includes('>Financeiro</button>'));
});
