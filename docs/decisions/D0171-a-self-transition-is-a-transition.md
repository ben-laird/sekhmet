---
id: D171
title: A self-transition is a transition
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
aliases: ["machine#4"]
---

# D171: A self-transition is a transition

A handler that returns `Ok(state)` with the snapshot it was given is a
`Transition` whose `from` and `to` are the same snapshot. The machine does no
comparison of its own.

- **Why:** the handler decides; "no change" is a value equality the machine
  can't define for arbitrary enums. With no change notifications yet, nothing
  else depends on the distinction.
- **Alternative:** a self-transition settles as a distinct `Stayed` outcome,
  or is compared by identity and not reported; revisit with notifications.

