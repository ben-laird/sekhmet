---
id: D173
title: '`sendFrom`: sending from a narrowed snapshot'
status: accepted
date: 2026-11-21
decision-makers: []
scope: machine
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["machine#6"]
---

# D173: `sendFrom`: sending from a narrowed snapshot

`sendFrom({ state, event })` infers the snapshot's kinds from its narrowed
type, and accepts only an event every one of those kinds accepts
(`AcceptedByAll`). The machine takes it only if it still holds that very
snapshot (by identity) when the event's turn comes; otherwise it is `Stale`.
It is the typed, compare-and-swap form of `send`.

