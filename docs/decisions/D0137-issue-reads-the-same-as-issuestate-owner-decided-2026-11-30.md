---
id: D137
title: '`Issue` reads the same as `IssueState` (owner decided, 2026-11-30)'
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
aliases: ["issue#24"]
---

# D137: `Issue` reads the same as `IssueState` (owner decided, 2026-11-30)

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164)._

`Issue` is not an enum, but its readers and unwraps mirror its state's, and
two names for one reading made the pair harder to learn. So `Issue` takes
`IssueState`'s variant names, with no aliases (pre-1.0):

- **Accessors:** `value` and `residue` become `unhandled` and `handled`.
- **Unwraps:** `expectResidue`, `unwrapResidue`, `residueOr` and
  `residueOrElse` become `expectHandled`, `unwrapHandled`, `handledOr` and
  `handledOrElse`; `expectValue`, `unwrapValue`, `valueOr` and
  `valueOrElse` become `expectUnhandled`, `unwrapUnhandled`, `unhandledOr`
  and `unhandledOrElse`.
- **Transforms:** `inspectResidue` becomes `inspectHandled`, and the bare
  `inspect`, which looks at the value while unhandled, becomes
  `inspectUnhandled`. An issue has no primary variant whose transforms stay
  bare, as `Option`'s `Some` does, so both sides take their variant's name.
  _The owner settled `inspect`'s name on #231, 2026-11-30._
- **Unchanged:** the `value` field of `issue({ value, … })`, which names
  what the issue is built from rather than reading a variant, and
  `handle(issue, residue)`, an operation. `Attempt`'s `residue()` stays: it
  spans both handled variants (the patterns skill, "A helper may span variants").

