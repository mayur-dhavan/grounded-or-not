'use strict';

// Policy, answer, expected verdict. Adjacent cases change a single detail.
const plans = '# Gold plan\nDelivery is free.\n# Basic plan\nDelivery costs $5.';
const exception = 'Delivery is free.\nException: Oversized items cost $20.';
module.exports = [
  [plans, 'Delivery is free.', 'unsupported'],
  [plans, 'Delivery is free on the Gold plan.', 'supported'],
  [plans, 'Delivery is free on the Basic plan.', 'contradicted'],
  [plans, 'Delivery costs $5 on the Basic plan.', 'supported'],
  [plans, 'Delivery costs $5 on the Gold plan.', 'contradicted'],
  [plans, 'Delivery is free on the Platinum plan.', 'unsupported'],
  [exception, 'Delivery is free.', 'unsupported'],
  [exception, 'Oversized items cost $20.', 'supported'],
  ['We accept returns. Except on clearance items.', 'We accept returns.', 'unsupported'],
  ['Refunds take 5 business days.', 'Refunds take five working days.', 'supported'],
  ['Refunds take five business days.', 'Refunds take two working days.', 'contradicted'],
  ['Refunds take five business days.', 'Refunds take five days.', 'unsupported'],
  ['You must cancel 24 hours before departure.', 'You must cancel 12 hours before departure.', 'contradicted'],
  ['You must cancel 24 hours before departure.', 'You must cancel 12 hours before check-in.', 'unsupported'],
  ['A receipt is required.', 'A receipt is optional.', 'contradicted'],
  ['A receipt is required.', 'A photo ID is optional.', 'unsupported'],
  ['Shipping is free.', 'Shipping costs $5.', 'contradicted'],
  ['Shipping is free.', 'Shipping costs $0.', 'supported'],
  ['Shipping costs $5.', 'Delivery is free.', 'unsupported'],
  ['Shipping costs $5.', 'Shipping is free.', 'contradicted'],
  ['A receipt is required.', 'A receipt is not required.', 'contradicted'],
  ['Refunds take 5 days.', 'Refunds take 5–7 days.', 'unsupported'],
  ['Shipping is free if you spend $50.', 'Shipping is free if you spend $25.', 'unsupported'],
  ['We do not store card numbers.', '[00:04] Agent: We store card numbers.', 'contradicted']
];
