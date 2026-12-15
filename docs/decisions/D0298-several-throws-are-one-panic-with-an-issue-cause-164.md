---
id: D298
title: 'Several throws are one Panic with an issue cause (#164)'
status: accepted
date: 2026-12-04
decision-makers: []
scope: vow
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["vow#9"]
---

# D298: Several throws are one Panic with an issue cause (#164)

_Decided by the owner on 2026-12-03, superseding
[decision 5](D0294-a-single-throw-unchanged-several-as-an-aggregateerror-125.md)'s
`AggregateError`; its single-throw rule stands._

- **`resolve` still rethrows a single throw unchanged,** keeping its identity,
  so a boundary still recognizes a payload it already reported.
- **Two or more throws are one `Panic (vow/DependentsThrew)`.** Its cause is an
  issue with the code `vow/DependentsThrew`, the stable message "Several
  dependents threw while a vow resolved.", and the value `DependentsThrewInfo` (`{ thrown }`): every
  throw, unchanged, in the order the dependents ran. The panic's message
  counts them ("2 dependents threw while a vow resolved."), so building it
  never reads a thrown value.
- **Derived vows nest as before:** several throws at one level become that
  level's panic, which passes up as a single throw, so a panic can hold
  another in its `thrown`.
- **Report-once is unchanged, and still gives way here.** A boundary reports
  vow's panic itself, once, instead of wrapping an `AggregateError` as a
  foreign throw. It never looks inside the issue's value for payloads it
  already reported: that would be the special-casing
  [decision 3](D0292-dependents-throws-are-a-branded-dependentsthrew-superseded.md)
  rejected, and a panic that several parts of the code hit at once may still
  be reported again inside it.
- **There is no guard for it.** Code that cares reads the panic's cause by
  shape (`readIssue`, its `code()` and `value()`), as for any issue; one built
  by hand with the same code and shape reads the same.
- **The facts record is `DependentsThrewInfo`, exported** (owner, 2026-12-04:
  a fact record is named `<Code>Info`, and exported when the docs show
  reading it, as the concepts guide does).

Why: #164 decides that sekhmet only ever throws `Panic`s, and that a panic's
cause is an issue with a stable code and its facts. An `AggregateError` was
the one standard error class vow threw; it also made the report a
`Panic (Foreign)` wrapper that said nothing about where it came from.
