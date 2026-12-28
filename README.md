# Grounded or not?

[**Try the live checker**](https://grounded-or-not-delta.vercel.app/) · [Examples](web/examples.js) · [Matching rules](web/engine.js) · [Tests](test.js)

A support assistant gets the return window right, promises a refund three days early and invents a store credit option. Giving the whole answer a single pass or fail hides what needs fixing. Grounded checks each claim and shows the policy line behind its decision.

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

No dependencies, API key or installation step. The CLI and browser use the same JavaScript. You can also open [web/index.html](web/index.html) locally in a browser. Text is processed on the device.

### Check your own answer

The first two arguments are the policy and answer. Each extra argument is a fact the answer must include. The CLI prints JSON.

```sh
node checker.js 'We do not accept cash. Cards are welcome.' 'We accept cash.' 'Cards are welcome.'
```

This flags a contradiction about cash and a missing statement about cards. Use `node checker.js --files policy.txt answer.txt` for UTF-8 files. Required facts still follow as quoted text.

Or call the function from Node.js.

```js
const { check } = require('./checker');
const report = check('Repairs cost $15.', 'Repairs cost $50.');
console.log(report.claims[0].verdict);  // contradicted
console.log(report.claims[0].evidence); // ['Repairs cost $15.']
```

In the [browser demo](https://grounded-or-not-delta.vercel.app/), edit either input and press **Check claims**. Select a verdict to filter the report and highlights together. Expand a claim to jump to the source or the exact words in the answer. For an unambiguous contradiction in a complete sentence, **Replace with policy wording** copies the cited sentence and reruns the check. **Undo replacement** restores the previous answer. Transcripts and plan-specific rules are excluded from replacement.

## How a verdict works

1. Split short English statements at sentence boundaries, newlines, semicolons and some conjunctions. Keep lists, shared verbs and common conditions together. Carry headings like “Members only” and “Gold plan” into the rules below them. When a rule is followed by an explicit exception, show both lines for review.
2. Compare complete clauses after a small set of explicit rewrites. For example, “Cash is accepted” matches “We accept cash”. A match counts as **supported**.
3. Check for direct conflicts such as reversed permission, a different fixed fee, a longer return window or a duration outside the stated range. Those count as **contradicted**. If the reference both supports and contradicts a claim, show both quotes for review.
4. Otherwise return **unsupported**. This means the checker could not establish support. Word overlap can suggest a related line to review, but it never earns a pass.

Each claim includes its original wording, a reason, evidence and one-based policy line numbers. The answer location uses a one-based `answerLine` and zero-based JavaScript offsets. `answer.slice(claim.start, claim.end)` reproduces the exact claim even when wording repeats.

Only supported claims satisfy the caller's optional list of required facts. The list depends on the question. A reply about payment needn't repeat a booking policy.

## What I tested

```sh
node test.js
```

The suite checks [ten examples](web/examples.js), [52 focused verdict cases](test/cases.js), omissions, conflicting rules, citations and transcript attribution. GitHub Actions runs the suite on pushes and pull requests. Vercel runs it before publishing the static site.

| Version | Original 28 cases | [24 additional cases](test/review.js) | Total |
| --- | ---: | ---: | ---: |
| [First CLI](https://github.com/mayur-dhavan/grounded-or-not/tree/c5eeea2) | 18 | 8 | 26/52 |
| [First web release after fixes](https://github.com/mayur-dhavan/grounded-or-not/tree/8d3573a) | 28 | 8 | 36/52 |
| Current | 28 | 24 | 52/52 |

One of the most consequential errors was approving free delivery for everyone because the checker ignored a “Gold plan” heading. The new tests include that same claim with the right plan, the wrong plan and no plan. These are development regression cases. They don't measure accuracy on unseen policies.

To reproduce the comparison from a full clone, run the following from the repository root.

```sh
git show c5eeea2:checker.js > baseline.cjs
node test/score.js baseline.cjs
git show 8d3573a:web/engine.js > previous.cjs
node test/score.js previous.cjs
node test/score.js
```

## A call-review example

Choose **Call review** in the demo. At **00:03** the agent correctly states the recording policy. At **00:13** they reverse the rule about storing card numbers. The agent also skips a required disclosure. Click either timestamp in the expanded report to locate the statement in the transcript.

This is a small prototype for an Assure-style review. The input is a text transcript with one turn per line, such as `[00:13] Agent: We store card numbers.` With a timestamped Agent or Assistant turn present, the checker skips timestamped Customer turns and reports how many it excluded. Untagged lines are still checked. No audio or video is processed.

## Where it still fails

“Your money will be back in five working days” may mean “Refunds take 5 business days.” The checker misses that paraphrase. It can also approve an overbroad claim when a restriction appears several paragraphs away or under an unfamiliar heading such as “For annual subscribers”. Check the source before relying on a verdict.

**What I'd change next** is how I evaluate false approvals. I'd collect a separate set of anonymized answers, have reviewers label each claim and keep it out of rule development. I'd measure how often the checker approves claims that reviewers flag, especially in answers involving eligibility and exceptions.
