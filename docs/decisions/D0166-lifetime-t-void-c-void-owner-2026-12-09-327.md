---
id: D166
title: '`Lifetime<T = void, C = void>` (owner, 2026-12-09, #327)'
status: accepted
date: 2026-12-09
decision-makers: []
scope: lifetime
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["lifetime#5"]
---

# D166: `Lifetime<T = void, C = void>` (owner, 2026-12-09, #327)

A lifetime with no value and no cause is written `Lifetime`, and ends with
`end()`. Before, `end(cause: C)` always took its argument, so a lifetime
whose cause was `undefined` was ended with `end(undefined)`; nun's views
(senders, receivers, subscriptions), all `Lifetime<undefined, undefined>`,
showed it most.

- **Both type parameters default to `void`.** TypeScript lets a caller drop
  a trailing `void` parameter, even one reached through a type parameter,
  so `end()` compiles on a plain `Lifetime` and on a `Lifetime<Db>`. Biome's
  `noConfusingVoidType` allows `void` as a type argument.
- **`void` says what the runtime holds:** no value, and no reason given for
  the end.
- **It stays safe:** only `undefined` is assignable to `void`, so a
  `Lifetime<Db, string>` isn't a plain `Lifetime`, and writing `Lifetime`
  where a value-carrying one was meant fails to compile.
- **Ruled out:** an `EmptyLifetime` alias, a second name for the same type
  ("empty" also reads as "no cleanups" or "already ended"); and both the
  defaults and an alias.
- **Out of scope:** defaults on `Resource`, `Cleanup` and `EndReport`.
- **Still open:** letting `end()` drop a cause that merely admits
  `undefined` (`Lifetime<Db, string | undefined>`).
- **`using` is unchanged.** A plain lifetime's dispose cause would be
  `undefined`, which the constructor reads as "none given", so `using` on a
  plain root, or on a plain child adopted into a plain parent, still panics
  with `lifetime/NoDisposeCause`. One adopted with a `fromParent` into a
  parent that has a dispose cause disposes as before.
- **Pinned** in `lifetime.test.ts`.

