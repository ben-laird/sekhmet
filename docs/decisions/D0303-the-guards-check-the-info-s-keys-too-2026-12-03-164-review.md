---
id: D303
title: 'The guards check the info''s keys too (2026-12-03, #164 review)'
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
aliases: ["workflow#5"]
---

# D303: The guards check the info's keys too (2026-12-03, #164 review)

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
- **Gap, closed by [decision 7](D0305-the-guards-check-the-info-s-types-owner-2026-12-03-164.md):**
  this checked only the keys, not their values, so a hand-built info with
  `subtasks: null` or `check: null` still passed.
- _(Superseded by [decision 8](D0306-info-accessors-replace-the-guards-owner-2026-12-13-346.md):
  the info accessors check the same keys, and hand out the info in a main
  `Option` rather than narrowing.)_

