---
id: D227
title: 'nun''s own combinators record what they follow (owner, 2026-12-13, #344)'
status: accepted
date: 2026-12-13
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
aliases: ["nun R28"]
---

# D227: nun's own combinators record what they follow (owner, 2026-12-13, #344)

`merge` followed its other arms, and `switchLatest` and `mergeAll` each
inner, through the public `subscribe`, so those edges showed as anonymous
`Subscriber()`s: a merge's node read only its first arm.

- **An internal `follow({ source, into, observer })`** (`operate.ts`) is
  `subscribe` with the node its observer feeds, so the kernel records the
  link (R27). `merge` and the flattens use it, through `operate` with a
  `sinkOf` (`following`) that hands `start` the sink and the output node.
- **So a merge's sources are all its arms**, in the order it followed
  them, secondaries included, and each arm lists it as an `Operator`. A
  `switchLatest`'s sources are the outer stream and the newest inner: the
  inner it drops leaves both lists as its subscription closes. A
  `mergeAll`'s are the outer and each inner still live.
- **A user operator's edges stay plain** (confirmed by the owner (2026-12-14, #373), the
  design's question 5): a receiver an operator of yours subscribes to in
  `start` shows as a `Subscriber()` of it, since `OperatorSink` has no
  `follow`. A public `sink.follow(…)` can come when a user operator needs
  one; it would only add links, so it breaks nothing.

