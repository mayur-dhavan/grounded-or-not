'use strict';

const policy = [
  'Bike repairs are free.',
  'Laptop repairs cost $15.',
  'You must book in advance.',
  'We do not accept cash.'
].join('\n');

const examples = [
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

module.exports = { policy, examples };
