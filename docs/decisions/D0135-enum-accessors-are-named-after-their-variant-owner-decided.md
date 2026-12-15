---
id: D135
title: 'Enum accessors are named after their variant (owner decided, 2026-11-30)'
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
aliases: ["issue#22"]
---

# D135: Enum accessors are named after their variant (owner decided, 2026-11-30)

_Superseded by [25](D0138-an-issue-has-no-state-owner-2026-12-02.md) (2026-12-02, #164): the API it names is removed._

An enum's accessor is the camelCase of the variant it reads, as
`Result`'s `ok` and `err` are (the patterns skill, "Every enum is structured like
`Option` and `Result`", #110). `IssueState`'s `value` and `residue` become
`unhandled` and `handled`, and `Attempt`'s `error` becomes `failed`, with no
aliases (pre-1.0). The unwraps keep their forms (`expectResidue`,
`unwrapValue`, …), and `Attempt`'s `residue`, which reads either handled
variant, stays. `Issue`'s own `value` and `residue` are not an enum's
accessors and stay too. _The unwraps' names were superseded by
[23](D0136-enum-unwraps-and-transforms-are-named-after-their-variant.md)
the same day, and `Issue`'s own names by
[24](D0137-issue-reads-the-same-as-issuestate-owner-decided-2026-11-30.md)._

