# Machine design

> The decision record for `@sekhmet/machine`, kept as project history. The
> user docs are the package's [README](../../packages/machine/README.md).

Status: **Proposed** (2026-11-21). The package is an unpublished prototype
(`"publish": false`) on the `proto/machine-v2` branch, replayed onto main's
protocols on 2026-11-29 ([decision 18](#18-replayed-onto-mains-protocols-2026-11-29)).
[#102](https://github.com/ben-laird/sekhmet/issues/102) is the tracker; this
file is the source of truth for the decisions. Every choice below is a first
choice made while prototyping, for the owner to accept or replace.

The decisions are numbered in the order they were made. Later ones refine or
replace earlier ones; where they do, the earlier text stays, marked
_superseded_ with a link to its successor.

## Given (owner, 2026-11-21)

- The machine is invariant and the only mutable thing (the machine became
  covariant, its writer invariant, in [decision 12](#12-a-covariant-machine-an-invariant-writer));
  `state()` returns an
  immutable, covariant enum snapshot, replaced on a transition and never
  changed, so narrowing it is always sound (#98).
- An invalid transition is a `Result`, or ruled out by the types.
- A transition may be async: work that may be sync or async returns a `Vow`.
- Change notifications are out of scope until the owner's event library
  exists.

## Decisions (prototype, 2026-11-21)

### 1. One spec type parameter: `Machine<in out M extends Spec<S, E, A, R>>`

A machine's types are its state variants `S`, event variants `E`, what each
state accepts `A` (state kind → union of event kinds) and its handlers'
refusal `R`. They travel bundled as one `Spec`, so every related type takes
one argument: `Table<M>`, `State<M>`, `StateOf<M, "Open">`,
`Transition<M>`, `Rejection<M>`. `A` defaults to "every state accepts every
event" and `R` to `never`.

- **Alternative:** `Machine<in out S, in out E>` as the issue sketched, with
  `A` and `R` as trailing parameters (four in all), or with no `A` at all
  (rows optional per event, every rejection found at run time).
- **Cost:** `Spec` is variant tuples, not the user's enum class, so `state()`
  is a plain `Enum<S>`. An enum class with no members of its own (`Option`,
  `Result`, a `class BreakerState extends Enum<…> {}`) is structurally the
  same and passes to its guards; a main class with methods would be lost.
- **Cost:** TypeScript measures a handler's variance over the whole spec, so
  a `Table<Door>` is not a `Table<LooseDoor>` even when the two specs differ
  only in their refusal and no handler refuses. Separate parameters would
  measure each part on its own.

### 2. The table: per-state rows, keyed by state kind × event kind

`Table<M>` is `{ [state kind]: { [accepted event kind]: Handler } }`. Every
state kind must have a row, and a row has exactly the handlers its `A` entry
names: a missing or an extra handler is a type error. A handler gets an
`Arrival`, the snapshot and the event each narrowed to the handler's kinds
(and, since [decision 14](#14-handlers-see-the-generation-owner-decided-2026-11-24), the generation),
and returns `Result<State, Refusal>`, sync or as a promise.

- **Narrowed types are intersections.** `StateOf<M, K>` is
  `Enum<S & SomeVariant<K>>`, not `Enum<Isolate<S, K>>`. TypeScript can't
  relate `Extract` across kinds in generic code, so with `Isolate` a handler
  written for every state (`Arrival<M, StateKind<M>, J>`) didn't fit a single
  state's row; with the intersection it does (the slot and switch examples
  share one handler per event).
- **Alternative:** one function `(state, event) => Result<S, Invalid>`. It is
  simpler to write, but the types cannot say which events a state accepts,
  so `sendFrom` (decision 6) and `Terminal<M>` would be impossible, and every
  handler would re-`match` its own state and event.
- **Alternative:** a handler returns the next state directly, and a guard
  refusal is not modeled. The breaker needs refusals (a second trial in
  HalfOpen), so the `Ok` wrapping stays.

### 3. Sends during an async transition queue, first in, first out

Events are taken one at a time, in the order sent. An event sent while a
handler is in flight (or from inside a handler or a send's dependent) waits
its turn, and is handled by the state the machine is in when its turn comes,
not the state it was sent in. `isBusy()` says whether one is being handled.

- **Why:** no event is lost, order is kept, and a synchronous machine stays
  synchronous (with nothing queued, a sync handler's send settles at once).
- **Alternative:** reject a send while busy (`Err(Busy)`): simpler, but every
  caller must retry, and re-entrant sends from a handler always fail.
- **Alternative:** run handlers concurrently against the snapshot each was
  sent in, last-writer-wins or compare-and-swap. `sendFrom` already gives
  compare-and-swap per event (decision 6).
- **Deferred** (owner, 2026-11-21): cancellation of queued events, and a
  bound on the queue.

### 4. A self-transition is a transition

A handler that returns `Ok(state)` with the snapshot it was given is a
`Transition` whose `from` and `to` are the same snapshot. The machine does no
comparison of its own.

- **Why:** the handler decides; "no change" is a value equality the machine
  can't define for arbitrary enums. With no change notifications yet, nothing
  else depends on the distinction.
- **Alternative:** a self-transition settles as a distinct `Stayed` outcome,
  or is compared by identity and not reported; revisit with notifications.

### 5. A terminal state is a row with no handlers

A state kind whose `A` entry is `never` has the row `{}`, and every event
sent to it is `Unhandled`. `Terminal<M>` names those kinds, and
`isTerminal()` says whether the current state is one.

- **Alternative:** an explicit `final` marker, or a machine that refuses all
  later sends with its own `Finished` rejection.

### 6. `sendFrom`: sending from a narrowed snapshot

`sendFrom({ state, event })` infers the snapshot's kinds from its narrowed
type, and accepts only an event every one of those kinds accepts
(`AcceptedByAll`). The machine takes it only if it still holds that very
snapshot (by identity) when the event's turn comes; otherwise it is `Stale`.
It is the typed, compare-and-swap form of `send`.

### 7. Rejection names the state and the event

`Rejection<M>` is an enum (structured like `Option` since
[decision 16](#16-rejection-is-structured-like-option-owner-decided-2026-11-24)):
`Unhandled({ state, event })`,
`Refused({ state, event, refusal })` and `Stale({ expected, state, event })`.
It carries the snapshots and the event, not just their kinds.

### 8. A handler that throws or rejects is a panic

_Confirmed by the owner in [decision 10](#10-owner-answers-2026-11-21)._

Handlers run under a panic boundary passed to the machine (`panics`, the
`catchUnwind` pair of a panic runtime; one `catchUnwind` and panic's own
`PanicBoundary` since [decision 18](#18-replayed-onto-mains-protocols-2026-11-29)): a send settles `Panicked` with the
payload, the hook reports it, the machine stays where it was, and the queue
goes on. A send returns `Vow<Outcome<Result<Transition, Rejection>>>`, the
shape `@sekhmet/schema`'s `parse` returns (since
[#311](https://github.com/ben-laird/sekhmet/issues/311), 2026-12-08:
`Outcome` has two variants, and a rejection sits in the `Result` inside
`Ok`; it was `Vow<Outcome<Transition, Rejection, unknown>>`).

- **Alternative:** poison the machine after a panic (Rust's `Mutex`), so
  every later send is rejected.

### 9. Writers are function-typed properties

_Superseded by [decision 11](#11-a-writer-handed-out-once): the machine no
longer has writers at all._

`send` and `sendFrom` are readonly properties, not methods. TypeScript checks
a method's parameters bivariantly, so with methods a structural view such as
`{ readonly send: (event: unknown) => unknown }` would accept the machine and
send it any event (#98's third hole). A property's function type is checked
contravariantly, so that view is rejected.

- **Only half the hole closes.** TypeScript picks bivariance when the
  _target_ is a method signature, so the view `{ send(event: unknown): unknown }`
  still accepts the machine whatever `send` is declared as (pinned by the
  "known hole" test in `src/types.test.ts`). The same limit applies to the
  gen-main fix #98 proposes. Closing it needs the writer to be nominal (an
  unexported `unique symbol` key, or a separate writer capability), or the
  hole is documented as accepted.

### 10. Owner answers (2026-11-21)

The owner answered the prototype's open questions:

1. **Sends stay `Vow`-only.** There is no `sendNow` and no sync mode; a
   synchronous client reads a settled vow with `value()`.
2. **The method-view hole: a separate writer, handed out once**, following
   `Vow`'s resolver. See decision 11.
3. **The bundled `Machine<Spec<…>>` stays** for now (decision 1).
4. **A panic settles the send as `Panicked`** (decision 8): a vow that never
   settles is no answer, not an error state. The panic is reported to the
   runtime's hook **exactly once**, by the boundary the handler runs under
   (`catchUnwind` for a throw, `catchUnwindAsync` for a rejection; one
   `catchUnwind` for both since decision 18); the
   machine never reports it again, and re-raising the `Panicked` payload
   through the same runtime is not reported again either, since a runtime
   reports each payload once (pinned in `src/machine.test.ts`).
5. **Queue bounds and cancellation are deferred** (decision 3).
6. **The breaker keeps `trial` as its own event.**
7. **Publishing stays off** (`"publish": false`) until the package
   graduates.

### 11. A writer handed out once

A `Machine<M>` can only be read: `state()`, `isBusy()` and `isTerminal()`
are its whole surface. Sending goes through a `Writer<M>`
(`{ send, sendFrom }`, function-typed properties), which the machine hands
out once, when it is made:

- `new Machine<M>({ initial, table, panics, withWriter })` calls
  `withWriter(writer)` from its constructor, as `new Vow(executor)` hands
  its executor the resolver;
- `machineWithWriter<M>({ initial, table, panics })` returns
  `{ machine, writer }`, as `vowWithResolver` returns `{ vow, resolve }`.

The snapshot, queue and table live in an internal engine, shared by the
machine and its writer and exported by neither. The writer is invariant;
the machine became covariant in decision 12.

- **Closed:** no view of a machine can write to it, however it is typed. A
  method-syntax view `{ send(event: unknown): unknown }` of a machine is a
  type error ("Property 'send' is missing"), pinned in `src/types.test.ts`
  ("no view of a machine can write to it").
- **Closed:** a function-typed view of a writer with a wider event type is
  rejected, since its members are checked contravariantly.
- **Accepted** (owner, 2026-11-21): a method-syntax view of the _writer_
  (`{ send(event: unknown): unknown } = writer`) compiles, because
  TypeScript compares bivariantly when the target is a method. That is
  TypeScript's deliberate trade-off, the one `WritableStream`'s `write`,
  `Map.set` and arrays live with, and the carrier `vowWithResolver` returns
  has the same view (`{ resolve(value: unknown): void }`). Both are pinned
  in one test, named for the accepted trade-off.
- **Considered and ruled out** (owner, 2026-11-21): a nominal writer (an
  unexported `unique symbol` key) or free functions in place of a writer
  object would close that view too, but at too high a cost: every send
  would go through a symbol or a bare function, with no precedent in the
  repo, to guard against a view TypeScript lets through for every writable
  type ([#98](https://github.com/ben-laird/sekhmet/issues/98)'s third hole).
- **Note:** with no writing members, `Machine` could soundly be covariant
  (`out M`, like Rust's `&T`); it stays `in out` as the owner specified.
  _Superseded by decision 12._

### 12. A covariant machine, an invariant writer

_Owner, 2026-11-21._ `Machine<out M>` is covariant, since it only reads: a
`Machine<Door>` is a `Machine<LooseDoor>` when `Door`'s refusal narrows
`LooseDoor`'s, and the reverse is rejected. `Writer<in out M>` stays
invariant, so widening the writer is rejected in both directions. This is
`Vow`'s split: a covariant reader and a resolver that keeps the original
type.

- **What it took:** the bundled `Spec` checks covariantly as is (its
  members are `readonly`, and `state()` returns a covariant snapshot). The
  one member that forced invariance was private: the machine held the
  engine, whose `Table` takes the spec in parameter position. The machine
  now holds read closures over the engine (`() => State<M>` and two
  booleans), so the spec appears only in output position. No cast.
- **Pinned** in `src/types.test.ts` ("a machine and its snapshots are
  covariant; its writer is invariant"), in both orders against cached
  variance; the examples widen a `Machine<Slot<string>>` to a
  `Machine<Slot<unknown>>` and still reject the writer.

### 13. A generation counter (owner decided, 2026-11-24)

`machine.generation(): number` counts the machine's transitions: `0` in its
initial state, one more for every transition, self-transitions included
(decision 4). A rejection or a panic leaves it as it was. A `Transition`
names both sides, `fromGeneration` and `toGeneration`, and
`toGeneration` is always `fromGeneration + 1`. Snapshots stay plain enums:
the generation is the machine's, read beside the snapshot, not carried in
it.

- **Why:** a client can record the generation when work starts and tell
  later whether, and how far, the machine has moved since, without a
  payload of its own. The breaker's era check is the first use
  ([breaker decision 10](./breaker.md)).
- **Why two fields, not one `generation`:** they pair with `from` and `to`,
  so a reader never has to ask which side a lone `generation` names; a
  client that admits work on a transition reads `toGeneration`, the
  generation it is now in, with no `+ 1` of its own.
- **Alternative:** the generation in the snapshot (a wrapper, or a field
  on each variant). Ruled out by the owner: snapshots stay plain enums.
- **Alternative:** a self-transition doesn't count. Ruled out by the owner:
  every transition counts, so a counter never depends on comparing
  snapshots (decision 4).
- **Pinned** in `src/machine.test.ts` ("every transition moves the
  generation by one; a rejection or panic doesn't", "a self-transition
  moves the generation too", "an async transition moves the generation
  when it settles").

### 14. Handlers see the generation (owner decided, 2026-11-24)

An `Arrival` carries `generation`, beside `state` and `event`: the
machine's generation while it holds that snapshot, the `fromGeneration` of
the transition an `Ok` makes. A handler that records where work started
(the breaker's era, [breaker decision 10](./breaker.md)) reads it there,
and the generation it moves the machine to is `generation + 1`, the
transition's `toGeneration`.

- **Why:** the breaker had to reason that the transition closing it was
  the one after its trial's, `admitted.generation + 1`, because its
  handlers couldn't see the generation. With it on the arrival, a handler
  closes at the generation it is handling at, and no client keeps a `+ 1`
  of its own.
- **Why `generation`, not `fromGeneration`:** an arrival names one
  snapshot, `state`, so its one generation is that snapshot's; there is no
  `to` side yet to tell it apart from.
- **Pinned** in `src/machine.test.ts` ("a handler sees the generation it
  handles at").

### 15. Sends settle with main values (owner decided, 2026-11-24)

The machine has no main/mini split, so it hands out main values
([#109](https://github.com/ben-laird/sekhmet/issues/109)): a send settles
with a main `Outcome` (`@sekhmet/panic/outcome`) of a main `Result`, whose
methods (`unwrap`, `isPanicked`, then the `Result`'s `unwrapErr`, `isOk`,
…) are at hand. A main value subclasses
the mini one, so the mini functions still take it.

- **Why:** a package with no split chooses for its callers, and its
  callers aren't tree-shaking it. Mini outcomes gave them no methods and
  didn't compare equal to the main ones other packages hand out.
- **Kept mini:** the guard the handlers run under is internal and still
  builds mini outcomes; the engine builds a main one from each as it
  settles a send.
  `Vow` has no main form, so a send is still a `Vow`. _This whole bullet is
  superseded by
  [decision 18](#18-replayed-onto-mains-protocols-2026-11-29): the private
  guard is gone and internals still build mini vows, but `Vow` has a main
  form now, and a send is one._
- **Pinned** in `src/machine.test.ts` ("a send settles with a main
  Outcome").

### 16. `Rejection` is structured like `Option` (owner decided, 2026-11-24)

Every enum is structured the way `Option` and `Result` are
([#110](https://github.com/ben-laird/sekhmet/issues/110)), so `Rejection`
is a main/mini feature with its own export paths (`./rejection`,
`./rejection/mini`, `./rejection/mini/{accessors,core,predicates}`), as
`@sekhmet/issue`'s `attempt` is:

- **Mini core:** the exported `RejectionVariants`, the class
  `Rejection<out M>`, and the constructors `Unhandled(unhandled)`,
  `Refused(refused)` and `Stale(stale)`. What each variant names is an
  interface: `UnhandledEvent<M>`, `RefusedEvent<M>` and `StaleEvent<M>`
  (renamed from `Unhandled`, `Refused` and `Stale`, which are now the
  constructors).
- **Mini predicates:** `isUnhandled`, `isRefused`, `isStale`, each with an
  `…And` form whose overload pair keeps the false branch of an already
  narrowed rejection.
- **Mini accessors:** `rejectedState` and `rejectedEvent`, which every
  variant names, and `refusal`, an `Option` that only `Refused` fills.
  Named `rejected…` so the root export has no bare `state` or `event`
  function. _`refusal` was superseded by
  [decision 19](#19-refusal-is-dropped-owner-decided-2026-11-30)._
- **Main:** generated by `gen-main`; sends reject with main `Rejection`s
  ([decision 15](#15-sends-settle-with-main-values-owner-decided-2026-11-24)),
  and its `refusal()` is a main `Option` (_dropped by decision 19_).
- `Transition` moved to its own module, `src/transition.ts`.
- **A machine's states and events are ordinary enums** too, with runtime
  constructors; there is no `eventsOf` helper. An event's constructor
  returns its own variant, so it fits `sendFrom` (the README example and
  `src/examples/breaker.test.ts` build theirs that way).
- **Built on `feat/issue`:** the `…And` overload pairs need gen-main's
  narrowed receivers and overloaded predicates, which `feat/issue` adds, so
  `proto/machine-graduate` merges it. (`@sekhmet/issue` and those gen-main
  features are on main since #142, so `proto/machine-v2` merges nothing.)
- **Machine-internal enums:** none; the engine's queue holds an `Option`.
- **Pinned** in `src/rejection/**/*.test.ts`, and in `src/machine.test.ts`
  ("a send settles with a main Outcome, and a rejection is a main
  Rejection").

### 17. `Rejection` gets the full `Option`-style set (owner decided, 2026-11-24)

Beside its core and predicates, `Rejection` has what `Option` and `Result`
have, laid out the same way (`accessors.ts`, `unwrap.ts`):

- **Accessors:** `unhandled`, `refused` and `stale`, each variant's payload
  as an `Option`, beside `rejectedState`, `rejectedEvent` and `refusal`
  (_dropped by decision 19_).
- **Unwraps, per variant:** `expectUnhandled`/`unwrapUnhandled`/
  `unwrapUnhandledOr`/`unwrapUnhandledOrElse`, and the same for `Refused`
  and `Stale`. The `…OrElse` fallback is given the rejection, so it can
  read whichever variant it is; `unwrap…` panics with
  `"Rejection unwrap<Variant> failed!"`.
- **No transforms:** each payload's type is fixed by the spec, so a `map`
  over one would only return the same type; none is added.
- **Pinned** in `src/rejection/mini/{accessors,unwrap}.test.ts`.

### 18. Replayed onto main's protocols (2026-11-29)

`proto/machine-v2` replays the machine onto main and brings it to main's
rules. No numbered decision changed; each change follows a rule the owner
set for every package:

- **One `catchUnwind`** (#114, #125): handlers run under
  `panics.catchUnwind(handler)`, which adopts a returned promise, and its
  outcome is flattened with `fromCaught` (since #311, not flattened: the
  boundary's `Outcome<Result<…>>` is the send's). The private `guard`
  (`src/boundary.ts`) is gone, and so is machine's own `PanicBoundary`
  alias (`Pick<PanicRuntime, "catchUnwind" | "catchUnwindAsync">`):
  `panics` is `@sekhmet/panic/mini`'s `PanicBoundary`, which the root's
  runtime satisfies. A panic is still reported once and settles the send
  as `Panicked` (decisions 8 and 10).
- **Main values** (#109, decision 15): a send (`Sending<M>`) is a main
  `Vow` (`@sekhmet/vow`) of a main `Outcome`, converted once, as the send
  is made, with `Vow.fromMini`. Internals still build mini vows.
- **Double faults** (a hook that throws while it reports a handler's
  panic) follow main's `catchUnwind` contract. Sync: the
  `Panic (panic/HookFailure)` escapes the call that drained the queue, usually the
  send, and the machine keeps draining: the send settles
  `Panicked(<handler's payload>)`, `isBusy()` clears and later sends
  settle, as `@sekhmet/dispatch` drains its listeners. Async: the send
  settles `Panicked(<handler's payload>)` and the `Panic (panic/HookFailure)`
  escapes as an unhandled rejection. The old `boundary.ts` instead settled
  an async double fault as `Panicked(Panic (PanicHook))`. Pinned in
  `src/machine.test.ts` ("a sync double fault escapes the send, and the
  machine keeps draining"), on the sync path only.
  _A send's dependent that meets a double fault of its own (2026-11-29, a
  breaker policy under its own boundary) is held the same way: its
  `Panic (panic/HookFailure)` passes through the boundary a send settles under,
  never reported again, and escapes once the queue has drained. Pinned in
  "a double fault a send's dependent met escapes once, not reported
  again"._
- **Generated main `Rejection`** regenerated with main's gen-main: its
  `unwrap…OrElse` fallbacks are now given a main `Rejection`.
- **Pinned** in `src/machine.test.ts` ("a send is a main Vow, settled or in
  flight").

### 19. `refusal` is dropped (owner decided, 2026-11-30)

`refusal()` read one variant, `Refused`, under its payload's name, which the
variant-name rule (#110; the patterns skill, "Every enum is structured like
`Option` and `Result`") retires. `refused()` already covers it:
`rejection.refused().map(({ refusal }) => refusal)` reads the same `Option`.
It is removed from mini and main with no alias (pre-1.0). `rejectedState`
and `rejectedEvent` stay: they span every variant, and a helper that spans
variants is named for what the group means.

### 20. `Rejection`'s unwraps raise enum's issue (owner decided, 2026-12-03)

Part of [#164](https://github.com/ben-laird/sekhmet/issues/164)'s step 4:
`Rejection`'s `expect…` and `unwrap…` call enum's `assertIsolated` with
their message, so a failed one throws `Panic (enum/UnexpectedVariant)`
with the caller's (or the default) message, and as its cause an issue whose
facts are `{ expected: [kind], actual: self, cause: payload }`. Before, the
cause was the rejection itself. There is no machine code for an unwrap, and
the machine raises no other panic of its own: a handler's throw is the
handler's, caught by the boundary (decision 8). Pinned in
`src/rejection/mini/unwrap.test.ts`.

## Example clients (prototype, 2026-11-21)

`packages/machine/src/examples/` holds three clients, as tests:

- **`slot.test.ts`, an `Option` handle (#98).** `Slot<T>` inserts and takes;
  `take` returns the transition's `from`. Widening the handle is a type
  error and a narrowed snapshot never goes stale, so both of #98's `Option`
  holes close. Friction: the handle is synchronous, but a send returns a
  `Vow`, so the client reads it with `value()` and asserts it settled.
  _Enum's own handle is `OptionSlot`, and `LatchSlot` for the next one, since
  2026-11-30 ([enum 4](enum.md#4-enums-are-immutable-slots-change-98))._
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
  by [decision 13](#13-a-generation-counter-owner-decided-2026-11-24) and
  breaker decision 10, 2026-11-24_). The breaker's
  sketch took a closed-era result for the trial's; the fix is a payload on
  the event (breaker decision 4). A machine-level generation (a counter that
  every transition bumps, readable from the snapshot) would let any client
  tie later events to the state that started them, without its own payload.
- **Main and mini outcomes mix** (_answered by
  [#109](https://github.com/ben-laird/sekhmet/issues/109) and
  [decision 15](#15-sends-settle-with-main-values-owner-decided-2026-11-24),
  2026-11-24: a package with no split hands out main values_). A writer's sends settle with mini
  `Outcome`s while `@sekhmet/issue`'s main `Recovery` settles with main
  ones, so `assertEquals` between the two fails on the prototype. This is a
  repo-wide main/mini question, not the machine's; it showed up here first.
- **`Stale` and `Unhandled` collapse to one reason for the client.** The
  breaker maps both to `"busy"`; nothing in it needed them apart.
