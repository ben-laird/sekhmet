---
id: D241
title: The views' encapsulation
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
aliases: ["nun P8"]
---

# D241: The views' encapsulation

_Confirmed by the owner (2026-12-14, #373), as amended and superseded below._

- **The node** keeps everything in `#private` fields.
- **`Sender`** holds only a `#deliver` function and its lifetime, both
  `#private`.
- **`Receiver`** is a `Struct` (which `gen-main`'s `construct: "params"`
  needs), so its params are reachable through `getStructParams`. They are
  read capabilities only (`observe`, its lifetime, the panic runtime), so a
  receiver never leads back to the node's write side: capabilities attenuate
  and never amplify.
- Both constructors are public: a sender over your own sink, or a receiver
  over your own source, grants nothing the caller didn't already have.
  _Superseded in part by D9 (2026-12-08): `observe` and the closer are
  keyed by symbols no public module exports, so `subscribe` is the one way
  in._ _And by R32 (2026-12-13, #357): F1 showed a receiver did lead back
  to its node's write side; its params are now one sealed box, and the
  `Receiver` constructor takes only params nun made._

