---
id: D136
title: 'Enum unwraps and transforms are named after their variant (owner decided, 2026-11-30)'
status: superseded
date: 2026-11-30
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
aliases: ["issue#23"]
---

# D136: Enum unwraps and transforms are named after their variant (owner decided, 2026-11-30)

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164): the API it names is removed._

The variant-name rule now covers predicates, unwraps and transforms too
(the patterns skill, "A variant has one name", #110), with no aliases (pre-1.0):

- **`IssueState`'s unwraps:** `expectResidue`, `unwrapResidue`,
  `residueOr` and `residueOrElse` become `expectHandled`, `unwrapHandled`,
  `handledOr` and `handledOrElse`; `expectValue`, `unwrapValue`, `valueOr`
  and `valueOrElse` become `expectUnhandled`, `unwrapUnhandled`,
  `unhandledOr` and `unhandledOrElse`.
- **`Attempt`'s transforms:** `mapErr` and `inspectErr` become `mapFailed`
  and `inspectFailed`, since the variant is `Failed`, not `Err`. Its bare
  `map`, `inspect`, `expect` and `unwrap` read the residue of either handled
  variant, as `Option`'s read `Some`, and stay bare.
- **`Attempt` gains `alreadyHandled()` and `handled()`,** each `Some` of
  its own variant's residue, so every variant that holds a value has its
  accessor.
- **`Attempt`'s `residue()` stays.** It reads either handled variant's
  residue, the accessor that pairs with `isResolved`/`isResolvedAnd` and
  with the bare unwraps, and it is what a caller that doesn't care which
  attempt handled the issue reads (the root `tests/` and the compat-smoke
  probe do). `alreadyHandled` and `handled` are for the caller that does.
- **`Issue` keeps its own names** (`value`, `residue`, `expectResidue`,
  `unwrapValue`, `residueOr`, …), as decision 22 kept its accessors: an
  issue is a `Struct` whose state switches in place, not an enum. _Superseded
  by [24](D0137-issue-reads-the-same-as-issuestate-owner-decided-2026-11-30.md)
  the same day._

