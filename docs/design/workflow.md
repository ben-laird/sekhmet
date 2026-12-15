# Workflow design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `workflow`, listed by its
new id and, in parentheses, the id it had here. This page keeps the rest of
the old decision record: the overview, the groupings and the prose between
the decisions._

> The decision record for `@sekhmet/workflow`, kept as project history. The
> user docs are the package's [README](../../packages/workflow/README.md) and
> its [`docs/`](../../packages/workflow/docs/) pages, and the API reference is
> on [JSR](https://jsr.io/@sekhmet/workflow/doc).

`@sekhmet/workflow` holds the helpers that mark the state of the code itself:
`todo` and `unimplemented`, `unreachable`, and the invariant checks
`invariant`, `invariantEqual`, `defined` and `satisfies`. Each panics, with a
typed record of what it was told and a guard that recognizes its panic.

This record starts with step 4 of
[#164](https://github.com/ben-laird/sekhmet/issues/164), which made the
helpers' panics carry issues. The decisions before it were not written down
here; the package's module docs and guides describe the behavior they left.
The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

- [D299](../decisions/D0299-a-workflow-panic-s-cause-is-an-issue-owner-2026-12-03-164.md) (1): A workflow panic's cause is an issue (owner, 2026-12-03, #164)
- [D300](../decisions/D0300-the-guards-recognize-a-panic-by-its-issue-s-code-owner-2026.md) (2): The guards recognize a panic by its issue's code (owner, 2026-12-03, #276)
- [D301](../decisions/D0301-workflowpanic-is-removed-2026-12-03-164.md) (3): `WorkflowPanic` is removed (2026-12-03, #164)
- [D302](../decisions/D0302-the-records-are-named-info-owner-2026-12-04-164.md) (4): The records are named `…Info` (owner, 2026-12-04, #164)
- [D303](../decisions/D0303-the-guards-check-the-info-s-keys-too-2026-12-03-164-review.md) (5): The guards check the info's keys too (2026-12-03, #164 review)
- [D304](../decisions/D0304-an-issue-s-message-is-the-header-the-panic-s-carries-the.md) (6): An issue's message is the header; the panic's carries the values (owner, 2026-12-03, #164)
- [D305](../decisions/D0305-the-guards-check-the-info-s-types-owner-2026-12-03-164.md) (7): The guards check the info's types (owner, 2026-12-03, #164)
- [D306](../decisions/D0306-info-accessors-replace-the-guards-owner-2026-12-13-346.md) (8): Info accessors replace the guards (owner, 2026-12-13, #346)
