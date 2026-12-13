---
kind: reference
---

# Glossary

The terms of `@sekhmet/workflow`'s ubiquitous language, each named the way
the code names it. Terms Sekhmet's packages share, such as
[Panic](../../../docs/glossary.md#panic), [panic boundary](../../../docs/glossary.md#panic-boundary),
[main and mini](../../../docs/glossary.md#main-and-mini), [`Option`](../../../docs/glossary.md#option) and
[`Result`](../../../docs/glossary.md#result), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here. The
[concepts](./concepts.md) explain why each term behaves as it does.

## Unfinished work

- **Todo** (`todo`): marks a code path that is not implemented yet but will
  be. Reaching it panics as `Panic (workflow/Todo)`.
- **Unimplemented** (`unimplemented`): marks a code path that is
  deliberately not implemented, such as an unsupported operation. Reaching
  it panics as `Panic (workflow/Unimplemented)`, with `todo`'s layout.
- **Description** (`description`): what is left to do, or what is not
  supported. The message shows it after the header.
- **Subtask** (`Subtask`): one step of the unfinished work, with a
  description and whether it is `complete`. The message lists the subtasks
  as a checklist.
- **Checklist** (`subtasks`): the subtasks in order. The issue's value keeps
  a frozen copy of all of them; the message lists the first fifty and counts
  the rest.
- **Tracking URL** (`trackingUrl`): where the unfinished work is tracked,
  such as its issue.
- **Todo info** (`TodoInfo`, `UnimplementedInfo`): the value of the issue
  that is a `todo` or `unimplemented` panic's cause: its description,
  checklist and tracking URL, with each absent part filled in.

## Impossible values

- **Unreachable** (`unreachable`): marks a code path the types rule out,
  such as the `default` of an exhaustive `switch`. Reaching it panics as
  `Panic (workflow/Unreachable)`.
- **Impossible value** (`value`): the value that reached an unreachable
  path. It compiles only when its type is `never`, so a `switch` that misses
  a case fails to compile.
- **Unreachable info** (`UnreachableInfo`): the value of the issue that is
  an `unreachable` panic's cause: the impossible value, when one was given,
  and the issue URL.

## Invariants

- **Invariant** (`invariant`): asserts a condition only a bug can make
  false, and narrows the condition when it holds. A falsy condition panics as
  `Panic (workflow/Invariant)`.
- **Expected behavior** (`expectedBehavior`): the "should" statement an
  invariant check states, such as "the cart should never be empty at
  checkout". Every check requires one, and the message leads with it.
- **Invariant equality** (`invariantEqual`): asserts that two values of one
  type are equal, by `Object.is` or a custom `equals`.
- **Actual and expected** (`actual`, `expected`): the two values
  `invariantEqual` compares; the message shows both.
- **Defined** (`defined`): returns a value that is present and narrows it,
  or panics on an absent one.
- **Absent mode** (`DefinedAbsent`, `absent`): what `defined` counts as
  absent: `"nullish"` (the default), `"undefined"` or `"null"`. Truthiness
  is never tested, so `0` and `""` are present.
- **Satisfies** (`satisfies`): returns a value its predicate accepts and
  narrows it to a type guard's type, or panics with the value it rejects.
- **Predicate** (`predicate`): the test `satisfies` calls on a value, as a
  method of its options.
- **Invariant check** (`InvariantCheck`): which check failed, with what it
  saw: a `condition`, a `defined` check's absent value and mode, an `equal`
  check's values, or a `satisfies` check's rejected value.
- **Invariant info** (`InvariantInfo`): the value of the issue that is every
  invariant panic's cause: the check that failed, the expected behavior and
  the issue URL.

## Panics

- **Workflow panic**: the `Panic` every helper throws, whose cause is a
  workflow issue and whose name is that issue's code: `Panic (workflow/Todo)`,
  `Panic (workflow/Unimplemented)`, `Panic (workflow/Unreachable)` or
  `Panic (workflow/Invariant)`.
- **Workflow issue**: the [issue](../../../docs/glossary.md#issue) a
  workflow panic carries as its cause. Its code names the helper
  (`workflow/Todo`, `workflow/Unimplemented`, `workflow/Unreachable`, or
  `workflow/Invariant` for every invariant check), its message is the header,
  and its value is the helper's info (`TodoInfo` and the rest).
- **Header**: the first line of a workflow panic's message, fixed per kind,
  such as "an invariant was violated".
- **Issue URL** (`issueUrl`): where a user who hits an unreachable path or a
  broken invariant should file an issue. The message's last line names it.
- **Info accessor** (`todoInfo`, `unimplementedInfo`, `unreachableInfo`,
  `invariantInfo`): a function that returns `Some` of a helper's info, a
  main `Option`, when its argument is a `Panic` whose cause is an issue with
  that helper's code, from any copy of the packages, and `None` for anything
  else. It reads the code, never the name, checks that the issue's value has
  its info's fields and types, and never throws; a hand-built `Panic` with
  such a cause passes.
- **Rendering**: how a value appears in a message: shallowly, the way a
  debugger shows it, within length and entry limits, without running the
  value's own code. A part that cannot be read or rendered shows as
  `[unrenderable value]`, so a helper never throws anything but its own
  panic.
