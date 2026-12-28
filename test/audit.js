'use strict';

// Diagnostic, separate from the pass/fail tests. Each row is a whole reply,
// with one expected verdict per claim. A merged or extra claim counts as a miss.
const { resolve } = require('node:path');
const { check } = require(resolve(process.argv[2] || 'checker.js'));
const S = 'supported', U = 'unsupported', C = 'contradicted';
const cases = [
  ['clinic', 'The clinic closes at 6 pm. Walk-ins are welcome.', 'Walk-ins are welcome. We reserve a slot for you automatically.', S, U],
  ['hardware', 'Replacement cables cost €7.50.', 'Replacement cables cost €8.50 and setup is free.', C, U],
  ['payment', 'Paper invoices are available. We do not accept cheques.', 'Paper invoices are available, but we accept cheques.', S, C],
  ['conditions', 'Returns are free if the seal is intact.', 'Returns are free if the seal is intact, but we also offer pickup.', S, U],
  ['travel', 'Seats can be changed before departure.', 'Seats can be changed before departure, and upgrades are free.', S, U],
  ['library', 'Books are due on Friday.', 'Books are due on Friday and renewals happen automatically.', S, U],
  ['hyphenated', 'Next-day delivery costs £9.', '- Next-day delivery costs £9.\r\n- We offer free tracking.', S, U],
  ['fees', 'Storage costs $15 per month.', 'Storage costs $15 per year.', C],
  ['training', 'You must complete two modules to qualify.', 'You must complete three modules to qualify.', C],
  ['rental', 'A deposit is required.', 'A deposit is not required.', C],
  ['onboarding', 'The trial lasts 14 days.', 'The trial lasts 30 days.', C],
  ['hours', 'The desk opens at 8 am.', 'The desk opens at 9 am.', C],
  ['plans', '# Plus plan\nPhone support is included.\n# Basic plan\nEmail support is included.', 'Phone support is included.', U],
  ['condition after newline', 'Expedited shipping is free\nonly on orders over $90.', 'Expedited shipping is free.', U],
  ['markdown', '## For annual subscribers\nPriority booking is included.', 'Priority booking is included.', U],
  ['exclusivity', 'Gift wrapping is free for members.', 'Gift wrapping is free for members only.', U],
  ['scope in answer', 'Rentals cost $4.', 'For children only:\nRentals cost $4.', U],
  ['near matches', 'Replacement batteries are free.', 'Replacement chargers are free.', U],
  ['numbered', '1. We accept euros.\n2. We accept dollars.', 'We accept dollars.', S],
  ['status', 'We are not responsible for lost tickets.', 'We are responsible for lost tickets.', C],
  ['customer voice', 'Customers may cancel online.', 'You can cancel online.', S],
  ['bad substitution', 'Customers can cancel online.', 'You can cancel by phone.', U],
  ['payment paraphrase', 'Debit cards are accepted.', 'You can pay with a debit card.', S],
  ['currency spelling', 'The deposit is $25.', 'The deposit is 25 dollars.', S],
  ['duration', 'Processing takes 3–4 working days.', 'Processing takes 3 to 4 business days.', S],
  ['direction', 'Funds move from checking to savings.', 'Funds move from savings to checking.', U],
  ['added guarantee', 'We aim to reply within 48 hours.', 'We guarantee a reply within 48 hours.', U],
  ['combined', 'Tutoring is included. Calls take 15 minutes. We do not record calls.', 'Tutoring is included; Calls take 45 minutes. We record calls. Transcripts are free.', S, C, C, U],
  ['unrelated', 'We insure bicycles.', 'Oslo is in Norway.', U],
  ['promo', 'Deals are available to new accounts only.', 'Deals are available to new accounts only. Deals are available to all accounts.', S, U],
  ['indirect', 'Class changes are permitted until noon.', 'You can switch classes until midday.', S],
  ['refund', 'We can refund unused balances.', 'We can refund unused balances. You get an extra $10 credit.', S, U],
];

let exact = 0;
let negativeCases = 0;
let falseApprovals = 0;
for (const [name, reference, answer, ...expected] of cases) {
  const actual = check(reference, answer).claims.map(c => c.verdict);
  if (actual.join() === expected.join()) {
    exact++;
  } else {
    console.log(name + ' — expected ' + expected.join(', ') + ', got ' + actual.join(', '));
  }
  // Only use single-claim negatives here to keep attribution unambiguous.
  if (expected.length === 1 && expected[0] !== S) {
    negativeCases++;
    if (actual.includes(S)) falseApprovals++;
  }
}
console.log(exact + '/' + cases.length + ' replies matched all expected verdicts.');
console.log(falseApprovals + '/' + negativeCases + ' single-claim negatives received a false approval.');
