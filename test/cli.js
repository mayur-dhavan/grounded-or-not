'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { check } = require('../checker');

function cli(...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath,
    [resolve(__dirname, '../checker.js'), ...args], { encoding: 'utf8' });
  return { status, stdout, stderr };
}

const policy = 'Pickup costs £4.\r\nWe accept cash.';
const answer = 'Pickup costs £8. We offer gift cards.';
const required = 'We accept cash.';
const expected = check(policy, answer, [required]);
assert.deepEqual(expected.claims.map(c => c.verdict), ['contradicted', 'unsupported']);
assert.deepEqual(expected.missing, [required]);

function verify(...args) {
  const result = cli(...args);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), expected);
}

verify(policy, answer, required);
assert.equal(cli('--help').status, 0);
assert.equal(cli(policy).status, 1);
const dir = mkdtempSync(resolve(tmpdir(), 'grounded-test-'));
try {
  const referenceFile = resolve(dir, 'reference policy.txt');
  const answerFile = resolve(dir, 'answer.txt');
  writeFileSync(referenceFile, policy);
  assert.equal(cli('--files', referenceFile, answerFile).status, 1);
  writeFileSync(answerFile, answer);
  verify('--files', referenceFile, answerFile, required);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log('PASS CLI arguments, file mode, missing inputs and JSON parity');
