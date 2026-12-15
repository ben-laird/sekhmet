---
id: D259
title: 'Panic''s own panics carry issues, and the default hook renders them (#164, #276)'
status: accepted
date: 2026-12-04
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
aliases: ["panic#5"]
---

# D259: Panic's own panics carry issues, and the default hook renders them (#164, #276)

_Decided by the owner on 2026-12-03 (#164, step 4; #276). Implemented the same
day._

Step 4 of #164 makes an issue (`@sekhmet/issue`) the cause of Sekhmet's own
panics. In this package that means three things.

- **The default hook renders an issue cause with issue's `render`.** For a
  `Panic` whose cause `isIssue`, `defaultPanicHook` writes one string: the
  usual `panicked: <name>: <message>` header and frames, then `render`'s text
  (`code: message`, hint, docs and the `caused by` chain) on the lines below
  _(superseded 2026-12-04 by the layout bullet below: the issue goes between
  the header and the frames)_.
  Before, an issue was an object cause with no stack, handed to the console,
  which dumped its struct as `{ [Symbol(@sekhmet/struct@1)]: … }`. Every other
  cause prints as before.
  - **Layout (owner, 2026-12-04):** the issue's rendered block goes right
    under the `panicked:` header, before the stack frames: header, then the
    issue (less its heading when the panic's message already says it), then
    the frames. **Why:** the what before the where. A reader sees what went
    wrong, and how to fix it, next to the header, instead of below a stack
    that can run to dozens of lines; and an issue's indented `hint:` or
    `docs:` line no longer follows the frames, where it read as one of them.
    It stays one `console.error` string. A payload whose header can't be read
    keeps its stack whole, with the issue after it.
  - **Why `render`:** it is the issue's own text, so a report reads the same
    as anything else that prints the issue. `isIssue` recognizes an issue by
    its shape ([issue's decision 27](D0140-an-issue-is-recognized-by-its-shape-owner-2026-12-03.md)),
    so another copy's renders too.
  - **It never throws:** `isIssue` and `render` are total. An issue that
    passes `isIssue` and then throws when `render` reads it prints
    `<an issue that couldn't be read>`, and the console guard for other causes
    stays. _(Refined the same day, in review: the hook reads the cause once
    with `readIssue` and renders that snapshot, so a cause that changes
    between reads renders as it was read.)_
  - **No repeated heading** (owner, 2026-12-03, in review): when the panic's
    message starts with the issue's message, the hook leaves out `render`'s
    first line (`code: message`), which would say it twice: a panic raised
    with no message, and one whose message adds lines of facts after the
    issue's (as workflow's do). The hint, docs and `caused by` chain still
    print. An empty issue message never counts as repeated.
  - **Panic now depends on issue,** directly. Issue depends on primordials
    alone, so the graph stays one-way: primordials → issue → panic.
- **Panic's own panics carry issues, coded `panic/<Name>`,** through issue's
  `raiseToPanic`, so each panic is named after its code:
  - `panic/HookFailure`: the panic a boundary throws when its hook
    throws, `Panic (panic/HookFailure)` (it was `Panic (PanicHook)`,
    with the plain `{ payload, thrown }` as its cause). The issue's value is
    that `PanicHookFailure`. The code is `panic/HookFailure` (owner,
    2026-12-03, in review), not `panic/PanicHookFailure`, which repeated the
    package's name; the type keeps its name `PanicHookFailure` _(renamed
    `HookFailureInfo` by [decision 7](D0261-a-fact-record-is-named-code-info-164.md))_. The panic's
    message names both values, `The panic hook threw <thrown> while
    reporting <payload>.`, each described as a foreign throw's message is:
    `render` prints wording, not values, so without that the report would
    lose what the console used to print from the plain cause. Describing
    never throws, whatever the hook threw (it was `the panic hook threw
    while reporting a panic`). The issue's message is the stable `The panic
    hook threw while reporting a panic.`
  - `panic/RuledOutErr` _(superseded: removed with the `Err` variant by
    [decision 8](D0262-outcome-has-two-variants-ok-t-and-panicked-p-311.md))_:
    `panicResult` and `fromCaught` handed the `Err` their type rules out (they panicked as `Panic (Outcome)` with no cause).
    The value is `{ conversion, error }`. The panic's message is the old one,
    `<conversion> got an Err, which its type rules out: <error>`, with the
    error described totally (`String(error)` threw for some errors); the
    issue's is the stable `A conversion whose type rules out an Err got
    one.`
  - **Messages** (owner, 2026-12-03, in review): an issue's message is
    stable, neutral wording with no runtime values; the panic's message is
    the context text, passed to `raiseToPanic`, and defaults to the issue's.
  - The foreign wrapper, `Panic (Foreign)`, is not one of them: its cause is
    the thrown value by [decision 1](D0255-foreign-throws-are-wrapped-at-the-boundary-164.md),
    and `asPanic({ thrown, name })` keeps that public contract.
- **`isPanicHookFailure` recognizes a hook failure by its cause issue's
  code** (#276). _(Superseded by [decision 9](D0263-a-panic-is-read-through-an-info-accessor-that-hands-out-a.md): `hookFailureInfo`
  recognizes it the same way and hands out the info as an `Option`.)_ It checks `instanceof Panic` (which crosses copies since
  [decision 4](D0258-a-panic-is-recognized-across-copies-270.md)), then reads the
  cause once with `readIssue` inside a `try`/`catch`, since the `cause` getter
  runs code, and accepts the code `panic/HookFailure` with a value that
  holds `payload` and `thrown`. It narrows to
  `Panic<Issue<HookFailureInfo>>` (the mini `Issue`: another copy's issue is
  an instance of neither class), so a caller reads `value(payload.cause)`, or
  `Issue.fromMini(payload.cause).value()` in main.
  - **Why the value check:** the narrowed type promises `payload` and
    `thrown`, and a check of the code alone would hand a caller a value it
    can't read them from.
  - **Accepted cost:** a `Panic` built by hand with that cause passes, so the
    old "a `Panic` built by hand … is not one" promise is dropped. The private
    brand it replaces knew one copy only.
  - **Callers:** machine's engine and breaker (both unpublished) read the
    payload through `value`, a compile fix.
- **Breaking:** the hook failure's name and cause, and the guard's narrowed
  type, change, so the release is breaking (`feat!`).

