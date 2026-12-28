# Grounded or not

A small, offline checker for support answers. It gives each claim a verdict and quotes the policy when it finds evidence. It uses plain JavaScript and makes no network calls.

## Try it

With Node.js 18 or newer, run the five examples from the repository root. No install step is needed.

```sh
node checker.js
```

One example uses a repair shop policy. The customer hears “Bike repairs are free, but we also offer home visits.” The checker separates the two promises and checks whether the answer mentions a required booking rule.

```text
  [supported] Bike repairs are free
    Policy: Bike repairs are free.
  [unsupported] we also offer home visits.
    No matching policy clause found.
  [missing] You must book in advance.
```

## Check your own answer

Pass the policy and answer as quoted text. Each extra argument is a policy fact that this particular answer must include. The command prints JSON.

```sh
node checker.js 'We do not accept cash. Cards are welcome.' 'We accept cash.' 'Cards are welcome.'
```

You can also call `check(reference, answer, required = [])` from [checker.js](checker.js). It returns `{ claims, missing }`. Each claim includes its original wording, verdict and an array of policy quotes. Unconfirmed claims also include a reason.

## How it decides

The checker splits text at sentence boundaries, line breaks and semicolons. It also splits some clauses joined by “and”, “but” or “yet” when both sides have a recognizable verb. It keeps common conditions such as “if” attached.

- **Supported** means the whole clause matches after normalizing capitalization, spacing, contractions, punctuation and a few phrases like “free of charge” and “free”.
- **Contradicted** means the wording matches apart from a recognized negation or a different fixed price for the same item in the same currency.
- **Unsupported** means the checker cannot establish support. This includes unrelated statements and unfamiliar paraphrases. When both sides of a conflict appear in the policy, it returns both quotes for review.

Only supported claims count toward required facts. The caller chooses those facts because a reply about payment may have no reason to mention booking.

## Tests

```sh
node test.js
```

[The five examples](examples.js) cover a supported answer, an invented benefit, a mixed answer, direct contradictions and an off-topic statement. [The tests](test.js) also check dropped conditions, reversed roles, decimals, empty inputs and inconsistent policies. A failed check exits with an error.

## Where it gets things wrong

“Book a slot first” can mean “You must book in advance”, but the checker misses it. Conversely, if a policy puts “Members only” on a separate line above “Repairs are free”, the checker can incorrectly approve the second line on its own.

The next change I’d make is to keep headings and eligibility conditions with each policy clause. I’d test paired answers with and without the restriction. A false promise of free repairs is the more expensive mistake for a customer.
