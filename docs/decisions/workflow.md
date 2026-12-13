# Workflow design

> The decision record for `@sekhmet/workflow`, kept as project history. The
> user docs are the package's [README](../../packages/workflow/README.md) and
> its [`docs/`](../../packages/workflow/docs/) pages, and the API reference is
> on [JSR](https://jsr.io/@sekhmet/workflow/doc).

`@sekhmet/workflow` holds the helpers that mark the state of the code itself:
`todo` and `unimplemented`, `unreachable`, and the invariant checks
`invariant`, `invariantEqual`, `defined` and `satisfies`. Each panics, with a
typed record of what it was told and a guard that recognizes its panic.

This record starts with step 4 of
[#164](https://github.com/ben-laird/sekhmet/issues/164), which made the
helpers' panics carry issues. The decisions before it were not written down
here; the package's module docs and guides describe the behavior they left.
The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

## 1. A workflow panic's cause is an issue (owner, 2026-12-03, #164)

_Refined by [decision 4](#4-the-records-are-named-info-owner-2026-12-04-164),
which renames the records below to `…Info`._

Every helper throws, through `@sekhmet/issue`'s `raiseToPanic`, a `Panic`
whose cause is an issue:

| Helper                                                   | Code                     | Value                |
| -------------------------------------------------------- | ------------------------ | -------------------- |
| `todo`                                                   | `workflow/Todo`          | `TodoCause`          |
| `unimplemented`                                          | `workflow/Unimplemented` | `UnimplementedCause` |
| `unreachable`                                            | `workflow/Unreachable`   | `UnreachableCause`   |
| `invariant`, `invariantEqual`, `defined` and `satisfies` | `workflow/Invariant`     | `InvariantCause`     |

- **The panic's name comes from the code,** as `raiseToPanic` names every
  panic: `Panic (workflow/Todo)`, where it was `Panic (Todo)`.
- **Messages stay as they were.** The panic's message is the full message the
  helper builds (header, then the parts it was given). The issue's own message
  is the header alone, the one sentence that says what went wrong, so a report
  that renders the cause issue prints `workflow/Todo: a code path that is not
  implemented yet was executed` without repeating the panic's lines.
- **The records become the value.** `TodoCause`, `UnreachableCause` and
  `InvariantCause` keep their shapes; they are now the issue's value, not the
  panic's cause. Their names changed in decision 4.
- **Why:** [issue decision 27](issue.md#27-an-issue-is-recognized-by-its-shape-owner-2026-12-03)
  and #164's decision 3: Sekhmet's own panics always pass an issue, so a
  report, a log search or a guard reads every package's panics the same way.
- **Effect:** workflow depends on `@sekhmet/issue`, which needs only
  `@sekhmet/primordials`.

## 2. The guards recognize a panic by its issue's code (owner, 2026-12-03, #276)

`isTodoPanic`, `isUnimplementedPanic`, `isUnreachablePanic` and
`isInvariantPanic` check `value instanceof Panic` (which holds across copies
of `@sekhmet/primordials` 0.1.2 and later), then read the cause once with
`readIssue` and compare its code inside a `try`/`catch`, since the `cause`
getter runs code (a subclass's or a Proxy's can throw); `instanceof Panic`
itself never throws, since `Panic[Symbol.hasInstance]` catches what it runs.
Before this, each
read a private brand that `WorkflowPanic`, a `Panic` subclass, set when a
helper threw.

- **Why:** a brand belongs to one copy of the package, so a panic from a
  second copy (two versions in one dependency tree) failed every guard. The
  code is shared by every copy.
- **Accepted cost:** any `Panic` whose cause is an issue with the code
  passes, even one built by hand. The guides' promise that "a `Panic` built
  by hand with the same name is not one" is dropped. A guard can also run a
  Proxy trap now, but still never throws.
- **The narrowing type:** `Panic<Issue<TodoCause>>` and so on (renamed
  `Panic<Issue<TodoInfo>>` in
  [decision 4](#4-the-records-are-named-info-owner-2026-12-04-164)), with the mini
  `Issue`, as `isIssue` narrows (issue decision 27): another copy's issue is
  no instance of this copy's classes and has no methods. A caller reads it
  with main's `Issue.fromMini(payload.cause).value()`, or mini's `value`.
  Typing it as the main `Issue` would promise methods a second copy's issue
  lacks. _(Superseded by [decision 8](#8-info-accessors-replace-the-guards-owner-2026-12-13-346):
  the info accessors hand out the info itself, in a main `Option`.)_

## 3. `WorkflowPanic` is removed (2026-12-03, #164)

`WorkflowPanic` and its `kindOf` served only the guards' brand. With the
guards reading codes and the panics built by `raiseToPanic`, nothing used
them, so they are gone (pre-1.0, no shim). They were internal: no export path
reached them. The workflow panic is now a plain `Panic` (of whichever copy of
`@sekhmet/primordials` built it), and the code is its only mark.

## 4. The records are named `…Info` (owner, 2026-12-04, #164)

`TodoCause`, `UnimplementedCause`, `UnreachableCause` and `InvariantCause`
are renamed `TodoInfo`, `UnimplementedInfo`, `UnreachableInfo` and
`InvariantInfo`, with the same shapes and no aliases (pre-1.0). The info
accessors ([decision 8](#8-info-accessors-replace-the-guards-owner-2026-12-13-346))
hand out a `TodoInfo` and so on in a main `Option`.

- **Why:** since decision 1, the panic's cause is the issue, and the record is
  the issue's value. A name ending in `Cause` said the record was the cause,
  which it no longer is; `Info` says it is the facts the issue holds.

## 5. The guards check the info's keys too (2026-12-03, #164 review)

Each guard, after matching the code, checks that the issue's value is an
object with every key of its helper's info record (`description`,
`subtasks` and `trackingUrl` for `TodoInfo` and `UnimplementedInfo`;
`issueUrl` for `UnreachableInfo`; `check`, `expectedBehavior` and `issueUrl`
for `InvariantInfo`), read from the `readIssue` snapshot inside the same
`try`/`catch`. Panic's `isPanicHookFailure` does the same.

- **Why:** a guard narrows to `Panic<Issue<TodoInfo>>`, so a caller reads
  `value().description` without a check. Matching the code alone let a
  hand-built `workflow/Todo` panic with a `null` value pass, and that read
  threw. Checking the keys keeps the narrowing honest at the depth a caller
  reads first.
- **Gap, closed by [decision 7](#7-the-guards-check-the-infos-types-owner-2026-12-03-164):**
  this checked only the keys, not their values, so a hand-built info with
  `subtasks: null` or `check: null` still passed.
- _(Superseded by [decision 8](#8-info-accessors-replace-the-guards-owner-2026-12-13-346):
  the info accessors check the same keys, and hand out the info in a main
  `Option` rather than narrowing.)_

## 6. An issue's message is the header; the panic's carries the values (owner, 2026-12-03, #164)

Per #164's "Conventions found in review": an issue's message is stable,
neutral wording with no runtime values, and the panic's message is the
caller's or the context's text. Each workflow issue's message is its helper's
fixed header (`a code path that is not implemented yet was executed`,
`a code path that is deliberately not implemented was executed`,
`an unreachable code path was executed` or `an invariant was violated`), a
constant in the source; nothing a caller passes, not the description, the
expected behavior, a rendered value or a URL, reaches it. Those go into the
panic's message, after the header, and into the issue's value.

- **Why:** a code and a message that never vary let a report, a log search or
  a dashboard group every occurrence of one problem; the values that differ
  per occurrence are in the value, as data, and in the panic's message.
- **The repeated header:** the panic's message opens with the same line as
  the issue's message. Panic's default hook skips that repeated line when it
  renders the cause, so workflow changes nothing for it.

## 7. The guards check the info's types (owner, 2026-12-03, #164)

Each guard checks every field of its info record against the type the record
declares, read once from the `readIssue` snapshot inside the same
`try`/`catch`: `TodoInfo`'s `description` is a string or `undefined`, its
`subtasks` an array of subtasks (a string `description`, and a boolean
`complete` or none), its `trackingUrl` a `URL` or `undefined`;
`UnreachableInfo`'s `value` may be absent or anything, and its `issueUrl` is a
`URL` or `undefined`; `InvariantInfo`'s `check` is a check of a known `kind`
with that kind's fields (`defined`'s `absent` one of its three modes, and its
`value` `null` or `undefined`), its `expectedBehavior` a string.

- **Declarative:** each record is described once as data (an `InfoShape`:
  string, boolean, URL, literal, or-undefined, array, record with optional
  fields, tagged record), next to its type, and one function,
  `matchesShape`, interprets every description. A record's fields are
  typed `satisfies Record<keyof XInfo, InfoField>`, so adding a field to a
  record without describing it is a compile error.
- **Why:** a guard's narrowing is a promise about every field a caller can
  read; checking the keys alone (decision 5) let a hand-built
  `subtasks: null` through, and `value().subtasks.length` then threw.
- **Cost:** a guard now walks a todo's whole checklist, linear in its
  length. Guards run on caught panics, where that is negligible.
- **Not checked:** a field typed `unknown` (an impossible value, a
  condition, `actual` and `expected`), which anything satisfies; and a `URL`
  from another realm, which fails `instanceof URL` and so fails the guard.
- _(Superseded by [decision 8](#8-info-accessors-replace-the-guards-owner-2026-12-13-346):
  the info accessors make the same type checks, and return `None` where a
  guard returned false.)_

## 8. Info accessors replace the guards (owner, 2026-12-13, #346)

`isTodoPanic`, `isUnimplementedPanic`, `isUnreachablePanic` and
`isInvariantPanic` are replaced by `todoInfo`, `unimplementedInfo`,
`unreachableInfo` and `invariantInfo`, each `(thrown: unknown) =>
Option<…Info>` with the main `Option` from `@sekhmet/enum/option`, since the
package has no main/mini split. Each recognizes the panic exactly as its
guard did (decisions 2, 5 and 7) and returns `Some` of the issue's value, or
`None`; none throws. The guards are removed, with no alias. The rule and its
reasons are [panic decision 9](panic.md#9-a-panic-is-read-through-an-info-accessor-that-hands-out-a-main-option-346).

- **Mechanism:** the internal `isWorkflowPanic` became `workflowInfo`, which
  takes a type predicate per record (`isTodoInfo` and the rest, each
  `matchesShape` over the record's `InfoShape`), so the accessors need no
  cast.
- **Effect:** workflow depends on `@sekhmet/enum` too.
