---
id: D176
title: Writers are function-typed properties
status: superseded
date: 2026-11-21
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D178]
amends: []
amended_by: []
tags: []
aliases: ["machine#9"]
---

# D176: Writers are function-typed properties

_Superseded by [decision 11](D0178-a-writer-handed-out-once.md): the machine no
longer has writers at all._

`send` and `sendFrom` are readonly properties, not methods. TypeScript checks
a method's parameters bivariantly, so with methods a structural view such as
`{ readonly send: (event: unknown) => unknown }` would accept the machine and
send it any event (#98's third hole). A property's function type is checked
contravariantly, so that view is rejected.

- **Only half the hole closes.** TypeScript picks bivariance when the
  _target_ is a method signature, so the view `{ send(event: unknown): unknown }`
  still accepts the machine whatever `send` is declared as (pinned by the
  "known hole" test in `src/types.test.ts`). The same limit applies to the
  gen-main fix #98 proposes. Closing it needs the writer to be nominal (an
  unexported `unique symbol` key, or a separate writer capability), or the
  hole is documented as accepted.

