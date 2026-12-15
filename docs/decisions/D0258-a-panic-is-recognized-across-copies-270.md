---
id: D258
title: 'A `Panic` is recognized across copies (#270)'
status: accepted
date: 2026-12-01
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
aliases: ["panic#4"]
---

# D258: A `Panic` is recognized across copies (#270)

_Decided by the owner on 2026-11-30 (#270, option 1: "Yes, let's recognize
panics across copies"). Implemented the same day, for primordials 0.1.2 and
panic 0.6.1._

Every panic carries a registered, versioned mark, `Symbol.for("@sekhmet/panic@1")`,
and `Panic` has a `Symbol.hasInstance` that reads it. So any copy's `instanceof
Panic` accepts any copy's panics, and so does everything that asks it: the
boundary's wrapping and report-once, `asPanic`, the default hook, and issue's
`fromPromise`.

- **Why:** npm and Bun load two copies of primordials whenever an app installs
  it directly beside another sekhmet package. `jsr add` makes an alias folder,
  and packages depend on each other under their `@jsr` names. With primordials
  0.1.1, a workflow panic was then not `instanceof` the app's `Panic`, a
  boundary wrapped the app's panics, and `fromPromise` settled one as an `Err`
  and reported nothing (measured 2026-11-30 on npm and Bun with the published
  packages).
- **It changes
  [primordials' decision 1](D0264-copies-of-the-package-share-struct-s-key-164.md)
  for `Panic` only.** That decision says `instanceof` and types stay each copy's
  own. Every other class's `instanceof`, and every type, still do.
- **A subclass keeps the ordinary prototype check.** It inherits the static
  `hasInstance`, which asks the mark only when `this` is `Panic` itself.
  `isTodoPanic` and the other `is…Panic` guards, and `isPanicHookFailure`, read
  their own class's private brand, as before, so they still know one copy
  _(superseded for `isPanicHookFailure` by
  [decision 5](D0259-panic-s-own-panics-carry-issues-and-the-default-hook-renders.md):
  it reads its cause issue's code, and crosses copies)_. _(Note, 2026-12-03:
  workflow's `is…Panic` guards moved the same way in #164's step 4, on
  workflow's own branch: they recognize a panic by its cause issue's code, so
  they cross copies too.)_
- **The mark is the copy's own brand check, not a flag.** It is a method that
  takes a value and says whether it holds that copy's private field. A flag
  would be inherited by `Object.create(Panic.prototype)` and read through a
  Proxy. `isPanic` on main refused both (decision 1), and still does;
  `instanceof` accepted both, and now agrees. The same goes for `Object.create(panic)`
  and for a structured clone or revived JSON object, which never had the mark.
- **A marked value must be an `Error` of this realm.** The symbol is shared by
  every realm of an agent, so without that check a panic from an iframe or
  `vm` would be recognized. Decision 1 makes it foreign, and code that gets a
  `Panic` may ask `instanceof Error` of it (the default hook does). This is the
  conservative choice, confirmed by the owner on 2026-12-01; the struct key, by
  contrast, does cross realms.
- **The private brand is tried first,** so this copy's own panics never read the
  mark. `instanceof Panic` never throws: a Proxy trap or forged mark that does
  is a miss. It may run a foreign Proxy's `get` and `getPrototypeOf` traps,
  which `isPanic` didn't; wrapping the value read it anyway.
- **It isn't a secret**, as the struct key isn't: code that sets out to forge a
  panic can.
- **The mark is on the prototype, put there by the first construction.** One
  hidden method costs an instance nothing, so a panic prints, compares, spreads
  and clones as before (Node's and Bun's inspection were diffed). Defining it
  at class scope would be simpler, but a static block is a side effect that
  stops tree-shaking: an unused `Panic` import cost 957 bytes minified in place
  of 0. `isolatedDeclarations` refuses a computed method.
- **`hasInstance` returns `boolean`, not a type predicate.** TypeScript then
  narrows as for any class: `unknown` to `Panic<any>`, a union to its `Panic`
  member, a subclass to itself. An inherited predicate would have narrowed
  every subclass to `Panic`. A value whose type names two copies' `Panic`s is
  narrowed to one of them though either may be there at runtime; types don't
  know about the mark.
- **What crosses:** `message`, `stack`, `name`, `cause`, `id`, `timestamp` and
  `check` (the getters are the panic's own class's), the metadata registry
  (keyed by `id`) and report-once (keyed by identity).
- **What doesn't:** the guards above, a direct call of one copy's getter on
  another's panic, and TypeScript's `Panic` types, whose private field is each
  copy's own. The owner left the guards for #276 (2026-12-01), which blocks
  publishing machine and breaker, the only other packages that call
  `isPanicHookFailure` _(done for `isPanicHookFailure` by
  [decision 5](D0259-panic-s-own-panics-carry-issues-and-the-default-hook-renders.md))_.
- **The published 0.1.1 has no mark.** Beside it, both copies behave as before:
  each recognizes only its own, and nothing crashes. Panic 0.6.0 doesn't read
  the mark, so its boundaries wrap the other copy's panics even when
  `instanceof` accepts them. Update the packages together.
- **Patches, not minors** (owner, 2026-12-01), though `instanceof Panic` now
  refuses Proxies and prototype look-alikes: boundaries already refused them,
  and the published `^0.1.1` and `^0.6.0` ranges take a patch, so the fix
  reaches users without a release of every dependent.
- **The number is the mark's contract:** what one copy may assume of another's
  panic. Different numbers don't recognize each other, so a bump is breaking.
- **Tests:** a `?copy` import loads a second module instance on Deno. `deno
  bundle`, which the compat suites use, merges it, so those tests are ignored
  there and a stand-in class with the mark covers the other engines. The compat
  smoke test crosses two real copies on them, once a release has the mark.
- **Ruled out:** documenting it and telling users to import `Panic` from
  `@sekhmet/panic` (#270, option 2).

Cost: median ns per operation, 7 processes each, alternating, main against this
(2026-11-30, Apple silicon, a busy machine). `catchUnwind` runs under a silent
hook. A second copy of main moved by 3% or less everywhere.

| Operation                          | Node 26         | Deno 2.9         | Bun            |
| ---------------------------------- | --------------- | ---------------- | -------------- |
| `new Panic`                        | 2,624 to 2,576  | 2,337 to 2,363   | 879 to 885     |
| `new` of a subclass                | 2,792 to 2,745  | 2,421 to 2,532   | 896 to 900     |
| `instanceof Panic`, its own        | 1.7 to 2.4      | 1.7 to 1.6       | 0.6 to 14      |
| `instanceof Panic`, a subclass's   | 2.1 to 2.6      | 2.1 to 1.7       | 0.6 to 15      |
| `instanceof Panic`, an `Error`     | 2.1 to 28       | 2.1 to 28        | 0.1 to 46      |
| `instanceof Panic`, a plain object | 1.7 to 25       | 1.7 to 24        | 0.1 to 32      |
| `instanceof Panic`, a primitive    | 1.3 to 1.6      | 1.3 to 1.4       | 0.1 to 14      |
| `instanceof` a subclass, hit       | 1.7 to 27       | 1.7 to 23        | 0.6 to 28      |
| `instanceof` a subclass, miss      | 2.5 to 27       | 2.5 to 23        | 0.1 to 29      |
| `catchUnwind` of a new `Panic`     | 6,488 to 6,609  | 19,278 to 19,383 | 2,413 to 2,402 |
| `catchUnwind` of a reported one    | 214 to 206      | 126 to 125       | 296 to 317     |
| `catchUnwind` of an `Error`        | 11,807 to 9,652 | 29,756 to 26,507 | 5,837 to 4,908 |
| `catchUnwind` of a string          | 9,541 to 7,492  | 28,705 to 25,565 | 3,631 to 2,711 |
| `catchUnwind`, no throw            | 70 to 72        | 58 to 58         | 111 to 111     |

`instanceof` is slower wherever it misses, and for every subclass check, by 14 to
46 ns; a custom `hasInstance` isn't inlined as the ordinary check is. Nothing in
sekhmet asks it except about a throw, where it is lost in the cost of throwing. A
foreign throw is 11 to 25% cheaper, since the check no longer throws a
`TypeError` of its own to find out. Construction and catching a panic are
within the noise: the largest, a subclass on Deno, is 4.6%, with main's own
second run at 2.3%; Bun's reported panic is 7%, inside its spread. Minified, a
bundle that uses `Panic` grows from 588 to 992 bytes (esbuild), and one that
doesn't stays at zero.

