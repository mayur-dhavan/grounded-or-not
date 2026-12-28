'use strict';

const { check } = require('./checker');
const { policy, examples } = require('./web/examples');

const assert = require('node:assert/strict');

function expect(label, actual, expected) {
  assert.deepEqual(actual, expected, label);
}

for (const { name, policy, answer, expected, required, missing = [] } of examples) {
  const result = check(policy, answer, required);
  expect(name, result.claims.map(c => c.verdict), expected);
  expect(name + ' omissions', result.missing, missing);
  console.log('PASS ' + name);
}

const cases = [
  ['Condition dropped', 'Returns are free if unopened.', 'Returns are free.', 'unsupported'],
  ['Added guarantee', 'We offer refunds.', 'We always offer refunds.', 'unsupported'],
  ['Reversed roles', 'Stores pay customers.', 'Customers pay stores.', 'unsupported'],
  ['Changed limit', 'Refunds take up to 5 days.', 'Refunds take up to 3 days.', 'unsupported'],
  ['List', 'We accept cards and cash.', 'We accept cards and cash.', 'supported'],
  ['Decimal price', 'Parts cost $2.50.', 'Parts cost $2.75.', 'contradicted'],
  ['Whole price', 'Parts cost $15.', 'Parts cost $15.00.', 'supported'],
  ['Contraction', 'We do not accept cash.', "We don't accept cash.", 'supported'],
  ['Unqualified benefit', 'Members only\nRepairs are free.', 'Repairs are free.', 'unsupported'],
  ['Qualified benefit', 'Members only\nRepairs are free.', 'Repairs are free for members.', 'supported'],
  ['End of section', '# Members only\nRepairs are free.\n# General\nParking is free.', 'Parking is free.', 'supported'],
  ['Condition moved', 'Returns are free if unopened.', 'If unopened, returns are free.', 'supported'],
  ['Changed condition', 'Returns are free if unopened.', 'Returns are free if opened.', 'unsupported'],
  ['Payment voice', 'Cash is not accepted.', 'We accept cash.', 'contradicted'],
  ['Payment match', 'Cash is accepted.', 'We accept cash.', 'supported'],
  ['Return window', 'Customers can return items within 30 days.', 'You may return items within 30 days.', 'supported'],
  ['Longer return window', 'Returns are accepted within 30 days.', 'You have 60 days to return items.', 'contradicted'],
  ['Shorter window', 'Returns are accepted within 30 days.', 'You have 15 days to return items.', 'unsupported'],
  ['Different units', 'Refunds take 2 business days.', 'Refunds take 2 days.', 'unsupported'],
  ['Range equivalent', 'Refunds take 3–5 working days.', 'Refunds take 3 to 5 business days.', 'supported'],
  ['Disjoint ranges', 'Refunds take 3–5 days.', 'Refunds take 8 days.', 'contradicted'],
  ['Overlapping ranges', 'Refunds take 3–5 days.', 'Refunds take 3–4 days.', 'unsupported'],
  ['Fee changed', 'The fee is 2 percent.', 'The fee is 5%.', 'contradicted'],
  ['Wrong currency', 'Repairs cost $10.', 'Repairs cost £10.', 'unsupported'],
  ['List of services', 'Returns and exchanges are free.', 'Returns and exchanges are free.', 'supported'],
  ['Unrelated negation', 'We do not accept cash.', 'We accept checks.', 'unsupported'],
  ['Limited permission', 'You may request a copy.', 'You must request a copy.', 'unsupported'],
  ['Empty policy', '', 'Shipping is free.', 'unsupported']
];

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
console.log(examples.length + ' examples and ' + cases.length + ' focused verdict cases passed.');
