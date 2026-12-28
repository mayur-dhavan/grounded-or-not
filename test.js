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
const conflictingPrices = check('Repairs cost $15. Repairs cost $25.', 'Repairs cost $40.');
expect('No automatic fix for conflicting prices', conflictingPrices.claims[0].verdict, 'unsupported');
expect('Show both prices', conflictingPrices.claims[0].evidence, ['Repairs cost $15.', 'Repairs cost $25.']);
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

const repeated = '[00:01] Agent: We accept cash. We accept cash.\r\n[00:02] Customer: We accept cash.\r\n[00:03] Agent: Cards are welcome.';
const call = check('We accept cash.', repeated);
expect('Agent turns only', call.claims.map(c => c.timestamp), ['00:01', '00:01', '00:03']);
expect('Customer turns excluded', call.customerTurns, 1);
expect('No repeated offset', call.claims[1].start > call.claims[0].start, true);
for (const c of call.claims) expect('Exact wording', repeated.slice(c.start, c.end), c.claim);
const scoped = check('# Gold plan\n## Delivery\nShipping is free.', 'Shipping is free.');
expect('Nested heading', scoped.claims[0].related.scope, { heading: 'Gold plan', line: 1 });
const limited = check('Delivery is free.\nException: Heavy items cost $20.', 'Delivery is free.');
expect('Cite exception', limited.claims[0].lines, [1, 2]);
const compound = check('We accept returns.', 'We accept returns, and we pay for shipping.');
expect('Compound answer', compound.claims.map(c => c.verdict), ['supported', 'unsupported']);
console.log('PASS call attribution, original offsets and policy qualifications');

const wrapped = 'Shipping is free\r\nonly on Fridays. Pickup is free.';
const scopedAnswer = check(wrapped, 'Shipping is free. Pickup is free.');
expect('Restriction on the next line', scopedAnswer.claims.map(c => c.verdict), ['unsupported', 'supported']);
const trailing = check('Shipping is free. Only on Fridays.', 'Shipping is free.');
expect('Separate restriction', trailing.claims[0].verdict, 'unsupported');
expect('Cite both statements', trailing.claims[0].evidence, ['Shipping is free.', 'Only on Fridays.']);
expect('Citation after a wrapped rule', scopedAnswer.claims[1].lines, [2]);
expect('Correctly qualified statement', check(wrapped, 'Shipping is free only on Fridays.').claims[0].verdict, 'supported');

const parking = 'Parking is free.';
const member = 'Parking is free for members.';
const exclusive = 'Parking is free for members only.';
expect('Benefit does not imply exclusivity', check(member, exclusive).claims[0].verdict, 'unsupported');
expect('Exclusivity implies benefit', check(exclusive, member).claims[0].verdict, 'supported');
const restricted = '## For new employees\nParking is free.';
expect('Policy heading', check(restricted, parking).claims[0].verdict, 'unsupported');
expect('Answer heading', check(parking, restricted).claims[0].verdict, 'unsupported');
expect('A scoped claim cannot cover a universal requirement', check(restricted, restricted, [parking]).missing, [parking]);

const conditional = 'Admission is free if booked online.';
const mixed = check(conditional, conditional.slice(0, -1) + ', but we also offer catering.');
expect('Separate extra promise', mixed.claims.map(c => c.verdict), ['supported', 'unsupported']);
const shared = 'If you sign up, lunch is free and drinks are included.';
expect('Leading condition applies to both benefits', check(shared, 'Drinks are included.').claims[0].verdict, 'unsupported');
console.log('PASS wrapped rules, scope and conditional claims');

console.log(examples.length + ' examples and ' + cases.length + ' focused verdict cases passed.');

require('./test/cli');
