const { test } = require('node:test');
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
}).outputText, filename);
const { CANONICAL_ROLES, normalizeRole, canAssignRole, getRoleLabel } = require('../src/config/userRoles.ts');
const { normalizeStudioRole } = require('../src/services/studioRoles.ts');
test('all official persisted values stay selected instead of falling back to member', () => {
  for (const role of CANONICAL_ROLES) assert.ok(CANONICAL_ROLES.includes(normalizeRole(role)));
  assert.equal(normalizeStudioRole('Pastor de Unidade'), 'PASTOR');
  assert.equal(normalizeStudioRole('Pastor Regional'), 'PASTOR');
  assert.equal(normalizeStudioRole('Tesouraria'), 'TREASURER');
  assert.equal(getRoleLabel('VOLUNTEER'), 'Voluntário');
});
test('role options cannot offer elevation beyond the acting profile', () => {
  assert.deepEqual(CANONICAL_ROLES.filter(role => canAssignRole('LEADER', role)), ['MEMBER', 'VOLUNTEER', 'LEADER']);
  assert.ok(!CANONICAL_ROLES.filter(role => canAssignRole('ADMIN', role)).includes('PASTOR'));
  assert.ok(!canAssignRole('ADMIN', 'MASTER_ADMIN'));
});
