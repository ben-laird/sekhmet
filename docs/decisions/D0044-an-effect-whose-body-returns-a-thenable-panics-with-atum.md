---
id: D44
title: 'An effect whose body returns a thenable panics with `atum/AsyncEffect` (owner, 2026-12-14, #373; replaces P10)'
status: accepted
date: 2026-12-14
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
aliases: ["atum P35"]
---

# D44: An effect whose body returns a thenable panics with `atum/AsyncEffect` (owner, 2026-12-14, #373; replaces P10)

P10 left a promise an effect's body returned unawaited, so an `async`
body failed silently: it stopped tracking at its first `await` (only the
reads before it count as the run's reads), and a throw after it was
lost, never reaching the realm's boundary or the effect's `ended`. The
rest of the repo refuses an async body loudly: seshat's `transact`
panics with `seshat/AsyncBody`, and a store update's recipe with
`atum/AsyncRecipe` (S19).

Now an effect follows S19 exactly. Once the body returns, atum reads
`then` off what it returned, once, through `Reflect.get` (a throwing
getter counts as no thenable). On a thenable it first hands a native
promise a rejection handler through `Promise.prototype.then` captured at
load, whose brand check leaves a foreign thenable alone, so no rejection
escapes unhandled and none of the caller's methods is called; then it
panics with `atum/AsyncEffect`. The check is internal `src/thenable.ts`,
shared with the store's update. The panic is raised inside the run, so
the effect's own boundary catches it as it catches a body's synchronous
throw: that effect ends `Panicked`, reported once, its reads stand as a
throwing body's do, and the flush and its siblings carry on. A first
run inside `effect(...)` (P5) panics the same way, and `effect` returns
an effect already ended. An eager memo's compute runs through its
memo's cell, not this path, so a compute returning a promise is still
cached as its value.

