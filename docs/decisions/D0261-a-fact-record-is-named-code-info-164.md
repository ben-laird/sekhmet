---
id: D261
title: 'A fact record is named `<Code>Info` (#164)'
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
aliases: ["panic#7"]
---

# D261: A fact record is named `<Code>Info` (#164)

_Decided by the owner on 2026-12-04 (#164's wave-2 review). Implemented the
same day._

The record an issue holds as its value is named after the issue's code, plus
`Info`, and exported only when callers read it: a guard narrows to it, or the
docs show reading it.

- **`PanicHookFailure` is renamed `HookFailureInfo`,** after its code
  `panic/HookFailure`, with no alias. It stays exported, since
  `isPanicHookFailure` narrows to `Panic<Issue<HookFailureInfo>>`. The guard
  keeps its name: it recognizes the panic, not the record. _(Superseded by
  [decision 9](D0263-a-panic-is-read-through-an-info-accessor-that-hands-out-a.md): the guard is now the accessor `hookFailureInfo`,
  named after the record it hands out.)_
- **`panic/RuledOutErr`'s value is `RuledOutErrInfo`,** and stays private:
  nothing narrows to it. _(Superseded: the issue is gone since
  [decision 8](D0262-outcome-has-two-variants-ok-t-and-panicked-p-311.md).)_
- **Why:** one rule for every package's facts, so a reader finds the record
  for `enum/UnexpectedVariant` or `workflow/Todo` by the code alone
  (`UnexpectedVariantInfo`, `TodoInfo`), as workflow's
  [decision 4](D0302-the-records-are-named-info-owner-2026-12-04-164.md) already named its records.

