'use strict';

const { check } = require('./checker');
const { policy, examples } = require('./web/examples');

const assert = require('node:assert/strict');
const cases = require('./test/cases');

function expect(label, actual, expected) {
  assert.deepEqual(actual, expected, label);
}

for (const { name, policy, answer, expected, required, missing = [] } of examples) {
  const result = check(policy, answer, required);
  expect(name, result.claims.map(c => c.verdict), expected);
  expect(name + ' omissions', result.missing, missing);
  console.log('PASS ' + name);
}

for (const [name, reference, answer, verdict] of cases) {
  expect(name, check(reference, answer).claims.map(c => c.verdict), [verdict]);
  console.log('PASS ' + name);
}

const booking = 'You must book in advance.';
expect('Empty answer', check(policy, '', [booking]).missing, [booking]);
expect('Equivalent booking', check(policy, 'You must book ahead.', [booking]).missing, []);
const cash = check(policy, 'We accept cash.', ['We do not accept cash.']);
expect('Quote', cash.claims[0].evidence, ['We do not accept cash.']);
expect('Contradiction cannot satisfy requirement', cash.missing, ['We do not accept cash.']);

const ambiguous = check('We accept cash. We do not accept cash.', 'We accept cash.');
expect('Conflicting policy', ambiguous.claims[0].verdict, 'unsupported');
expect('Both quotes', ambiguous.claims[0].evidence, ['We accept cash.', 'We do not accept cash.']);
console.log('PASS required facts, evidence and inconsistent policy');

const partial = check('Refunds take 3 days.\nReturns are free if unopened.', 'Returns are free.');
expect('A similar line is not evidence', partial.claims[0].evidence, []);
expect('Hint keeps its source', partial.claims[0].related, { line: 2, text: 'Returns are free if unopened.' });
const numbered = check('Terms\r\n\r\n- Cash is accepted. We accept cards.', 'We accept cards. Cash is accepted.');
expect('Original line numbers', numbered.claims.map(c => c.lines), [[3], [3]]);
expect('No duplicate omissions from blank lines', check('', '', ['']).missing, []);
console.log('PASS related clauses and citations');

const detached = check('Delivery is free and takes 3 days.', 'Installation is free and takes 3 days.');
expect('Do not detach the second verb from its subject', detached.claims.map(c => c.verdict), ['unsupported']);
const inconsistent = check('Returns are accepted within 30 days. Returns are accepted within 60 days.',
  'Returns are accepted within 30 days.');
expect('Conflicting deadlines', inconsistent.claims[0].verdict, 'unsupported');
console.log('PASS shared subjects and conflicting deadlines');

console.log(examples.length + ' examples and ' + cases.length + ' focused verdict cases passed.');
