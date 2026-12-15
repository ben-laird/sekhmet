---
id: D20
title: Effect bodies are synchronous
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
aliases: ["atum P10"]
---

# D20: Effect bodies are synchronous

_Replaced by the owner (2026-12-14, #373): a body that returns a thenable
panics with `atum/AsyncEffect`, as the store's `atum/AsyncRecipe` (S19) and
seshat's `seshat/AsyncBody` do (P35)._

The body is wrapped so `catchUnwind` never adopts a returned promise; a
promise an effect returns is not awaited.

