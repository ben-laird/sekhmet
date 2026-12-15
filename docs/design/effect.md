# Effect design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `effect`, listed by its
new id and, in parentheses, the id it had here. This page keeps the rest of
the old decision record: the overview, the groupings and the prose between
the decisions._

> The decision record for `@sekhmet/effect`, kept as project history. The
> user docs are the package's [README](../../packages/effect/README.md) and
> its [`docs/`](../../packages/effect/docs/) pages, and the API reference is
> on [JSR](https://jsr.io/@sekhmet/effect/doc).

`@sekhmet/effect` runs effects on fibers: an `Effect` steps through
`Continuation`s on a `Fiber`, scheduled by a `Scheduler`, and completes with
a `Result` of its value or a `FiberError`.

This record starts with the migration of its enums to the shape of `Option`
and `Result` (#110). The decisions are numbered in the order they were made.
Later ones refine or replace earlier ones; where they do, the earlier text
stays, marked _superseded_ with a link to its successor.

- [D89](../decisions/D0089-every-enum-is-its-own-main-mini-feature-110.md) (1): Every enum is its own main/mini feature (#110)
- [D90](../decisions/D0090-the-scheduler-hands-out-a-main-schedulerstate-109-110.md) (2): The scheduler hands out a main `SchedulerState` (#109, #110)
- [D91](../decisions/D0091-fiber-and-scheduler-states-change-in-place.md) (3): Fiber and scheduler states change in place
- [D92](../decisions/D0092-a-step-budget-is-a-positive-integer-or-infinity-216.md) (4): A step budget is a positive integer or `Infinity` (#216)
- [D93](../decisions/D0093-main-s-and-andthen-or-and-orelse-infer-as-mini-s-do-15-220.md) (5): Main's `and`, `andThen`, `or` and `orElse` infer as mini's do (#15, #220)
- [D94](../decisions/D0094-success-and-failure-are-generic-in-everything-220.md) (6): `Success` and `Failure` are generic in everything (#220)
- [D95](../decisions/D0095-operators-chain-with-a-fourth-continuation-chained-219.md) (7): Operators chain with a fourth continuation, `Chained` (#219)
- [D96](../decisions/D0096-the-receiver-decides-values-and-errors-237.md) (8): The receiver decides values and errors (#237)
- [D97](../decisions/D0097-main-fibers-hand-out-main-results-and-errors-109-277.md) (9): Main fibers hand out main results and errors (#109, #277)
- [D98](../decisions/D0098-joineffect-is-generic-in-its-input-258.md) (10): `joinEffect` is generic in its input (#258)
- [D99](../decisions/D0099-zipwith-takes-an-object-and-combine-the-pair-owner-2026-12.md) (11): `zipWith` takes an object, and `combine` the pair (owner, 2026-12-02, #289)
- [D100](../decisions/D0100-ask-mapinput-and-provide-an-effect-s-input-289.md) (12): `ask`, `mapInput` and `provide`: an effect's input (#289)
- [D101](../decisions/D0101-a-throwing-task-doesn-t-stop-the-scheduler-215.md) (13): A throwing task doesn't stop the scheduler (#215)
- [D102](../decisions/D0102-a-schedule-knows-why-a-turn-starts-222-296.md) (14): A schedule knows why a turn starts (#222, #296)
- [D103](../decisions/D0103-effect-s-panics-carry-an-issue-owner-2026-12-03-164.md) (15): Effect's panics carry an issue (owner, 2026-12-03, #164)
- [D104](../decisions/D0104-sync-and-microtask-are-schedules-not-factories-owner-2026-12.md) (16): `sync` and `microtask` are schedules, not factories (owner, 2026-12-13, #364)
