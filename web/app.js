'use strict';

const $ = id => document.getElementById(id);
const paths = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3 M12 17h.01',
  github: 'M9 22v-4c-4 1-4-2-6-2 M15 22v-4c0-1-.2-1.5-.6-2 4-.5 6.6-2 6.6-7 0-1.5-.6-2.7-1.5-3.6.4-1 .4-2.3-.1-3.4-1.2 0-2.5.5-4.1 1.5a15 15 0 0 0-6.6 0C7 2.5 6 2 4.6 2c-.5 1.1-.5 2.4-.1 3.4C3.6 6.3 3 7.5 3 9c0 5 2.6 6.5 6.6 7-.4.5-.6 1-.6 2',
  file: 'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6 M9 16h5',
  message: 'M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 4V6q0-2 2-2 M8 9h8 M8 13h5',
  layers: 'm12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
  down: 'm6 9 6 6 6-6',
  plus: 'M5 12h14 M12 5v14',
  x: 'm6 6 12 12 M6 18 18 6',
  copy: 'M9 9h12v12H9z M5 15H3V3h12v2',
  upload: 'M12 16V3 M7 8l5-5 5 5 M3 15v6h18v-6',
  download: 'M12 3v13 M7 11l5 5 5-5 M3 15v6h18v-6',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',
  checklist: 'M8 3H5q-2 0-2 2v14q0 2 2 2h14q2 0 2-2V5q0-2-2-2h-3 M8 2h8v4H8z M7 13l3 3 7-7',
  clear: 'M3 6h18 M6 6l1 15h10l1-15 M9 6V3h6v3 M10 10v7 M14 10v7',
  supported: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7.5 12l3 3 6-6',
  contradicted: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9l6 6 M9 15l6-6',
  unsupported: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 7v6 M12 17h.01'
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  for (const [key, value] of Object.entries({
    d: paths[name], stroke: 'currentColor', fill: 'none', 'stroke-width': 1.85,
    'stroke-linejoin': 'round', 'stroke-linecap': 'round'
  })) path.setAttribute(key, value);
  svg.append(path);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(el => el.prepend(icon(el.dataset.icon)));

const labels = { supported: 'Supported', contradicted: 'Contradicted', unsupported: 'Unsupported' };
let report;
let timer;

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function notice(message) {
  clearTimeout(timer);
  $('notice').textContent = message;
  timer = setTimeout(() => $('notice').textContent = '', 2400);
}

function showLine(line) {
  const field = $('reference');
  const lines = field.value.split('\n');
  const start = lines.slice(0, line - 1).reduce((sum, str) => sum + str.length + 1, 0);
  field.setSelectionRange(start, start + lines[line - 1].length);
  field.focus();
  field.scrollIntoView({ block: 'center' });
}

// A noninteractive mirror keeps the answer editable, including on mobile.
function highlight(claims) {
  const value = $('answer').value;
  const layer = $('highlights');
  layer.replaceChildren();
  let cursor = 0;
  for (const { start, end, verdict } of claims) {
    layer.append(value.slice(cursor, start), element('mark', verdict, value.slice(start, end)));
    cursor = end;
  }
  layer.append(value.slice(cursor) + '\n');
  layer.scrollTop = $('answer').scrollTop;
}
$('answer').onscroll = () => $('highlights').scrollTop = $('answer').scrollTop;

function showAnswer({ start, end }) {
  const field = $('answer');
  field.setSelectionRange(start, end);
  field.focus();
  field.scrollIntoView({ block: 'center' });
}

let previousAnswer;
function clearUndo() {
  previousAnswer = null;
  $('undo').hidden = true;
}

function canReplace({ verdict, evidence, scope, answerScope, start, end }) {
  const value = $('answer').value;
  return verdict === 'contradicted' && !scope && !answerScope && !report.claims.some(c => c.timestamp)
    && evidence.length === 1 && /[.!]$/.test(evidence[0])
    && /(?:^|[.!?\n])\s*$/.test(value.slice(0, start))
    && (/[.!]$/.test(value.slice(start, end)) || !value.slice(end).trim())
    && value.length - (end - start) + evidence[0].length <= $('answer').maxLength;
}

