---
id: D172
title: A terminal state is a row with no handlers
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
aliases: ["machine#5"]
---

# D172: A terminal state is a row with no handlers

A state kind whose `A` entry is `never` has the row `{}`, and every event
sent to it is `Unhandled`. `Terminal<M>` names those kinds, and
`isTerminal()` says whether the current state is one.

- **Alternative:** an explicit `final` marker, or a machine that refuses all
  later sends with its own `Finished` rejection.

