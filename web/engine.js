'use strict';

// Shared by Node and the static site. Keep policy quotes separate from match keys.
const predicate = /\b(?:is|are|was|were|can|cannot|may|must|will|do|does|costs?|takes?|accepts?|offers?|provides?|includes?|requires?|ships?|allows?|covers?|applies|pays?|sends?|receives?|stores?|happens?|lasts?|opens?|closes?)\b/i;
const condition = /\b(?:if|unless|only|when|except|provided|until|after|before|subject to|as long as)\b/i;

function splitClaims(line) {
  const body = line.replace(/^(?:[-*•]|\d+[.)])\s+/, '');
  return body.split(/;|(?<=[.!?])\s+/).flatMap(sentence => {
    const text = sentence.trim();
    if (!text) return [];
    // A leading condition can apply to both clauses. A trailing condition
    // followed by a comma and a new subject stays with the first clause.
    if (/^(?:if|unless|when|before|after|only|for|except|provided)\b/i.test(text)) return [text];
    const separator = condition.test(text) ? /,\s+(?:and|but|yet)\s+/i : /,?\s+(?:and|but|yet)\s+/i;
    const parts = text.split(separator);
    if (parts.slice(1).some(part => condition.test(part))) return [text];
    return parts.every(part => part.search(predicate) > 0) ? parts : [text];
  });
}

const restriction = /^(?:only (?:on|if|for|when|with)|subject to)\s/i;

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
    .replace(/\b[a-z]+(?= (?:business )?(?:minutes?|days?|weeks?|hours?|months?|modules?|sessions?|classes|lessons?)\b)/g, quantity)
    .replace(/\b0?(\d{1,2}):00 (am|pm)\b/g, '$1 $2')
    .replace(/^customers (can|may|must) /, 'you $1 ')
    .replace(/^you may (?=return |request |cancel |exchange |use |pay )/, 'you can ')
    .replace(/^you can pay with a (credit|debit) card$/, 'we accept $1 cards')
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
    .trim();
}

// Preserve physical line numbers and JS string offsets, including CRLF. A
// wrapped condition belongs to the rule that precedes it, not a separate fact.
function linesOf(text) {
  const rows = [];
  let start = 0;
  text.split('\n').forEach((raw, i) => {
    const last = rows.at(-1);
    const continuation = restriction.test(raw.trim()) || /^\s*(?:if|unless|except for)\s/i.test(raw);
    if (last && last.raw.trim() && !/[.!?:]$/.test(last.raw.trim()) && continuation) {
      last.raw += '\n' + raw;
    } else {
      rows.push({ raw, start, line: i + 1 });
    }
    start += raw.length + 1;
  });
  return rows;
}

