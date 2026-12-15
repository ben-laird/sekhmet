---
id: D164
title: A foreign throw keeps lifetime's name (2026-11-30)
status: accepted
date: 2026-11-30
decision-makers: []
scope: lifetime
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["lifetime#3"]
---

# D164: A foreign throw keeps lifetime's name (2026-11-30)

A panic boundary wraps a foreign throw in a `Panic (Foreign)`
([panic's decision 1](D0255-foreign-throws-are-wrapped-at-the-boundary-164.md)).
A lifetime wraps first, inside the boundary, as `init` already did: a cleanup
or a cause mapping that throws something that is no `Panic` throws a
`Panic (CleanupFailed)` or `Panic (CauseMappingFailed)` in its place.

- **Why:** the hook's payload and the end report's panic are one object, so
  rethrowing it (`using`) into a boundary of the same runtime isn't reported
  twice, and the documented names survive. Wrapping after the boundary, as
  before, gave the report a panic the hook never saw.
- Panic's `asPanic` builds the wrapper, so it describes what was thrown just
  as a boundary's `Panic (Foreign)` does: the message holds the error's name
  and message (`TypeError: socket closed`, where it was `socket closed`), and
  the stack its frames, under the panic's own header. The value itself is its
  `cause`. This covers `InitFailed` and `ListenerFailed` too.
- A raw value's wrapper is not remembered, as a boundary's is
  ([panic's decision 2](D0256-a-runtime-remembers-each-thrown-object-s-wrapper-164.md)):
  one rejection behind two cleanups is two panics, each reported. The owner
  accepted this exception (2026-11-30).
- A cleanup's thenable keeps the name however it fails, at any depth of
  thenables it fulfills with.

