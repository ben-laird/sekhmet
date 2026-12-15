---
id: D299
title: 'A workflow panic''s cause is an issue (owner, 2026-12-03, #164)'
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
aliases: ["workflow#1"]
---

# D299: A workflow panic's cause is an issue (owner, 2026-12-03, #164)

_Refined by [decision 4](D0302-the-records-are-named-info-owner-2026-12-04-164.md),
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
- **Why:** [issue decision 27](D0140-an-issue-is-recognized-by-its-shape-owner-2026-12-03.md)
  and #164's decision 3: Sekhmet's own panics always pass an issue, so a
  report, a log search or a guard reads every package's panics the same way.
- **Effect:** workflow depends on `@sekhmet/issue`, which needs only
  `@sekhmet/primordials`.

