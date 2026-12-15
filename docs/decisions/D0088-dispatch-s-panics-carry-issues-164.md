---
id: D88
title: 'Dispatch''s panics carry issues (#164)'
status: accepted
date: 2026-12-04
decision-makers: []
scope: dispatch
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["dispatch#1"]
---

# D88: Dispatch's panics carry issues (#164)

_Decided by the owner on 2026-12-03 for every package (#164, step 4).
Implemented 2026-12-04._

Each panic the package throws is raised from an `@sekhmet/issue` issue with
`raiseToPanic`, so its name is the issue's code and its cause is the issue.

| Panic                                 | Issue message                                                         | Issue value                                               |
| ------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------- |
| `Panic (dispatch/Poisoned)`           | `A mapped signal's mapping threw earlier, so the signal is poisoned.` | `PoisonedInfo`, `{ cause }`: the mapping's original throw |
| `Panic (dispatch/IllegalConstructor)` | `A DispatchSignal is built only by its package.`                      | `undefined`: no fact explains it                          |

- **The panic messages are unchanged** (`map's mapping panicked earlier;
  this signal is poisoned` and `Illegal constructor: get a DispatchSignal
  from a DispatchController`), passed to `raiseToPanic` as its `message`.
  The issue messages are new sentences, ending in a period like every
  other package's, with no runtime values (owner, 2026-12-04).
- **The fact record is named after its code** (`PoisonedInfo` for
  `dispatch/Poisoned`), as every package's is (owner, 2026-12-04). It is
  internal: no guard narrows to it and no example reads it.
- **A poison panic's cause moved into the issue.** The mapping's throw was
  the panic's cause; it is now the issue value's `cause`, the field enum's
  unwrap facts use too, so a report renders an issue throw as `caused by …`.
  Code that read `panic.cause` reads `readIssue(panic.cause)?.value()`.
- **The illegal constructor panic had no cause; its issue has no facts.**
  The only thing wrong is where the call came from, which no value
  describes, so the value is `undefined`.
- **The constructor reads its options inside a `try`.** Untyped code can
  pass anything, and a Proxy or getter that throws on `token` used to throw
  its own error out of `new DispatchSignal(…)`. A read that throws now
  counts as no token, so the call always panics as
  `Panic (dispatch/IllegalConstructor)`.
- **The memo's unwraps call enum's `assertIsolated`,** so a failed
  `expectValue` or `expectPoisoned` raises `enum/UnexpectedVariant` like
  every other unwrap in Sekhmet, with the caller's message. The memo is
  private to the package (it backs `map`), so this changes no public
  surface.
- **No guards.** The package exports no `isPoisonedPanic` or the like, and
  this adds none: a caller recognizes the panics by reading the cause's
  code with `readIssue`.
