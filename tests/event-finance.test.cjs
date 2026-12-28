const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..'), source = path.join(root, 'src');
function loader(flags = {}) {
  const cache = new Map();
  function load(file) {
    if (file.endsWith('.css')) return {};
    if (file === path.join(source, 'context/FeatureFlagContext.tsx')) return { useFeatureFlags: () => ({ isFeatureEnabled: key => !!flags[key], isLoading: false }) };
    if (cache.has(file)) return cache.get(file).exports;
    assert.ok(file.startsWith(source + path.sep));
    const module = { exports: {} }; cache.set(file, module);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText;
    const request = name => {
      if (!name.startsWith('.')) return createRequire(file)(name);
      const candidate = path.resolve(path.dirname(file), name);
      return load(path.extname(candidate) ? candidate : [candidate + '.ts', candidate + '.tsx'].find(fs.existsSync));
    };
    new Function('require', 'module', 'exports', 'fetch', code)(request, module, module.exports, () => { throw Error('Static rendering must not request financial services'); });
    return module.exports;
  }
  return name => load(path.join(source, 'modules/event-studio', name));
}

test('provider profile keeps cent values exact and excludes protected registry or credential fields', () => {
  const { emptyOnboardingProfile, onboardingProfilePayload } = loader()('EventOnboardingProfileForm.tsx');
  const value = { ...emptyOnboardingProfile(), name: ' Associação de exemplo ', email: ' contato@example.test ', mobile_phone: '(11) 99999-9999', income_value: '1000,01', address: ' Rua Exemplo ', address_number: '10', province: ' Centro ', postal_code: '01.234-567'.replace('.', ''), authorization_confirmed: true };
  const payload = onboardingProfilePayload(value);
  assert.equal(payload.income_value_cents, 100001);
  assert.equal(payload.mobile_phone, '11999999999');
  assert.equal(payload.postal_code, '01234567');
  assert.equal(payload.name, 'Associação de exemplo');
  for (const key of ['tax_id', 'api_key', 'walletId', 'account_id', 'approved', 'authorization_confirmed']) assert.equal(key in payload, false);
  assert.throws(() => onboardingProfilePayload({ ...value, authorization_confirmed: false }));
  for (const income_value of ['1.000,00', '-1', '1,001', 'NaN', '']) assert.throws(() => onboardingProfilePayload({ ...value, income_value }));
});

test('provider links accept only unexpired HTTPS Asaas URLs without embedded credentials', () => {
  const { safeEventOnboardingUrl } = loader()('eventFinanceClient.ts');
  assert.equal(safeEventOnboardingUrl('https://onboarding.asaas.com/document/example', null), 'https://onboarding.asaas.com/document/example');
  for (const value of ['javascript:alert(1)', 'http://asaas.com/x', 'https://asaas.com.evil.test/x', 'https://evil.test/asaas.com', 'https://user:secret@asaas.com/x', '//asaas.com/x']) assert.equal(safeEventOnboardingUrl(value, null), null);
  assert.equal(safeEventOnboardingUrl('https://asaas.com/x', '2000-01-01T00:00:00Z'), null);
  assert.equal(safeEventOnboardingUrl('https://asaas.com/x', 'invalid'), null);
});

test('onboarding and financial binding boundaries do not mount for disallowed profiles or flags', () => {
  const props = { organizationId: 'org-a', campusId: 'campus-a', apiUrl: 'https://unused.example.test', getHeaders: async () => { throw Error('No credentials should be requested'); }, recipientId: 'recipient-a', recipientName: 'Recebedor' };
  for (const flags of [{}, { 'events.recipient_onboarding': true, 'events.financial_bindings': true }]) {
    const load = loader(flags);
    const Onboarding = load('EventRecipientOnboarding.tsx').default;
    const Binding = load('EventFinancialBindingSettings.tsx').default;
    for (const userRole of ['MEMBER', 'LEADER', 'VOLUNTEER']) {
      assert.equal(renderToStaticMarkup(React.createElement(Onboarding, { ...props, userRole })), '');
      assert.equal(renderToStaticMarkup(React.createElement(Binding, { ...props, userRole })), '');
    }
    if (!flags['events.recipient_onboarding']) assert.equal(renderToStaticMarkup(React.createElement(Onboarding, { ...props, userRole: 'ADMIN' })), '');
  }
});

test('campus operators receive a scope selection prompt before an organization-wide financial request', () => {
  const Binding = loader({ 'events.financial_bindings': true })('EventFinancialBindingSettings.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Binding, { organizationId: 'org-a', campusId: null, apiUrl: 'https://unused.example.test', getHeaders: async () => { throw Error('No request allowed'); }, userRole: 'TREASURER' }));
  assert.ok(html.includes('Selecione uma unidade'));
  assert.ok(!html.includes('<form'));
});
