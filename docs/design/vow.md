# Vow design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `vow`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

> The decision record for `@sekhmet/vow`, kept as project history. The user
> docs are the package's [README](../../packages/vow/README.md) and its
> [`docs/`](../../packages/vow/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/vow/doc).

`@sekhmet/vow` is a synchronous, promise-like value built on `Enum`: a vow is
`Pending` until resolved, then `Resolved` with its value, and its dependents
run inside the call that resolves it.

This record starts with the main/mini split (#111). The decisions are
numbered in the order they were made. Later ones refine or replace earlier
ones; where they do, the earlier text stays, marked _superseded_ with a link
to its successor.

- [D290](../decisions/D0290-vow-keeps-minimal-methods-superseded.md) (1): Vow keeps minimal methods (superseded)
- [D291](../decisions/D0291-a-main-vow-with-the-full-method-set-111.md) (2): A main Vow with the full method set (#111)
- [D292](../decisions/D0292-dependents-throws-are-a-branded-dependentsthrew-superseded.md) (3): Dependents' throws are a branded DependentsThrew (superseded)
- [D293](../decisions/D0293-whoever-resolves-a-vow-routes-each-dependent-s-throw.md) (4): Whoever resolves a vow routes each dependent's throw (superseded)
- [D294](../decisions/D0294-a-single-throw-unchanged-several-as-an-aggregateerror-125.md) (5): A single throw unchanged, several as an AggregateError (#125)
- [D295](../decisions/D0295-vow-has-no-unwrap-110.md) (6): Vow has no unwrap (#110)
- [D296](../decisions/D0296-vow-is-an-exotic-enum-exempt-from-the-variant-names-110.md) (7): Vow is an exotic enum, exempt from the variant names (#110)
- [D297](../decisions/D0297-ispending-returns-a-boolean-244.md) (8): isPending returns a boolean (#244)
- [D298](../decisions/D0298-several-throws-are-one-panic-with-an-issue-cause-164.md) (9): Several throws are one Panic with an issue cause (#164)
