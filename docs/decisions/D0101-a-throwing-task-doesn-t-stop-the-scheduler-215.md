---
id: D101
title: 'A throwing task doesn''t stop the scheduler (#215)'
status: accepted
date: 2026-12-02
decision-makers: []
scope: effect
issues: []
changes: []
resolves: []
supersedes: []
superseded_by: []
amends: []
amended_by: []
tags: []
aliases: ["effect#13"]
---

# D101: A throwing task doesn't stop the scheduler (#215)

A raw task that threw inside a turn left the `Scheduler` `Running` (or
`Scheduled`, after a yield) for good: the throw escaped the turn loop before it
reset the state, the rest of the turn's batch was lost, and every later `run`
only queued its task, so every fiber forked afterwards hung. Now each task's
throw is caught, the rest of the batch runs, and the turn loop goes on. What the
tasks threw is rethrown once the scheduler is `Idle` or its next turn is
dispatched (`Scheduled`), so the throw still reaches whoever ran the turn:
`run`'s caller on `sync`, the event loop on a schedule that yields. One throw
leaves unchanged; several leave as one plain `AggregateError` (_superseded_
by [decision 15](D0103-effect-s-panics-carry-an-issue-owner-2026-12-03-164.md): one
`Panic (effect/TasksThrew)`), as
[vow's `resolve`](D0294-a-single-throw-unchanged-several-as-an-aggregateerror-125.md)
does with its dependents' throws. Reporting the throw some other way, such as
through a `PanicBoundary`, is left to #249. _Decided by the owner, 2026-12-02
(#215)._

**The throw leaves after the burst.** On `sync`, or any schedule that calls
back synchronously, the turns that run without a yield run first, then the
throw leaves `run`. Before, it left at once and stopped the scheduler.

**A step that returns anything but a continuation ends its fiber `Panicked`.**
Types rule it out, but untyped code can return `undefined`, a `Promise` (from an
`async` function, the likeliest case), a number or a plain object from an
effect's function or a `Deferred` step, or resolve an `Async` with one.
Matching on it threw outside the fiber's `try`: out of the turn, which for
`undefined` stopped the shared scheduler, while anything else left the fiber
`Running` for good. Before it steps, the fiber now checks that the output is a
continuation by its shape (a struct whose variant is `Ready`, `Async`,
`Deferred` or `Chained`; not `instanceof`, which fails across copies of the
package), and otherwise ends `Panicked` with a `NotAContinuation` panic, whose
cause is the value it got (_superseded_ by
[decision 15](D0103-effect-s-panics-carry-an-issue-owner-2026-12-03-164.md): an
`effect/NotAContinuation` issue holding it) and whose message names it, with a hint for a
`Promise` (use `Async`) and a bare `Result` (wrap it in `Ready`). _Decided by
the owner, 2026-12-02 (#215)._

**An `Async` resolved during its setup keeps what it was given** (#301). Its
early resolution was held in a variable that `undefined` also meant "not
resolved", so `resolve(undefined)` called before the function returned left the
fiber `Suspended` for good. It is now held in a box, so the fiber goes on and
ends `Panicked` as above; and a fiber canceled during that setup skips the
cleanup, as for any work that resolved early.

**A turn continued after a yield is `Running`.** A turn that a yielding
schedule called back later ran its tasks with the state still `Scheduled`; it
now goes through the same entry as the first turn, which sets `Running`.

**Left to #249:** how a task's throw is reported, and what happens when a
schedule function itself throws, which still leaves the scheduler `Scheduled`
for good.

