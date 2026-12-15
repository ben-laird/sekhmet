---
id: D112
title: 'Unwraps and assert guards panic with an issue as the cause (#164)'
status: accepted
date: 2026-12-04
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
aliases: ["enum#8"]
---

# D112: Unwraps and assert guards panic with an issue as the cause (#164)

_Decided by the owner on 2026-12-03, as part of step 4 of
[#164](https://github.com/ben-laird/sekhmet/issues/164): Sekhmet only ever
throws `Panic`s, and its own panics pass an issue as the cause._

- **The rule:** `assertIsolated`, `assertAnyIsolated`, `assertEliminated` and
  `assertAllEliminated` throw a `Panic` (from `@sekhmet/primordials/panic`,
  which `@sekhmet/panic` re-exports) through issue's `raiseToPanic`, where
  they threw a plain `Error` whose cause was the enum. Every unwrap and
  `expect…` goes through them, in every enum here (and `Outcome`'s, in
  `@sekhmet/panic`), so they all do.
- **The message stays:** the caller's `expect` message, or the default each
  one had (`Option unwrap failed!`, `Enum should be Some, but it was None`).
  `raiseToPanic` takes it in place of the issue's.
- **The cause is an issue with a stable code,** which also names the panic
  (`Panic (enum/UnexpectedVariant)`):
  - **`enum/UnexpectedVariant`,** from the isolating guards and so from every
    unwrap: the enum is none of the kinds required. Its value is
    `{ expected, actual, cause }`, the kinds required as an array (one for
    `assertIsolated`, the set's in order for `assertAnyIsolated`), the enum
    itself, and its payload. Its message: `Expected Some, found None.`
  - **`enum/ForbiddenVariant`,** from the eliminating guards: the enum is one
    of the kinds ruled out. Its value is `{ forbidden, actual, cause }`. Its
    message: `Expected anything but None, found None.`
  - **The payload found is the `cause` (owner, 2026-12-03):** when the variant
    found holds a payload (an `Err`'s error, a `Left`'s value, a `Some`'s
    value), the facts carry it as `cause`; a variant with none (`None`,
    `Pending`) leaves the key out. `render` follows a value's `cause`, so
    `unwrap(Err(someIssue))`'s report goes on to `caused by` that issue.
  - **The message convention (owner, 2026-12-03):** an issue's message is
    stable, neutral wording with no runtime values; the panic's message is the
    caller's or the default. Enum's two messages name only variant kinds (the
    kinds required or ruled out, joined with `or`, and the kind found),
    which come from the enum's type, never a payload, so they count as stable
    wording.
  - The facts' types aren't exported _(reversed 2026-12-04, owner, #164's
    wave-2 review: a fact record is `<Code>Info`, exported when callers read
    it, so they are `UnexpectedVariantInfo` and `ForbiddenVariantInfo`,
    exported from `@sekhmet/enum/core`, since the guides show reading them)_,
    and tests and callers recognize the cause by its shape, not `instanceof`
    (issue decision 27): `readIssue`, then `code()` and `value()`.
- **Why the names:** they follow the glossary's isolate and eliminate. A
  variant that isn't one of those isolated is unexpected; one of those
  eliminated is forbidden. Codes are `<package>/<PascalCase>`.
- **Accepted cost:** enum depends on `@sekhmet/issue`, which depends only on
  primordials, so there's no cycle; a breaking issue release forces an enum
  release. Code that read the enum from `error.cause` reads
  `value(cause).actual` instead (and its payload, `value(cause).cause`), and `instanceof Error` still holds, since a
  `Panic` is an `Error`.

_Implemented 2026-12-03 (#164)._

