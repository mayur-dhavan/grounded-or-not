'use strict';

// Shared by Node and the static site. Keep policy quotes separate from match keys.
const predicate = /\b(?:is|are|was|were|can|cannot|may|must|will|do|does|costs?|takes?|accepts?|offers?|provides?|includes?|requires?|ships?|allows?|covers?|applies|pays?|send|sends|receive|receives|store|stores)\b/i;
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

// Limit number words to quantities so that product names are left alone.
const numbers = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
function quantity(word) {
  const index = numbers.indexOf(word);
  return index < 0 ? word : String(index);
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
    .replace(/\b[a-z]+(?= (?:business )?(?:days?|weeks?|hours?|months?)\b)/g, quantity)
    .replace(/^customers (can|may|must) /, 'you $1 ')
    .replace(/^you may (?=return |request |cancel |exchange |use |pay )/, 'you can ')
    .replace(/^you have (\d+ (?:business )?days) to return (?:your )?items$/, 'returns are accepted within $1')
    .replace(/^you must book a slot ahead$/, 'you must book ahead')
    .replace(/^if ([^,]+), (.+)$/, '$2 if $1')
    .replace(/^you can return (?:your |the )?items within /, 'returns are accepted within ')
    .replace(/^returns are (?:allowed|permitted) within /, 'returns are accepted within ')
    .replace(/^(.*) (?:is|are) (not )?accepted$/, (_, item, no) => 'we ' + (no ? 'do not ' : '') + 'accept ' + item)
    .replace(/^(.+) (?:on|with|under|for) (?:the )?([\w-]+ plan)$/, '$2: $1')
    .replace(/^(.+) costs [$£€]0$/, '$1 is free')
    .replace(/^(.+) cost [$£€]0$/, '$1 are free')
    .replace(/^(.+) free for ([\w -]{1,60}?) only$/, '$2 only: $1 free')
    .replace(/^(.+) free for (members|students|subscribers)$/, '$2 only: $1 free')
    .trim();
}

