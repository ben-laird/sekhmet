---
id: D276
title: '`seshat/ForeignContext` is reserved, not raised by the core'
status: accepted
date: 2026-12-14
decision-makers: []
scope: seshat
issues: []
changes: []
resolves: []
supersedes: [D274]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["seshat#10"]
---

# D276: `seshat/ForeignContext` is reserved, not raised by the core

_Decided by the owner on 2026-12-12 (#345). Implemented 2026-12-12._

The core no longer checks that a context is an `instanceof
TransactionContext`. A context is a `Struct` of closures, so one made by
another copy of seshat works as it is: `transact` and `current` call its own
closures. The code `seshat/ForeignContext` is reserved for a future adapter
that takes both a context and a transaction, where the two can disagree;
the core never raises it.

