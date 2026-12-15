---
kind: reference
---

# Glossary

The terms of `@sekhmet/nun`'s ubiquitous language, each named the way the
code names it. Terms Sekhmet's packages share, such as
[`Panic`](../../../docs/glossary.md#panic),
[panic runtime](../../../docs/glossary.md#panic-runtime) and
[boundary](../../../docs/glossary.md#panic-boundary),
[`Option`](../../../docs/glossary.md#option),
[`Result`](../../../docs/glossary.md#result),
[unwrap](../../../docs/glossary.md#unwrap), [enum](../../../docs/glossary.md#enum)
and [variant](../../../docs/glossary.md#variant), and
[main and mini](../../../docs/glossary.md#main-and-mini), live in the
[root glossary](../../../docs/glossary.md) and aren't redefined here.

## The node and its views

- **Realm**: one JavaScript execution context with one event loop and clock:
  a page, a worker, a process. Nun's scope.
- **Island**: an interactive region of a page, treated as its own node in a
  distributed system inside one realm. It lives in user code.
- **Nun**, **node** (`Nun`, internal): the kernel, an observer set with
  synchronous, trampolined delivery. It knows nothing of sending or
  receiving, and is never exported.
- **View**: a narrow capability onto a node. Views attenuate, never amplify:
  a receiver can't lead back to the node's write side.
- **Sealed box** (`[sealed]`, from `@sekhmet/primordials/seal`): where a
  view keeps its intrinsics (its **kernel**: a receiver's way to observe
  its node, census, closer and tracer; a sender's way to send; a sink's
  output place). One box per receiver (its struct params), sender or
  operator's sink, which only nun's own code opens, and only for that very
  view, so no route from a view (reflection, spread params, a Proxy)
  reaches its node.
- **Foreign view** (`nun/ForeignView`): what an entry point raises for a
  value nun didn't build: a forgery, a view's spread params or a spread
  sink, a Proxy of a view, or another copy's. It panics before anything on
  the value is called; its info names the kinds of view the entry point
  takes (`accepts`).
- **Isolated work** (`nun/BoundarySkippedWork`): how nun runs its own
  work (a delivery, an operator's handlers, a sender's callback, a tracer
  call) under the caller's panic runtime: the function the runtime gets
  runs once and returns `undefined`, so a runtime that keeps it can't
  replay the work or read what it returned. A runtime that settles `Ok`
  without the work returning leaves a `nun/BoundarySkippedWork` panic.
- **Sender** (`Sender<in T>`): the write-only view: `send`, `done` (end the
  stream) and `close` (sever it). Contravariant in its values. A source that
  can fail sends `Result`s. Main and mini: mini's `send` and `done` return
  mini `Result`s, main's main ones, and a main sender over your own
  `Deliver` hands it main signals. A sender you build yourself takes an
  **audience**, the source of its count.
- **Refusal** (`Err(ending)` from `send` or `done`): a delivery after the
  stream ended is refused with how it ended, the same **ending** its
  subscribers heard: `Err(Done())` after `done()`, `Err(Closed({ by }))`
  after a close. Main's is a main `Ending`, mini's a mini one.
- **Derived sender** (`preprocess(f)`, `filter(p)`, `fanOut(targets)`): a
  sender built over another sender (or several), a narrower capability than
  what it writes to. It is its own `Lifetime`: its `done()` and `close()`
  end only the view and refuse its later sends with that ending, while the
  stream it writes to goes on for every other writer, so an island can
  write onto an app's bus but can't end it. Once what it writes to refuses,
  it keeps that ending and refuses with it. Its callbacks run under the
  inner sender's panic runtime: a throw is reported once and closes the
  view, whose later sends are refused with `Closed({ by: "sender" })`. Its
  audience describes where its sends would go: while it is live, the inner
  sender's count (a fan-out's sums its live targets', so a dropped target
  leaves the sum); once it has ended, nobody, and its presence stream
  falls to `Left({ count: 0 })` and ends.
- **Preprocess** (`preprocess(f)`): the sender-side contramap: a `Sender<U>`
  over a `Sender<T>`, given `f: U → T`, which runs before each send. Not
  `map`, which reads backwards on a sender.
- **Sender filter** (`sender.filter(p)`): a derived sender that sends on
  only the values `p` keeps. A dropped value is still `Ok`: taken, and not
  passed on.
- **Fan-out** (`fanOut(targets)`): one sender to several, in order. A
  target that refuses has ended for good and is dropped; a send is `Ok`
  while one target took it, and once the last one goes the fan-out has
  ended, refusing with that target's ending. It writes to its targets and
  owns none.
- **Receiver** (`Receiver<out T, out R>`): the read-only view, and the
  grouping: anyone may subscribe. It carries every combinator. Covariant in
  its values and its end.
- **Main view** (`Receiver.fromMini(receiver)`): a mini receiver seen as
  main, over the same node and lifetime. Its ends come out main, per
  value: a mini `Ending` as a main one, a mini `Result` (`failFast`'s or
  your own) as a main one whose `Ok`'s `Ending` is main; any other end as
  it is. Every main method returns one.
- **Channel** (`channel({ panics })`): making a node and handing out its two
  views, never the node.

## Signals

- **Signal** (`Signal<T, R = Ending>`): what a node delivers: `Next(value)`s,
  then at most one `Ended(outcome)`, matched exhaustively. `Next` is the
  primary variant: the bare `map`, `unwrap` and `inspect` act on it.
- **Signal value**, **signal end** (`SignalValue<S>`, `SignalEnd<S>`): the
  value type and the end type of a signal type `S`, mini or main, read from
  its variants: `SignalValue` from `Next`'s payload, `SignalEnd` from the
  `Ok` of `Ended`'s outcome. A mini function's second overload takes the
  signal as a whole and reads its types with them, so it infers from a main
  `Signal` whose value is an object.
- **End** (`Ended(outcome)`): the signal that ends the stream, holding an
  [`Outcome`](../../../docs/glossary.md#outcome) of the stream's end type
  `R`. Nothing is delivered after it.
- **Ending** (`Ending`, `Done()`, `Closed({ by })`): a clean end: the
  producer finished, or a connection was severed and `by` (the **closer**,
  `"sender"` or `"receiver"`) says by whom. The receiver decides whether a
  close is an error. A sender's refusal is an ending too.
- **Closing** (`Closing`, `{ by }`): `Closed`'s payload, naming the closer.
- **Panicked** (`Ended(Panicked(payload))`): a bug upstream threw. The
  payload is the `Panic` the boundary caught, reported once.
- **Fail fast** (`failFast`): lifts a stream of `Result`s into one of `Ok`
  values that ends at the first `Err` with `Ended(Ok(Err(error)))`, so an
  `Ok` end is not a success until the value inside says so.

## Subscribing

- **Observer**: the function a `subscribe` call passes, a synchronous sink
  that hears each signal as it is delivered: `(signal, subscription)`,
  handed its own subscription, so it can close it (to hear one message,
  say), even on a stream that ended before it subscribed. An operator's
  observer hears the signal alone.
- **Subscription** (`Subscription`): one observer's lightweight handle on a
  receiver: its own lifetime, with a status and a final status. Mini's
  `subscribe` hands out the mini one, whose status is mini; main's the main
  one.
- **Status** (`SubscriptionStatus`): where a subscription is, queryable at
  any time: `Active`, `Ended(outcome)` or `Unsubscribed`. It leads the
  stream, never trails it. A throwing observer is unsubscribed,
  `Ended(Panicked)`.
- **Final status** (`FinalStatus`, dispatched by `subscription.ended`, a
  one-shot `DispatchSignal`): how a subscription finished, the status
  narrowed to `Ended(outcome)` or `Unsubscribed` (never `Active`). It
  dispatches once, as the subscription's lifetime starts ending, so before
  its cleanups, its observer's `Ended` and its presence `Left`; a listener
  added later hears it at once. Main's is a main status.
- **Lifetime** (`.lifetime()`, `.close()`, `using`): each sender, receiver
  and subscription is its own `@sekhmet/lifetime` lifetime, owned by
  nothing: a plain `Lifetime`, with no value and no cause, so
  `view.lifetime().end()` ends it. `close()` is idempotent. A view delivers its close as its
  lifetime starts ending (its `ending` signal), before any cleanup deferred
  on it runs, so subscribers hear the closer who closed.
- **Edge** (`subscribe`, `values`, `for await`): where the synchronous
  graph meets a consumer: a synchronous listener, or async pull with
  `for await` over `values()`, which yields each value and holds the end in
  `ended`. A panic rejects the loop. `values()` subscribes when it is
  called, not when the loop starts. The only place with a buffer.
- **Paused iterator** (`values({ preventCancel: true })`): an iterator
  whose loop broke (`return()`) without finishing it. It keeps its
  subscription, so it stays one observer and keeps buffering, and `ended`
  still settles; the next `for await` over it **resumes** where the last
  one stopped, with nothing dropped. It finishes when a loop reads the end,
  and is **given up** by closing the receiver it reads. Without
  `preventCancel`, a break unsubscribes and finishes the iterator.

## Who's listening

- **Presence** (`Presence`, `Joined({ count })`, `Left({ count })`): one
  observer attaching to a node or detaching from it, with the **headcount**
  (`Headcount`, `{ count }`) it leaves. "No one is listening any more" is
  `Left({ count: 0 })`.
- **Meta** (`meta`): what you read about a main view, never what you do
  to it: a main sender's, receiver's and operator sink's readonly `meta`,
  set once as the view is built, so reading it allocates nothing. A
  receiver's and a sink's (`NodeMeta`) hold `audience()` and `node()`; a
  sender's (`Meta`) holds `audience()` alone, since a sender is no node.
  What acts on the stream (`send`, `subscribe`,
  `close`, `values`, `lifetime()`) stays on the view. Mini has no `meta`:
  its reads are free functions, such as `audience(view)` and
  `graphNode(view)`.
- **Observers** (`observers()`): how many observers are attached to a
  node now, counted directly: its subscriptions, and the operators reading
  it. An operator stays attached until its output ends or closes, so a
  count travels up a chain only through operators that react to it. Read
  from a view's audience.
- **Presence stream** (`presence()`): a separate, opt-in receiver of a
  node's presence, from a view's audience. Each
  subscriber hears the current count first (`Left({ count: 0 })` for
  nobody, otherwise `Joined({ count })`), then every change, trampolined
  behind the mail queued before it. An event's count is the one it left
  when it happened, so it can be stale against `observers()` during a
  delivery; act on `observers()`. When the node's stream ends it hears
  the leaves down to 0, then ends with `Done()`. Each call makes a new one;
  only who calls it pays, and the data stream gains nothing.
- **Audience** (`Audience`, `{ observers, presence }`): who's listening to
  a view's node, built once per view: a receiver's, a sender's or an
  operator sink's, read with `meta.audience()` (main) or `audience(view)`
  (mini). A self-built sender takes one, the audience of what it delivers
  into (`audience: inner.meta.audience()`), and hands it out as its own.
- **Refcounting** (`closeWhenUnobserved()`): opt-in, built on presence: a
  view that closes itself when its count drops to 0 after having been
  above 0. A view nobody has joined yet stays open.

## The event graph

- **Event graph**: the nodes of one realm and the links between them, as
  nun records them: each operator's output reads its source, and each node
  knows what it reads and what reads it. A link exists while its observer
  is attached, so a closed or ended operator leaves no link behind.
- **Graph node**, **handle** (`GraphNode`): a node of the event graph,
  read-only, from main's `view.meta.node()` or mini's `graphNode(view)`,
  on a receiver or an operator's sink:
  `label`, `sources()`, `listeners()` and `ended()`, each read as it is now. A
  **representation** of the node, never a way in: a frozen plain object of
  closures returning plain data or other handles, so nothing reachable from
  it, by any route, can subscribe, send or close. One per node and form:
  every main view of a node hands out the same main handle, and
  `graphNode` on any view the same mini handle, so handles compare by
  identity. A handle's `sources()` and `listeners()` are of its own form:
  a mini handle lists mini `Listener`s carrying mini handles, a main one
  main `Listener`s carrying main handles. A main handle is a mini
  `GraphNode` too.
  Nothing a user holds can replace it: the node's **place** (internal:
  the closures a handle reads, and the cache it lives in) is in a view's
  sealed box, which no value a user holds opens.
- **Label** (`label`): what a node is called in the event graph, for
  devtools and tests: a built-in operator's name (`"map"`, `"merge"`,
  `"switchLatest"`, …), the optional `label` given to `channel` or
  `operator`, or `undefined` for a node nobody named.
- **Source** (`sources()`): a node a node reads, one per link: an
  operator's source, every arm of a `merge`, and the inners a
  `switchLatest` or `mergeAll` follows now. A channel has none. A receiver
  your own operator subscribes to in `start` shows as a `Subscriber()` of
  that receiver, not as a source.
- **Listener** (`Listener<N>`, `Operator({ node })`, `Subscriber()`): one
  observer attached to a node, as `listeners()` lists it: an operator,
  carrying the handle of the node it feeds (`N`, the handle's form), or a
  plain subscription. A node's listeners are as many as its audience's
  `observers()`.
- **Snapshot** (`snapshot({ from, direction, depth? })`, `GraphSnapshot`):
  the event graph around some nodes as plain data, read once: a
  breadth-first walk from `from`, `"down"` through listeners, `"up"`
  through sources or `"both"`, at most `depth` links out. Its nodes
  (`SnapshotNode`: `id`, `label`, `ended`, `observers`, `subscribers`) are
  numbered densely in walk order, and its links (`SnapshotLink`:
  `{ from, to }`, the node read and the node reading it) are those between
  nodes walked. It holds no handle, so it serializes. A `depth` that is not
  a whole number of at least 0 panics with a `nun/InvalidSnapshotDepth`
  issue.
- **No node on a sender**: a sender, a channel's, a self-built one or a
  derived one (`preprocess`, `filter`, `fanOut`), is no node in the event
  graph: mini's `graphNode` doesn't take one, and a main sender's `meta`
  (`Meta`) has `audience()` alone. A channel's node is reached through
  its receiver. A receiver's and an operator sink's `meta` is a
  `NodeMeta`, which adds `node()`, and wherever a node is offered its
  `listeners()` are as many as the view's `observers()`.

## Tracing

- **Tracer** (`Tracer<E>`, `@sekhmet/nun/trace`): the write side of a
  trace, which a traced node calls as it works: `open` (register a subject
  and get its id), `fact` (record an instant event), and `begin` and `end`
  (record a span: the node calls `begin`, does the work itself, and calls
  `end` in a `finally`, `aborted` when the work threw). Its arguments are
  plain data and ids, never a node, view, subscription, observer,
  internal key or the node's work, so a tracer grants nothing and can't
  repeat, skip or delay what the node does. Each call is isolated: one
  that throws is reported through the node's `panics` as a
  `nun/TracerThrew` issue, and the node carries on, still calling it. Contravariant in
  the records it takes. Passed to `channel({ panics, tracer })`; nun never
  reads a trace.
- **Traced node**: a node built with a tracer: a channel's, or an
  operator's over a traced receiver, which inherits its source's tracer as
  it inherits its `panics`. A presence stream's node is never traced.
- **Trace record** (`NunRecord`, `@sekhmet/nun/trace-record`): what a node
  tells its tracer, an enum structured like `Option`: `Opened({ subject,
  label? })`, `Sent({ node, signal })` (a span), `Delivery({ node,
  signal, observers })` (a span), and the topology facts `Linked({ from,
  to })`, `Unlinked({ from, to })` and `Finished({ node })`. Its `toJSON`
  writes its kind beside its fields.
- **Subject id**, **event id** (`SubjectId`, `EventId`): numbers a tracer
  hands back: a subject's from `open`, named by every record about it, and
  an event's from `fact` and `begin`.
- **Cause**: the send a delivery names (`causes`), which queued it. A
  delivery that runs at once nests inside its send's span; one queued
  behind another delivery runs later, in another span, and still names
  its own send. A late observer's delivery (the end of a node that has
  ended, or a replayed latest value) is a `Delivery` to one observer that
  names the send it hears.
- **Traced link**: a link between two nodes traced by the same tracer,
  recorded by the node read as `Linked` when the reader attaches and
  `Unlinked` when it detaches. A link to a node traced by another tracer,
  or by none, isn't recorded.
- **Identify** (`Tracer.identify`, `Identity`): an optional tracer
  member a node calls as it builds a graph handle, with the handle and
  its subject id, so a recorder can name a handle without module state.

## Combinators and time

- **Combinator** (`map`, `filter`, `distinct`, `scan`, `merge`,
  `switchLatest`, `mergeAll`, `debounce`, `batch`): a function
  from receivers to a receiver, building a new node. Sugar (a method)
  desugars to it (a mini function). `distinct` is RxJS's
  `distinctUntilChanged`: it drops a value equal to the last value it
  passed, so a tolerance `equals` (`|a - b| < 5`) works as a jitter filter.
- **Wait** (`firstWhere(predicate)`): a stream turned into a moment, the
  `Vow` of the first value that passes. It is not a combinator: it hands
  out a `Vow`, not a receiver. It settles with `Ok(Ok(value))`, with
  `Ok(Err(end))` when the stream ends first, or `Panicked`, and lets go
  of its source once settled. It hears only what comes after the call.
- **Running fold** (`scan({ initial, step })`): a combinator whose output
  is the state so far: after each value it sends `step(accumulated,
  value)`, starting from `initial`, which it never sends. Each output folds
  on its own.
- **Operator** (`operator({ source, start, carry? })`): the one way to build
  a combinator. `start` gets the output's **sink** (`send`; `end(r)`, which
  ends the output on the operator's own terms with `Ok(r)`; and
  `forward(outcome)`, which passes a source's end through unchanged, a
  `Panicked` included; either end also stops it hearing the source) and
  returns how it
  hears the source, and what the output's end or close, the first of them,
  **releases**, after subscribers have heard it, with the sink inert (a
  `send` from `release` is dropped; flush in the observer's `Ended` arm). An operator decides what its output's ends mean: through
  `sink.end` and `sink.forward`, and through `carry`, which turns the source's ends into the
  output's end type (what closing the output delivers). The output hears the
  source before `start` runs, so `start` should subscribe last. It runs
  under the source's panic runtime: a throwing `start`, `carry` or handler
  ends the output with `Panicked`. Every built-in combinator is one.
- **Through** (`through(fn)`): hands a receiver to `fn` and returns what
  `fn` returns. It is usually just a clean way to compose your own
  **operators** into a method chain:
  `receiver.map(f).through(stamp({ scheduler }))` reads in order, where
  `stamp({ scheduler })(receiver.map(f))` reads inside out. It builds no
  node of its own, so it is no combinator; `fn` may return anything, so a
  one-off step works too.
- **Sum**, **merge** (`merge`): fan-in: many receivers into one, interleaved
  in arrival order. It needs no policy for values, so it can't glitch. Its
  end type is its primary arms' ends. A primary's first failed end ends it
  (`onErr: "stop"`, the default). With `onErr: "drain"`, an `Err` retires
  only its own arm, and once every primary arm has ended the merge ends
  with the first `Err` it retired. Any arm's panic always ends it at once.
- **Combined latest value**: a value made from the latest value of several
  streams. nun has none: it delivers events, and folding them into "the
  latest pair" by hand can briefly show a pair that never existed (a
  _glitch_, in the reactive literature's term). A consistent combined value
  is a `memo` in `@sekhmet/atum` (R26).
- **Arm** (`MergeInput`, `MergeArm`): one of a merge's inputs, a receiver
  or `{ input, mode }`. Its **mode** (`MergeMode`) is `"primary"` or
  `"secondary"`; a bare receiver, and `self`, are primary.
- **Primary arm**: an arm that keeps a merge going. The merge ends when
  its last primary arm does, with that arm's end.
- **Secondary arm**: an arm heard while a primary is live, then let go
  (unsubscribed, never closed) when the primaries end. Its clean or `Err`
  end retires only itself and is never the merge's end. A feedback loop is
  one.
- **Feedback loop**: a stream that a merge's own consumer writes to, such
  as an exporter's self-metrics merged back into what it exports. Merged
  as a secondary arm, so it can't hold the merge open; what it carries
  after the primaries end is dropped, so an async consumer's drain-time
  feedback is lost (see [Feedback loops and shutdown](feedback-loops.md)).
- **Stream of streams** (`Receiver<Receiver<T>>`): a receiver whose values
  are receivers, such as a socket announcing each connection. It does
  nothing until it is flattened.
- **Flatten** (`switchLatest`, `mergeAll`): turns a stream of streams into
  a `Receiver<T>`, by a policy for which inner receivers are heard now.
  Each ends as a merge does: an inner's clean end retires it, the flatten
  ends once the outer and the inners it follows have ended, with the last
  end as is, and an `Err` end or a panic, from the outer or an inner, ends
  it at once. It unsubscribes from an inner it stops hearing and never
  closes it: nothing owns a receiver it is handed.
- **Switch** (`switchLatest`): the flatten that follows only the newest
  inner receiver and drops the one before it, as a reconnecting feed or
  an autocomplete does. Dropping an inner unsubscribes from it, so an
  inner viewed through `closeWhenUnobserved` closes once the switch was
  its last observer.
- **Merge-all** (`mergeAll`): the flatten that follows every inner
  receiver, interleaved in arrival order: a merge whose set of arms grows,
  as a log collector's clients do.
- **Scheduler** (`Scheduler`, `realScheduler()`): a clock and a cancelable
  deferral, always passed in, never a module-level default. A delay that is
  negative or not finite panics with a `nun/InvalidDelay` issue.
- **Batch** (`batch({ size, wait, scheduler, flushes })`): a non-empty
  array of values sent as one. A batch **flushes** once it holds `size`
  values, once its first value has waited `wait` on the scheduler's clock,
  whenever the `flushes` receiver sends (a **flush request**), and at the
  end, just before it, whatever the end; every bound is optional. A `size`
  that is not a whole number of at least 1 panics with a
  `nun/InvalidBatchSize` issue, and a bad `wait` with `nun/InvalidBatchWait`.
- **Virtual time** (`VirtualScheduler`): a scheduler whose clock moves only
  when a test drives it, which nun's synchronous internals make
  deterministic. `pending()` lists the due times of the tasks still queued,
  in run order, so a test can see a canceled timer. The guide
  [Testing with virtual time](./testing-with-virtual-time.md) shows which
  drive to use when.
- **Drive** (`run`, `advanceBy`, `runAsync`, `advanceByAsync`): one call
  that moves a virtual scheduler's clock, running the due tasks in order,
  each at its own time. `run` drains the queue; `advanceBy(ms)` **steps**
  to `now() + ms`, running only what is due by then and setting the clock
  there even if nothing was, so a timer that re-arms itself stops at the
  end. Each runs synchronously; its `…Async` form waits a **macrotask
  turn** before the first task and after each one, so every promise
  continuation a task woke runs at the time it woke, and a timer scheduled
  after an `await` is queued before the drive looks again.
- **Turn** (`Turn`, `defineMacrotaskTurn`): what a virtual scheduler's
  async drives await before the first task and after each one, passed in
  as `new VirtualScheduler({ turn })`. The default, a fresh
  `defineMacrotaskTurn()`, is one macrotask: a message on a fresh
  `MessageChannel`, which most runtimes deliver only after every pending
  promise continuation has run. Where a message comes sooner (workerd
  dispatches it as a microtask), the turn finds out on its first try,
  finishes with `setTimeout(0)`, and uses `setTimeout(0)` from then on.
- **Task limit** (`VIRTUAL_TASK_LIMIT`): the most tasks one drive runs,
  10,000. A drive with tasks still due past it panics with a
  `nun/RunawayTimeline` issue instead of spinning forever, leaving the
  next task queued; a span that is negative or not finite panics with a
  `nun/InvalidAdvance` issue.
- **Envelope** (`Envelope`, `stamp`, `unwrap`): user-level metadata around a
  bare payload: its position (`seq`) and time. The kernel never sees one.
