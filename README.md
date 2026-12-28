# Grounded or not?

[Try the live checker](https://grounded-or-not-delta.vercel.app/) · [Examples](web/examples.js) · [Matching rules](web/engine.js) · [Tests](test.js)

A support assistant gets the return window right, promises a refund three business days early and invents a store credit option. Grounded checks each claim separately so a reviewer can see exactly what needs fixing.

| Claim from the answer | Verdict | Evidence |
| --- | --- | --- |
| You can return items within 30 days. | Supported | Line 1 · “Customers can return items within 30 days.” |
| Refunds take 2 business days. | Contradicted | Line 3 · “Refunds take 5 business days.” |
| We also offer store credit. | Unsupported | No matching rule found. |
| Return shipping is free. | Supported | Line 4 · “Return shipping is free.” |

## Run it

From the repository root with Node.js 18 or newer, run all ten examples with one command.

```sh
node checker.js
```

No dependencies or API key. The CLI and browser run the [same JavaScript](web/engine.js) locally. The repair shop examples **Supported**, **Invented benefit** and **Mixed** use the same policy to demonstrate the three core cases.

### Check your own answer

Pass the policy, the answer and optionally one or more required facts. The CLI prints JSON.

```sh
node checker.js 'We do not accept cash. Cards are welcome.' 'We accept cash.' 'Cards are welcome.'
```

The answer contradicts the cash policy and omits the required statement about cards. For UTF-8 files, use `node checker.js --files policy.txt answer.txt`. Any required facts still follow as quoted text.

To use the function directly from Node.js, import `check(reference, answer, required = [])`.

```js
const { check } = require('./checker');
const report = check('Repairs cost $15.', 'Repairs cost $50.');
console.log(report.claims[0].verdict);  // contradicted
console.log(report.claims[0].evidence); // ['Repairs cost $15.']
```

Each claim includes its original wording, verdict, reason and any policy quotes with one-based line numbers. JavaScript offsets let you recover the original text using `answer.slice(claim.start, claim.end)`. The `missing` array lists required facts that no supported claim covers.

In the browser, select a verdict to filter the highlights. Expand a claim to jump to the source or the original answer. For eligible contradictions, **Replace with policy wording** copies the cited sentence and reruns the check. You can undo this change. The tool excludes transcripts and scoped claims from replacement.

## How the checker decides

1. Split short English statements at sentence boundaries, newlines, semicolons and some conjunctions. Preserve common conditions and eligibility headings on both sides.
2. Compare complete clauses after a small set of explicit rewrites. For example, “Cash is accepted” matches “We accept cash”. A match counts as **supported**.
3. Flag direct conflicts such as reversed permission, a changed fee or a duration outside the stated range as **contradicted**. When the source itself conflicts or an exception applies, return both quotes for review.
4. Otherwise return **unsupported**. This means the checker couldn't establish support. A similar clause is a hint for review. Word overlap alone can never earn a pass.

Required facts are chosen by the caller because a reply about payment needn't repeat a booking policy.

## Tests and error analysis

Run `node test.js` for the regression suite. It checks ten original examples, [52 individual verdict cases](test/cases.js), omitted facts, citations, claim boundaries, transcripts and [CLI behavior](test/cli.js). GitHub Actions runs the suite on pushes and pull requests. Vercel runs it before publishing the site.

Run `node test/audit.js` for a separate [32-answer diagnostic](test/audit.js). It prints disagreements with the expected labels, including cases where the checker merges two claims. A reply counts as correct only if its entire sequence of verdicts matches.

| Check | [Before the audit](https://github.com/mayur-dhavan/grounded-or-not/tree/dd435a0) | After fixes |
| --- | ---: | ---: |
| Replies with the expected verdicts in order | 17/32 | 30/32 |
| False approvals among 16 single claims that should be flagged | 4 | 0 |

One false approval came from “Expedited shipping is free” followed by “only on orders over $90” on the next line. The first implementation checked those lines independently. The current one keeps the restriction attached.

I used these cases to guide fixes, so the results describe this suite only. To reproduce the comparison in a full clone, run `git show dd435a0:web/engine.js > previous.cjs`, then `node test/audit.js previous.cjs` and `node test/audit.js`.

## Where it still fails

The audit still catches two missed paraphrases. The checker flags “25 dollars” against “$25” and “switch classes until midday” against “class changes are permitted until noon”. It can also approve overbroad promises when an exception is several paragraphs away.

**What I'd change next** is the evaluation process. I'd ask reviewers to label a separate set of anonymized answers and keep those examples out of rule development. I'd track false approvals first because a customer may act on an incorrect promise.

## An Assure-style call review

Choose **Call review** in the demo. At **00:03** the agent states the recording policy correctly. At **00:13** they reverse the policy on storing card numbers. They also omit a required disclosure. Expand a finding to locate the agent's words.

This prototype accepts text transcripts with one turn per line, such as `[00:13] Agent: We store card numbers.` With a timestamped Agent or Assistant turn present, it skips timestamped Customer turns and reports how many it excluded. Untagged lines are still checked. It doesn't process audio or video.
