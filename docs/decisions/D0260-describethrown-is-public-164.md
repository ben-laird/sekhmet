---
id: D260
title: '`describeThrown` is public (#164)'
status: accepted
date: 2026-12-04
decision-makers: []
scope: panic
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["panic#6"]
---

# D260: `describeThrown` is public (#164)

_Decided by the owner on 2026-12-04 (#164, step 4). Implemented the same day._

`describeThrown(thrown: unknown): string`, exported from `@sekhmet/panic`,
`@sekhmet/panic/mini` and `@sekhmet/panic/mini/describe`, describes any value
as text and never throws. Other packages build their panic messages from
runtime values with it.

- **Why:** one tested implementation for every package. A panic message that
  names a runtime value can't trust its type: a JavaScript caller can pass a
  Symbol or a hostile object where a string is typed, and a template literal
  or `String(value)` then throws a `TypeError` instead of the panic. Panic
  already had a total describer for its wrapper, its hook failure and
  `panic/RuledOutErr`; each package writing its own would repeat that work,
  each with its own gaps.
- **The contract:** an error-like object (a string `message`) reads as
  `name: message`, any other object as its tag (`[object Object]`), without
  calling `toString` or `valueOf`, and a primitive as `String(value)`, with
  the empty string as `an empty string`. Every read survives a throw: a Proxy
  whose traps throw, a revoked Proxy, a throwing getter or
  `Symbol.toStringTag`, and a null-prototype object; one that can't be read
  at all is `an unreadable object`. Pinned in `src/mini/describe.test.ts`.
- **Text only:** the internal reader also returns the value's own stack
  frames, which the hook and `asPanic` use to place a report. The public
  function returns just the text, the one thing a message needs, so the
  frames' layout stays free to change. The reader is renamed `readThrown`
  and stays internal.
- **Workflow's own describer is a deliberate exception.**
  `packages/workflow/src/workflow-panic/describe.ts` (`describeValue`,
  `displayText`) renders a value's contents, bounded in depth, entries and
  length, where `describeThrown` gives an object's tag. `unreachable` and
  the invariant checks print the value that broke the invariant (the
  `actual` and `expected` of `invariantEqual`), and `[object Object]` would
  lose exactly what the reader needs; it never throws either. Other
  packages name a value in a message with `describeThrown`.

