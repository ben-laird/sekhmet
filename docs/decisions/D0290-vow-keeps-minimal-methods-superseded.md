---
id: D290
title: Vow keeps minimal methods (superseded)
status: superseded
date: 2026-11-28
decision-makers: []
scope: vow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D291]
amends: []
amended_by: []
tags: []
aliases: ["vow#1"]
---

# D290: Vow keeps minimal methods (superseded)

_Superseded by [decision 2](D0291-a-main-vow-with-the-full-method-set-111.md) on
2026-11-28 (#111)._

`Vow` had no main form. Its package had only `src/mini`, and its root
re-exported the mini free functions (`map(vow, f)`, `wait(vow)`), so the
class carried no methods of its own beyond the `Enum` it extends. A main
`Vow` was left for later. This record's text is reconstructed from #111,
which names the decision it supersedes; the earlier decision itself was not
written down in the repository.

