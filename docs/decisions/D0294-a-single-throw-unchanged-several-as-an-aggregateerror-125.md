---
id: D294
title: 'A single throw unchanged, several as an AggregateError (#125)'
status: accepted
date: 2026-11-28
decision-makers: []
scope: vow
issues: []
changes: []
resolves: []
supersedes: [D293]
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["vow#5"]
---

# D294: A single throw unchanged, several as an AggregateError (#125)

_Decided by the owner on 2026-11-28. The `AggregateError` is superseded by
[decision 9](D0298-several-throws-are-one-panic-with-an-issue-cause-164.md) on
2026-12-03: several throws are now one `Panic (vow/DependentsThrew)`. The
single-throw rule and the trade-off below still hold._

- **`resolve` runs every dependent, then:** if none threw, it returns; if
  exactly one threw, it rethrows that value unchanged; if two or more threw,
  it throws a plain `AggregateError` of them, in order.
- **Derived vows follow the same rule at each level,** since each is resolved
  inside a dependent of its source. So a single throw anywhere in a chain
  surfaces unchanged at the top, and several throws at one level become one
  `AggregateError` that passes up as a single throw.
- **Vow stays minimal:** no handler option, no inheritance, no error class of
  its own. Panic's `report` stays plain: it deduplicates by identity and
  unpacks nothing.

The trade-off: four properties were wanted, and they can't all hold.

1. Every dependent runs, even after one throws.
2. Vow stays minimal.
3. No error is treated specially.
4. Report-once.

When several dependents throw in one `resolve`, one value has to carry them
out. That value is a new object, so unless a boundary looks inside it (special
treatment) or vow routes each throw elsewhere (not minimal), a panic inside it
that was already reported is reported again. Report-once is the property given
up, and only in that case: a single throw keeps its identity, and a panic that
several parts of the code hit at once may reasonably be reported more than
once, as long as that isn't confusing.

Still open (#105's second hole): a vow derived from a throwing dependent
(`map(vow, unwrap)` over a `Panicked`) stays `Pending`. The throw is reported
once, but the derived vow doesn't settle: the mapping threw before producing a
value, and a `Vow<U>` has no state for a failure in place of a `U`. Settling it
would take a vow whose value can carry the panic (a
`Vow<Outcome<U, E, unknown>>` built under a boundary; since #311 a
`Vow<Outcome<Result<U, E>>>`, [panic decision 8](D0262-outcome-has-two-variants-ok-t-and-panicked-p-311.md)), which is the
boundary-aware combinator #105 left open.

