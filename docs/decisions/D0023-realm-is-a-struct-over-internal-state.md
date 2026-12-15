---
id: D23
title: '`Realm` is a `Struct` over internal state'
status: accepted
date: 2026-12-12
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
aliases: ["atum P13"]
---

# D23: `Realm` is a `Struct` over internal state

Like nun's `Receiver` over `ReceiverParams`, which no public path exports;
the private-type-ref is owner-accepted (2026-12-12). Since #11's one-run doc
lint, a type from a sibling package no longer counts as private, so the one
entry left is `Realm`'s `RealmState`, allowlisted until #342 in
`scripts/ci/src/readiness/allowlisted.ts`.

