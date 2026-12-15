---
id: D138
title: 'An issue has no state (owner, 2026-12-02)'
status: accepted
date: 2026-12-02
decision-makers: []
scope: issue
issues: []
changes: []
resolves: []
supersedes: [D114, D115, D118, D121, D125, D126, D127, D128, D130, D132, D135, D136, D137]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["issue#25"]
---

# D138: An issue has no state (owner, 2026-12-02)

`Issue<out T>` is a plain, immutable description: a permanent `code`, a
`message`, an optional `hint` and `docs`, and its value `T`, which `value()`
returns directly (not an `Option`). It is covariant, since nothing writes
through it, which closes #98's structural-view gap. A cause stays in the
value (decision 3), and `render` follows it with nothing to stop at but a
repeat.

Removed outright (pre-1.0, no aliases): the `state` feature (`IssueState`),
the `attempt` feature (`Attempt`), and every issue function that read or
switched the state: `state`, `unhandled`, `handled`, the predicates,
`attempt`, `handle`, `recoverWith`, `toResult`, `inspectUnhandled`,
`inspectHandled` and the unwraps. A repair returns its own result (a
`Recovery` settles an `Outcome` from `run(value)`), and a repair shared by
several callers uses `@sekhmet/dispatch`'s `DispatchController`: the first to
finish wins, and the others are told.

- **Why:** nothing needed the in-place switch. A slot holding the state
  (`proto/164-recoverable-slot`) worked, but no caller used the sharing, and
  it couldn't tell a losing repair that it lost.
- **Effect:** the package depends on `@sekhmet/primordials` alone (for
  `Struct`), so it sits below enum and can describe any package's panics.
- **Kept:** `issue`, the wording accessors, `wrap` (its value is
  `Wrapped<T>`) and `render`, in one main/mini feature, `issue`, with no
  root export.

