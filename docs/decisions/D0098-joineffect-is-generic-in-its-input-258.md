---
id: D98
title: '`joinEffect` is generic in its input (#258)'
status: accepted
date: 2026-12-02
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#10"]
---

# D98: `joinEffect` is generic in its input (#258)

`joinEffect<I, T, E, WaiterI = unknown>(self: Fiber<I, T, E>): Effect<WaiterI,
T, FiberError<E>>`, in mini and in main's function; main's method is
`joinEffect<WaiterI = unknown>(): JoinedEffect<T, E, WaiterI>`. It was
`Effect<void, …>`, so it fitted no chain that reads an input:
[decision 6](D0094-success-and-failure-are-generic-in-everything-220.md) moved
`Success` and `Failure` to a generic input, and this is the same change to the
last effect the package builds that reads nothing. The fiber's own input `I` was
given when it was forked, and has nothing to do with the waiter's. The new
parameter comes last, so an explicit `joinEffect<I, T, E>(fiber)` still means
what it did.

**What stops compiling is what decision 6 stopped for `Success`:** where the
waiting effect's inferred type decides the input, it is now `unknown` and not
`void`. That is the left side of main's `zip` with a right side declared
`Effect<void, …>`; main's `andThen` and `orElse` with an explicit value or error
but no input (`andThen<number>(() => voidStep)`); a `let`, an array or a `Map`
whose type is inferred from it and that is later given an `Effect<void, …>`; and
a value of type `JoinedEffect<T, E>`, or an implementation of `joinEffect`, made
from an `Effect<void, …>`. Each is fixed by naming the input:
`joinEffect<void>()`, `JoinedEffect<T, E, void>`.

Alternatives ruled out:

- _`Effect<unknown, …>`, not generic:_ the same calls stop, and there is no type
  argument to fix them with.
- _Generic, with `void` as its default:_ stops none of those calls but
  implementations of `joinEffect`, and fits where the input is expected of it
  (`readsConfig.andThen(() => fiber.joinEffect())`). A stored one, one with an
  operator after it (`fiber.joinEffect().map(f)`) and one that comes first in a
  chain are still `void`, so half the bug stays.

