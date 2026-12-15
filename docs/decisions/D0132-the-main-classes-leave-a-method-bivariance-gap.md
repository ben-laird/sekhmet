---
id: D132
title: The main classes leave a method-bivariance gap
status: superseded
date: 2026-11-20
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D138]
amends: []
amended_by: []
tags: []
aliases: ["issue#19"]
---

# D132: The main classes leave a method-bivariance gap

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

2026-11-21. Mini `Issue<in out T, in out R>` is invariant, and so is the
generated main class, but TypeScript checks a method's parameters
bivariantly. A structural type with a wider residue, such as
`{ handle(residue: unknown): unknown }`, therefore accepts a main
`Issue<T, Config>`, and `view.handle("not a config")` type-checks, then
leaves the issue holding a string as its `Config`. The variance annotation
can't close it, since it governs only instantiations of the class itself.
The fix belongs in gen-main (emitting writers in a form checked
contravariantly), not in this package, and is tracked under
[#98](https://github.com/ben-laird/sekhmet/issues/98). Until then the docs
say to pass the class, not a structural view, and the mini free functions,
which take the class, have no such gap.

_Accepted by the owner, 2026-11-21: TypeScript makes this trade for every
writable type (`Map.set`, arrays), so no gen-main fix is planned and the gap
is documented. The mini functions do have a gap: a `Struct` view whose
`state` is widened to a plain, covariant `Enum` fits an `Issue` of the wider
residue, with no method in it (found 2026-11-30). The rest of #98 closed
with enum's slots ([enum
4](D0108-enums-are-immutable-slots-change-98.md))._

