---
id: D248
title: '`let` is exported under its own name'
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
aliases: ["nun P15"]
---

# D248: `let` is exported under its own name

_Replaced by the owner (2026-12-14, #373): renamed `through`, declared and
exported under one name (R34)._

`let` can't be a binding's name, so the mini function is declared as `letIn`
and exported as `let`; a mini import renames it
(`import { let as apply }`). The main method is `.let(fn)`.

