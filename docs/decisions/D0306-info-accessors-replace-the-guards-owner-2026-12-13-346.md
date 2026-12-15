---
id: D306
title: 'Info accessors replace the guards (owner, 2026-12-13, #346)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: workflow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["workflow#8"]
---

# D306: Info accessors replace the guards (owner, 2026-12-13, #346)

`isTodoPanic`, `isUnimplementedPanic`, `isUnreachablePanic` and
`isInvariantPanic` are replaced by `todoInfo`, `unimplementedInfo`,
`unreachableInfo` and `invariantInfo`, each `(thrown: unknown) =>
Option<…Info>` with the main `Option` from `@sekhmet/enum/option`, since the
package has no main/mini split. Each recognizes the panic exactly as its
guard did (decisions 2, 5 and 7) and returns `Some` of the issue's value, or
`None`; none throws. The guards are removed, with no alias. The rule and its
reasons are [panic decision 9](D0263-a-panic-is-read-through-an-info-accessor-that-hands-out-a.md).

- **Mechanism:** the internal `isWorkflowPanic` became `workflowInfo`, which
  takes a type predicate per record (`isTodoInfo` and the rest, each
  `matchesShape` over the record's `InfoShape`), so the accessors need no
  cast.
- **Effect:** workflow depends on `@sekhmet/enum` too.
