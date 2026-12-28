'use strict';

// Split obvious independent clauses. Keep lists and conditional rules together.
const auxiliary = /\b(?:is|are|was|were|can|cannot|may|must|will|do|does)\b/i;
const verb = /\b(?:costs?|takes?|accepts?|offers?|provides?|includes?|requires?|ships?|allows?)\b/i;
const qualifier = /\b(?:if|unless|only|when|except|provided|until|after|before)\b/i;

function splitClaims(text) {
  const sentences = text.split(/[\r\n;]+|(?<=[.!?])\s+/);
  return sentences.flatMap(sentence => {
    const line = sentence.trim().replace(/^[-*•]\s+/, '');
    if (!line) return [];
    const parts = line.split(/,?\s+(?:and|but|yet)\s+/i);
    if (!qualifier.test(line) && parts.every(part => auxiliary.test(part) || verb.test(part))) {
      return parts;
    }
    return [line];
  });
}

function normalize(text) {
  return text.trim().toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/’/g, "'")
    .replace(/\b(?:can't|cannot)\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/\bfree of charge\b/g, 'free')
    .replace(/\bin advance\b/g, 'ahead')
    .replace(/[.!]$/, '')
    .replace(/([$£€]\d+)\.00$/, '$1')
    .trim();
}

// Only infer a conflict when the rest of the wording agrees.
function conflict(a, b) {
  if (a === b) return null;
  const negative = /\b(?:do )?not /;
  if (negative.test(a) !== negative.test(b) &&
      a.replace(negative, '') === b.replace(negative, '')) {
    return 'The policy says the opposite.';
  }

  // A fixed price differs from a limit such as "up to $15".
  const price = /^(.+ costs? )([$£€])(\d+(?:\.\d{1,2})?)$/;
  if (negative.test(a) || negative.test(b)) return null;
  const x = a.match(price);
  const y = b.match(price);
  if (x && y && x[1] === y[1] && x[2] === y[2] && Number(x[3]) !== Number(y[3])) {
    return 'Different fixed price.';
  }
  return null;
}

function judge(claim, policy) {
  const key = normalize(claim);
  const match = policy.find(rule => key && rule.key === key);
  const opposite = policy.find(rule => conflict(key, rule.key));
  if (match && opposite) {
    return {
      claim, verdict: 'unsupported', evidence: [match.text, opposite.text],
      reason: 'Policy contains conflicting rules. Review manually.'
    };
  }
  if (match) {
    return { claim, verdict: 'supported', evidence: [match.text] };
  }
  if (opposite) {
    return {
      claim, verdict: 'contradicted', evidence: [opposite.text],
      reason: conflict(key, opposite.key)
    };
  }
  return {
    claim, verdict: 'unsupported', evidence: [],
    reason: 'No matching policy clause found.'
  };
}

function check(reference, answer, required = []) {
  const policy = splitClaims(reference).map(text => ({ text, key: normalize(text) }));
  const claims = splitClaims(answer).map(claim => judge(claim, policy));
  const covered = new Set(claims
    .filter(result => result.verdict === 'supported')
    .map(result => normalize(result.claim)));
  const missing = required.filter(fact => !covered.has(normalize(fact)));
  return { claims, missing };
}

module.exports = { check };

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    const { policy, examples } = require('./examples');
    console.log('Policy\n' + policy + '\n');
    for (const { name, answer, required } of examples) {
      const { claims, missing } = check(policy, answer, required);
      console.log(name + ' | ' + answer);
      for (const { verdict, claim, evidence, reason } of claims) {
        console.log('  [' + verdict + '] ' + claim);
        if (reason) console.log('    ' + reason);
        for (const quote of evidence) console.log('    Policy: ' + quote);
      }
      for (const fact of missing) console.log('  [missing] ' + fact);
      console.log();
    }
  } else if (args.length === 1) {
    console.error('Usage: node checker.js "policy" "answer" ["required fact" ...]');
    process.exitCode = 1;
  } else {
    const [reference, answer, ...required] = args;
    console.log(JSON.stringify(check(reference, answer, required), null, 2));
  }
}
