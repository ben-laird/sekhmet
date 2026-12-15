---
id: D107
title: 'Main''s `and`, `andThen`, `or` and `orElse` infer as mini''s do (#15)'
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
aliases: ["enum#3"]
---

# D107: Main's `and`, `andThen`, `or` and `orElse` infer as mini's do (#15)

_Decided by the owner on 2026-11-30. Superseded the same day by
[decision 5](D0109-the-receiver-decides-237.md), then in force again from 2026-12-01
([decision 6](D0110-main-infers-as-mini-does-237.md)):
main joins what mini joins. Its form is replaced there: the erased receiver,
`readers` and the plain overload are gone, and the receiver is mini's own. The
methods, the joining, the ruled-out unions and the costs of a typed `this`
still hold._

- **The rule:** a type parameter that both the receiver and the argument
  supply is inferred from the two together, in main as in mini. Main declares
  it as the method's own and the receiver as a typed `this`, through
  gen-main's `joint` list (`.claude/skills/patterns/reference.md`, "Joint type parameters"):
  `or<SelfT = T>(this: Option<SelfT>, optionB: mini.Option<SelfT>): Option<SelfT>`.
  So `None().or(Some(1))` is an `Option<number>` with no annotation, as in
  Rust.
- **Joint parameters:** `T` in `or` and `orElse`, and `E` in `Result`'s `and`
  and `andThen`. `Option`'s `and` and `andThen` share none with their
  argument, so their signatures stay plain, and they already infer as mini's.
- **A mismatch is still an error at the call:** `Some("a").or(Some(1))`, and a
  step that fails with one class followed by one that fails with an unrelated
  one, don't type-check. What TypeScript can join, it joins, as in mini: two
  literals of one primitive (so two string-literal errors become a union),
  `null` or `undefined` with anything, and two classes where one structurally
  fits the other (`class Missing extends Error {}` holds any `Error`
  subclass), which become the wider one. `or` and `orElse` join the values of
  a `Some` or an `Ok` the same way.
- **Ruled out: widening to unions** (`or<T, U>(…): Option<T | U>`), since a
  mistaken fallback would become a `T | U` that only fails later, where the
  value is used.
- **Ruled out: keeping the receiver's types exact** (chosen earlier the same
  day, then reversed). Rust leaves the parameter open until something
  decides it, and main and mini disagreed.
- **The joint parameters come last and default to the class's,** so an
  explicit type argument (`andThen<string>(…)`) means what it did.
- **The receiver erases the other parameters** (`Result<unknown, SelfE>`), so a
  union of `Result`s, such as a helper's `Ok` and `Err` arms, chains as it does
  in mini. Arms that disagree on the joint parameter itself are a mismatch.
- **`Result` infers `T` through `ok()` and `E` through `err()`** (`readers`).
  From the class, a `Result` narrowed by `isOk()` would take `E` from the `Ok`
  value's type, as mini's still does.
- **The cost:** a subclass that overrides a joint method repeats its
  signature, and a joint method pulled off its receiver
  (`const { or } = option`) can no longer be called or assigned to a typed
  function. `ReturnType<Option<number>["or"]>` is an `Option<unknown>`.
- **A subclass must not narrow a reader.** One that overrides `err()` to return
  fewer error types than the `Result` holds makes a joint method infer an `E`
  the value may not have. The type checker doesn't catch it.

