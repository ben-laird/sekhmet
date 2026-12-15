# Seshat design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `seshat`, listed by its
new id and, in parentheses, the id it had here. This page keeps the rest of
the old decision record: the overview, the groupings and the prose between
the decisions._

> The decision record for `@sekhmet/seshat`, kept as project history. The
> user docs are the package's [README](../../packages/seshat/README.md) and
> its [`docs/`](../../packages/seshat/docs/) pages. The package is an
> unpublished prototype (`"publish": false`) while
> [#345](https://github.com/ben-laird/sekhmet/issues/345) settles it.

The design proposal (2026-12-12) weighed the participant protocol, nesting,
how a transaction is found, panics at the boundary, isolation and how each
named participant joins. The owner decided its open questions the same day.
Decisions are numbered in the order they were made; a later one that
replaces an earlier one marks it _superseded_ and links its successor.

- [D267](../decisions/D0267-layered-semantics-a-synchronous-core-first.md) (1): Layered semantics, a synchronous core first
- [D268](../decisions/D0268-the-participant-protocol-an-undo-log-plus-commit-hooks.md) (2): The participant protocol: an undo log plus commit hooks
- [D269](../decisions/D0269-a-context-value-holds-the-stack-transact-returns-a-result.md) (3): A context value holds the stack; `transact` returns a `Result`
- [D270](../decisions/D0270-nesting-savepoints-the-parent-s-keyed-participant-wins.md) (4): Nesting: savepoints, the parent's keyed participant wins
- [D271](../decisions/D0271-dependencies-and-adapters.md) (5): Dependencies and adapters
- [D272](../decisions/D0272-the-failure-policy.md) (6): The failure policy
- [D273](../decisions/D0273-the-rollback-reason-is-an-enum.md) (7): The rollback reason is an enum
- [D274](../decisions/D0274-seshat-foreigncontext-is-a-context-this-copy-didn-t-make.md) (8): ~~`seshat/ForeignContext` is a context this copy didn't make~~
- [D275](../decisions/D0275-small-choices.md) (9): Small choices
- [D276](../decisions/D0276-seshat-foreigncontext-is-reserved-not-raised-by-the-core.md) (10): `seshat/ForeignContext` is reserved, not raised by the core
- [D277](../decisions/D0277-a-body-that-returns-no-result-still-settles-its-transaction.md) (11): A body that returns no `Result` still settles its transaction
- [D278](../decisions/D0278-a-rollback-runs-on-the-stack-and-accepts-no-writes.md) (12): A rollback runs on the stack, and accepts no writes
- [D279](../decisions/D0279-info-accessors-replace-the-guards-346.md) (13): Info accessors replace the guards (#346)
- [D280](../decisions/D0280-settle-hooks-and-isrollingback.md) (14): Settle hooks and `isRollingBack`
