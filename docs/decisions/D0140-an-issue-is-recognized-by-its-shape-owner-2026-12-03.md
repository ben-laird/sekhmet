---
id: D140
title: 'An issue is recognized by its shape (owner, 2026-12-03)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["issue#27"]
---

# D140: An issue is recognized by its shape (owner, 2026-12-03)

`render` follows a cause that has an issue's shape, not one that is
`instanceof Issue`, and `isIssue(value)` is the public check for that shape.
The shape: a struct (its params under primordials' shared struct key,
`Symbol.for("@sekhmet/struct@1")`) whose params hold a string `code` and
`message`, a `value` field, and a `hint` and `docs` that are strings when
present. That is the layout of issue 0.6.0 and later: an issue from 0.5.0
or earlier held `{ code, message, hint?, docs?, state }`, with no `value`,
and is not recognized.

**Each use reads once.** Every reader goes through one internal function
that reads each field once, inside a `try`/`catch`, into a new plain object,
and then works only from that snapshot; a read that throws means it isn't an
issue. So `render` (the issue it is given and each cause), `raiseToPanic`
and `readIssue` each read a value once, and a getter or Proxy can't answer
one way and then another within one call. `isIssue` reads once too, but
returns only a boolean, so its answer holds for that read alone: a value
can pass it and then read differently. That is why `readIssue` is public.

- **`readIssue(value: unknown): Issue<unknown> | undefined`** is the total
  snapshot reader for code that holds a value it didn't build. It returns a
  new issue of this copy holding what was read (the value itself is shared,
  not copied), or `undefined`, and never throws. The guards that recognize
  a panic by its cause issue's code, in later pieces of step 4, will read
  `code(readIssue(cause))`. Panic's `defaultPanicHook` will call
  `render(cause)` behind `isIssue`, since `render` reads once by itself and
  never throws, so it needs no snapshot. Chosen over a
  `codeOf(value): string | undefined`: one reader that hands back an issue
  serves any field through the accessors already there, where `codeOf`
  would need a twin for every other field.
- **`render` is total:** it never throws and always ends. An issue it can't
  read at all (typed as one, but its struct lies or throws) renders as
  `<an issue that couldn't be read>`. A cause it can't read ends the chain.
  After 100 causes (`MAX_CAUSES`) it prints `…` and stops, since a `cause`
  getter can hand out a new issue on every read, which the repeat check
  can't catch. Its repeat check stops at an issue already printed, or at
  one that prints the same and holds the very same value object: a
  snapshot shares its original's value, so `render(readIssue(x))` on a
  cycle back to `x` prints each issue once, as `render(x)` does. No new API
  was needed.
- **`raiseToPanic` always throws a `Panic`:** given an issue it can't read,
  the panic has no name, the caller's message or one saying so, and the
  value as its cause. It reads the caller's `message` once too, and one it
  can't read counts as absent.

- **Why:** `instanceof` knows only its own copy's class. Once Sekhmet's
  packages panic with issue causes, an app that loads two copies of issue
  (through two versions of a dependent) holds issues from both, and a report
  or a guard in one must read the other's. The struct key is shared across
  copies (primordials ≥0.1.1), so the params can be read.
- **Why the shape, not just the key:** enums, vows and effects store their
  params under the same key; an enum's are `{ variant }`.
- **Used by:** `render` now. In later pieces of step 4, panic's
  `defaultPanicHook` will render an issue cause with it, and the guards
  that recognize a panic by its cause issue's code (workflow's `is…Panic`,
  `isPanicHookFailure`, lifetime's `isSetupTeardownPanic`) will read it.
  _(Those guards are now info accessors that hand out the issue's value as
  an `Option`, [panic decision 9](D0263-a-panic-is-read-through-an-info-accessor-that-hands-out-a.md), 2026-12-13, #346.)_
- **Accepted cost:** an object built by hand with that shape is an issue.
  The key is public, so nothing stops it; issues are descriptions, so
  nothing depends on one being genuine.
- **Main:** `isIssue` is re-exported unchanged, and narrows to the mini
  `Issue`, since a match from another copy is no instance of either class;
  `Issue.fromMini` views it as main. Main's `readIssue` returns a main
  `Issue` (or `undefined`): gen-main converts a returned union of one wrap
  target and `undefined` (owner, 2026-12-03), so a snapshot's methods are
  there to call.

