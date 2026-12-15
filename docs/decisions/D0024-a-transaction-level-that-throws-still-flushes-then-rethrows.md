---
id: D24
title: '~~A transaction level that throws still flushes, then rethrows~~'
status: superseded
date: 2026-12-12
decision-makers: []
scope: atum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D27]
amends: []
amended_by: []
tags: []
aliases: ["atum P14"]
---

# D24: ~~A transaction level that throws still flushes, then rethrows~~

_Superseded by P17 (2026-12-13): a throwing `batch` rolls its writes back,
then rethrows._

Owner decision (2026-12-12), interim. A `batch` (or any transaction level)
whose body throws flushes its queued effects in a `finally`, as Solid does,
when it is the outermost level, then the throw propagates. Once seshat
drives atum's batch (#345, phase 6), a throwing body rolls its writes back
instead, superseding this. The public docs say only that the batch's effects
still run if its body throws, and that this will become a rollback.

