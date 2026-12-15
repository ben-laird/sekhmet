---
id: D194
title: '`stamp` returns a generic function (supersedes P14''s typing)'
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
aliases: ["nun D7"]
---

# D194: `stamp` returns a generic function (supersedes P14's typing)

`stamp({ scheduler })` takes no type parameters and returns
`<P, R>(source: Receiver<P, R>) => Receiver<Envelope<P>, R>`, so the payload
and end types are inferred where it is applied. Main's is hand-written,
returning a main `Receiver`, and exported at `@sekhmet/nun/receiver` (R8).

