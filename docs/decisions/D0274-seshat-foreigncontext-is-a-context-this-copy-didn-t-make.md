---
id: D274
title: ~~`seshat/ForeignContext` is a context this copy didn't make~~
status: superseded
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D276]
amends: []
amended_by: []
tags: []
aliases: ["seshat#8"]
---

# D274: ~~`seshat/ForeignContext` is a context this copy didn't make~~

_Superseded by [decision 10](D0276-seshat-foreigncontext-is-reserved-not-raised-by-the-core.md)._

_Implemented 2026-12-12; removed 2026-12-12._

The design names the code without saying when it fires, and the core has no
call that takes both a context and a transaction. As first built,
`transact` and `current` panicked with it when the value passed as a
context wasn't an `instanceof TransactionContext` from this copy of seshat:
a forgery only untyped code can pass, or a context from another copy.

