---
id: D47
title: 'Writes go through a draft; three writer forms over one commit path (owner, 2026-12-13)'
status: accepted
date: 2026-12-13
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["atum S2"]
---

# D47: Writes go through a draft; three writer forms over one commit path (owner, 2026-12-13)

Writes go through a draft function, not Solid's path segments. The writer
has three forms, all over one commit path:

- `update(recipe)`: an Immer-style mutable draft, copy-on-write, so the
  old and new trees share what didn't change. The recipe returns `void`,
  and its return is ignored: replacing is `set`'s job.
- `set(next)`: a whole replace that skips any subtree whose identity
  didn't change (store phase 3).
- `reconcile({ value, key })`: a keyed replace for fresh server data,
  keeping matched rows' proxies (store phase 3).

Store phases 1 and 2 build `update`; `set` and `reconcile` aren't declared
until store phase 3 builds them.

