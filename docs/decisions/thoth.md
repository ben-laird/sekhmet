# Thoth design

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

## T1. A package of its own: `@sekhmet/thoth`

_Decided by the owner on 2026-12-13 (#356, design question 9)._

- **The name:** Thoth, the god of writing and record-keeping, Seshat's
  counterpart. The alternatives were `wadjet` (the watching eye) and
  `anubis` (the judge).
- **A prototype:** `"publish": false`, depending on `@sekhmet/nun`, and on
  `@sekhmet/atum` once atum emits events (phase 4).
- **No module-level mutable state:** a recorder's log, span stack and ids
  live in the value `tracing()` returns. Its `src` is in readiness's
  `STATELESS_ROOTS`, beside nun's and atum's.
- **nun and atum only call; they never hold the log.** They define the
  protocol they call (nun's `Tracer`, in `@sekhmet/nun/trace`), and thoth
  implements it. No package below nun is needed.

## T2. Trace records are repo enums

_Decided by the owner on 2026-12-13 (#356, design question 1)._ The
design recommended plain `{ kind, … }` objects, as an exception to
the patterns skill's enum rule. The owner chose enums: each record family is an
enum structured like `Option` and `Result` (an exported `…Variants` type,
a mini class, a constructor per variant, predicates, accessors and the
unwrap set, and a main generated with `construct: "variant"`), with a
`toJSON`, so the trace stays serializable.

Where each family lives, and how the envelope composes with it, is
recorded in T6 once phase 1 builds it.

## T3. Two tiers of access

_Decided by the owner on 2026-12-13 (#356, design question 10; #357)._

- **The ordinary API never grants access.** Nothing a tracer is handed,
  and nothing reachable from a trace event or the trace's read side, is a
  node, view, subscription, observer, transaction or internal key. The
  protocol's arguments are plain data, ids and graph handles (which are
  representations, nun R27).
- **`getStructParams` and symbol keys are a documented break-glass,** like
  Rust's `unsafe`: a receiver's params hold its tracer under an internal
  symbol key, which a caller can reach that way, and the docs say so.
  _Superseded by nun R32 (2026-12-13, #357): a receiver's params are one
  sealed box, and nothing a user holds reaches its tracer; primordials
  decision 3 retires break-glass access to tier-3 state._
- **Inspection outputs have no break-glass at all.** A trace event, and
  everything reachable from one, is plain data and enums of plain data; a
  handle stays nun's frozen object of closures. _Amended after the phase
  0-3 review (2026-12-13):_ an event was frozen but its record wasn't, so
  `getStructParams` reached the record's params and rewrote a label in
  both `events()` and `graph()`. The recorder now freezes each record all
  the way down as it records it (the record, its params, its variant
  tuple and its payload), so not even the break-glass changes a trace.
- **The tracer goes into nun's nodes under an internal key,** passed
  through `channel({ tracer })` and inherited by operators. _(Since nun
  R32 it sits in each receiver's sealed kernel, and phase 2 of #357 moves
  it further.)_
- **The protocol holds no work and no break-glass** (owner, #357, after
  the phase 0-3 review): nun calls `begin` and `end` around work it does
  itself, so a tracer is handed nothing it can call into nun (nun R31).
- **A tracer can't break what it watches** (owner, 2026-12-13): nun
  finishes its own state change whatever the tracer does; a throwing
  tracer is reported through the node's `panics` as `nun/TracerThrew`,
  and nun carries on, as it does past a throwing observer, still calling
  the tracer after (nun R31).

## T4. The phases

_Decided by the owner on 2026-12-13 (#356)._ The design's plan is built in
order, each phase its own commit, shown by a test:

0. The scaffold and this record.
1. nun's protocol and the recorder: a send through `map` traces
   `Sent → Delivery → Sent → Delivery`, each delivery naming its send.
2. Delivery to consumers when the graph is quiet: `trace.receiver()`.
3. The topology (#344's deferred option C as trace records): `Opened`,
   `Linked`, `Unlinked` and `Finished`; `graph(events)` and
   `trace.idOf(handle)`.

Later runs: atum's protocol (phase 4), transactions and failures with
seshat's rollback reason (phase 5), the detectors (phase 6), and values and
time (phase 7).

## T5. Built as the design recommended, confirmed by the owner

_Every choice below, and those flagged in T6 to T9, confirmed by the owner (2026-12-14, #373)._

_Built 2026-12-13 (#356)._ The owner asked for these to be built as the
design recommends and flagged here:

- **Causes:** `parent` from a span stack, plus explicit `causes` where
  pushing and nesting differ (design question 2).
- **Delivery to consumers:** buffered, and drained when the graph is quiet,
  through an untraced nun receiver (question 3).
- **Values:** opt-in through `tracing({ values })` (question 4; phase 7).
- **Ids:** dense numbers per recorder, in timeline order (question 6).
- **Halves:** `tracing({ panics })` returns `{ tracer, trace }`, as
  `channel` does (question 7).
- **Several recorders:** an operator inherits its primary source's tracer,
  the same rule as its `panics` (question 8).
- **Timers are roots** for now: a timer firing has no cause (question 12).
- **The log is unbounded**, with `keep?` for a ring buffer (question 13).

The fixes after the phase 0-3 review (2026-12-13) settled four questions
with the owner (nun drives spans itself, a throwing tracer is isolated
and reported, quiet is per recorder with an optional scheduler, and
records freeze all the way down) and built these choices the owner
hadn't decided; each is confirmed by the owner (2026-12-14, #373):

- **`Sent` stays a span,** now driven by nun with `begin` and `end`
  (nun R31), not an instant.
- **`end({ of, aborted })` takes one object,** per the named-arguments
  rule, with `aborted` required: nun always knows it. The review sketched
  `end(id, { aborted? })`.
- **`open(describe)` keeps its callback:** `describe` only builds a
  record and reaches no node, so it can't call into nun. The
  alternative, `open()` returning an id and an `Opened` fact after it,
  makes two calls of one.
- **A tracer that threw is still called,** each throw reported (nun
  R31).
- **An `end` out of order panics** with `thoth/NotInnermostSpan` and
  records nothing (T7).
- **The recorder freezes the records,** not nun's constructors or
  gen-main's `fromMini`, so other enums are untouched (T3).
- **A scheduled drain that finds a span open waits** for the next quiet
  moment's task (T8).
- T6, T8's last bullet and T9's `identify` were already flagged.

## T6. Each record family is an enum where it is emitted; the envelope is plain data around it

_Built 2026-12-13 (#356, phase 1), settling T2's open part; confirmed by the owner (2026-12-14, #373)._

- **A family's enum lives in the package that builds it.** nun's records
  are `NunRecord`, in nun (`@sekhmet/nun/trace-record`), since nun's
  kernel builds them and thoth must not sit below nun (nun R31). thoth's
  own are `ThothRecord` (`@sekhmet/thoth/record`): `Mark({ label })`,
  which `trace.mark` writes, and `End({ of, aborted })`, which closes a
  span. atum's will be `AtumRecord`, in atum (phase 4). Each is a main/mini
  feature with a generated main, its variants carrying one plain,
  readonly record each (optional fields left out, never `undefined`).
- **`toJSON` is a method on the mini class,** so a record of either form
  serializes as its kind beside its fields (`{ kind: "Sent", node: 1,
  signal: "Next" }`). It is the one method an enum class carries itself:
  `JSON.stringify` looks for a `toJSON` member, and a free function
  wouldn't make a mini record serializable. gen-main leaves it alone, and
  main inherits it.
- **The envelope is a frozen plain object, not an enum:** a `TraceEvent`
  is `{ id, phase, parent?, causes, record }`, with `record` the enum.
  `phase` (`"instant" | "begin" | "end"`) is a field, like nun's
  `Closed({ by })`, so a filter on it needs no import, and a span's end is
  an event of phase `"end"` whose record is `End({ of, aborted })`.
  `JSON.stringify` writes the envelope's fields and the record's
  `toJSON`, so a whole trace round-trips through JSON with no code of its
  own. The design's `time?` waits for phase 7.
  Rejected: an envelope enum (`Instant | Begin | End`, each carrying the
  ids and a record), which spells the phase twice (in the variant and,
  for an end, in its record), and makes every read of `id` a `match`.
- **The trace hands out main records.** The tracer takes mini
  `NunRecord`s, as nun's kernel builds them, and the recorder converts
  each once, as it records it (`NunRecord.fromMini`), so `trace.events()`
  holds main values only (the patterns skill, "What a package hands out").

## T7. The recorder

_Built 2026-12-13 (#356, phase 1)._

- **`tracing({ panics, keep?, scheduler? })` returns `{ tracer, trace }`** (T5). The
  `tracer` is a frozen object of `open`, `fact`, `begin`, `end` and
  `identify`; the `trace` a frozen object of `events()`, `mark(label)`,
  `since(mark)`, `receiver()` (T8) and `idOf(handle)` (T9). Neither is a
  `Struct`, so neither has params to reach.
- **Ids are dense from 1, per recorder** (T5): events in one sequence,
  subjects in another, both in timeline order.
- **`parent` is the innermost open span** as the event is recorded; a
  span's end has the same parent as its begin. `begin` pushes the span on
  the recorder's stack and `end` pops it; nun calls `end` in a `finally`,
  `aborted` when its work threw (nun R31, amended after the phase 0-3
  review: the protocol's `span({ run })` handed the tracer nun's work).
  An `end` that names a span other than the innermost open one panics
  with `thoth/NotInnermostSpan` and records nothing, so a caller holding
  the public `tracer` can't unbalance the stack nun's spans nest on.
  _Confirmed by the owner (2026-12-14, #373)._
- **`keep`** drops the oldest events past it (T5's ring buffer); a `keep`
  that is not a whole number of at least 1 panics with
  `thoth/InvalidKeep`, as nun's bounds do (nun R25). It is a real ring
  of `keep` slots, so recording past the limit costs O(1) per event
  (the first build shifted the log, O(`keep`) each); `events()` copies
  it out oldest first.
- **`since(mark)`** is every event after the one with that id, whatever
  its kind, so it slices on any event, a `Mark` most often.

## T8. Consumers hear the trace when the graph is quiet

_Built 2026-12-13 (#356, phase 2), as T5's recommendation; confirmed by the owner (2026-12-14, #373)._

- **`trace.receiver()`** hands out a new main nun `Receiver<TraceEvent>`
  on each call, over an untraced channel of the recorder's, in order.
  _Corrected 2026-12-14 (owner, #362):_ it hears what is delivered after
  its first `subscribe`, not after `trace.receiver()`, since a channel
  keeps nothing for a subscriber still to come; so a receiver made inside
  a delivery of a traced node can hear `end` records whose `begin` it
  never heard.
- **The recorder lets go of an unobserved consumer** (owner, 2026-12-14,
  #362). The receiver is the channel's `closeWhenUnobserved()` view, so
  once every subscription to it has ended (unsubscribed, or detached for
  throwing) it closes, and the recorder drops its outlet and closes the
  channel; a later `subscribe` hears only its end (call `trace.receiver()`
  again). Closing it does the same. Before, the recorder dropped an outlet
  only when its send was refused, so a receiver whose subscribers had all
  left was fed for as long as the recorder lived. A receiver never
  subscribed at all is still fed, into a channel nobody hears, until it
  is closed.
- **Recording is synchronous; delivery waits for quiet.** An event is
  logged as it happens, and queued for consumers. The queue drains only
  when no span is open: after an instant recorded outside any span (an
  `Opened`, a `Mark`), and when an outermost span ends. So a consumer
  never runs inside a delivery of this recorder's nodes, or inside a
  send before its signal is posted (the reason a send is a span, nun
  R31), and a later atum compute won't track a consumer's reads.
- **Quiet is per recorder** (owner, 2026-12-13, after the phase 0-3
  review, which found the first wording, "never inside a nun delivery or
  a send", too broad). The recorder sees only the spans of the nodes it
  traces, so by default a consumer can run inside the delivery of an
  untraced node, or of one another recorder traces, whose observer sent
  into a traced node; and with one recorder it runs inside
  `sender.send`, once that send's own deliveries have finished, before
  `send` returns. The promise is "quiet with respect to this recorder's
  traced nodes", and `Trace.receiver`'s TSDoc says so.
- **An optional scheduler defers the drain** (owner, 2026-12-13):
  `tracing({ panics, scheduler? })` takes a nun `Scheduler`
  (`realScheduler()`, `VirtualScheduler`). Given one, a quiet moment
  schedules one task (`delay: 0`) instead of draining, and the task
  drains what is queued, so a consumer never runs inside any delivery,
  traced or not; a task that finds a span open leaves the queue for the
  next quiet moment's task. The return type is the same either way. The
  use cases: a devtools consumer that renders into the app's own realm
  (an atum realm or a UI framework that must not see a write mid-flush),
  a consumer that sends into an untraced part of the graph, or one that
  must never lengthen a `send` call; with a `VirtualScheduler`, a test
  decides when the consumers hear the trace.
- **Trampolined.** Events a consumer causes (a send into a traced
  channel) are recorded at once and queued behind the batch it is
  hearing, never delivered to it recursively; the drain that is running
  delivers them, in order.
- **Isolated.** The channel is a nun channel built with the recorder's
  `panics`, so a consumer that throws is reported once and detached (nun
  P11), and the other consumers, and the traced graph, carry on.
- **Free when nobody listens:** with no receiver open the recorder queues
  nothing, and a receiver whose subscriptions have all ended is dropped
  (above). A receiver asked for and never subscribed costs a send per
  event until it is closed.
- **A receiver is a view, but of the trace, not of the graph.** T3 says
  nothing reachable from the trace's read side is a node or a view; the
  receiver `receiver()` returns is a view of the recorder's own,
  untraced channel, whose values are trace events, so it leads to no node
  of the traced graph. Read T3's rule as "no access to the traced graph";
  confirmed by the owner (2026-12-14, #373).

## T9. The topology as trace records; `graph` and `idOf`

_Built 2026-12-13 (#356, phase 3): #344's deferred option C, a live
topology stream, as trace records; confirmed by the owner (2026-12-14, #373)._

- **nun emits where its kernel records a link** (nun R31, amended): a
  node opens with `Opened`; as an operator's observer attaches to a
  traced node, the node records `Linked({ from, to })`, from itself to
  the operator's output, and `Unlinked` as it detaches; a node records
  `Finished({ node })` once it has ended and released its last observer.
  A link is recorded only when both nodes report to the same tracer:
  ids from another recorder would mean nothing here (T5's several
  recorders).
- **`graph(events)`** (`@sekhmet/thoth/graph`) folds `Opened`, `Linked`,
  `Unlinked` and `Finished` into a `TraceGraph`: every node opened
  (`{ id, label?, finished }`), in order, and the links live at the end
  (`{ from, to }`, one per link, as nun's `snapshot` spells them). It is
  pure over the events it is given, so a slice gives the graph as it was
  then, and it holds no handle. atum's `Sources`, values and the design's
  `at?` option wait for phases 4 and 7.
- **`trace.idOf(handle)`** names a nun graph handle, of either form, by
  its node's subject id, as a main `Option` (`None` for a node this
  recorder doesn't trace). The recorder keeps a private `WeakMap` from
  handle to id, in the value `tracing()` returns.
- **How the recorder learns a handle: `Tracer.identify`.** A node builds
  each handle the first time it is asked for (nun R27), so nun calls the
  tracer's optional `identify({ subject, handle })` as it builds one. A
  handle is a representation (nun R27), so handing it to a tracer grants
  nothing (T3). _Not settled by the decisions_, which named only `open`,
  `fact` and `span`: the alternatives were handle getters passed to
  `open` (which the recorder would call for every node on each `idOf`,
  building handles nobody asked for), or a lookup through nun internals
  (a module-level map, which nun's stateless rule forbids, or a symbol on
  the handle, which T3 forbids on inspection outputs). `identify` is
  optional, so a tracer that never maps handles leaves it out. Confirmed
  by the owner (2026-12-14, #373).
- **`identify` is open to anyone holding the `tracer`** (write side,
  accepted): the `tracer` `tracing()` returns is public, so a caller can
  call `identify` with a handle and a false subject id and poison
  `idOf`, as it can call `fact` with false records. The trace records
  what its writers tell it; T3 keeps the read side, not the write side,
  free of access.
