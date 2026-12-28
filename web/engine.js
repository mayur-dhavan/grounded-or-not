'use strict';

// Shared by Node and the static site. Keep policy quotes separate from match keys.
const predicate = /\b(?:is|are|was|were|can|cannot|may|must|will|do|does|costs?|takes?|accepts?|offers?|provides?|includes?|requires?|ships?|allows?|covers?|applies)\b/i;
const condition = /\b(?:if|unless|only|when|except|provided|until|after|before|subject to|as long as)\b/i;

function splitClaims(line) {
  return line.split(/;|(?<=[.!?])\s+/).flatMap(sentence => {
    const text = sentence.trim().replace(/^[-*•]\s+/, '');
    if (!text) return [];
    const parts = text.split(/,?\s+(?:and|but|yet)\s+/i);
    // A fragment like “takes three days” must stay with its original subject.
    return !condition.test(text) && parts.every(part => part.search(predicate) > 0)
      ? parts : [text];
  });
}

function normalize(text) {
  return text.trim().toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!]$/, '')
    .replace(/’/g, "'")
    .replace(/\b(?:can't|cannot)\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/\bfree of charge\b|\bat no cost\b/g, 'free')
    .replace(/\bin advance\b/g, 'ahead')
    .replace(/\bworking days\b/g, 'business days')
    .replace(/\b(\d+)\s*[-–]\s*(\d+)\b/g, '$1 to $2')
    .replace(/([$£€])\s*(\d+)\.00\b/g, '$1$2')
    .replace(/\b(\d+) percent\b/g, '$1%')
    .replace(/^customers (can|may|must) /, 'you $1 ')
    .replace(/^you may (?=return |request |cancel |exchange |use |pay )/, 'you can ')
    .replace(/^you have (\d+ (?:business )?days) to return (?:your )?items$/, 'returns are accepted within $1')
    .replace(/^you must book a slot ahead$/, 'you must book ahead')
    .replace(/^if ([^,]+), (.+)$/, '$2 if $1')
    .replace(/^you can return (?:your |the )?items within /, 'returns are accepted within ')
    .replace(/^returns are (?:allowed|permitted) within /, 'returns are accepted within ')
    .replace(/^(.*) (?:is|are) (not )?accepted$/, (_, item, no) => 'we ' + (no ? 'do not ' : '') + 'accept ' + item)
    .replace(/^(.+) free for ([\w -]{1,60}?) only$/, '$2 only: $1 free')
    .replace(/^(.+) free for (members|students|subscribers)$/, '$2 only: $1 free')
    .trim();
}

// A stand-alone eligibility heading limits every following rule in that section.
function parsePolicy(text) {
  const rules = [];
  let scope = '';
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim().replace(/^#+\s*/, '');
    if (/^.{1,60} only[:.]?$/i.test(line) && !predicate.test(line)) {
      scope = line;
      return;
    }
    if (/^#+\s/.test(raw.trim()) || /^(everyone|all customers|general)[:.]?$/i.test(line)) {
      scope = '';
      return;
    }
    for (const quote of splitClaims(line)) {
      const prefix = scope ? scope.replace(/[:.]$/, '').replace(/^for /i, '') + ': ' : '';
      const text = scope ? scope + '\n' + quote : quote;
      rules.push({ key: normalize(prefix + quote), text, line: i + 1 });
    }
  });
  return rules;
}

