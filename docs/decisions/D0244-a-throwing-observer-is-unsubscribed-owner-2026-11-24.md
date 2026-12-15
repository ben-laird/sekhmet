---
id: D244
title: 'A throwing observer is unsubscribed (owner, 2026-11-24)'
status: accepted
date: 2026-11-24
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
aliases: ["nun P11"]
---

# D244: A throwing observer is unsubscribed (owner, 2026-11-24)

_Owner-decided._ The prototype first kept a throwing observer subscribed.
The owner decided that it is unsubscribed:

- **Every observer runs in `catchUnwind`** (`channel({ panics })` gives the
  runtime), so a throw is reported once through the runtime's hook.
- **Its subscription ends with `Ended(Panicked(payload))`,** holding what
  was thrown, and it hears nothing further. The other observers still hear
  the signal. An observer that throws while handling a terminal keeps that
  terminal as its status: the terminal ended it first, and the first end
  wins.
- **The kernel does the same** for an observer attached directly through a
  receiver's params: it is detached after its first throw.
- **A throwing mapping or predicate inside a combinator** delivers
  `Panicked(payload)` downstream (P21).
- Every combinator runs under its source's runtime (`merge`: under
  `self`'s).

