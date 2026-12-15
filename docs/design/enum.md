# Enum design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `enum`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

> The decision record for `@sekhmet/enum`, kept as project history. The user
> docs are the package's [README](../../packages/enum/README.md) and its
> [`docs/`](../../packages/enum/docs/) pages, and the API reference is on
> [JSR](https://jsr.io/@sekhmet/enum/doc).

`@sekhmet/enum` is the enum framework (`Enum`, `Split`, `match`, `isolate`)
and the enums built on it: `Option`, `Result`, `Either`, `FailureMode`,
`Latch`, `Poll`, `Ordering` and `ControlFlow`. `OptionSlot` and `LatchSlot`
hold an `Option` or a `Latch` that can be replaced.

This record starts with the variant-name rule (#110). The decisions are
numbered in the order they were made. Later ones refine or replace earlier
ones; where they do, the earlier text stays, marked _superseded_ with a link
to its successor.

- [D105](../decisions/D0105-controlflow-and-ordering-keep-rust-s-names-110.md) (1): ControlFlow and Ordering keep Rust's names (#110)
- [D106](../decisions/D0106-failuremode-s-and-poll-s-names-follow-their-variants-110.md) (2): FailureMode's and Poll's names follow their variants (#110)
- [D107](../decisions/D0107-main-s-and-andthen-or-and-orelse-infer-as-mini-s-do-15.md) (3): Main's `and`, `andThen`, `or` and `orElse` infer as mini's do (#15)
- [D108](../decisions/D0108-enums-are-immutable-slots-change-98.md) (4): Enums are immutable; slots change (#98)
- [D109](../decisions/D0109-the-receiver-decides-237.md) (5): The receiver decides (#237)
- [D110](../decisions/D0110-main-infers-as-mini-does-237.md) (6): Main infers as mini does (#237)
- [D111](../decisions/D0111-a-narrowed-receiver-is-read-from-its-variant-237.md) (7): A narrowed receiver is read from its variant (#237)
- [D112](../decisions/D0112-unwraps-and-assert-guards-panic-with-an-issue-as-the-cause.md) (8): Unwraps and assert guards panic with an issue as the cause (#164)
- [D113](../decisions/D0113-match-reads-a-union-of-one-family-as-one-enum-316.md) (9): `match` reads a union of one family as one enum (#316)