// Track eligibility across bullets and Markdown subheadings. Keep the original
// scope line as evidence, even when intervening lines belong to the same plan.
function parsePolicy(text) {
  const rules = [];
  let scope = null;
  let previous;
  text.split(/\r?\n/).forEach((raw, i) => {
    const depth = raw.trim().match(/^#+(?=\s)/)?.[0].length || 0;
    const line = raw.trim().replace(/^#+\s*/, '');
    if (!line) return;
    const heading = line.replace(/[:.]$/, '').replace(/^for /i, '');
    if (/^(?:.{1,60} only|[\w-]+ plan)$/i.test(heading) && !predicate.test(heading)) {
      scope = { heading, line: i + 1, depth };
      previous = null;
      return;
    }
    if (depth || /^(everyone|all customers|general)$/i.test(heading)) {
      if (!depth || !scope || depth <= scope.depth || !scope.depth) scope = null;
      previous = null;
      return;
    }
    for (let quote of splitClaims(line)) {
      if (/^(?:exceptions?:|except\b)/i.test(quote) && previous) {
        previous.exception = { text: quote, line: i + 1 };
        // A full exception statement can also be checked independently.
        if (!/^exception:\s+/i.test(quote)) continue;
        quote = quote.replace(/^exception:\s+/i, '');
      }
      const key = normalize((scope ? scope.heading + ': ' : '') + quote);
      previous = { ...analyze(key), text: quote, line: i + 1, scope, terms: terms(key) };
      rules.push(previous);
    }
  });
  return rules;
}

// Timestamps and speaker tags are metadata. Skip customer turns only in
// explicitly labelled calls and retain their count in the report.
function parseAnswer(text) {
  const claims = [];
  let customerTurns = 0;
  const tag = /^\s*\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(agent|assistant|customer):\s*/i;
  const lines = text.split('\n');
  let lineStart = 0;
  const call = lines.some(line => /^(agent|assistant)$/i.test(line.match(tag)?.[2]));
  lines.forEach((line, i) => {
    const start = lineStart;
    lineStart += line.length + 1;
    const prefix = call && line.match(tag);
    if (prefix && prefix[2].toLowerCase() === 'customer') {
      customerTurns++;
      return;
    }
    const body = prefix ? line.slice(prefix[0].length) : line;
    // Advance the cursor so repeated identical claims retain distinct offsets.
    let cursor = line.length - body.length;
    for (const claim of splitClaims(body)) {
      const from = line.indexOf(claim, cursor);
      cursor = from + claim.length;
      const entry = { claim, answerLine: i + 1, start: start + from, end: start + cursor };
      if (prefix) entry.timestamp = prefix[1];
      claims.push(entry);
    }
  });
  return { claims, customerTurns };
}

// Extract comparable facts once per clause. Keep units, scope and subject in
// the comparison so a change of currency or plan never implies a conflict.
function analyze(key) {
  const negative = /\b(?:do )?not /;
  return {
    key,
    negated: negative.test(key),
    positive: key.replace(negative, ''),
    conditional: condition.test(key),
    requirement: key.match(/^(.+ (?:is|are)) (required|optional)$/),
    free: key.match(/^(.+) (?:is|are) free$/)?.[1],
    charge: key.match(/^(.+) costs? [$£€](\d+(?:\.\d+)?)$/),
    notice: key.match(/^(.{1,100} must .{1,100}) (\d+) ((?:hours|days|weeks) before .+)$/),
    duration: key.match(/^(.+ takes? )(\d+)(?: to (\d+))?( (?:business )?(?:days?|hours?|weeks?))$/),
    fixed: key.match(/^(.+ (?:costs? [$£€]|is [$£€]?|are [$£€]?))(\d+(?:\.\d+)?)(%| (?:business )?(?:days?|hours?|weeks?)|)$/),
    deadline: key.match(/^(returns are accepted within |you can (?:cancel|request a refund) within )(\d+)( (?:business )?(?:days|hours|weeks)(?: of purchase)?)$/)
  };
}

// Notice periods, fixed amounts and deadlines capture [prefix, value, suffix].
function comparable(a, b) {
  return a && b && a[1] === b[1] && a[3] === b[3];
}

function conflict(a, b) {
  if (a.key === b.key) return null;
  if (a.negated !== b.negated && a.positive === b.positive && !a.conditional && !b.conditional) {
    return 'The answer reverses the policy’s wording.';
  }
  if (a.negated || b.negated) return null;
  if (a.requirement && b.requirement && a.requirement[1] === b.requirement[1]) {
    return 'The answer changes whether this is required.';
  }
  const item = a.free || b.free;
  const price = a.charge || b.charge;
  if (item && price && item === price[1] && Number(price[2]) > 0) {
    return 'One statement promises this for free and the other charges a fee.';
  }
  if (comparable(a.notice, b.notice) && +a.notice[2] !== +b.notice[2]) {
    return 'The required notice period differs from the policy.';
  }
  const left = a.duration;
  const right = b.duration;
  if (left && right && left[1] === right[1] && left[4] === right[4]) {
    if (+left[2] > +(right[3] || right[2]) || +right[2] > +(left[3] || left[2])) {
      return 'The stated time falls outside the policy’s timeframe.';
    }
  }
  if (comparable(a.fixed, b.fixed) && +a.fixed[2] !== +b.fixed[2]) {
    return 'The stated amount or duration differs from the policy.';
  }
  if (comparable(a.deadline, b.deadline) && +a.deadline[2] > +b.deadline[2]) {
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

function publicScope({ heading, line }) {
  return { heading, line };
}

function judge(entry, rules) {
  const claim = analyze(normalize(entry.claim));
  const key = claim.key;
  const match = rules.find(rule => key && rule.key === key);
  const opposite = rules.find(rule => conflict(claim, rule));
  // A third, different value could disagree with two incompatible prices.
  // Never offer one of those prices as the definitive correction.
  const source = match || opposite;
  const incompatible = source && rules.find(rule =>
    conflict(source, rule) || conflict(rule, source));
  const result = (verdict, sources, reason) => ({
    ...entry, verdict, reason,
    evidence: sources.map(rule => rule.text),
    lines: sources.map(rule => rule.line),
    ...(sources[0]?.scope ? { scope: publicScope(sources[0].scope) } : {})
  });
  if (match?.exception || opposite?.exception) {
    const rule = match?.exception ? match : opposite;
    return result('unsupported', [rule, rule.exception], 'An exception limits this rule. Review both lines before applying it.');
  }
  if (incompatible) {
    return result('unsupported', [source, incompatible], 'The policy gives conflicting rules. Review both.');
  }
  if (match) {
    return result('supported', [match], 'Matches the reference after wording and formatting checks.');
  }
  if (opposite) {
    return result('contradicted', [opposite], conflict(claim, opposite));
  }
  const near = rules.find(rule => rule.key.endsWith(': ' + key)) || relatedRule(key, rules);
  if (!near) return result('unsupported', [], 'No matching statement found in the reference.');
  const reason = near.key.endsWith(': ' + key) || (condition.test(near.key) && !condition.test(key))
    ? 'The answer may be missing a condition or eligibility restriction.'
    : 'A related rule exists, but the full claim could not be verified.';
  const related = { text: near.text, line: near.line };
  if (near.scope) related.scope = publicScope(near.scope);
  return { ...result('unsupported', [], reason), related };
}

function check(reference, answer, required = []) {
  const rules = parsePolicy(reference);
  const answerText = parseAnswer(answer);
  const claims = answerText.claims.map(entry => judge(entry, rules));
  const covered = new Set(claims.filter(c => c.verdict === 'supported').map(c => normalize(c.claim)));
  const missing = required.filter(fact => fact.trim() && !covered.has(normalize(fact)));
  return { claims, missing, customerTurns: answerText.customerTurns };
}

if (typeof module !== 'undefined') module.exports = { check };
