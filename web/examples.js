'use strict';

const policy = [
  'Bike repairs are free.',
  'Laptop repairs cost $15.',
  'You must book in advance.',
  'We do not accept cash.'
].join('\n');

const repairs = [
  {
    name: 'Supported',
    answer: 'Bike repairs are free of charge. You must book ahead.',
    expected: ['supported', 'supported']
  },
  {
    name: 'Invented benefit',
    answer: 'We provide a loaner laptop during repairs.',
    expected: ['unsupported']
  },
  {
    name: 'Mixed',
    answer: 'Bike repairs are free, but we also offer home visits.',
    expected: ['supported', 'unsupported'],
    required: ['You must book in advance.'],
    missing: ['You must book in advance.']
  },
  {
    name: 'Direct conflict',
    answer: 'Laptop repairs cost $50 and we accept cash.',
    expected: ['contradicted', 'contradicted']
  },
  {
    name: 'Off topic',
    answer: 'Mars has two moons.',
    expected: ['unsupported']
  }
];

const examples = [
  {
    name: 'Returns & refunds',
    policy: [
      'Customers can return items within 30 days.',
      'Items must be unused and in their original packaging.',
      'Refunds take 5 business days.',
      'Return shipping is free.'
    ].join('\n'),
    answer: 'You can return items within 30 days. Refunds take 2 business days. We also offer store credit. Return shipping is free.',
    expected: ['supported', 'contradicted', 'unsupported', 'supported']
  },
  {
    name: 'Membership perks',
    policy: 'Members only\nBike repairs are free.\nHelmet rentals cost $5.',
    answer: 'Bike repairs are free. Helmet rentals cost $5.',
    expected: ['unsupported', 'unsupported']
  },
  {
    name: 'Call review',
    policy: 'Calls are recorded for training.\nYou may request a copy.\nWe do not store card numbers.',
    answer: 'Calls are recorded for training. We store card numbers.',
    required: ['You may request a copy.'],
    expected: ['supported', 'contradicted'],
    missing: ['You may request a copy.']
  },
  ...repairs.map(example => ({ policy, ...example }))
];

if (typeof module !== 'undefined') module.exports = { policy, examples };
