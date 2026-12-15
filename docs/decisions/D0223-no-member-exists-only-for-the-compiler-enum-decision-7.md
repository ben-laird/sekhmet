---
id: D223
title: No member exists only for the compiler (enum decision 7)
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
aliases: ["nun R6"]
---

# D223: No member exists only for the compiler (enum decision 7)

`Receiver` and `Signal` had declared a type-only `"~types"` member, so their
value and end types could be read without mixing the payloads of `Next` and
`Ended`. Enum's decision 7 (2026-12-02) retired such members: a type
describes the values a program holds at runtime.

- **`Receiver`'s is gone.** `ReceiverValue` and `ReceiverEnd` (which
  `merge`'s signature names) read the types from a real member, the
  receiver's async iterator (`Values<T, R>`, whose `next` yields `T` and
  whose `ended` holds `R`).
- **`Signal`'s is gone too (owner, 2026-12-08).** Without it, a mini
  function applied to a main `Signal` (`inspect(signal, …)` on what a main
  `subscribe` hands out) couldn't infer `T` and `R` from `self:
  Signal<T, R>`: main's struct holds main payloads (gen-main's
  `payloads`), so TypeScript infers through the union of variants and
  mixes `Next`'s value with `Ended`'s outcome. The owner chose that cost
  over the phantom. Since #326 a mini function infers from a main signal
  anyway, an object payload included (`inspect(signal, (hit) => hit.id)`
  on a main `Signal<Hit>`), through a second overload that reads the
  signal from a real member; see the note below.

_2026-12-09 (#326):_ the cost was worse than it read: `T`'s candidates
were `Next`'s value and `Ended`'s main `Outcome`, and which won followed
TypeScript's type ids, so a `number` payload inferred and an object
payload failed (TS2345, with the callback's parameter an `Outcome`). Each
of mini `Signal`'s fifteen `self`-first functions (`map`, `mapEnded`,
`inspect`, `inspectEnded`, `ended`, the four predicates, and the six
unwraps) now has a second overload, `<S extends Signal<unknown,
unknown>>(self: S, …)`, whose types come from `SignalValue<S>` and
`SignalEnd<S>`. They read the variant from the struct params, a real
member, so no compiler-only member returns (enum decision 7). The first
overload is unchanged, so explicit type arguments and generic signals
still pick `T` and `R`; a bare-`S` receiver isn't a method receiver, so
gen-main leaves the second overload off main, as for enum decision 9's
`match`. The constructors take no signal, so they're unchanged.