// Infer contradictions only for narrow shapes with matching subjects and units.
function conflict(a, b) {
  if (a === b) return null;
  const negative = /\b(?:do )?not /;
  if (negative.test(a) !== negative.test(b) &&
      a.replace(negative, '') === b.replace(negative, '') &&
      !condition.test(a) && !condition.test(b)) {
    return 'The answer reverses the policy’s wording.';
  }
  if (negative.test(a) || negative.test(b)) return null;
  const duration = /^(.+ takes? )(\d+)(?: to (\d+))?( (?:business )?(?:days|hours|weeks))$/;
  const left = a.match(duration);
  const right = b.match(duration);
  if (left && right && left[1] === right[1] && left[4] === right[4]) {
    if (+left[2] > +(right[3] || right[2]) || +right[2] > +(left[3] || left[2])) {
      return 'The stated time falls outside the policy’s timeframe.';
    }
    return null;
  }
  const fixed = /^(.+ (?:costs? [$£€]|is [$£€]?|are [$£€]?))(\d+(?:\.\d+)?)(%| (?:business )?(?:days?|hours?|weeks?)|)$/;
  const x = a.match(fixed);
  const y = b.match(fixed);
  if (x && y && x[1] === y[1] && x[3] === y[3] && Number(x[2]) !== Number(y[2])) {
    return 'The stated amount or duration differs from the policy.';
  }
  // A longer eligibility window promises more than the policy permits.
  const deadline = /^(returns are accepted within |you can (?:cancel|request a refund) within )(\d+)( (?:business )?(?:days|hours|weeks)(?: of purchase)?)$/;
  const claim = a.match(deadline);
  const rule = b.match(deadline);
  if (claim && rule && claim[1] === rule[1] && claim[3] === rule[3] && +claim[2] > +rule[2]) {
    return 'The answer extends the policy’s deadline.';
  }
  return null;
}

// Word overlap can suggest a clause to inspect. It can never establish support.
function terms(key) {
  const ignore = /^(?:you|we|are|the|for|can|and|our|your|not|within|only|must|will|have|from|days|with)$/;
  return new Set((key.match(/[a-z]{3,}/g) || []).filter(word => !ignore.test(word)));
}

function relatedRule(key, rules) {
  const words = terms(key);
  let best;
  let score = 0;
  for (const rule of rules) {
    let common = 0;
    for (const word of words) if (rule.terms.has(word)) common++;
    if (!common) continue;
    const overlap = common / (words.size + rule.terms.size - common);
    if (overlap >= 0.45 && overlap > score) {
      best = rule;
      score = overlap;
    }
  }
  return best;
}

function judge(claim, rules) {
  const key = normalize(claim);
  const match = rules.find(rule => key && rule.key === key);
  const opposite = rules.find(rule => conflict(key, rule.key) ||
    (match && conflict(rule.key, key)));
  const result = (verdict, sources, reason) => ({
    claim, verdict, reason,
    evidence: sources.map(rule => rule.text),
    lines: sources.map(rule => rule.line)
  });
  if (match && opposite) {
    return result('unsupported', [match, opposite], 'The policy gives conflicting rules. Review both.');
  }
  if (match) {
    return result('supported', [match], 'Matches the reference after wording and formatting checks.');
  }
  if (opposite) {
    return result('contradicted', [opposite], conflict(key, opposite.key));
  }
  const near = rules.find(rule => rule.key.endsWith(': ' + key)) || relatedRule(key, rules);
  if (!near) return result('unsupported', [], 'No matching statement found in the reference.');
  const reason = near.key.endsWith(': ' + key) || (condition.test(near.key) && !condition.test(key))
    ? 'The answer may be missing a condition or eligibility restriction.'
    : 'A related rule exists, but the full claim could not be verified.';
  return { ...result('unsupported', [], reason), related: { text: near.text, line: near.line } };
}

function check(reference, answer, required = []) {
  const rules = parsePolicy(reference).map(rule => ({ ...rule, terms: terms(rule.key) }));
  const claims = answer.split(/\r?\n/).flatMap(splitClaims).map(claim => judge(claim, rules));
  const covered = new Set(claims.filter(c => c.verdict === 'supported').map(c => normalize(c.claim)));
  const missing = required.filter(fact => fact.trim() && !covered.has(normalize(fact)));
  return { claims, missing };
}

if (typeof module !== 'undefined') module.exports = { check };
