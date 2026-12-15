---
id: D300
title: 'The guards recognize a panic by its issue''s code (owner, 2026-12-03, #276)'
status: accepted
date: 2026-12-03
decision-makers: []
scope: workflow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["workflow#2"]
---

# D300: The guards recognize a panic by its issue's code (owner, 2026-12-03, #276)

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
  [decision 4](D0302-the-records-are-named-info-owner-2026-12-04-164.md)), with the mini
  `Issue`, as `isIssue` narrows (issue decision 27): another copy's issue is
  no instance of this copy's classes and has no methods. A caller reads it
  with main's `Issue.fromMini(payload.cause).value()`, or mini's `value`.
  Typing it as the main `Issue` would promise methods a second copy's issue
  lacks. _(Superseded by [decision 8](D0306-info-accessors-replace-the-guards-owner-2026-12-13-346.md):
  the info accessors hand out the info itself, in a main `Option`.)_