function replaceSentence({ start, end, evidence }) {
  previousAnswer = $('answer').value;
  $('answer').setRangeText(evidence[0], start, end, 'end');
  $('undo').hidden = false;
  $('sample').value = '';
  run();
  notice('Replaced one sentence and rechecked the answer.');
}

$('undo').onclick = () => {
  $('answer').value = previousAnswer;
  clearUndo();
  run();
  notice('Previous answer restored.');
};

function row(result) {
  const { verdict, claim, evidence, lines, reason, related } = result;
  const details = element('details', verdict);
  const summary = element('summary', '');
  const top = element('span', 'topline');
  const badge = element('span', 'badge', labels[verdict]);
  badge.prepend(icon(verdict));
  top.append(badge);
  if (result.timestamp) top.append(element('small', 'time', result.timestamp));
  top.append(icon('down'));
  summary.append(top);
  if (result.answerScope) summary.append(element('small', '', 'Answer heading · ' + result.answerScope.heading));
  summary.append(element('span', 'claim', claim));
  const why = element('div', 'reason', reason);
  function cite(text, line, hint) {
    const source = element('span', 'evidence');
    source.append(element('b', '', (hint ? 'Related · ' : '') + 'Line ' + line), document.createTextNode('“' + text + '”'));
    summary.append(source);
    const jump = element('button', '', 'View line ' + line + ' in reference ↑');
    jump.onclick = () => showLine(line);
    why.append(jump);
  }
  const scope = result.scope || related?.scope;
  if (scope) cite(scope.heading, scope.line, !!related);
  evidence.forEach((text, i) => cite(text, lines[i], false));
  if (related) cite(related.text, related.line, true);
  if (!related && !evidence.length) {
    summary.append(element('span', 'evidence', reason));
    why.textContent = 'Try checking the original wording. The reference may use a paraphrase or omit this detail.';
  }
  const select = element('button', '', result.timestamp ? 'Go to ' + result.timestamp + ' in transcript ↑' : 'Show in answer ↑');
  select.onclick = () => showAnswer(result);
  why.append(select);
  if (canReplace(result)) {
    const replace = element('button', 'replace', 'Replace with policy wording');
    replace.onclick = () => replaceSentence(result);
    why.append(replace);
  }
  details.append(summary, why);
  return details;
}

function render(filter = '') {
  const { claims, missing } = report;
  $('count').textContent = claims.length + (claims.length === 1 ? ' claim' : ' claims');
  const bar = element('div', 'bar');
  const filters = element('div', 'filters');
  for (const [status, label] of Object.entries(labels)) {
    const count = claims.filter(c => c.verdict === status).length;
    if (!count) continue;
    const segment = element('div', status);
    segment.style.flex = count;
    bar.append(segment);
    const button = element('button', status, count + ' ' + label);
    button.title = filter === status ? 'Show all claims' : 'Show only ' + status + ' claims';
    button.setAttribute('aria-pressed', filter === status);
    button.onclick = () => {
      render(filter === status ? '' : status);
      $('summary').querySelector('button.' + status).focus({ preventScroll: true });
    };
    filters.append(button);
  }
  $('summary').replaceChildren(bar, filters);
  if (report.customerTurns) {
    const n = report.customerTurns;
    $('summary').append(element('p', 'call-note', n + ' customer ' + (n === 1 ? 'turn' : 'turns') + ' excluded from review.'));
  }
  highlight(claims.filter(c => !filter || c.verdict === filter));
  $('claims').replaceChildren(...claims.filter(c => !filter || c.verdict === filter).map(row));
  $('omissions').replaceChildren();
  if (missing.length) {
    $('omissions').append(element('strong', '', 'Missing required facts (' + missing.length + ')'));
    for (const fact of missing) $('omissions').append(element('p', '', fact));
  }
  $('save').disabled = $('copy').disabled = false;
}

