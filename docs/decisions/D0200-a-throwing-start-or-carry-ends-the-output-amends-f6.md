---
id: D200
title: A throwing `start` or `carry` ends the output (amends F6)
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: [D196]
amended_by: []
tags: []
aliases: ["nun R1"]
---

# D200: A throwing `start` or `carry` ends the output (amends F6)

`operator` runs `start` and `carry` under the source's panic boundary. A
throw is reported once, and `operator()` returns a receiver that has
already ended with `Ended(Panicked(payload))`, having stopped hearing the
source. What `start` set up before the throw isn't released, so the docs
say `start` should subscribe last. A receiver ended this way has no close
value (`ReceiverParams[CLOSED]` is an `Option`), and an operator over it
carries the `None` on.

