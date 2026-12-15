---
id: D198
title: Only `subscribe` reaches a receiver's node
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
aliases: ["nun D9"]
---

# D198: Only `subscribe` reaches a receiver's node

A receiver's way to observe its node and the end its close delivers are
keyed by symbols only nun's own modules import (`ReceiverParams[OBSERVE]`
and `[CLOSED]`). Userland can read neither, so `subscribe` is the one
public way in, a new combinator is an `operator`, and a view's closer is
the one nun fixed when it built the view (F7). (Reflection on the params'
symbols still reaches them; the keys hide, they don't seal.) _Superseded
by R32 (2026-12-13, #357): the keys are gone, and a receiver's params are
one sealed box._ The rest of the layout stays: two `channel()`s,
mini's under `receiver/mini`, and `let` exported as `let`. _`let` is
`through` since R34 (2026-12-14, #373)._