function invalidate(message) {
  report = null;
  clearUndo();
  $('highlights').replaceChildren();
  $('error').textContent = $('count').textContent = '';
  $('summary').replaceChildren();
  $('omissions').replaceChildren();
  $('claims').replaceChildren(element('p', 'empty', message));
  $('save').disabled = $('copy').disabled = true;
  $('sample').value = '';
}

function run() {
  const reference = $('reference').value;
  const answer = $('answer').value;
  const required = $('required').value.split('\n').map(line => line.trim()).filter(Boolean);
  $('error').textContent = '';
  if (!reference.trim() || !answer.trim()) {
    $('error').textContent = 'Enter both a reference and an answer.';
    return false;
  }
  const result = check(reference, answer, required);
  if (!result.claims.length) {
    $('error').textContent = 'Enter at least one claim.';
    return false;
  }
  report = result;
  render();
  return true;
}

function loadExample(index) {
  clearUndo();
  const example = examples[index];
  $('sample').value = index;
  $('reference').value = example.policy;
  $('answer').value = example.answer;
  $('answer').scrollTop = $('reference').scrollTop = 0;
  $('required').value = (example.required || []).join('\n');
  $('optional').open = !!example.required?.length;
  run();
}

$('sample').add(new Option('Load example', ''));
$('sample').options[0].disabled = true;
examples.forEach(({ name }, i) => $('sample').add(new Option(name, i)));
$('sample').onchange = event => loadExample(event.target.value);
$('inputs').oninput = event => {
  if (event.target.tagName === 'TEXTAREA') invalidate('Check claims to update the report.');
};
$('inputs').onsubmit = event => {
  event.preventDefault();
  if (!run()) return;
  notice('Checked ' + $('count').textContent);
  if (matchMedia('(max-width: 900px)').matches) {
    $('report').focus({ preventScroll: true });
    $('report').scrollIntoView();
  }
};
document.onkeydown = event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !document.querySelector('dialog').open) {
    event.preventDefault();
    $('inputs').requestSubmit();
  }
};
$('clear').onclick = () => {
  $('inputs').reset();
  $('optional').open = false;
  invalidate('Enter a reference and an answer to check claims.');
  $('reference').focus();
};
$('help').onclick = () => document.querySelector('dialog').showModal();
$('upload').onclick = () => $('file').click();
$('file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (!/\.(txt|md)$/i.test(file.name) || file.size > 200000) throw Error();
    const text = await file.text();
    if (text.length > $('reference').maxLength || text.includes('\0')) throw Error();
    $('reference').value = text;
    invalidate('Check claims to update the report.');
  } catch {
    $('error').textContent = 'Choose a plain .txt or .md file with up to 50,000 characters.';
  }
};
$('copy').onclick = async () => {
  const lines = report.claims.map(c => {
    const quotes = c.evidence.map((text, i) => 'Line ' + c.lines[i] + ': ' + text);
    if (c.related) quotes.push('Related line ' + c.related.line + ': ' + c.related.text);
    const scope = c.scope || c.related?.scope;
    if (scope) quotes.unshift('Scope on line ' + scope.line + ': ' + scope.heading);
    if (c.answerScope) quotes.unshift('Answer heading: ' + c.answerScope.heading);
    const time = c.timestamp ? '[' + c.timestamp + '] ' : '';
    return [time + labels[c.verdict] + ' — ' + c.claim, c.reason, ...quotes].join('\n');
  });
  if (report.customerTurns) lines.unshift('Customer turns excluded: ' + report.customerTurns);
  for (const fact of report.missing) lines.push('Missing — ' + fact);
  try {
    await navigator.clipboard.writeText(lines.join('\n\n'));
    notice('Report copied');
  } catch {
    notice('Clipboard unavailable. Download the JSON report instead.');
  }
};
$('save').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  link.download = 'claim-report.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
loadExample(0);
