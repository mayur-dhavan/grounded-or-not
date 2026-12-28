'use strict';

// Score any compatible local checker against exactly the same single-claim cases.
const cases = require('./cases');
const { resolve } = require('node:path');
const { check } = require(resolve(process.argv[2] || 'checker.js'));

let passed = 0;
for (const [name, policy, answer, expected] of cases) {
  const { claims } = check(policy, answer);
  if (claims.length === 1 && claims[0].verdict === expected) {
    passed++;
  } else {
    const actual = claims.map(c => c.verdict).join(', ');
    console.log(name + ' — expected ' + expected + ', got ' + actual);
  }
}
console.log(passed + '/' + cases.length + ' verdict cases passed');
