---
id: D257
title: 'The `Panic` class lives in primordials (#164)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: panic
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["panic#3"]
---

# D257: The `Panic` class lives in primordials (#164)

_Decided by the owner on 2026-11-30 (#164, "Layering"). Implemented
2026-11-30._

`Panic`, `panic` and `panicWithoutCause` live in `@sekhmet/primordials/panic`,
and `@sekhmet/panic` re-exports them, so nobody's imports change.

- **Why: Rust's layering.** `panic!` is in `core`; `catch_unwind` and the hook
  are in `std::panic`. Primordials can panic; the panic package handles
  panics. A package below this one, enum first, can then panic with the class
  every boundary recognizes.
- **What moved:** the class, `panic`, `panicWithoutCause`, their two source
  types, and the private UUID generator. The class draws its id and timestamp
  when constructed; the module does nothing when loaded, so it stays safe at a
  Worker's module scope.
- **What stayed:** everything that handles a panic. `asPanic`, the runtime and
  its hook, `PanicHookFailure` and `isPanicHookFailure` (its brand is a private
  subclass, per copy of this package), the registry and `Outcome`. `isPanic`
  stays private here: it reads the class's public `id` getter with the value
  as receiver, and the getter's private field does the check, so the class
  needed no new export _(superseded by [decision 4](D0258-a-panic-is-recognized-across-copies-270.md): it is `instanceof Panic`)_.
- **Ruled out:** a dependency-free `@sekhmet/panic/core` entrypoint (enum would
  depend on panic and panic on enum, and `deno publish` refuses the circular
  package dependency), a new package for the catching half (most users'
  imports would change), and leaving enum's plain throws to the boundary
  (#164's decision 6 would fail outside one).
- **Two copies, measured again** (2026-11-30, the script that measured
  decision 1):

  | Loaded                                | A, B, A: reports by A, by B | Six alternating: A, B | Wrappers nested |
  | ------------------------------------- | --------------------------- | --------------------- | --------------- |
  | Before wrapping (0.5.0)               | 1, 1                        | 1, 1                  | none            |
  | Wrapping, class in the panic package  | 2, 1                        | 3, 3                  | 6               |
  | Class in primordials, one primordials | 1, 1                        | 1, 1                  | none            |
  | Class in primordials, two primordials | 2, 1                        | 3, 3                  | 6               |

  The single-copy row is the point: two versions of the panic package share
  their panics as long as they share a primordials. A panic package before
  0.6.0 has a class of its own, so its panics are wrapped (checked with the
  published 0.5.0).
- **It ships as a patch, primordials 0.1.1**, which the published `^0.1.0`
  accepts, so a fresh resolution loads one copy.
- **A lockfile can still hold two.** Deno keeps a locked `^0.1.0` at 0.1.0 and
  resolves a new `^0.1.1` to 0.1.1 beside it (checked with a hand-locked
  `@std/internal`). Then structs don't cross either: with enum and vow on
  0.1.0 and panic on 0.1.1, the main `catchUnwind` fails with `Cannot read
  properties of undefined (reading 'variant')`. So everything that depends on
  primordials is released with it: enum gets a patch and vow a minor, so panic
  0.6.0 asks for versions of them that ask for `^0.1.1`, and effect, job and
  workflow get minors. The minors are the owner's (2026-11-30): those packages'
  ranges start asking for an incompatible 0.x version, of enum (vow) or of panic
  (effect, job and workflow). An app that updates only some of its sekhmet
  packages under an old lockfile can still mix the two. From 0.1.1 on, copies
  of primordials share the struct key and read each other's structs
  ([primordials' decision 1](D0264-copies-of-the-package-share-struct-s-key-164.md)),
  so only a mix with 0.1.0 fails. The table above is unchanged by that (measured
  again): `Panic` is still one copy's class _(superseded by
  [decision 4](D0258-a-panic-is-recognized-across-copies-270.md): its last row is 1, 1 and
  no wrapper from 0.1.2 on)_.

