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

From the repository root with Node.js 18 or newer, run all eight examples with one command.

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

In the [browser demo](https://grounded-or-not-delta.vercel.app/), edit either input and press **Check claims**. Select a verdict to filter, expand a claim to jump to the source, or download the full report as JSON.

## How a verdict works

1. Split short English statements at sentence boundaries, newlines, semicolons and some conjunctions. Keep lists, shared verbs and common conditions together. Carry headings like “Members only” into the rules below them.
2. Compare complete clauses after a small set of explicit rewrites. For example, “Cash is accepted” matches “We accept cash”. A match counts as **supported**.
3. Check for direct conflicts such as reversed permission, a different fixed fee, a longer return window or a duration outside the stated range. Those count as **contradicted**. If the reference both supports and contradicts a claim, show both quotes for review.
4. Otherwise return **unsupported**. This means the checker could not establish support. Word overlap can suggest a related line to review, but it never earns a pass.

Only supported claims satisfy the caller's optional list of required facts. The list depends on the question. A reply about payment needn't repeat a booking policy.

## What I tested

```sh
node test.js
```

The suite checks [eight examples](web/examples.js), [28 focused verdict cases](test/cases.js), omissions, conflicting rules, source line numbers and clause boundaries. GitHub Actions runs the suite on pushes and pull requests. Vercel runs it before publishing the static site.

The [first version](https://github.com/mayur-dhavan/grounded-or-not/blob/c5eeea2750090198709abaa197e14c4ef785dafc/checker.js) passed **18 of 28** focused cases. The current version passes **28 of 28**. One important fix was keeping “Members only” attached to “Repairs are free.” The original checker approved free repairs for everyone. These are regression cases written during development. They don't measure accuracy on new policies.

To reproduce the comparison in a full Git clone, run the following from the repository root.

```sh
git show c5eeea2:checker.js > baseline.cjs
node test/score.js baseline.cjs
node test/score.js
```

## Where it still fails

“Your money will be back in five working days” may mean “Refunds take 5 business days.” The checker misses that paraphrase. It can also approve an overbroad claim when a restriction appears in a different paragraph or an unfamiliar heading, such as “Gold plan”. Check the source before relying on a verdict.

**What I'd change next** is how the checker handles context. I'd collect a separate set of anonymized answers with eligibility rules, exceptions and paraphrases, have reviewers label each claim, then measure false approvals before adding more rules. The first improvement I'd test is carrying plan names and exceptions across paragraphs.

## A call-review example

Choose **Call review** in the demo. The agent says the call is recorded, reverses the policy on storing card numbers and leaves out the customer's right to request a copy. For an Assure-style review, I'd show those as separate findings with transcript timestamps. A reviewer could then distinguish a missed disclosure from a claim that actively misled the customer.
