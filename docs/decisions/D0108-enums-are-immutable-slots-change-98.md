---
id: D108
title: 'Enums are immutable; slots change (#98)'
status: accepted
date: 2026-11-30
decision-makers: []
scope: enum
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["enum#4"]
---

# D108: Enums are immutable; slots change (#98)

_Decided by the owner on 2026-11-30._

- **The rule:** an enum value never changes, and a **slot** holds one and
  replaces it. `Option<out T>` and `Latch<out A, out I>` lose every in-place
  function and stay covariant; `OptionSlot<in out T>` and
  `LatchSlot<in out A, in out I>` have them. A clean break, with no aliases.
- **What it closes.** An in-place writer on a covariant type was unsound twice,
  with no cast: a widened view wrote the wrong type, and a narrowing went stale
  when a helper switched the value. A slot refuses the widening, its predicates
  are booleans, and `state()` hands out a snapshot no later write changes.
- **A shared value is safe too:** `find().getOrInsert(7)`, where `find` returns
  a shared `None`, made the next `find()` return 7. A slot replaces what it
  holds and never writes to it.
- **One slot class per enum that benefits.** A generic `Slot<V>` is ruled out:
  every slot would carry every enum's methods, `Slot` would depend on `Option`
  and `Latch`, and a slot of a main enum isn't a slot of a mini one. There is no
  `ResultSlot`, since Rust's `Result` has no method that writes a variant.
- **Invariance needs a field, not only `in out`.** TypeScript doesn't check a
  variance annotation between a subclass and its base, so with `in out` alone a
  main `OptionSlot<string>` fit a mini `OptionSlot<unknown>`. The params'
  `accepts`, never called, takes each type parameter as an input. It is
  required: while it was optional, a `Struct<{ state: Option<unknown> }>` view,
  which drops it, fit a mini `OptionSlot<unknown>` again. Every slot shares one
  function, so two slots compare by what they hold.
- **Ruled out: making `Option` itself invariant.** It cost 134 type errors
  across 10 packages and left stale narrowing open.
- **`Latch` stays an enum of its own,** distinct in meaning from `Either`: where
  something that switches stands, and what a `LatchSlot` hands out.
- **Return types:** a `LatchSlot` function that returned the latch it was given
  returns the slot it is given. `take`, `replace` and the `…Replace` functions
  return what the slot held, with no copy taken, since it can't change. In mini
  that is the very `Option` or `Latch`.
- **Compare snapshots by content.** Main wraps a mini value as main on each
  read, as main `Issue.state()` does, and a write puts a mini value in the slot.
  So in main, `slot.state() === slot.state()` is false, except while the slot
  holds a main value it was built from.
- **Accepted: the method view.** A hand-written structural type with a wider
  method parameter (`{ insert(value: unknown): unknown }`, or a `Struct` whose
  params declare `accepts` as a method) accepts a slot. TypeScript makes that
  trade everywhere, so it is documented and not closed (owner, 2026-11-21).
  Writing to a slot's params through `getStructParams` bypasses it too, as it
  does any `Struct`.
- **Exceptions.** `Vow` changes in place, once, from pending to resolved: only
  its resolver writes, so widening is safe, and `isResolved`'s narrowing never
  goes stale. `isPending` returns a `boolean`, since a narrowing to pending
  would ([vow 8](D0297-ispending-returns-a-boolean-244.md)). Effect's `FiberState` and `SchedulerState` still change in
  place ([#209](https://github.com/ben-laird/sekhmet/issues/209)).

