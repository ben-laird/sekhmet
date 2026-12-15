---
id: D100
title: '`ask`, `mapInput` and `provide`: an effect''s input (#289)'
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
aliases: ["effect#12"]
---

# D100: `ask`, `mapInput` and `provide`: an effect's input (#289)

_Decided by the owner, 2026-12-02 (#289), from a prototype on
`proto/289-operators`._

**`ask()` is an effect that succeeds with its own input**,
`new Effect((input) => Ready(Ok(input)))`, so it costs what a `Success` does.
An effect that reads its dependencies starts from it and goes on with
`andThen`: `ask<Deps>().andThen(({ db }) => …)`. It is a function, not a
constant, so that it takes the input's type. The testing guide wrote one by hand
before.

**`mapInput(self, adapt)` is the general operator, and `provide(self, input)` its
simple case**, `mapInput(self, () => input)`. The name and the argument order are
those of `Recovery.mapInput` (`@sekhmet/breaker/recovery`, from
`@sekhmet/issue` until #164). `mapInput` can't be written
without `getStructParams` or an effect that reads its input; `provide` can, as
`Success(input).and(effect)`, which reads backwards, costs two steps, and widens a
literal (`mode: "on"` becomes a `string`).

**They cost one step.** Without the `Deferred` they cost none, but each calls into
the next, and about 9,000 nested overflowed the stack (it varies from run to run;
measured on Deno 2.9.8, default stack). The overflow doesn't crash the program:
the fiber ends `Panicked` with the `RangeError`.

**`provide` gives the whole input; there is no partial
`provide(effect, part): Effect<Omit<I, keyof P>, …>`.** Its types accept a part
whose field is optional and so may be missing, a misspelled field, and a class
whose getters a spread drops; `Omit` collapses a union input to its common
fields; generic code can't call it; and its body needs a cast, since TypeScript
can't see that `Omit<I, K> & P` is an `I`. `mapInput` with the rest annotated
does the same in one line, checked:
`effect.mapInput((rest: Omit<Deps, "db">): Deps => ({ ...rest, db }))`.

**Main's `mapInput` and `provide` infer as mini's do** (decision 5, and
[enum, decision 6](D0110-main-infers-as-mini-does-237.md)): gen-main lists them
as joint in `I`, since the receiver and `adapt`'s return, or the input given,
both supply it. Each is mini's signature with `self` as `this`:
`mapInput<U, SelfI = I, SelfT = T, SelfE = E>(this: mini.Effect<SelfI, SelfT, SelfE>, adapt: (input: U) => SelfI): Effect<U, SelfT, SelfE>`.
In the plain form the receiver fixed `I`, so main accepted an unannotated
literal mini rejects (`mapInput((url: string) => ({ url, mode: "on" }))`, whose
`"on"` widens to a `string`); now both reject it.

**Not added.** The prototype had three more:

- `inspectEffect(self, (value) => effect)`, which runs an effect and keeps the
  value, is left for later, after #237 merges: its parameters want joint
  inference, as `andThen`'s do.
- `inspectErrorEffect`, the same for a typed failure, is left out: the
  inspector's own failure would replace, and lose, the error it inspects.
- `flatten(self)`, `andThen(self, (inner) => inner)`, is left out: nothing needs a
  nested effect, and no doc or test nests one except by mistake.

