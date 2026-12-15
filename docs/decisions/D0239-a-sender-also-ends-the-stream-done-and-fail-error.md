---
id: D239
title: 'A sender also ends the stream: `done()` and `fail(error)`'
status: superseded
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D189, D190]
amends: []
amended_by: []
tags: []
aliases: ["nun P6"]
---

# D239: A sender also ends the stream: `done()` and `fail(error)`

_Superseded by D2 and D3 (2026-12-08): `fail` is gone._

The sketch's sender could only `send` and `close`, so nothing could deliver
the stream terminals `Done` and `Failed`. `done()` (the producer finished)
and `fail(error)` (it failed) end the stream without ending the sender's
lifetime; `close()` severs the connection and ends it.

