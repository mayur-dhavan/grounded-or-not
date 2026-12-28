'use strict';

const { check } = require('./checker');
const { policy, examples } = require('./examples');

// Comparing arrays also checks that claims stay in the original order.
function expect(label, actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(label + ' expected ' + JSON.stringify(expected)
      + ', got ' + JSON.stringify(actual));
  }
}

for (const { name, answer, expected, required, missing = [] } of examples) {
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
