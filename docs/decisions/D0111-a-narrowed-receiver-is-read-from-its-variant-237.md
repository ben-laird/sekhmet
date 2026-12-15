---
id: D111
title: 'A narrowed receiver is read from its variant (#237)'
status: accepted
date: 2026-12-02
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
aliases: ["enum#7"]
---

# D111: A narrowed receiver is read from its variant (#237)

_Decided by the owner on 2026-12-02. It removes part of
[decision 6](D0110-main-infers-as-mini-does-237.md)'s "Mini first"._

- **The rule:** no member exists only for the compiler. A type describes the
  values a program holds at runtime, and `Result`'s `"~types"` was declared on
  the class with no value ever having it (editors still listed it in
  completions). It and the `SelfResult` alias built on it, with enum core's
  `Weak`, are deleted; `and`, `andThen`, `or` and `orElse` take
  `self: Result<T, E>` again (with `Erased` where decision 6 put it), and
  gen-main reads the plain receiver only.
- **What it costs:** a receiver a predicate narrowed to one variant is read
  position by position from that variant, in mini and main alike, and so is
  one `isOkAnd` or `isErrAnd` narrowed. With `found` and `missed` each a
  `Result<number, NotFound>`:
  - **After `isOk`,** the `Ok` value's type is taken for the error too. Any
    error a next step names is rejected, even the receiver's own
    (`found.and(Err(new NotFound()))`: TS2345, `Result<never, NotFound>` isn't
    a `Result<never, number>`), though the `Ok` has no error, and
    `found.andThen((n) => Ok(String(n)))` is a `Result<string, number>`.
  - **After `isErr`,** the error's type is taken for the value. Any value a
    fallback names is rejected, even the usual default of the receiver's own
    type: `missed.or(Ok(0))`, `missed.orElse(() => Ok(0))`, and in mini
    `or(missed, Ok(0))`. A next step of its own error still follows
    (`missed.andThen(() => Err(new NotFound()))` is a
    `Result<never, NotFound>`).
  - **In generic code,** `isOk(first) ? and(first, next) : undefined` never
    compiles, even when `next: Result<U, E>` shares `first`'s `E`: the
    narrowed `T` is taken for `E`.

  This is accepted. It is pinned in `receivers.test.ts` (mini),
  `joint-methods.test.ts` (main) and `infers-as-mini.test.ts` (both forms
  reject alike). Two ways past it, each in both forms:
  - **Name the types.** Mini's functions take theirs as `<T, E, U>` (`and`,
    `andThen`) or `<T, E, F>` (`or`, `orElse`), main's methods the method's own
    first, then the receiver's: `and<U, SelfE>`, `andThen<U, SelfE>`,
    `or<F, SelfT>`, `orElse<F, SelfT>`. After `isOk`:
    `and<number, NotFound, never>(found, Err(new NotFound()))` in mini,
    `found.and<never, NotFound>(Err(new NotFound()))` in main. After `isErr`:
    `or<number, NotFound, never>(missed, Ok(0))` in mini,
    `missed.or<never, number>(Ok(0))` in main. In generic code:
    `and<T, E, U>(first, next)` in mini, `first.and<U, E>(next)` in main.
  - **Annotate the receiver back to the whole `Result`:**
    `const whole: Result<number, NotFound> = found;`, then `and(whole, …)` or
    `whole.and(…)`. A `Result` isn't a union, so the assignment doesn't narrow.
- **What breaks, checked on released main** (enum 0.13.2, main at 12c5ff51, by
  probe, 2026-12-02): only main's methods. Mini rejected every call above
  there already. On a main receiver these compiled there and are now
  rejected: after `isOk`, `and` and `andThen` to any error (another or its
  own); after `isErr`, `or(Ok(0))`, `orElse(() => Ok(0))` and
  `orElse((e) => Ok(e.id))`; after `isOkAnd`, `andThen` to any error; after
  `isErrAnd`, `or(Ok(0))` and `orElse` to a value; and generic
  `first.isOk() ? first.and(next) : undefined`. Main read `E` through `err()`
  and `T` through `ok()` there (gen-main's `readers`, real members), so after
  `found.isOk()`, `found.andThen((n) => Ok(String(n)))` was a
  `Result<string, never>`; it is now a `Result<string, number>`. Main now
  infers what mini does. A fallback of another value after `isOk`
  (`found.or(Ok("a"))`) and another error after `isErr`
  (`missed.and(Err(new Denied()))`) were rejected there too, rightly.
- **What it closes:** enum core's `isolate` and `eliminate` now narrow a mini
  and a main receiver to types that infer alike, so that half of decision 6's
  known gap is gone. Mini's `…And` guards still narrow a main receiver apart
  from a mini one (decision 6, "Known gap").
- **Kept:** `Erased`, so a union of receivers may disagree on a type the
  function doesn't use (`Result`'s `and` and `or`, `Option`'s `and`); without
  it those unions are rejected.
- **Under review separately:** how a predicate narrows a receiver at all.

_Implemented 2026-12-02 (#237)._

