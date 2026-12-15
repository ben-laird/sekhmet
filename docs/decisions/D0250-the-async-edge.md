---
id: D250
title: The async edge
status: superseded
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: [D192]
amends: []
amended_by: []
tags: []
aliases: ["nun P17"]
---

# D250: The async edge

_Confirmed by the owner (2026-12-14, #373), as amended and superseded below. The bounded edge is #372._

_Superseded in part by D5 (2026-12-08): the iterator yields values, not
signals, holds the end in `ended`, and a panic rejects the loop._

`Receiver` is async-iterable (`for await`). Each iterator subscribes when it
is made, buffers without bound (against a synchronous producer, the edge can
only drop or expand, and v1 has no buffer config), yields the terminal as a
value, then finishes. `break` closes its subscription. It never rejects.

