---
id: D273
title: The rollback reason is an enum
status: accepted
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["seshat#7"]
---

# D273: The rollback reason is an enum

_Implemented 2026-12-12; confirmed by the owner on 2026-12-12 (#345)._

`RollbackFailedInfo.reason` says why the failed rollback ran:
`RollbackReason` is `Aborted(err)` (the body returned `Err`) or
`Panicked(payload)` (it threw; an async body's payload is its
`seshat/AsyncBody` panic). It is structured like `Option`, with a generated
main (`@sekhmet/seshat/rollback-reason`); `Panicked` follows the repo's rule
for an enum's own panic terminal (an `unknown` payload). Both payloads are
`unknown`, since a caught panic's info isn't typed at the catch site. The
root exports the class but not the constructors, so `Panicked` doesn't read
as `Outcome`'s beside `@sekhmet/panic/outcome`.

