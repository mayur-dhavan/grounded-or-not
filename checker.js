'use strict';

const { check } = require('./web/engine');
module.exports = { check };

function demo() {
  const { examples } = require('./web/examples');
  for (const { name, policy, answer, required } of examples) {
    console.log('\n' + name + '\n' + policy + '\n');
    const { claims, missing, customerTurns } = check(policy, answer, required);
    if (customerTurns) console.log('  Customer turns skipped: ' + customerTurns);
    for (const { verdict, claim, evidence, lines, reason, related, scope, answerScope, timestamp } of claims) {
      console.log('  [' + verdict + '] ' + (timestamp ? timestamp + ' ' : '') + claim);
      if (answerScope) console.log('    Answer heading: ' + answerScope.heading);
      const heading = scope || related?.scope;
      if (heading) console.log('    Scope on line ' + heading.line + ': ' + heading.heading);
      if (verdict !== 'supported') console.log('    ' + reason);
      evidence.forEach((quote, i) => console.log('    Line ' + lines[i] + ': ' + quote));
      if (related) console.log('    Related line ' + related.line + ': ' + related.text);
    }
    for (const fact of missing) console.log('  [missing] ' + fact);
  }
}

function main(args) {
  if (!args.length) return demo();
  const files = args[0] === '--files';
  if (files) args.shift();
  if (args.length < 2 || args[0] === '--help') {
    console.log('Usage: node checker.js [--files] "policy" "answer" ["required fact" ...]');
    console.log('With --files, use UTF-8 file paths for the first two inputs.');
    if (args[0] !== '--help') process.exitCode = 1;
    return;
  }
  const [reference, answer, ...required] = args;
  const read = input => files ? require('node:fs').readFileSync(input, 'utf8') : input;
  console.log(JSON.stringify(check(read(reference), read(answer), required), null, 2));
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
