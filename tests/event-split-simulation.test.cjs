const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const sourceRoot = path.resolve(__dirname, '../src/modules/event-studio');
const cache = new Map();
function load(file) {
  assert.ok(file.startsWith(sourceRoot + path.sep));
  if (file.endsWith('.css')) return {};
  if (cache.has(file)) return cache.get(file).exports;
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  const module = { exports: {} }; cache.set(file, module);
  const request = name => {
    if (!name.startsWith('.')) return createRequire(file)(name);
    const candidate = path.resolve(path.dirname(file), name);
    return load(path.extname(candidate) ? candidate : candidate + '.ts');
  };
  const noNetwork = () => { throw Error('A simulation must not issue network requests'); };
  new Function('require', 'module', 'exports', 'fetch', output)(request, module, module.exports, noNetwork);
  return module.exports;
}
const { simulateEventSplit } = load(path.join(sourceRoot, 'eventSplitSimulation.ts'));

test('Studio shows hypothetical amounts and organizer due without any policy save or network action', () => {
  const Component = load(path.join(sourceRoot, 'EventSplitSimulator.tsx')).default;
  const html = renderToStaticMarkup(React.createElement(Component));
  assert.ok(html.includes('Comissão simulada (%)'));
  assert.ok(html.includes('não altera a política de cobrança'));
  assert.match(html, /Valor devido à igreja<\/dt><dd>R\$\s*95,00/);
  assert.match(html, /Parcela do Faith Hubs após tarifa<\/dt><dd>R\$\s*3,00/);
  assert.ok(!html.includes('type="submit"'));
  const fieldIds = [...html.matchAll(/<input id="([^"]+)"/g)].map(x => x[1]);
  assert.equal(new Set(fieldIds).size, 4);
  for (const id of fieldIds) assert.ok(html.includes(`for="${id}"`));
});

test('browser simulation preserves organizer amounts under low margin and reports external cost separately', () => {
  const base = { gross_cents: 10000, platform_fee_bps: 500, gateway_deduction_cents: 200 };
  const result = simulateEventSplit(base);
  assert.equal(result.organizer_due_cents, 9500);
  assert.equal(result.platform_fee_cents, 500);
  assert.equal(result.platform_cash_cents, 300);
  const loss = simulateEventSplit({ ...base, platform_fee_bps: 100 });
  assert.equal(loss.organizer_due_cents, 9900);
  assert.equal(loss.funding_gap_cents, 100);
  assert.equal(loss.cash_distribution_feasible, false);
  const external = simulateEventSplit({ ...base, external_cost_cents: 400 });
  assert.equal(external.cash_distribution_feasible, true);
  assert.equal(external.costs_covered, false);
  assert.equal(external.platform_result_cents, -100);
});

test('browser rounding stays exact for cent residues and rejects invalid monetary inputs', () => {
  assert.equal(simulateEventSplit({ gross_cents: 1, platform_fee_bps: 5000, gateway_deduction_cents: 0 }).platform_fee_cents, 1);
  for (const gross of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => simulateEventSplit({ gross_cents: gross, platform_fee_bps: 500, gateway_deduction_cents: 0 }));
  }
});
