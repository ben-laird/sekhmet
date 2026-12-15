---
id: D247
title: '`stamp` counts per receiver'
status: accepted
date: 2026-12-08
decision-makers: []
scope: nun
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["nun P14"]
---

# D247: `stamp` counts per receiver

_Confirmed by the owner (2026-12-14, #373)._

_Its typing is superseded by D7 (2026-12-08)._

`stamp({ scheduler })` returns a combinator; each receiver it is applied to
counts `seq` from 0 on its own, and `time` is `scheduler.now()`. `unwrap` is
a main method only on a receiver of envelopes.