// Interpret eligibility headings on both sides. The answer must not gain
// support by silently losing "For children only" above an otherwise true fact.
function statements(text) {
  const entries = [];
  let scope;
  let depth;
  for (const { raw, start, line } of linesOf(text)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const level = trimmed.match(/^#+(?=\s)/)?.[0].length || 0;
    const body = trimmed.replace(/^#+\s+/, '');
    const title = body.replace(/[:.]$/, '');
    if (/^(?:.{1,60} only|[\w-]+ plan|for [\w -]{1,60})$/i.test(title) && !predicate.test(title)) {
      scope = { heading: title.replace(/^for (?=.+ only$)/i, ''), line };
      depth = level;
      continue;
    }
    const general = /^(everyone|all customers|general)$/i.test(title);
    if (general || (level && !predicate.test(title))) {
      if (general || level <= depth) scope = undefined;
      continue;
    }
    entries.push({ body, start: start + raw.indexOf(body), line, scope });
  }
  return entries;
}

// Search forward, including past duplicate claims and the delimiters between
// them. Positions point to the original text, never to normalized wording.
function fragments({ body, start, line }, skip = 0) {
  let cursor = skip;
  return splitClaims(body.slice(skip)).map(text => {
    const from = body.indexOf(text, cursor);
    line += body.slice(cursor, from).split('\n').length - 1;
    const fragment = { text, line, start: start + from, end: start + from + text.length };
    line += text.split('\n').length - 1;
    cursor = from + text.length;
    return fragment;
  });
}

function scopedKey(text, scope) {
  return normalize(scope ? scope.heading + ': ' + text : text);
}

// “Free for members only” implies “free for members”. The reverse adds a
// restriction the source never stated.
function supports(source, claim) {
  if (!claim) return false;
  if (source === claim) return true;
  if (!source.includes(' only: ')) return false;
  const exclusive = source.match(/^(.+) only: (.+ free)$/);
  return !!exclusive && exclusive[2] + ' for ' + exclusive[1] === claim;
}

function parsePolicy(text) {
  const rules = [];
  for (const row of statements(text)) {
    const { scope } = row;
    for (const fragment of fragments(row)) {
      const { line } = fragment;
      let quote = fragment.text;
      const previous = rules.at(-1);
      const limit = restriction.test(quote) || /^(?:exceptions?:|except\b)/i.test(quote);
      if (limit && previous && previous.scope === scope) {
        previous.exception = { text: quote, line };
        if (!/^exception:\s+/i.test(quote)) continue;
        quote = quote.replace(/^exception:\s+/i, '');
      }
      const key = scopedKey(quote, scope);
      rules.push({ ...analyze(key), text: quote, line, scope, terms: terms(key) });
    }
  }
  return rules;
}

// Only skip labelled customer turns if a labelled agent is present.
function parseAnswer(text) {
  const claims = [];
  let customerTurns = 0;
  const tag = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(agent|assistant|customer):\s*/i;
  const rows = statements(text);
  const call = rows.some(row => /^(agent|assistant)$/i.test(row.body.match(tag)?.[2]));
  for (const row of rows) {
    const prefix = call && row.body.match(tag);
    if (prefix && prefix[2].toLowerCase() === 'customer') {
      customerTurns++;
      continue;
    }
    for (const { text: claim, line, start, end } of fragments(row, prefix ? prefix[0].length : 0)) {
      const entry = { claim, answerLine: line, start, end };
      if (prefix) entry.timestamp = prefix[1];
      if (row.scope) entry.answerScope = row.scope;
      claims.push(entry);
    }
  }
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
    rate: key.match(/^(.+ costs? [$£€])(\d+(?:\.\d+)?) per (day|week|month|year)$/),
    hours: key.match(/^(.+ (?:opens|closes) at )(\d{1,2}(?::\d\d)? (?:am|pm))$/),
    count: key.match(/^(.+ must (?:complete|attend|pass)) (\d+) ((?:modules|sessions|classes|lessons)\b.*)$/),
    duration: key.match(/^(.+ (?:takes?|lasts?) )(\d+)(?: to (\d+))?( (?:business )?(?:minutes?|days?|hours?|weeks?|months?))$/),
    fixed: key.match(/^(.+ (?:costs? [$£€]|is [$£€]?|are [$£€]?))(\d+(?:\.\d+)?)(%| (?:business )?(?:minutes?|days?|hours?|weeks?|months?)|)$/),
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
  if (a.rate && b.rate && a.rate[1] === b.rate[1] &&
      (a.rate[3] !== b.rate[3] || +a.rate[2] !== +b.rate[2])) {
    return 'The recurring price or billing period differs from the policy.';
  }
  if (a.hours && b.hours && a.hours[1] === b.hours[1] && a.hours[2] !== b.hours[2]) {
    return 'The opening or closing time differs from the policy.';
  }
  if (comparable(a.count, b.count) && +a.count[2] !== +b.count[2]) {
    return 'The required quantity differs from the policy.';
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

function judge(entry, rules) {
  const claim = analyze(scopedKey(entry.claim, entry.answerScope));
  const key = claim.key;
  const match = rules.find(rule => supports(rule.key, key));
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
    ...(sources[0]?.scope ? { scope: sources[0].scope } : {})
  });
  if (match?.exception || opposite?.exception) {
    const rule = match?.exception ? match : opposite;
    return result('unsupported', [rule, rule.exception], 'A restriction limits this rule. Review both statements before applying it.');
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
  if (near.scope) related.scope = near.scope;
  return { ...result('unsupported', [], reason), related };
}

function check(reference, answer, required = []) {
  const rules = parsePolicy(reference);
  const answerText = parseAnswer(answer);
  const claims = answerText.claims.map(entry => judge(entry, rules));
  const covered = claims.filter(c => c.verdict === 'supported').map(c => scopedKey(c.claim, c.answerScope));
  const missing = required.filter(fact => fact.trim() && !covered.some(key => supports(key, normalize(fact))));
  return { claims, missing, customerTurns: answerText.customerTurns };
}

if (typeof module !== 'undefined') module.exports = { check };
