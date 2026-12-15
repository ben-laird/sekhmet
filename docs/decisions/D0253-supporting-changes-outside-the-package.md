---
id: D253
title: Supporting changes outside the package
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun P20"]
---

# D253: Supporting changes outside the package

_Confirmed by the owner (2026-12-14, #373)._

- `gen-main` passed a wrapper's call no type arguments, so a function whose
  type parameter appears in no parameter (`stamp<P>(options)`) generated a
  call inferring `unknown`. It now passes them when one without a default
  can't be inferred. Only nun's output changed.
- `gen-main` converts a callback parameter whose parameters name a wrap
  target or the primary, and a returned `AsyncIterableIterator`, and takes
  an `asyncIterator` option (`.claude/skills/patterns/reference.md`, "What the generator
  produces"). Only nun's output changed. _The async-iterator conversion was
  dropped with D5 (2026-12-08)._
- Nun's cross-package type references (`Enum`, `Option`, `Lifetime`, …) are
  allowlisted under #11, as every other package's are. _Owner, 2026-12-08:_
  nun doesn't re-export the foreign types users name (`PanicBoundary`,
  `Outcome`, `Result`, `Option`, `Vow`); re-exporting one only moves the
  error to the types it names, and #11 settles it for every package.

