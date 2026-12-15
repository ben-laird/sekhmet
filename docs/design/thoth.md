# Thoth design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `thoth`, listed by its new
id and, in parentheses, the id it had here. This page keeps the rest of the
old decision record: the overview, the groupings and the prose between the
decisions._

> The decision record for `@sekhmet/thoth`, kept as project history. The
> user docs are the package's [README](../../packages/thoth/README.md) and
> its [`docs/`](../../packages/thoth/docs/) pages. The package is an
> unpublished prototype (`"publish": false`) while
> [#356](https://github.com/ben-laird/sekhmet/issues/356) settles it.

The design (2026-12-13) asked how to see what a nun graph, and later an
atum realm, did: what happened in what order, why something ran, what the
graph looks like now, and what went wrong. The owner fixed its frame (a
trace as data, an opt-in tracer passed in that costs nothing when absent, a
new package, no module-level state, and #344's rule of representations,
never access) and decided four of its questions the same day; the rest are
built as the design recommended and listed in T5; the owner confirmed
them, and T6 to T9, on 2026-12-14 (#373).
Decisions are numbered in the order they were made; a later one that
replaces an earlier one marks it _superseded_ and links its successor.

- [D281](../decisions/D0281-a-package-of-its-own-sekhmet-thoth.md) (T1): A package of its own: `@sekhmet/thoth`
- [D282](../decisions/D0282-trace-records-are-repo-enums.md) (T2): Trace records are repo enums
- [D283](../decisions/D0283-two-tiers-of-access.md) (T3): Two tiers of access
- [D284](../decisions/D0284-the-phases.md) (T4): The phases
- [D285](../decisions/D0285-built-as-the-design-recommended-confirmed-by-the-owner.md) (T5): Built as the design recommended, confirmed by the owner
- [D286](../decisions/D0286-each-record-family-is-an-enum-where-it-is-emitted-the.md) (T6): Each record family is an enum where it is emitted; the envelope is plain data around it
- [D287](../decisions/D0287-the-recorder.md) (T7): The recorder
- [D288](../decisions/D0288-consumers-hear-the-trace-when-the-graph-is-quiet.md) (T8): Consumers hear the trace when the graph is quiet
- [D289](../decisions/D0289-the-topology-as-trace-records-graph-and-idof.md) (T9): The topology as trace records; `graph` and `idOf`
