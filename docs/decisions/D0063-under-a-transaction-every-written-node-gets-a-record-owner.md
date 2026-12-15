---
id: D63
title: 'Under a transaction, every written node gets a record (owner, confirmed 2026-12-14, #373)'
status: accepted
date: 2026-12-14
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
aliases: ["atum S18"]
---

# D63: Under a transaction, every written node gets a record (owner, confirmed 2026-12-14, #373)

Outside a transaction only a node read through a view has a record (S5).
Inside one that is not enough: a node with no record, copied by an
update, has no lineage to roll back, so a view first read inside the
transaction would get a record for the tentative copy and, after a
rollback, keep reading the data the rollback undid (found while building
store phase 2; the scenario "a view first read inside an aborted transaction
reads the old data after" pins it). So under a transaction, prepare gives
each written node with no record a new one, registered for its base at
apply, and its move enlists like any other. The cost is one empty record
per written node, only inside transactions. A row pushed inside a
transaction that aborts has no node to go back to: its view, if one was
read, keeps the row's last data, as a view of a removed row does.

