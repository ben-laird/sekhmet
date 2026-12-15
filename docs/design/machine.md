# Machine design

_Each numbered decision below is now its own hu record in
[`docs/decisions/`](../decisions/README.md), scope `machine`, listed by its
new id and, in parentheses, the id it had here. This page keeps the rest of
the old decision record: the overview, the groupings and the prose between
the decisions._

> The decision record for `@sekhmet/machine`, kept as project history. The
> user docs are the package's [README](../../packages/machine/README.md).

Status: **Proposed** (2026-11-21). The package is an unpublished prototype
(`"publish": false`) on the `proto/machine-v2` branch, replayed onto main's
protocols on 2026-11-29 ([decision 18](../decisions/D0185-replayed-onto-main-s-protocols-2026-11-29.md)).
[#102](https://github.com/ben-laird/sekhmet/issues/102) is the tracker; this
file is the source of truth for the decisions. Every choice below is a first
choice made while prototyping, for the owner to accept or replace.

The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

## Given (owner, 2026-11-21)

- The machine is invariant and the only mutable thing (the machine became
  covariant, its writer invariant, in [decision 12](../decisions/D0179-a-covariant-machine-an-invariant-writer.md));
  `state()` returns an
  immutable, covariant enum snapshot, replaced on a transition and never
  changed, so narrowing it is always sound (#98).
- An invalid transition is a `Result`, or ruled out by the types.
- A transition may be async: work that may be sync or async returns a `Vow`.
- Change notifications are out of scope until the owner's event library
  exists.

## Decisions (prototype, 2026-11-21)

- [D168](../decisions/D0168-one-spec-type-parameter-machine-in-out-m-extends-spec-s-e-a.md) (1): One spec type parameter: `Machine<in out M extends Spec<S, E, A, R>>`
- [D169](../decisions/D0169-the-table-per-state-rows-keyed-by-state-kind-event-kind.md) (2): The table: per-state rows, keyed by state kind × event kind
- [D170](../decisions/D0170-sends-during-an-async-transition-queue-first-in-first-out.md) (3): Sends during an async transition queue, first in, first out
- [D171](../decisions/D0171-a-self-transition-is-a-transition.md) (4): A self-transition is a transition
- [D172](../decisions/D0172-a-terminal-state-is-a-row-with-no-handlers.md) (5): A terminal state is a row with no handlers
- [D173](../decisions/D0173-sendfrom-sending-from-a-narrowed-snapshot.md) (6): `sendFrom`: sending from a narrowed snapshot
- [D174](../decisions/D0174-rejection-names-the-state-and-the-event.md) (7): Rejection names the state and the event
- [D175](../decisions/D0175-a-handler-that-throws-or-rejects-is-a-panic.md) (8): A handler that throws or rejects is a panic
- [D176](../decisions/D0176-writers-are-function-typed-properties.md) (9): Writers are function-typed properties
- [D177](../decisions/D0177-owner-answers-2026-11-21.md) (10): Owner answers (2026-11-21)
- [D178](../decisions/D0178-a-writer-handed-out-once.md) (11): A writer handed out once
- [D179](../decisions/D0179-a-covariant-machine-an-invariant-writer.md) (12): A covariant machine, an invariant writer
- [D180](../decisions/D0180-a-generation-counter-owner-decided-2026-11-24.md) (13): A generation counter (owner decided, 2026-11-24)
- [D181](../decisions/D0181-handlers-see-the-generation-owner-decided-2026-11-24.md) (14): Handlers see the generation (owner decided, 2026-11-24)
- [D182](../decisions/D0182-sends-settle-with-main-values-owner-decided-2026-11-24.md) (15): Sends settle with main values (owner decided, 2026-11-24)
- [D183](../decisions/D0183-rejection-is-structured-like-option-owner-decided-2026-11-24.md) (16): `Rejection` is structured like `Option` (owner decided, 2026-11-24)
- [D184](../decisions/D0184-rejection-gets-the-full-option-style-set-owner-decided-2026.md) (17): `Rejection` gets the full `Option`-style set (owner decided, 2026-11-24)
- [D185](../decisions/D0185-replayed-onto-main-s-protocols-2026-11-29.md) (18): Replayed onto main's protocols (2026-11-29)
- [D186](../decisions/D0186-refusal-is-dropped-owner-decided-2026-11-30.md) (19): `refusal` is dropped (owner decided, 2026-11-30)
- [D187](../decisions/D0187-rejection-s-unwraps-raise-enum-s-issue-owner-decided-2026-12.md) (20): `Rejection`'s unwraps raise enum's issue (owner decided, 2026-12-03)

## Example clients (prototype, 2026-11-21)

`packages/machine/src/examples/` holds three clients, as tests:

- **`slot.test.ts`, an `Option` handle (#98).** `Slot<T>` inserts and takes;
  `take` returns the transition's `from`. Widening the handle is a type
  error and a narrowed snapshot never goes stale, so both of #98's `Option`
  holes close. Friction: the handle is synchronous, but a send returns a
  `Vow`, so the client reads it with `value()` and asserts it settled.
  _Enum's own handle is `OptionSlot`, and `LatchSlot` for the next one, since
  2026-11-30 ([enum 4](../decisions/D0108-enums-are-immutable-slots-change-98.md))._
- **`switch.test.ts`, a `Latch` handle (#98).** The same shape, two
  variants; #98's widening and stale-narrowing examples are both rejected or
  sound.
- **`breaker.test.ts`, a sketch of the breaker (#103).** `Closed`, `Open`
  and `HalfOpen` with an injected clock, trip rule and probe rule. Refusals
  carry the reason (`"cooling down"`, `"trial in flight"`), a call's result
  while `Open` is `Unhandled`, and `guarded` admits a call with `sendFrom`
  (compare-and-swap) so the probe and the trial see the state they checked.
  The trial is a separate event, since one trial at a time needs a
  `HalfOpen(trials)` count the handler can refuse on.

### Open for the owner

The sync send, the method-syntax view, panics and queue bounds were
answered in decisions 10 and 11. Still open:

- **A row built elsewhere** may carry an extra handler that the machine
  would run (pinned in `src/types.test.ts`): a row's keys are all it has at
  run time.
- **Deferred:** queue bounds and canceling queued events (decision 3).

## Findings from the breaker (2026-11-21)

`@sekhmet/breaker` (#103, on `proto/breaker`) is the first real client. What
it showed, for the owner to weigh before the machine graduates:

- **Carried well.** The table reads as the state diagram, refusals carry
  the breaker's reasons, `sendFrom` made admission compare-and-swap, and the
  writer stays private to the breaker, so its callers can only read. A
  synchronous table kept the guarded call synchronous through `andThen`.
- **Events need typed constructors** (_answered by
  [#110](https://github.com/ben-laird/sekhmet/issues/110), 2026-11-24: a
  machine's states and events are ordinary enums, structured like `Option`
  and `Result`, with runtime constructors; there is no `eventsOf` helper.
  The breaker's `BreakerEvent` constructors return their own variant, so
  they fit `sendFrom`_). Inside `sendFrom`, `new Enum("probe")`
  is not narrowed to `EventOf<M, "probe">`, because the event's type depends
  on the inferred snapshot kind; the breaker writes `probe()`, `trial()`,
  `success(admitted)` and `failure(admitted)`. A spec-level helper (say
  `eventsOf<M>()`, or constructors generated from the variants) would save
  every client writing them.
- **A result needs to know which state let its call through** (_answered
  by [decision 13](../decisions/D0180-a-generation-counter-owner-decided-2026-11-24.md) and
  breaker decision 10, 2026-11-24_). The breaker's
  sketch took a closed-era result for the trial's; the fix is a payload on
  the event (breaker decision 4). A machine-level generation (a counter that
  every transition bumps, readable from the snapshot) would let any client
  tie later events to the state that started them, without its own payload.
- **Main and mini outcomes mix** (_answered by
  [#109](https://github.com/ben-laird/sekhmet/issues/109) and
  [decision 15](../decisions/D0182-sends-settle-with-main-values-owner-decided-2026-11-24.md),
  2026-11-24: a package with no split hands out main values_). A writer's sends settle with mini
  `Outcome`s while `@sekhmet/issue`'s main `Recovery` settles with main
  ones, so `assertEquals` between the two fails on the prototype. This is a
  repo-wide main/mini question, not the machine's; it showed up here first.
- **`Stale` and `Unhandled` collapse to one reason for the client.** The
  breaker maps both to `"busy"`; nothing in it needed them apart.
