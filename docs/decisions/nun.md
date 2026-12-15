# Nun design

> The decision record for `@sekhmet/nun`, kept as project history. The user
> docs are the package's [README](../../packages/nun/README.md).

Status: **Prototype, API settled** (2026-12-08). The package is unpublished
(`"publish": false`).
[#113](https://github.com/ben-laird/sekhmet/issues/113) is the tracker; this
file is the source of truth for the decisions.

`@sekhmet/nun` is synchronous push streams inside one realm. One kernel node,
the _Nun_, holds its observers and delivers to them synchronously, in order,
through a trampoline. Users never see the node; they see narrow views of it.

The record has two kinds of entry. **Owner decisions** are the owner's, with
their dates. **Prototype choices** were made while building v1, where #113
didn't settle the question; each is marked _yours to confirm_ and waits on
the owner.

The owner decisions dated 2026-11-24 were provisional. Those dated
2026-12-08 settle them: each P-entry they replace is marked _Superseded_,
with the decision that replaced it, and the rest stand.

## Owner decisions (June, from the design chat)

Its sketch is the owner's original `nun-example.ts`, archived in
[a comment on #113](https://github.com/ben-laird/sekhmet/issues/113#issuecomment-7707186876).
Quotes are the owner's.

1. **Scope: one realm.** One page, or one Node or Deno process. Islands (as in
   Astro Islands) are the nodes. Serialization and cross-realm transport are
   deferred, so typing stays trivially provable.
2. **Combinators over channel discipline** when the two conflict.
3. **Topology:** separate sender, receiver and channel, with a dynamic
   topology; a static one is a special case of it.
4. **Closing:**
   - `close()` is idempotent.
   - Severing a connection delivers `closed { by }` in-band, and the receiver
     decides whether that's an error or a clean end.
   - Disposing a channel severs everything and releases its buffer.
5. **Signals and status:** the consumer matches the terminals exhaustively
   through the enum framework, and status can be queried at any time as an
   enum.
6. **The receiver is the grouping:** anyone can subscribe, and each
   subscription is a lightweight handle.
7. **One node, many narrow views:** "senders send, receivers receive, and
   that's it". No do-everything EventEmitter.
8. **API shape:** main and mini, with methods on the views rather than
   `pipe()`. Assume the graph could be massive.
9. **Payloads are bare;** an envelope (`seq`, `time`) is layered on in user
   code.
10. **Time and sync:** an RxJS-like scheduler, with synchronous internals so
    data flow and virtual time are deterministic. Consumers at the edge use
    `for await` or a synchronous listener.

## Owner decisions (2026-11-24)

11. **The package is `@sekhmet/nun`.**
12. **`channel()` returns `{ sender, receiver }` only,** following
    `machineWithWriter` and `vowWithResolver`. It never hands out the node or
    a two-faced channel.
13. **Independent lifetimes on `@sekhmet/lifetime`:** each sender, receiver
    and subscription is its own `Lifetime`. Closing a sender delivers
    `closed { by: "sender" }` to its subscribers. Nothing owns anything
    else; adoption may come later.
14. **v1 scope is the sketch's:** the kernel; `Signal` as an enum shaped like
    `Option` (#110); main and mini; `map`, `filter`, `merge`, `debounce`,
    `let`, `stamp` and `unwrap`; a `Scheduler` interface with real and
    virtual schedulers, passed in, with no module-level default; a
    `for await` edge; fan-out that only broadcasts; no buffer config.

The repo rules #109 (packages with no split hand out main values), #110
(every enum is structured like `Option`) and #111 (`Vow` gets a main) apply.

## Owner decisions (2026-12-08)

### D1. A stream ends with an `Outcome` (supersedes P2, P21)

`Signal<T, R = Ending> = Next(T) | Ended(Outcome<R>)`, with `Ending` a new
enum, `Done | Closed(closing)`, structured like `Option` (main/mini).
`Ok(Ending)` means neither the producer nor a callback failed; a `Closed`
sits in `Ok` because the receiver still decides what it means (decision 4).
`Outcome`'s `Panicked` replaces Signal's own, and Signal's `Terminal` type
and its runtime invariant are gone. `SubscriptionStatus` is
`Active | Ended(Outcome) | Unsubscribed`. In main, `Signal` and
`SubscriptionStatus` hold main `Outcome`s and `Ending`s. (They also had a
hand-written `.match()`; R4 removed it.)

### D2. Failures are values at the source (supersedes P3)

A `Sender` has `send`, `done` and `close`; `fail` is gone. A source that can
fail sends `Result`s, `channel<Result<T, E>>`, and `failFast` lifts the
first `Err` into the end: `Receiver<T, Result<R, E>>`, ending with
`Ended(Ok(Err(error)))`. An `Ok` end is therefore not a success until the
value inside says so. A stream that can't fail has no `Err` arm (F5), and a
refusal is `Result<void, Closing>` (`Result<void, Ending>` since R16).

### D3. The sender's surface (supersedes P6, P7)

`done()` ends the stream (`Ended(Ok(Done()))`) and keeps the sender's
lifetime; `close()` severs it (`Closed({ by: "sender" })`) and ends the
lifetime. `send` and `done` return `Result<void, Closing>`; `close` returns
nothing. _Amended by R16 (2026-12-09): they return `Result<void, Ending>`._

### D4. One status for both kinds of panic (confirms P10)

Whether the panic came from upstream or from your own observer, the status
reads `Ended(Panicked(payload))`.

### D5. The async edge is `values(options)` (supersedes P17)

`values()` yields bare values, and the iterator carries `ended`, a `Vow` of
the stream's end `Outcome`, so nothing is lost and nothing needs to throw.

- A `Panicked` end rejects the loop with its payload, once the values before
  it are read: a panic must not vanish when nobody reads `ended`.
- The options follow `ReadableStream.values({ preventCancel })`:
  `rejectErr` also rejects on an `Err` end (`failFast`'s `Ok(Err(error))`),
  with the error itself; `preventCancel` keeps the subscription after a
  `break`, so `ended` still settles. Without it, a break leaves `ended`
  pending. _Amended by R15 (2026-12-09):_ with `preventCancel`, a break
  pauses the iterator and the next loop resumes it; without it, `ended`
  stays pending only if the end hadn't arrived before the break.
- `Receiver[Symbol.asyncIterator]` is `values()` with the defaults, in
  main too (R7).
- Main's `values` is hand-written and borrowed as the method: its `ended`
  is a main `Vow` of a main `Outcome`. It subscribes when called, not when
  the loop starts.

### D6. `Next` is the primary variant

The bare names act on `Next` (`map`, `unwrap`, `expect`, `unwrapOr`,
`inspect`), `Ended` takes the suffixed set (`unwrapEnded`, `expectEnded`,
`mapEnded`), and the iterator-like `next()` accessor is gone.

### D7. `stamp` returns a generic function (supersedes P14's typing)

`stamp({ scheduler })` takes no type parameters and returns
`<P, R>(source: Receiver<P, R>) => Receiver<Envelope<P>, R>`, so the payload
and end types are inferred where it is applied. Main's is hand-written,
returning a main `Receiver`, and exported at `@sekhmet/nun/receiver` (R8).

### D8. `merge` and `debounce` end policies (confirms P12, P13)

Both stand as they were, read through D1: the first failed end (`Panicked`,
or an `Err` end) ends a merge at once, and the last clean end ends it. `merge`
takes an array, `a.merge([b, c])`, or options,
`a.merge({ inputs: [b, c], onErr })`; both infer the inputs as a tuple
(F1). The policy was first `"end" | "retire"`; after the review it is
`"stop" | "drain"` (R3).

### F6. `operator({ source, start })` builds every combinator

`start` receives the output's sink: `send(value)`, and `end(outcome)`, any
`Outcome`, a panic included, which also stops the output hearing the
source. (R20 splits `end` in two: `end(r)` and `forward(outcome)`.) It returns the observer of the source's signals and an optional
`release`, run once, on the first of the output's end and its close (R5).
The output runs under the source's panic runtime, so a userland combinator
needs no runtime of its own, and a throwing handler, `start` or `carry`
ends it with `Panicked`, as the built-ins do (R1).

- `map`, `filter`, `distinct`, `failFast`, `debounce` and `merge` are
  operators (merge subscribes to every arm, itself first, in `start`, and
  closes them in `release`), and `stamp` and `unwrap` are `map`s. The
  internal `lift` is gone.
- An operator that keeps its source's end type closes with the source's
  close value. One that changes it gives `carry`, which maps the source's
  ends into the new type (`failFast`'s is `Ok`); closing the output
  delivers the source's close carried through it, so its closer is still
  the one the view was built with (F7). An operator author decides what
  the output's ends mean, through `sink.end`, `sink.forward` (R20) and
  `carry` (R2).
- Main's `operator` is hand-written: its observer hears main `Signal`s, and
  it returns a main `Receiver`. It is exported at `@sekhmet/nun/receiver`,
  as mini's is at `@sekhmet/nun/receiver/mini` (R8).

### F12. `distinct({ equals? })` is in v1

It drops each value equal to the last value it passed, compared with
`equals`, `Object.is` by default, as RxJS's `distinctUntilChanged` does.
The last value passed lives in the output's `operator` state, so each
receiver `distinct` returns compares from its own first value, and the end
passes through.

_Owner, 2026-12-09 (#317):_ it compares with the last value **passed**, not
the last value heard. For an equivalence (`Object.is`, case-insensitive
comparison) the two agree; for a tolerance they don't, and comparing with
the last value heard swallowed a slow drift forever (`|a - b| < 5` over
`0, 3, 6, 9, 12` passed only `0`). Comparing with the last value passed
makes a tolerance `equals` a jitter filter (`0, 6, 12`). There's no option
for the other behavior: passing a value when it jumps from the one just
before it is a different operator, a pairwise filter.

### D9. Only `subscribe` reaches a receiver's node

A receiver's way to observe its node and the end its close delivers are
keyed by symbols only nun's own modules import (`ReceiverParams[OBSERVE]`
and `[CLOSED]`). Userland can read neither, so `subscribe` is the one
public way in, a new combinator is an `operator`, and a view's closer is
the one nun fixed when it built the view (F7). (Reflection on the params'
symbols still reaches them; the keys hide, they don't seal.) _Superseded
by R32 (2026-12-13, #357): the keys are gone, and a receiver's params are
one sealed box._ The rest of the layout stays: two `channel()`s,
mini's under `receiver/mini`, and `let` exported as `let`. _`let` is
`through` since R34 (2026-12-14, #373)._

### F8, F9, F10. Closing order, adoption and the async edge's subscription

- **F8:** `channel()` still returns `{ sender, receiver }` only. Bind the
  receiver first and the sender second with `using`, so the sender closes
  first and subscribers hear `Closed({ by: "sender" })`; the lifecycles
  scenario pins it, and the README says so.
- **F9:** every view's and subscription's lifetime is
  `Lifetime<undefined, undefined>`, so adopting one takes
  `fromParent: () => undefined`, with no annotation. Since #327 it is a
  plain `Lifetime` (lifetime's `void` defaults), ended with `end()`, and
  adopting one still takes `fromParent: () => undefined`.
- **F10:** `values()` subscribes when it is called, not when the loop
  starts (D5); the README and glossary say so.

## After the redesign review (owner, 2026-12-08)

Two independent reviews of the redesign came in, and the owner settled
their open points. The redesign lands as a prototype (`"publish": false`);
a follow-up PR publishes it.

### R1. A throwing `start` or `carry` ends the output (amends F6)

`operator` runs `start` and `carry` under the source's panic boundary. A
throw is reported once, and `operator()` returns a receiver that has
already ended with `Ended(Panicked(payload))`, having stopped hearing the
source. What `start` set up before the throw isn't released, so the docs
say `start` should subscribe last. A receiver ended this way has no close
value (`ReceiverParams[CLOSED]` is an `Option`), and an operator over it
carries the `None` on.

### R2. `carry` stays (amends F7)

F7's guarantee covers the views: a sender or receiver closing, lifetimes
and adoption deliver the closer the view was built with. An operator
author decides what its output's ends mean, through `sink.end` and
`sink.forward` (R20), and `carry`; `carry` is how the source's close reaches a new end type.

### R3. `merge`'s error policy is `onErr: "stop" | "drain"` (amends D8)

- `"stop"`, the default: an arm's `Err` ends the merge at once.
- `"drain"`: an arm that errs retires; once every arm has ended, the merge
  ends with the first `Err` it retired, so the order the arms end in
  doesn't change the end, and the error isn't lost.
- A `Panicked` always ends the merge at once.

### R4. No `.match()` on nun's enums (reverses D1's `match`)

Main enums extend their mini classes by design, and are matched with the
free `match` from `@sekhmet/enum/core/mini`, as main `Result` and `Outcome`
are. The hand-written `.match()` on main `Signal`, `Ending` and
`SubscriptionStatus` is gone, and so are the mini `match` modules
(`…/mini/match`) it was generated from, which only retyped enum's `match`.
The D1 bullet that gave them `.match()` came from the coordinator, not the
owner. Main tests reach the free `match` through a namespace import
(`import * as core from "@sekhmet/enum/core/mini"`), as test-forms allows.

### R7. A main receiver's ends are main values (#109)

A main `Receiver<T, R = Ending>` defaults to the main `Ending`, and its
ends are main at runtime, so a user names them with main imports
(`Receiver<number, Result<Ending, string>>` is what main `failFast`
returns). A main channel's node holds main `Ending`s, in mini signals: the
internal `open({ panics, closed })` that both `channel`s share hands out a
way to deliver into a new node, and each `channel` builds its own form of
`Sender` over it, with its own form of the receiver's close. Main
`failFast` is hand-written and borrowed, ending with main `Result`s
(mini's and main's share the internal `liftFailures`). Every other
operator passes its source's ends through, so a chain of main operators
stays main; a mini receiver viewed as main (`Receiver.fromMini`) keeps its
mini ends, in its type too (R19, 2026-12-09, makes them main). The edge converts only the outcome around the
end, shallowly: `MainEnd`, `toMainEnd` and `toMainOutcome`
(`./ending/convert`) are gone. Main's `[Symbol.asyncIterator]` is main
`values()` with no arguments (gen-main's `asyncIterator` option, back for
this), so `for await` hands out a main `ended` too.

_Owner, 2026-12-08:_ mini never hands out main values, so `Sender` and
`Subscription` are main/mini features too, each hand-written (gen-main
generates mains of enums and structs, not of classes with private
fields):

- **Mini** (`@sekhmet/nun/sender/mini`, `…/subscription/mini`): mini's
  `channel` hands out the mini `Sender`, whose `send` and `done` return
  what its mini `Deliver` returns, a mini `Result`; mini's `subscribe`
  hands out the mini `Subscription`, whose `status()` is a mini
  `SubscriptionStatus`, on a main receiver too.
- **Main** (`@sekhmet/nun/sender`, `…/subscription`, and the root) extends
  mini. The main `Sender` overrides `send` and `done` to return main
  `Result`s, and its `Deliver` takes a main `Signal`, ending with a main
  `Ending`, and returns a main `Result`. The main `Subscription` overrides
  `status()`; main's `subscribe` wraps mini's subscription's lifetime and
  status in one.
- A main channel's sender converts each signal to main for its `Deliver`,
  and the channel converts it back before the node holds it, so a mini
  observer of a main receiver still hears mini signals. Converting takes
  time, which the patterns skill allows.

### R8. Main's own receiver modules are named for their concepts

`@sekhmet/nun/receiver/edge` named a mechanism, and main's `operator` and
`stamp` were reachable only from it and the root. `./receiver` is now a
hand-written barrel (`src/receiver/main/mod.ts`) over the generated
`Receiver` (`receiver.ts`) and main's hand-written modules, named as mini's
are: `core.ts` (`subscribe`, `values`, `Values`), `fail-fast.ts`,
`operator.ts` and `envelope.ts` (`stamp`). The `Receiver` borrows
`subscribe`, `values` and `failFast` from them. `./receiver/edge` is gone,
with no alias.

### R9. Internals leave the public paths (D9's intent)

D9 hid a receiver's way to its node behind symbols, but its param types
stayed exported, naming symbols nobody outside could import. Now:

- `ReceiverParams`, `Observer` and `Detach` aren't exported from any path
  (an observer is the function `subscribe` takes). _(R32 exports
  `ReceiverParams` again: it is one sealed box, naming only `sealed` and
  `Sealed`.)_
- `toMainSignal` is internal to main's `core.ts`, and `./ending/convert`
  is gone (R7).
- The `Receiver` constructor (inherited from `Struct`) and the
  `Subscription` constructor stay public in JavaScript but are documented
  as internal: a receiver comes from `channel`, a combinator or
  `operator`, a subscription from `subscribe`. The `Sender` constructor
  stays public by design: a sender over your own `deliver` is a write view
  of your own sink, and takes its `audience` from what it delivers into
  (R13).
- The `"~types"` phantoms of `Receiver` and `Signal` are gone (R6).

### R5. Bugs the reviews found (fixed)

- **S1, merge order.** The operator rewrite subscribed `merge`'s other arms
  before `self`, so of arms that had already ended, a different one's end
  won. An operator now hears its source before `start` runs and holds what
  it hears until `start` returns; `merge` subscribes every arm, `self`
  first, in `start`, as it did before the rewrite. Over a shared upstream,
  each arm's value passes on as the upstream delivers it: a view mapped
  from it before the merge was built hears it first, in either order.
  _Owner, 2026-12-08:_ operators stay eager, attaching when they're built,
  so on a shared upstream construction order decides who hears first
  (`[10, 1]`), as before the redesign; a test pins it and the README says
  so.
- **S5, release.** An operator's `release` ran only on close, so a timer
  outlived the output's end. It now runs once, on the first of the end and
  the close.

### R11. A view's close comes before its cleanups (owner, 2026-12-09, #313, #314)

A view registered its close delivery as a lifetime cleanup when nun built
it (the sender's constructor `defer`red it, and `receiverOf` too, with an
operator's `release` deferred after it). Cleanups run last in, first out,
so anything a user deferred on a view's lifetime ran **before** its close:
`receiver.lifetime().defer(() => sender.close()); receiver.close()` made
subscribers hear `Closed({ by: "sender" })`, directly and through `map`
(#313's G3). And an operator's `release` ran before the close was
delivered, so a `sink.send` in it reached subscribers after `close()`,
while on an end the same `send` was dropped (#314).

- **G3:** a view delivers its close on its lifetime's `ending` signal,
  which dispatches as the lifetime starts ending, before the teardown
  stack runs. No cleanup on the view's lifetime, nor a child adopted into
  it, can pre-empt the close, whatever the registration order, so
  subscribers hear the closer who actually closed. No change to
  `@sekhmet/lifetime` was needed.
- **#314:** a view ending by a close behaves like one ending by an end: the
  close is delivered first, then `release` runs, registered as the view's
  first cleanup so it runs last, with the node ended and the sink inert. A
  `send` from `release` is dropped on both paths, so no value arrives
  after `close()`. `OperatorSink.send` stays `void`; `release` is cleanup
  only, and a flush belongs in the observer's `Ended` arm.
- **A throw while delivering the close goes to the panic hook (owner,
  2026-12-09).** Delivered on `ending`, the close runs under the dispatch
  signal's panic boundary, so a throw from a view's `deliver` is reported
  through the runtime's hook, not as a panic in the lifetime's end report.
  nun's own delivery never throws, so such a throw is an unexpected bug, and
  the hook is where unexpected bugs are reported.
- **F8** stays as documented: `using` (and `adopt`) order still picks the
  closer, since each view's close is delivered when its own lifetime ends.
- **L1** moved to #331, settled by R17.

### R12. `subscribe`'s observer is handed its subscription (owner, 2026-12-09, #332)

An observer could close its own subscription, to hear one message say,
only through the `const` that `subscribe` returns. On a receiver whose
stream already ended, the observer hears the end during `subscribe`, before
that `const` is assigned, so an observer that touched it threw a
`ReferenceError` (temporal dead zone), which the panic hook reported.

- **The observer is `(signal, subscription) => void`.** Mini hands it the
  mini `Subscription`, main the main one, so each form hands out its own
  values. It is the same subscription `subscribe` returns. An observer
  written as `(signal) => …` is still one.
- **The subscription exists before the observer is attached.** `attach`
  builds it, then attaches the observer to the node, so an end heard
  during `subscribe` reaches an observer that can read it (`Ended`).
  Detaching is deferred on its lifetime after the attach returns; an end
  heard during the attach has already ended that lifetime, and a cleanup
  deferred on an ended lifetime runs at once. Main's `subscribe` builds
  its main `Subscription` once, at the first signal or on return,
  whichever comes first.
- **Two positional parameters, not `({ signal, subscription })`.** Object
  parameters exist so that a call site never shows a lone positional
  argument with nothing naming it. Here nun makes the call and the caller
  writes the callback, naming both parameters where it does, so that
  reason doesn't apply, and `(signal) =>` observers keep working
  unchanged.
- **Only `subscribe` changes.** An operator's observer keeps one parameter:
  its output's lifetime drives it, and its sink is how it ends.

### R13. Who's listening is a separate, opt-in stream (owner, 2026-12-09, #315)

_Amended by R18 (2026-12-09): `observers()` and `presence()` moved off the
views, into the audience a main view's `meta.audience()` and mini's
`audience(view)` hand out. The rest stands._

Dogfooding found that nothing tells a producer, or an operator in the middle
of a chain, that nobody downstream listens any more (#315's G2 and L2): a
log batcher kept arming flush timers for a shipper that had died, and
closing a `failFast` view left its source redialing. Decision 13
(independent lifetimes; nothing owns anything else) and P5's June rule
("nothing should happen" when a receiver's last connection closes)
**stand**: nothing closes or ends by default. Instead, "who's listening" is
observable.

- **A separate stream, not a signal.** `sender.presence()`,
  `receiver.presence()` and an operator's `sink.presence()` each return a
  new nun receiver of `Presence`, `Joined({ count })` / `Left({ count })`,
  an enum structured like `Option`, with a main generated from mini. The
  data `Signal` gains no variants, so nothing changes for anyone who
  doesn't subscribe, and only who subscribes pays: a node whose presence
  nobody asked for keeps only its count (the size of its observer set). "No
  one is listening any more" is `Left({ count: 0 })`.
- **The current count first.** A presence subscriber first hears where the
  count stands, as the event that would have left it there:
  `Left({ count: 0 })` for nobody, otherwise `Joined({ count })`, so it
  never guesses the starting state and a reader that pauses on
  `Left({ count: 0 })` is paused from the start. The presence node replays
  its latest event to each new subscriber in mailbox order, so the greeting
  never overtakes an event queued before it.
- **`observers(): number`** on a receiver, a sender and a sink is the same
  count as a poll (#322 can build on it).
- **Direct counting.** A node counts what is attached to it: subscriptions,
  and operators reading it. An operator stays attached until its output
  ends or closes, so the signal travels up a chain only through operators
  that react to it, and a stateful operator never misses a value.
- **Trampolined, never recursive.** A count change is a step in the
  counted node's own mailbox: it waits behind all mail queued before it
  (a throwing observer's `Left` comes after the other observers heard the
  value), and is never heard in the middle of a delivery.
- **An event's count can be stale.** Each event carries the count it left
  when it happened. Observers that join or leave before it is heard change
  `observers()` but not the event, so during a delivery the two can
  differ: a subscriber that closes itself and subscribes another in one
  delivery queues `Left({ count: 0 })` then `Joined({ count: 1 })`, and
  the `Left` is heard while `observers()` is 1. Anyone acting on a count
  checks `observers()` when it hears the event; `closeWhenUnobserved` does
  (a review found it closing on the stale `Left`, 2026-12-09).
- **Its end.** When the counted node's stream ends, its subscriptions end
  and its operators stop, so the presence stream hears the leaves down to
  `Left({ count: 0 })` and then ends with `Ended(Ok(Done()))`. On a node
  that already ended, a new presence stream has ended too. Each
  `presence()` call is its own receiver, with its own lifetime: closing it
  stops only that one hearing the count. A presence receiver has a
  `presence()` of its own, made only when asked, so nothing recurses.
- **Where an operator reaches it: its sink.** `start` sees only the sink,
  so `sink.observers()` and `sink.presence()` count the output. Main's
  operator hands out a main sink whose `presence` is a main receiver of
  main `Presence`s.
- **A self-built sender takes a census (owner, 2026-12-09).** `Sender`'s
  public constructor (R9) requires `audience`, the source of its count:
  an `Audience`, `{ observers, presence }`, which a channel's sender, a
  main receiver and an operator's sink each already are (a mini receiver
  is forwarded as `{ observers: () => observers(r), presence: () =>
  presence(r) }`). Its `observers()` and `presence()` are its audience's,
  so its presence ends when its audience's does. A default of 0 was ruled
  out: a self-built sender delivers to something, so "nobody is listening"
  could be false. A channel's sender is built the same way, over its
  receiver, so nun has no sender subclass that counts.
- **Refcounting is opt-in:** `closeWhenUnobserved()` (a mini function and
  a main method) returns a view that closes itself when its count drops to
  0 after having been above 0, built on its presence. A view nobody has
  joined yet stays open. Its close stops it hearing its source, so the
  source's count drops in turn.
- **Not here:** `send` returning `Ok` with no subscribers (#322), and the
  "drained" signal (#331).

### R14. A subscription's `ended` dispatches how it finished (owner, 2026-12-09, #324)

Dogfooding a logging framework found that a supervisor restarting a
failed console sink could learn of the failure only through a cleanup on
the subscription's lifetime, whose cause is `undefined`, so the cleanup
reached back to `status()`; or through the panic hook, which hears every
panic on the runtime with no link to the sink that failed.

- **`Subscription.ended`**, a one-shot `DispatchSignal` (like `values()`'s
  `ended`, D5, and the lifetime's own `ended`), dispatches once with the
  `FinalStatus`: `Ended(outcome)`, `Ended(Panicked(payload))` included, or
  `Unsubscribed()`. A supervisor writes
  `subscription.ended.whenDispatched((end) => …)`, and the failure is tied
  to its own sink. A listener added later hears it at once. It is a
  `DispatchSignal`, not a `Vow` as `values()`'s is, since the decision's
  `whenDispatched` is a dispatch signal's method.
- **Its payload, `FinalStatus<R>`, is the status, narrowed:** a named
  alias of `Enum<Eliminate<SubscriptionStatusVariants<R>, "Active">> &
  SubscriptionStatus<R>`, the type `eliminate(status, "Active")` narrows
  to, so no new enum (main's alias narrows main's status): the status's predicates, unwraps and (in main)
  methods work on it, and enum's `match` takes it with the `Ended` and
  `Unsubscribed` arms alone. Main's `Subscription` hands out main
  statuses, holding a main `Outcome`.
- **Why a signal, not a typed lifetime cause (F9).** The subscription's
  lifetime stays bare (`Lifetime<undefined, undefined>` then, a plain
  `Lifetime` since #327), so adopting it is
  unchanged. A cause carrying the status would make every adoption supply
  a `fromParent` mapping the parent's cause into it.
- **The panic hook still reports the panic.** `ended` adds a
  per-subscription view; it doesn't replace the hook, which reports
  first.
- **It leads the stream, as the status does (P10, R11).** It dispatches on
  the subscription's lifetime's `ending`, with the status already final,
  so before the lifetime's cleanups (the observer's detach among them),
  before the observer hears an `Ended` signal, and before the receiver's
  presence hears the subscription leave (a count change is a step heard
  after the delivery, R13; on a close outside a delivery, it is heard in
  the detach, a cleanup). A subscription that ends during `subscribe` (an
  already-ended node, R12) has dispatched by the time `subscribe` returns.

### R15. `preventCancel` makes the iterator resumable (owner, 2026-12-09, #320; amends D5)

Dogfooding a deploy follower found that `preventCancel` kept the end, not
the values: after a `break`, `ended` settled, but the iterator was
finished, so a second loop over it read nothing, and whatever was buffered
or arrived later was dropped. In `ReadableStream`, `preventCancel` exists
so another reader can carry on where the loop stopped. The same dogfood
found the README's "`ended` then stays pending forever" true only for an
end that comes after the break.

- **A break pauses; the next loop resumes.** With `preventCancel`, the
  iterator's `return()` leaves it as it was: the subscription stays, values
  keep buffering, and the next `for await` over the same iterator object
  resumes where the last one stopped, with nothing dropped. `ended`
  settles as before. Renaming the option (`keepEnded`) or documenting the
  gap were ruled out: the name promises a resumable reader.
- **Without `preventCancel`, nothing changes:** a break unsubscribes,
  drops the buffer and finishes the iterator. `ended` stays pending only
  if the stream's end hadn't already arrived; an end that came first has
  settled it.
- **Giving a paused iterator up is closing the receiver it reads.** A
  paused iterator nobody resumes buffers until the stream ends. Closing
  the receiver ends its subscription (`ended` holds
  `Closed({ by: "receiver" })`), so it stops buffering and stops counting
  as an observer; a reader that shares the receiver reads through a view
  of its own (any operator's output, `map` say) and closes that, which
  leaves the source open. No new method: `Values` exposes no subscription.
- **The end while paused** settles `ended` at once. The next loop reads
  the buffered values, then finishes, or rejects with a `Panicked` end's
  payload (or an `Err` with `rejectErr`). It rejects once, in the loop
  that reaches the end; every later `next()` is done. A paused iterator
  nobody resumes never rejects: its panic is in `ended`, and the runtime's
  hook has reported it where it was caught.
- **Two loops at once over one iterator** share it as the async-iterator
  protocol does: each `next()` takes one value, the first waiter first.
  With `preventCancel`, one loop's break leaves the other reading; without
  it, the break finishes the iterator, so the other loop finishes too.
- **Counting (R13):** a paused iterator is still one observer; the count
  drops when its subscription ends, by the stream's end or a close.

### R16. A refusal says how the stream ended (owner, 2026-12-09, #321; amends D3)

Dogfooding found that a producer that finished and one that closed got the
same refusal: after `done()`, `send` returned `Err({ by: "sender" })`, as
after `close()`. The refusal's type, `Closing`, could only say "closed",
so after `done()` it misreported why a send was refused.

- **`send` and `done` return `Result<void, Ending>`:** `Err(Done())` after
  `done()` (a second `done()` included), `Err(Closed({ by }))` after a
  close by the sender or the receiver. A channel's stream ends only those
  ways, and the refusal is the same `Ending` its subscribers heard. Main
  hands out a main `Result` of a main `Ending`, mini a mini one. Keeping
  `Result<void, Closing>` was ruled out.
- **Made at the source.** The kernel refuses a delivery after the end with
  the `Outcome` it ended with; the channel's `deliver` now hands back that
  outcome's `Ending` as it is (the node of main's `channel` holds main
  `Ending`s already), where it used to fold `Done` into `{ by: "sender" }`.
  `Deliver<T>` returns `Result<void, Ending>` in both forms, and main's
  `send` and `done` call main's own `deliver` with main signals, with no
  conversion of the refusal.
- **A `Panicked` end can't reach a channel's node:** only its views deliver
  into it, and each ends it `Ok`. Were one to, the refusal resumes the
  panic (Outcome's `resume`) instead of inventing an `Ending`.
- **`Closing` stays,** as `Closed`'s payload `{ by }`, read by `closed`,
  `isClosedAnd` and the unwraps. It left the sender's surface.

### R17. A consumer's wait hangs on its producer's lifetime (owner, 2026-12-09, #331)

Dogfooding a logging framework found a silent hang at shutdown (#313's L1):
an app adopted its log sender, then deferred a wait for its shipper (a
`for await` over `values()`) on its own lifetime. Teardown runs last in,
first out, so the wait ran first and awaited a close that only the
sender's cleanup, next on the stack, would send. The end report never
came. The README's workaround, "defer a consumer's wait before adopting
its sender", depended on registration order, and the natural order to
write it in was the one that hung.

- **No new API; a rule that doesn't depend on order.** Hang the wait on the
  producer's lifetime: `sender.lifetime().defer(async () => void (await
  shipper))`. Since R11 a view delivers its close on its lifetime's
  `ending`, before its cleanups, so the wait runs after the loop has heard
  the end, whether the app adopts the sender before or after the `defer`.
  Only a wait on the app's lifetime hangs.
- **Proven first.** `packages/nun/tests/consumer-shutdown.test.ts` pins
  both orders shutting down cleanly with the last record shipped, and the
  original shape (the wait on the app's lifetime after adopting) still
  pending after everything runnable has run, released by closing the
  sender by hand.
- **Ruled out:** a "drained" signal (a cleanup awaiting it, registered
  before the close, still deadlocks), an adoptable consumer lifetime (the
  rule above with more machinery), and a helper (more API for one line of
  `defer`).

### R18. `meta` holds what you read about a view (owner, 2026-12-09, #334; amends R13)

R13 put `observers()` and `presence()` on every view and sink, beside what
acts on the stream (`send`, `subscribe`, `close`). Reading who's listening
is not using the stream, and more introspection is coming (a debug label,
stats), so:

- **`meta` holds what you read about a view, never what you do to it.** A
  main `Sender`, a main `Receiver` and a main operator's sink each have a
  readonly `meta`, set once as the view is built, so reading it allocates
  nothing. Its one member for now is `audience()`, the view's main
  `Audience`, `{ observers(), presence() }`, whose presence stream is a
  main receiver of main `Presence`s; each view builds it once, so every
  call hands out the same one. `lifetime()`, `subscribe`, `close` and
  `values` act on the stream, so they stay on the view.
- **`observers()` and `presence()` leave the views**, mini and main, with
  no aliases (pre-1.0, unpublished). Mini's free `observers` and
  `presence` go too.
- **Mini stays flat:** `audience(view)` (`@sekhmet/nun/receiver/mini`)
  takes a receiver, a sender or an operator's sink and returns its mini
  `Audience`. Mini is free functions for tree-shaking, so there is nothing
  to nest. It lives in `receiver/mini` because that is where the census
  is: a receiver's audience is built from its node's count, which only
  `receiver/mini` reaches (D9, R9), and mini's `channel` there builds the
  sender over it. A view's audience is keyed by an internal symbol
  (`AUDIENCE`, beside `OBSERVE`, `CENSUS` and `CLOSED`) that no public path
  exports, so `audience` is the one way in (D9's rule: the key hides, it
  doesn't seal; _superseded by R32: every view's audience is in its sealed
  box_). A sender holds its audience under that key too, set
  non-enumerable in its constructor and typed by an interface merged into
  the class, as `Struct`'s params are (`isolatedDeclarations` forbids a
  computed class key); a sink holds it as a field. A receiver's and a
  sink's mini audience is mini on a main view too; a sender's is the one
  it was built with, so a main sender's is main.
- **Forwarding into a self-built `Sender`** is `audience:
  inner.meta.audience()` (main) or `audience: audience(inner)` (mini); its
  `audience` option keeps its `Audience` type.
- The main `Receiver` is generated, so its `meta` comes through gen-main's
  `fields` option: `readonly meta: Meta = receiverMeta(this);`, built from
  the hand-written `receiver/main/meta.ts`. The main `Sender` and the main
  operator's sink set theirs by hand.
- The rule is in `.claude/skills/patterns/reference.md` ("A view's `meta`: what you read,
  not what you do"), so it reaches agents.

### R19. `Receiver.fromMini` hands out main ends (owner, 2026-12-09, #323; amends R7)

R7 left a mini receiver viewed as main with its mini ends, so
`main.merge([miniReceiver])` was `Receiver<T, Ending | mini.Ending>`, and
a widget built with mini meeting an app built with main took a
twelve-line `withMainEnds` operator. A main receiver hands out main
values (#109), so:

- **`fromMini` converts nun's own end types, per value, as they pass.**
  Every mini `Ending` end becomes a main `Ending`, and every mini
  `Result` end a main `Result`, whose `Ok`'s mini `Ending` becomes main
  too. Any other end, and an end already main, passes through as it is;
  values are untouched. At runtime `fromMini` sees only values, and a
  `failFast` `Err(e)` can't be told from a `Result` end of your own, so a
  mini `Result` end of your own comes out main too, and the docs say so.
  That is type-sound: a main class extends its mini one, so the main
  value is still the `R` it stood for.
- **Its types come through overloads:** `mini.Receiver<T, mini.Ending>`
  is `Receiver<T, Ending>`, `mini.Receiver<T, mini.Result<mini.Ending,
  E>>` is `Receiver<T, Result<Ending, E>>`, and the general `<T, R>` keeps
  `R`, last. A first overload takes a main `Receiver<T, R>` and keeps its
  type: once a main receiver has been inferred against the mini overloads,
  TypeScript can relate unrelated ends (a main `Result<number, string>` end
  matched the `Ending` overload in a probe), so a main receiver never
  reaches them. For the same reason, main `failFast` passes `fromMini` its
  type arguments, `<T, Result<R, E>>`, so a generic `R` can't land on the
  `Result` overload.
- **The view shares the mini receiver's node and lifetime.** _(Amended by
  R32: it is built from the mini receiver's sealed kernel, the same
  parts.)_ Its params
  are the mini receiver's, with `OBSERVE` wrapped (one closure per
  subscribe, which converts the end inside an `Ended(Ok(end))`; a `Next`
  passes through) and `CLOSED` converted once. Its `CENSUS`, `AUDIENCE`
  and `lifetime` are the same objects, so a view's subscription is one
  observer on the node, counted by the mini receiver's audience, and
  closing the view closes the mini receiver. A main receiver is returned
  as it is, and gen-main's methods call `fromMini` on every step, so a
  converted end is checked with `instanceof` and kept when it is already
  main, without a new signal.
- **gen-main's `fromMini` option** names a hand-written converter
  (`withMainEnds`, `receiver/main/main-ends.ts`), whose overloads and
  docs the generated static takes, the way a borrow reads a method's
  signature from its function.
- **`merge`'s type still unions the arms' ends.** `merge` is typed from
  mini's signature, `R | ReceiverEnd<Inputs[number]>`, so
  `main.merge([miniReceiver])` hands out a main `Ending` at runtime but is
  typed `Ending | mini.Ending`; view the arm first,
  `merge([Receiver.fromMini(miniReceiver)])`, for `Receiver<T, Ending>`.
- **Ruled out:** tagging each receiver's end form in its params (every
  combinator would have to carry the tag), converting `Ending` alone (a
  fail-fast widget would still need the operator), and leaving the
  operator as the recipe.

### R20. The sink ends on its own terms with `end`, and relays with `forward` (owner, 2026-12-09, #318; amends F6)

F6's sink had one `end(outcome)`, taking any `Outcome`. Dogfooding a
userland `timeout` found the two uses it serves pulling against each
other. An operator ending on its own terms had to wrap its end in
Outcome's `Ok`, and when that end is a `Result` (`Ok(Err(TimedOut))`) the
two `Ok`s clash: one has to come through a namespace import, since
test-forms forbids renaming an import to dodge it.

- **`sink.end(r)` takes the bare end value** and ends the output with
  `Ok(r)`. An operator ending on its own terms never ends `Panicked`; a
  throw in its code already does that (R1). So a timeout writes
  `sink.end(Err(timedOut))`, with no `Outcome` import.
- **`sink.forward(outcome)` passes a source's outcome through unchanged:**
  `Ok` ends the output with that value, and `Panicked` ends it panicked,
  the payload untouched and not reported again. An operator that relays
  a source's end shouldn't unwrap it: `Ended: sink.forward`, or
  `sink.forward(outcome.map(f))` for a new end type.
- **Every built-in moved to the pair, with no alias** (pre-1.0). `map`,
  `filter`, `distinct`, `debounce`, `merge` and the presence stream
  forward their source's ends; `failFast` forwards the source's end
  carried into `Ok`, and ends with `end(err(error))` at the first `Err`.
- **Main's sink takes mini parameters:** it is mini's with a `meta`, so
  `forward` takes a mini `Outcome`, which a main one satisfies.
- **Ruled out:** keeping `end(outcome)` and adding `finish(r)` (two ways
  to end normally); `done(r)` (it clashes with `Sender.done()`, which
  means a `Done` ending); and documenting the namespace import.

### R21. A changing set of sources is a stream of streams, flattened (owner, 2026-12-09, #319)

Dogfooding a reconnecting feed found `operator` takes one source, so a feed
that hears a new source per connection had to be a `channel` fed by hand:
it took `panics` again, and a connection's `Panicked` could only become a
close, since a `Sender` can't relay a panic.

- **No new primitive: higher-order combinators** (owner). A changing set
  of sources is a `Receiver<Receiver<T, Q>, R>`, flattened into a
  `Receiver<T, R | Q>`. `switchLatest()` follows the newest inner receiver
  and drops the one before it; `mergeAll()` follows every one. Both are
  `operator`s over the outer receiver that subscribe to each inner in
  their observer, as `merge` subscribes to its other arms, so they reuse
  the outer's runtime and relay an inner's end with `sink.forward` (R20):
  a panic comes out a panic, never a close. A reconnecting feed is a
  channel of connections plus `.switchLatest()`.
- **Their ends match `merge`'s** (owner). An inner's clean end retires it. The flatten ends
  once the outer has ended and so have the inners it follows, with the
  last end as is (an inner's `Closed`'s `by` survives); with none live,
  with the outer's own. An `Err` end (`failFast`'s) or a `Panicked`, from
  the outer or an inner, ends it at once, as merge's default
  `onErr: "stop"` does. There is no `onErr: "drain"` option; add one when a use shows up
  (owner).
- **Switch unsubscribes from the inner it drops, and never closes it**
  (owner; closing it, as #330's design notes sketched, was ruled out: it
  would close an inner others still hear). Under
  decision 13 nothing owns anything, and `merge` leaves its arms
  untouched too. Closing is opt-in: hand the switch an inner viewed
  through `closeWhenUnobserved()`, which closes once the switch was its
  last observer. A dropped inner's later end isn't heard. Closing a
  flatten, or its end, unsubscribes from the outer and every inner it
  follows, and closes none.
- **Presence through a flatten:** it is one observer of the outer and of
  each inner it follows (switch: at most one), so an inner's audience
  counts it while it is followed and drops when it is let go. The
  flatten's own audience is its output's, as for any operator; it doesn't
  stop hearing its sources when nobody listens.
- **Main and mini:** main's methods are generated, `this` a receiver of
  mini receivers, so main and mini inners both fit. A mini inner's end
  comes out main at runtime (R19) but is typed `mini.Ending`, as a mini
  `merge` arm's is (#337).
- **Ruled out** (owner): a sender that relays a panic (it fixes the lost
  panic, not the hand-wiring, and must refuse `Ok` outcomes so the closer
  can't be forged), and an operator with no source (it brings `panics`
  back). `concat` and `exhaust` wait for a use (#330).

### R22. Senders over senders: `preprocess`, `filter` and `fanOut` (owner, 2026-12-09, #329)

Every combinator was on the receiver side; a sender had only `send`,
`done`, `close` and `lifetime()`. An island writing its own events onto an
app's bus got a narrower sender only by variance, with no change of shape.

- **Names** (owner): `preprocess(f)`, the contramap (`f` runs before the
  send), `filter(p)` and `fanOut(targets)`; each is a method on the main
  `Sender` and a free function in mini (`@sekhmet/nun/sender/mini`).
  `contramap` and `map` (backwards on a sender) were ruled out.
- **A derived sender is its own `Lifetime`** (owner), a narrower capability
  than what it writes to. Its `done()` and `close()` end only the view,
  refusing its later sends with that `Ending`, and the stream goes on for
  every other writer: only a holder of the inner sender ends it, the dual
  of closing a `map`'d receiver. Write-through and send-only senders were
  ruled out.
- **Refusals stay `Result<void, Ending>`** (R16). `filter`'s dropped value
  is `Ok` (owner), as #322's unobserved send is. A refusal from what a view
  writes to means that has ended for good, so the view keeps the `Ending`
  and refuses every later send and `done()` with it (owner, 2026-12-09,
  kept as built: a `done()` on a view that has heard its inner end would
  otherwise be `Ok`).
- **`fanOut`** (owner) drops a target that refuses and is `Ok` while one
  target took the value; when the last goes, that send and every later
  one are refused with that target's `Ending`. Closing it ends only the
  fan-out; it writes to its targets and owns none. Mini's is
  `fanOut(self, targets)`, main's `self.fanOut(targets)`, as `merge` takes
  its other arms; `self` is the first target, so a fan-out never starts
  empty.
- **A throwing callback** (owner, for `f`): it runs under the inner
  sender's panic runtime, is reported once, and closes the view, so that
  send (owner, 2026-12-09, kept as built: the throwing send itself returns
  `Err(Closed({ by: "sender" }))`) and every later one are refused with
  `Closed({ by: "sender" })`; the inner stream is untouched, and `Closer`
  stays `"sender" | "receiver"`. `filter`'s predicate does the same
  (owner, 2026-12-09, kept as built, by symmetry). Only user callbacks run
  under the view's boundary: a throwing inner `send` is not caught there
  (owner, 2026-12-09, kept as built). The callback's result is boxed
  before the boundary, so a `T` that is a promise is sent as a value, not
  adopted.
- **Built on the public `Sender` constructor** (implementer's choice), not
  a sender-side operator: a derived sender is a `Deliver` with a little
  state (its own ending), and the constructor already gives it its own
  lifetime and delivers its close on `ending` (R11). One internal
  `derivedDeliver` serves both forms, each building its own `Sender`.
  The sender now holds its panic runtime under an internal `PANICS` key,
  beside `AUDIENCE`, so a derived sender runs under it. _(Amended by R32:
  both are in the sender's sealed box.)_
- **Audience: it stops counting once the view writes nowhere** (owner,
  2026-12-09). An audience describes where the view's sends would go, so
  `closeWhenUnobserved`-style logic (a producer pausing on `Left({ count:
  0 })`) can't be fooled by a dead view. While a `preprocess` or `filter`
  view is live, its audience counts the inner sender's (its own object,
  no longer the inner one itself); once the view has ended (closed, done,
  panicked, or keeping an inner refusal), it reports 0, and its presence
  stream hears a last `Left({ count: 0 })` if its count was above 0, then
  ends with `Done()`, as a closed receiver's does; a presence stream asked
  for later has ended too. A fan-out's sums only its live targets: a
  dropped target leaves the sum, and the presence stream hears `Left`
  with the sum left; when the fan-out ends (its last target dropped, or
  closed or done), it reports 0 and its presence stream ends the same
  way. A presence stream also ends once every live target's has, since
  nothing can join them. Both are one internal `Reach` (the live targets
  and the census over them), a `preprocess` view being a reach of one.
  Main's are main audiences, so its presence stream holds main
  `Presence`s. _As built in 755265c0_, `preprocess` and `filter` forwarded
  the inner sender's audience object, so a dead view kept counting, and a
  fan-out kept counting its dropped targets; that was ruled out.
- **Main types:** `filter` and `fanOut` take mini's signature with `self`
  as `this` (`filter<SelfT = T>(this: Sender<SelfT>, …)`), since `T` in a
  predicate's parameter would break the class's `in T` (the patterns skill,
  "Joint type parameters").

### R23. A virtual scheduler steps by time, and settles async work (implementer, confirmed by the owner 2026-12-12, #339; amends P16)

Round 4 of the dogfood (a telemetry framework) found one gap with three
faces. `run()` drains every queued timer before any continuation after an
`await` runs, so async code read the wrong time (S1: a `sleep(30)` read
100 with an unrelated 100 ms timer queued); a timer async code scheduled
after an `await` was missed (E3); and a timer that re-arms itself, as every
periodic collector does, made `run()` never return (M2). `pending()` (#325)
was the other half of P16's testing story.

- **Four drives, on two axes.** How far: until the queue is empty (`run`)
  or up to a time (`advanceBy(ms)`). How: synchronously, or with promise
  continuations running between tasks (`runAsync()`,
  `advanceByAsync(ms)`). Each async drive returns a `Promise<void>`, a
  different return type, so it is its own method, not an option on the
  sync one (a choice that changes what a function returns is two
  functions). The `…Async` suffix follows the fake-timer libraries test
  authors know (`tick`/`tickAsync`, `runAllTimers`/`runAllTimersAsync`).
  `settle()` and `run({ until })` were considered: `settle` names the
  mechanism, not what the call does to the clock, and `until` would make
  one method two (it moves an idle clock, `run` doesn't).
- **`advanceBy(ms)` is relative and moves an idle clock.** It runs every
  task due at or before `now() + ms` in `(at, order)` order, each at its
  own time, including tasks scheduled within the span, then sets the
  clock to `now() + ms` even if nothing was due, so "50 ms later" means
  the same thing whatever is queued. A span is one number whose meaning
  the name gives, so it's positional. It must be finite and not negative,
  or it panics with a `nun/InvalidAdvance` issue (a separate code from
  `nun/InvalidDelay`, whose wording is about a task's delay). There is no
  absolute `advanceTo(time)`: `advanceBy(time - now())` covers it.
- **An async drive waits a macrotask turn before the first task and after
  each one.** The runtime drains the whole microtask queue before any
  macrotask runs, so every continuation a task woke has run, however deep
  its chain of `await`s; a fixed count of `await Promise.resolve()` would
  cover only chains up to that depth. The turn before the first task picks
  up timers that async code schedules after an `await` before the drive
  starts (E3). The turn is passed in, `new VirtualScheduler({ turn })`,
  as the clock is; the default, `macrotaskTurn` (exported, so a custom
  turn can wrap it), is a message on a fresh `MessageChannel`, both
  ports closed once it arrives, not `setTimeout(0)`: runtimes clamp a
  timer to a millisecond or more (measured on Deno 2: 1,000 turns took
  2,360 ms with `setTimeout(0)` and 10 ms with messages; browsers clamp
  nested timers to 4 ms). `MessageChannel` is on every runtime nun
  targets; the compat suites passed on Node, Bun and workerd. Only the
  virtual clock moves: a continuation that waits on real I/O isn't
  covered, and its dependency needs a fake on the virtual scheduler.
- **Every drive is bounded** by `VIRTUAL_TASK_LIMIT` (10,000) tasks per
  call. Past it, a drive panics (an async one rejects) with a
  `nun/RunawayTimeline` issue, before running the next task, which stays
  queued for `pending()` to show. A stepping drive is bounded by time too,
  but a timer that re-arms with a delay of 0 never lets time move, so the
  count bounds them all. A timeline meant to be long is driven in steps,
  each call with a budget of its own; the limit is a constant, not an
  option, until a test needs more in one call.
- **`run()` is unchanged for a timeline that ends,** and still synchronous.
  The one change: a timeline that never ends now panics with
  `nun/RunawayTimeline` instead of hanging (M2). A hang is never what a
  test wants, and the package is pre-1.0. Its contract for S1 and E3 is
  documented instead: a synchronous drive finishes before any
  continuation runs.
- **The `Scheduler` interface and `realScheduler()` are unchanged.** The
  drives are the `VirtualScheduler`'s own; nothing in nun calls them, and
  no module holds state (the limit is a constant).
- **Confirmed by the owner (2026-12-12, #339):** `run()` panics with
  `nun/RunawayTimeline` on a timeline that never ends; the names are
  `runAsync` and `advanceByAsync`, with no `advanceTo`; the task limit is
  a fixed constant; and the async drives' turn is injected through the
  constructor's `turn` option, with the `MessageChannel` turn
  (`macrotaskTurn`) as the default, rather than hard-coded.

_Amended (owner, 2026-12-13, #113): the default turn checks that a message
is a macrotask._ The claim above that the compat suites passed on workerd
was wrong: there, `macrotaskTurn`'s own test failed, and a drive could move
the clock with continuations still pending. workerd dispatches a
`MessageChannel` message as a microtask queued by `postMessage`. Probed
under Miniflare (compatibility date 2026-07-30), the message arrived after
a chain of one `await` but before chains of two, three or a hundred, while
`setTimeout(0)` waited out a hundred, unclamped, and `setImmediate` is
absent. The owner chose detection by behavior over `setTimeout(0)`
everywhere (which gives up the speed above) and over sniffing the runtime:

- **`macrotaskTurn` became `defineMacrotaskTurn()`,** which makes a `Turn`.
  The turn remembers what it found, and that memory lives in the turn
  function, never in module state, so it has to be made. The rename makes
  the call visibly a factory: `await macrotaskTurn()` on a function that
  returns a function would compile, resolve at once, and wait for nothing.
  Each `VirtualScheduler` built without a `turn` makes its own.
- **Each turn checks the message.** Before posting it, the turn starts a
  sentinel two promise links long. When the message arrives, a macrotask's
  arrival finds it finished. A microtask dispatch queued by `postMessage`
  comes after the first link and before the second, so one link would pass
  the check on workerd. If the sentinel hasn't finished, the turn finishes
  with `setTimeout(0)`, which waits out the whole chain, and the turn
  function uses `setTimeout(0)` from then on. Without `MessageChannel`, it
  uses `setTimeout(0)` from the start.
- **The constructor's `turn` option stays,** for wrapping a made turn (to
  count turns) or replacing it.
- **The compat suites pass on all six runtimes** (Node, Bun, Chromium,
  Firefox, WebKit and workerd), the 100-deep turn test included.

### R24. A merge ends when its primary arms end (owner, 2026-12-12, #340; amends D8, R3)

Round 4's dogfood (E2) merged metrics, spans and the exporters' own
self-metrics, which the exporters send while draining. A merge ended only
when its last arm did, and the feedback arm's sender could close only
once the exporters had drained, after the merge ended. Adopted into the
app, its last values were refused; not adopted, shutdown never resolved.
R17's rule can't break the cycle: the producer the merge waits on is the
consumer itself.

- **Primary and secondary arms** (owner). A primary arm keeps the merge
  going: the merge ends when its last primary does, with the primaries'
  end as D8 and R3 decide it. A secondary arm is heard while a primary is
  live; when the primaries end, the merge unsubscribes from it and never
  closes it (R21: a merge owns none of its arms). What it carries after
  that reaches nobody, and the send is `Ok` (#322).
- **The loss is the trade, documented** (owner). A consumer that handles
  values synchronously sends its feedback before the primaries' end
  reaches the merge, so nothing is lost. An async consumer (`for await`
  over `values()`) still holds buffered values when the merge ends, and
  the feedback it sends for them is dropped, as telemetry SDKs drop what
  comes after their final flush. Re-running E2 with the feedback arm
  secondary: shutdown resolves, adopted or not; "x" is heard and
  "x shipped" isn't. `packages/nun/tests/feedback-merge.test.ts` pins
  both shapes, and `packages/nun/docs/feedback-loops.md` teaches them.
  Ruled out: closing the secondaries at the end, so a late send is refused
  (visible, still lost, and against R21); ending on quiescence, which
  needs the consumer to report that it has caught up (only the consumer
  knows it holds no value), coupling merge to the async edge.
- **The API is an array of arms** (owner: each arm an object holding the
  input and a string marker). An input is a bare receiver, a primary, or
  a `MergeArm`, `{ input, mode }`, with `mode: MergeMode` (`"primary" |
  "secondary"`): `a.merge([b, { input: feedback, mode: "secondary" }])`.
  `self` is always primary, so a merge never has none.
- **The end type comes from the primary arms only** (owner): `MergeEnd`
  maps a secondary arm to `never`, `MergeValue` reads every arm's values,
  and `const` inference keeps each `mode` a literal. It is sound because a
  secondary's ends never become the merge's (below), and a panic's payload
  is `unknown`.
- **the arms sit beside the existing forms, not in
  place of them.** A bare receiver stays a valid input, so
  `a.merge([b, c])` and `{ inputs, onErr }` are unchanged and every
  existing call compiles; the arm object is only needed to say
  `"secondary"`. The alternative, a clean break to arm objects only, makes
  the common case `a.merge([{ input: b, mode: "primary" }])` for no gain.
- **`mode` is required on an arm object.** An object
  with only `input` says nothing a bare receiver doesn't; `"primary"` is
  allowed, so a list of arms built from data can spell each mode out.
- **`onErr` stays merge-wide, on `{ inputs, onErr }`,
  and is about primary arms only.** `"drain"` waits for every primary
  arm, then ends with the first `Err` it retired. A per-arm `onErr` was
  ruled out: what `"drain"` waits for is the whole merge's.
- **a secondary arm's clean or `Err` end retires only
  that arm,** under either `onErr`; its error is not the merge's (its type
  isn't in the end type). A feedback stream whose failures matter sends
  `Result`s as values. **Its panic ends the merge at once** (`forward`, the
  payload untouched), as any arm's: a panic is a bug, not an end.
- **Order:** the merge subscribes `self`, then its primary arms, then its
  secondary arms, each group in the order given, so of primaries that had
  already ended, the last one's replayed end is the merge's, as before.
- **Main:** generated from mini's signature (`deno task gen:main`), with
  `MergeArm`, `MergeInput`, `MergeMode`, `MergeValue` and `MergeEnd`
  re-exported.
- **Open question (owner): R17 with several producers.** Porting the
  dogfood found that "hang the wait on the producer" holds for one
  producer only. A consumer of a merge of two senders, both adopted by the
  app (spans, then metrics), with its wait deferred on each in turn:
  `wait hung on metrics: still pending after 100ms`,
  `wait hung on spans: resolved`,
  `wait hung on app-after-adopt: still pending after 100ms`. Teardown is
  last in, first out, so a wait on any producer but the last torn down
  runs while the merge is still live. The README and the guide say so,
  and that "either order" holds for a single producer; no fix is built.
  Tracked as #343.
- **Confirmed by the owner (2026-12-12, #340):** the arm objects sit
  beside the existing forms, `mode` is required on an arm object, `onErr`
  is merge-wide and about primary arms only, and a secondary's clean or
  `Err` end retires only that arm while its panic ends the merge.

### R25. `scan`, `firstWhere` and `batch` (implementer, confirmed by the owner 2026-12-12, #341)

Three combinators the dogfood rounds kept writing by hand: a running fold
(F12, round 1), a wait for a condition (E4, round 4's `caughtUp()` and
`forceFlush()`), and a batcher (logging sinks, logging shutdown, telemetry
export). Each is a mini function in `src/receiver/mini/` with a main method;
`scan` and `batch` are `operator`s, and `firstWhere` is `filter` plus one
subscription.

- **`scan(self, { initial, step })`** sends `step(accumulated, value)` after
  each value and never sends `initial`, as RxJS's `scan` does: a
  subscriber hears nothing until a value arrives, so a fold over an empty
  stream sends only its end. The accumulated value is the output's own
  state (as `distinct`'s last value is), so each receiver `scan` returns
  folds from `initial` on its own. The end passes through; a throwing
  `step` ends the output `Panicked`, as `map` does. Named options, since it
  takes two things; `seed` and `reducer` were passed over for the words an
  array's `reduce` and the glossary use.
- **`firstWhere(self, predicate)` settles a `Vow<Outcome<Result<T, R>>>`**:
  `Ok(Ok(value))` for the first value that passes, `Ok(Err(end))` when the
  stream ends first (its end as is: `Done`, `Closed({ by })`, or
  `failFast`'s `Err`), and `Panicked(payload)` for a panic upstream or a
  throwing predicate. That is the shape fallible work under a boundary
  has (`catchUnwind`'s, machine's `send`): the panic outermost, so it is
  never mistaken for an end, and the end kept, not flattened into `None`.
  `Vow<Option<T>>` was ruled out (it loses the end and has nowhere to put
  a panic), and so was `Vow<Result<T, Outcome<R>>>` (a panic nested inside
  an `Err`). A type-guard overload narrows, as `filter`'s does.
- **It is `filter` plus one subscription**, not an operator: it subscribes
  to `filter(self, predicate)` (so a throwing predicate is `filter`'s
  panic, reported once, and arrives as the view's `Panicked` end), and on
  the first value closes its subscription and the view before settling,
  so what the `Vow` wakes finds the source free. It hears only what comes
  after the call: the dogfood pattern's "already holds" check stays the
  caller's, since a receiver keeps no current value.
- **Main hands out main values** (R7): main's `firstWhere` is hand-written
  beside `failFast` and borrowed as a method, settling a main `Vow` of a
  main `Outcome` of a main `Result`. Listing `Result` among the receiver's
  gen-main `wraps` instead was tried and refused: `failFast`'s
  `Receiver<T, Result<…>>` would then need a mapper for the end.
- **`batch(self, { size, wait, scheduler, flushes })`** sends non-empty
  `readonly T[]`s, flushing once a batch holds `size`, once its first value
  has waited `wait` on the passed-in `Scheduler`, whenever `flushes` sends
  (any value; its end is ignored), and at the end. It is round 2's three
  hand-written batchers as one operator.
  - **Every bound is optional**, typed so that `wait` and `scheduler` come
    together (`BatchBounds & (BatchTimer | NoBatchTimer)`). Round 2 used
    `size` alone (logging shutdown) and all three (logging sinks, telemetry
    export), so none is required; with no bound at all the one batch is
    everything, sent at the end, which falls out rather than being refused.
  - **The timer starts at a batch's first value**, as all three hand-written
    ones did, so a value waits at most `wait` and a quiet stream schedules
    nothing; any flush cancels it.
  - **The end flushes first, whatever it is** (after R11: in the observer's
    `Ended` arm, never in `release`): `Done`, `Closed`, `failFast`'s `Err`,
    and `Panicked` too. Unlike `debounce`, whose waiting value was meant to
    be superseded, a batch holds values the source already sent, and a log
    shipper needs them most when things go wrong. Closing the output drops
    what it holds, since nobody is listening. `release` cancels the timer
    and closes the subscription to `flushes`.
  - **Bad bounds panic when `batch` is called**, not at the first value:
    `nun/InvalidBatchSize` (not a whole number of at least 1) and
    `nun/InvalidBatchWait` (negative or not finite, which the scheduler's
    `nun/InvalidDelay` would only report later, as the output's panic).
  - `flushes` is subscribed in `start`, last, as `operator` asks; it is any
    `Receiver<unknown, unknown>`, so any stream (a page-hide event, a
    shutdown signal) can ask.
- **Confirmed by the owner (2026-12-12, #341):** a `Panicked` end flushes a
  held batch, unlike `debounce`; a bound-less `batch` is allowed, and sends
  one batch at the end; `firstWhere` has no cancel of its own: close the
  receiver, which settles `Ok(Err(Closed({ by: "receiver" })))`; and the
  names `{ initial, step }` and `flushes` stand.

### R6. No member exists only for the compiler (enum decision 7)

`Receiver` and `Signal` had declared a type-only `"~types"` member, so their
value and end types could be read without mixing the payloads of `Next` and
`Ended`. Enum's decision 7 (2026-12-02) retired such members: a type
describes the values a program holds at runtime.

- **`Receiver`'s is gone.** `ReceiverValue` and `ReceiverEnd` (which
  `merge`'s signature names) read the types from a real member, the
  receiver's async iterator (`Values<T, R>`, whose `next` yields `T` and
  whose `ended` holds `R`).
- **`Signal`'s is gone too (owner, 2026-12-08).** Without it, a mini
  function applied to a main `Signal` (`inspect(signal, …)` on what a main
  `subscribe` hands out) couldn't infer `T` and `R` from `self:
  Signal<T, R>`: main's struct holds main payloads (gen-main's
  `payloads`), so TypeScript infers through the union of variants and
  mixes `Next`'s value with `Ended`'s outcome. The owner chose that cost
  over the phantom. Since #326 a mini function infers from a main signal
  anyway, an object payload included (`inspect(signal, (hit) => hit.id)`
  on a main `Signal<Hit>`), through a second overload that reads the
  signal from a real member; see the note below.

_2026-12-09 (#326):_ the cost was worse than it read: `T`'s candidates
were `Next`'s value and `Ended`'s main `Outcome`, and which won followed
TypeScript's type ids, so a `number` payload inferred and an object
payload failed (TS2345, with the callback's parameter an `Outcome`). Each
of mini `Signal`'s fifteen `self`-first functions (`map`, `mapEnded`,
`inspect`, `inspectEnded`, `ended`, the four predicates, and the six
unwraps) now has a second overload, `<S extends Signal<unknown,
unknown>>(self: S, …)`, whose types come from `SignalValue<S>` and
`SignalEnd<S>`. They read the variant from the struct params, a real
member, so no compiler-only member returns (enum decision 7). The first
overload is unchanged, so explicit type arguments and generic signals
still pick `T` and `R`; a bare-`S` receiver isn't a method receiver, so
gen-main leaves the second overload off main, as for enum decision 9's
`match`. The constructors take no signal, so they're unchanged.

### R10. The root exports classes, not variant constructors (owner, 2026-12-08)

`@sekhmet/nun` exports `channel`, the classes (`Ending`, `Signal`,
`SubscriptionStatus`, `Receiver`, `Sender`, `Subscription`, the
schedulers), the functions and the types, but no variant constructors, as
`@sekhmet/lifetime`'s root does for the same clash: `Ended` is both a
`Signal`'s and a `SubscriptionStatus`'s. Exporting the constructors whose
names didn't clash (`Next`, `Done`, `Closed`, `Active`, `Unsubscribed`)
left one out for no reason a reader could see. Constructors come from
their feature paths: `@sekhmet/nun/signal`, `@sekhmet/nun/ending` and
`@sekhmet/nun/status`.

### R26. nun delivers events; a consistent combined value is atum's (owner, 2026-12-12, #113)

nun promises that every event is delivered, in order, depth-first. It
doesn't promise that a value combined from several streams is consistent.
Take a diamond: one send into a source, two `map`s of it, merged. That
delivers two events, `f(x)` then `g(x)`, and both really happened, so
nothing is wrong. Inconsistency appears only when a consumer folds the arms
into "the latest pair" by hand: between the two deliveries it holds a pair
that never existed, such as `20,100` when the source went from 1 to 2. The
reactive literature calls that a _glitch_, a term from FrTime (Cooper and
Krishnamurthi, 2006). It names a property of combined state, not a bug in
event delivery.

A current value combined from several sources is state, and state is
`@sekhmet/atum`'s: keep each stream's latest value in a signal, combine the
signals in a `memo`, and react in an effect. atum's phase 6 adds `hold` (a
stream into a signal) and `changes` (a signal back into a stream). atum settles each
change before any effect runs (its push-marks, pull-values pass, decision
O2), so nothing sees half of it.

- No `combineLatest` in nun. "The latest of each" is a cell, and nun has no
  cells (owner, 2026-12-12: no pullable cell in nun). `zip`, which pairs the
  nth value of each stream, stays deferred: it is about events, not state,
  so it needs no consistency policy.
- No rank-ordered delivery in nun's kernel. It would replace the per-node
  trampoline, make `merge` say what two arms firing in one pass mean (Sodium
  makes merge take a combining function), and make the timed operators know
  where a pass ends. atum would gain nothing, since it carries only change
  marks through nun.
- If simultaneous events are ever needed, the route is seshat's held-sender
  adapter (#345, phase 5): sends grouped in one transaction arrive together
  at commit. Build it only when a scenario needs it.
- Docs describe what each package promises in plain words first, and name
  the term once, with its definition, for readers searching for it. The
  combinators guide's "How to combine the latest values of several streams"
  sends readers to atum.

### R27. The event graph is readable: one handle per node, a representation, never a way in (owner, 2026-12-13, #344)

A node was opaque: an `Entry` was `{ observer, detached }`, so a node
couldn't tell an operator reading it from a subscription, and no node knew
what it read. Devtools couldn't draw the graph, a test couldn't show that
closing a chain left nothing listening, and atum kept a map of its own for
everything (see its O9).

- **The kernel records links.** An `Entry` gains `into`, the node its
  observer feeds (an operator's output), or `undefined` for a plain
  subscription; a node gains its sources, recorded as such an entry
  attaches and dropped as it detaches. A node with one source keeps it in
  a field, so a `map` allocates no array. Operators pass `into` when they
  attach (`operate.ts`); `subscribe` passes none. One field per `Entry` and
  four per node for the graph (two for sources, the place, which holds
  both handles' caches and is built only when asked, and the label, R29),
  so a program that never looks pays nothing on the hot path.
- **A read-only `GraphNode` handle per node** (owner, question 1):
  `sources()`, `listeners()` and `ended()`, each read as it is now; labels
  follow in R29. Mini's `graphNode(view)` (`@sekhmet/nun/receiver/mini`,
  beside `audience`) and main's `view.meta.node()` hand it out, on a
  receiver and an operator's sink (a sender has none since 2026-12-13,
  below). No live topology stream
  (deferred until a devtools consumer needs one).
- **`sources()` and `listeners()`** (owner, question 2). A listener is a
  `Listener`, an enum structured like `Option`: `Operator({ node })`,
  carrying the handle of the node the operator feeds, or `Subscriber()`.
  It is its own main/mini feature, `@sekhmet/nun/listener`, with a
  generated main, since an enum is never flat. _Amended 2026-12-13 (a
  handle per form, below):_ `Listener<N>` is generic in the handle its
  `Operator` carries, and `@sekhmet/nun/graph` is a hand-written main/mini
  feature: `@sekhmet/nun/graph/mini` holds mini `GraphNode`,
  `snapshot` and re-exports mini `Listener`; `@sekhmet/nun/graph` holds
  main `GraphNode`, re-exports `snapshot` and main `Listener`.
  `listeners().length` is always the audience's `observers()`: both count
  the node's entries.
- **A representation, never a way in** (owner, 2026-12-13): "You should not
  be able to gain direct access to other nodes/channels through the graph,
  but rather _representations_ of those nodes, like labels." Nothing
  reachable from a handle, by any route, is a node, a receiver, a sender,
  a subscription, an operator's sink, an observer, or one of nun's
  internal keys. So the handle is a frozen plain object whose members are
  closures returning plain data or other handles: not a `Struct` (whose
  params `getStructParams` reads), and nothing on a symbol-keyed or
  non-enumerable property. A `Listener`'s payload carries a handle, never
  a node or an observer. Tests walk a handle's own properties and
  everything its members return, and show that a handle from `sources()`
  gives no way to subscribe to, send to or close its node.
- **The kernel's side is a `Place`**, internal: closures over the node,
  built once, through which the handle reads it. _Amended 2026-12-13
  (no node on a sender, below):_ a receiver reaches it through its
  census, in its params, and an operator's sink under an unexported key
  (`PLACE`); an audience no longer carries it. _Superseded by R32
  (2026-12-13, #357): the `PLACE` key is retired, and a place sits in a
  receiver's or a sink's sealed kernel, which no value a user holds
  opens._ The owner had confirmed
  that only nun builds an `Audience`, since a sender found its node
  through it. With no node on any sender, that no longer needs to hold:
  an audience is a count and a presence stream, and nothing reads a
  node through one, so a hand-built `Audience` would grant nothing. nun
  still builds every audience it hands out; the type stays as it is.
- **The place opens only for nun's key** (fixed 2026-12-13, review of
  #344; _superseded by R32 the same day, #357_: substituting a census or a
  sink captured the key (F2), so the key and `nun/ForgedGraphKey` are
  retired, and a place sits in a view's sealed kernel, which no value a
  user holds opens). The place cached the node's handle, and an audience's `[PLACE]`
  and a receiver's census handed it to anyone who called them, so a
  caller could replace the handle every view hands out. Every way to a
  place (now a receiver's census and an operator's sink's `[PLACE]`)
  takes `GRAPH_KEY`, a symbol nun's own code passes as an argument and no
  value holds, so no route from a value a user holds reaches it; any
  other key panics with `nun/ForgedGraphKey`. A test pokes every member
  reachable from an audience, a main view's `meta`, an operator's sink
  and a census, by own and symbol keys, and shows none caches or calls a
  builder.

Decided by the owner (2026-12-13), replacing the design's recommendation:

- **A handle per form** (owner, 2026-12-13, replacing "one handle for both
  forms"). One handle shared by both forms made mini's `graphNode` list
  main `Listener`s, the one place mini handed out a main value, and the
  mini graph types depended on main's. Now each node caches up to two
  handles, each built the first time it is asked for: mini's
  `graphNode(view)` hands out the mini handle, whose `listeners()` are mini
  `Listener`s carrying mini handles and whose `sources()` are mini
  handles; main's `meta.node()` hands out the main handle, listing main
  `Listener`s carrying main handles. Identity holds within a form: a main
  receiver, `Receiver.fromMini` and an operator's sink give one main handle, and
  `graphNode` on any view of the node, main views included, gives one mini
  handle. This is main converting at the boundary, as the patterns skill's "What
  a package hands out" asks. A main handle is a mini `GraphNode` too
  (main `Listener` extends mini's), so `snapshot` takes handles of either
  form; the walk stays in each start's form, and handles tell nodes
  apart, so give it one form. The kernel's `Place` holds the two caches,
  so `nun.ts` names both handle types, by type only.
- **No sender has a node** (owner, 2026-12-13, replacing "the write side
  is left out"). A sender used to hand out the node it delivers into, and
  a derived sender (`preprocess`, `filter`, `fanOut`) its origin's. That
  broke `listeners().length === observers()`: a fan-out's audience counts
  every target, and a derived sender that has ended counts nobody. A
  derived sender and a channel's sender are both `Sender<T>`, so the types
  couldn't refuse only the derived one; of the options (a node-less
  supertype for derived senders, an `Option` of a node, or no node on any
  sender) the owner chose the last. Mini's `graphNode` takes a receiver
  or an operator's sink, and a main sender's `meta` is a `Meta` with
  `audience()` alone, while a receiver's and a sink's is a `NodeMeta`,
  which adds `node()`. A channel's node is reached through its receiver.
  So wherever a node is offered, its `listeners()` are as many as the
  view's `observers()`, which a test checks across a graph of channels,
  built-ins and a sink as it changes.

Built as recommended in the design, and confirmed by the owner (2026-12-14, #373):

- **Identity is handle identity** (unchanged). One handle per node and
  form, so two views of a node (a receiver and its `Receiver.fromMini`
  view, an operator's sink and its
  output) hand out the same object; `snapshot` (R30) numbers nodes in walk
  order. No module-level counter.
- **Presence streams are invisible.** A presence stream is linked to the
  node it counts by a watcher, not an entry, so no walk reaches it.
- **No per-node change stream.**

_Reviewed 2026-12-13 (review of #344):_ the choices flagged for the owner
in R27 to R30 stand unchanged, except where marked: the place opens only
for nun's key, a node has a handle per form, and no sender has a node.

### R28. nun's own combinators record what they follow (owner, 2026-12-13, #344)

`merge` followed its other arms, and `switchLatest` and `mergeAll` each
inner, through the public `subscribe`, so those edges showed as anonymous
`Subscriber()`s: a merge's node read only its first arm.

- **An internal `follow({ source, into, observer })`** (`operate.ts`) is
  `subscribe` with the node its observer feeds, so the kernel records the
  link (R27). `merge` and the flattens use it, through `operate` with a
  `sinkOf` (`following`) that hands `start` the sink and the output node.
- **So a merge's sources are all its arms**, in the order it followed
  them, secondaries included, and each arm lists it as an `Operator`. A
  `switchLatest`'s sources are the outer stream and the newest inner: the
  inner it drops leaves both lists as its subscription closes. A
  `mergeAll`'s are the outer and each inner still live.
- **A user operator's edges stay plain** (confirmed by the owner (2026-12-14, #373), the
  design's question 5): a receiver an operator of yours subscribes to in
  `start` shows as a `Subscriber()` of it, since `OperatorSink` has no
  `follow`. A public `sink.follow(…)` can come when a user operator needs
  one; it would only add links, so it breaks nothing.

### R29. A node has a label (owner, 2026-12-13, #344)

A graph of anonymous nodes is hard to read, in devtools and in a failing
test. Each node now carries a `label`, its handle's `label`, fixed when the
node is built.

- **Built-ins label their own nodes** (owner, question 4): `"map"`,
  `"filter"`, `"distinct"`, `"scan"`, `"debounce"`, `"batch"`,
  `"failFast"`, `"merge"`, `"switchLatest"`, `"mergeAll"` and
  `"closeWhenUnobserved"`. Combinators built from others take theirs:
  `stamp` and `unwrap` are `"map"`s, `firstWhere` reads a `"filter"`.
- **`channel` and `operator` take an optional `label`**, mini and main,
  beside the options they already take; a node nobody named has the label
  `undefined`. A presence stream's node has none (it is invisible, R27).
- **A label is a name, not an identity.** Two nodes may share one (every
  `map` is `"map"`); identity is the handle's (R27), and `snapshot` (R30)
  numbers nodes for a serializable picture.

### R30. `snapshot` walks the graph into plain data (owner, 2026-12-13, #344)

A handle reads one node as it is now; devtools and tests want a picture
of many at once, one they can serialize, diff and compare.

- **`snapshot({ from, direction, depth? })`** (`@sekhmet/nun/graph`, owner
  question 1's "plus snapshot") walks breadth-first from `from`: `"down"`
  through listeners' operator nodes, `"up"` through sources, `"both"`
  either way, at most `depth` links out.
- **Plain data only** (the owner's representation rule, R27): nodes are
  `{ id, label, ended, observers, subscribers }` and links
  `{ from, to }`, from the node read to the node reading it. No handle,
  no function: a snapshot survives `JSON` unchanged.
- **Ids are dense, in walk order** (confirmed by the owner (2026-12-14, #373); the design's
  question 3's "plus dense ids from `snapshot`"): the starting nodes
  first, then each node as the walk reaches it, so the same graph always
  gives the same snapshot, with no counter kept anywhere. Links are those
  between nodes walked, ordered by the reading-from node's id, then by the
  order its listeners attached; one per link.
- **A bad `depth` panics** when `snapshot` is called, as `batch`'s bounds
  do (R25): `nun/InvalidSnapshotDepth` unless it is a whole number of at
  least 0. `0` takes only the starting nodes.
- It costs time in what it walks, paid by the caller; nothing is kept.

### R31. A node reports to a tracer it is given (owner, 2026-12-13, #356)

A handle (R27) reads the graph as it is now; a debug layer wants what it
did, in order, and why. The owner fixed the frame in #356: a trace as
data, an opt-in tracer passed in that costs nothing when absent, a new
package that keeps the log (`@sekhmet/thoth`), and R27's rule,
representations, never access. Amended per phase of #356.

- **nun defines the protocol and only calls it.** `@sekhmet/nun/trace`
  holds `Tracer<in E = NunRecord>`: `open(describe)` registers a subject
  and returns its id (the tracer picks the id, and records what
  `describe(id)` builds), `fact({ record, causes? })` records an instant,
  `begin({ record, causes? })` records a span's begin and returns its id,
  and `end({ of, aborted })` records its end. Contravariant in its record
  type, so a tracer of atum's records and nun's is a tracer of nun's. nun
  never reads a trace or holds a log.
- **nun keeps its work in its own hands** (owner, #357's two tiers,
  amended after the phase 0-3 review, 2026-12-13). The protocol first had
  `span({ record, run, causes? })`, handing the tracer a closure that
  posted or broadcast the signal: a tracer could keep it and call it
  again (a review probe made an observer hear one value three times) or
  never call it (the signal was lost). Now nun calls `begin`, does the
  work itself, and calls `end` in a `finally`, `aborted` when the work
  threw, so spans end innermost first. Nothing nun hands a tracer can
  call into nun: records are data, `describe` only builds a record, and a
  handle is a representation. An inspection protocol has no break-glass.
- **A throwing tracer is isolated and reported** (owner, 2026-12-13,
  after the phase 0-3 review). A tracer that threw used to leave nun's
  state half changed: a `done()` whose `Sent` threw set the end but
  never delivered it, a throwing `Delivery` lost its signal (and, for an
  end, the finish), a throwing `Finished` escaped `done()` before the
  watchers were told, and a throwing `Linked` escaped `subscribe` with
  the operator attached and no handle to it. Now every tracer call runs
  under the node's `panics`, as an observer does: a throw is reported as
  `nun/TracerThrew` (its issue's value `{ call, cause }`: the member,
  `open`, `fact`, `begin`, `end` or `identify`, and what it threw), and
  nun finishes its own state change. A `begin` that threw has no id, so
  its `end` isn't called, and its send's slot in the FIFO is empty, so
  the deliveries after it still name their own sends; a node whose
  `open` threw has no subject id and runs untraced.
- **A tracer that threw is still called** (agent's choice, confirmed by the owner (2026-12-14, #373),
  with thoth T5). An observer that throws is detached because it is one
  listener of many; a tracer is the node's whole trace, and dropping it
  mid-span would leave a recorder's span open forever (thoth's quiet
  would never come). So nun keeps calling it and reports each throw: a
  tracer that always throws reports about two panics per send, loud by
  design, since the fix is in the tracer.
- **Records are a repo enum** (owner, 2026-12-13): `NunRecord`
  (`@sekhmet/nun/trace-record`, main/mini, main generated), structured
  like `Option`, with a `toJSON` method on the mini class that writes its
  kind beside its fields, so a record survives `JSON.stringify`. It lives
  in nun because nun builds and emits it. Its variants are
  `Opened({ subject, label? })`, `Sent({ node, signal })`,
  `Delivery({ node, signal, observers })` (phase 1), and
  `Linked({ from, to })`, `Unlinked({ from, to })` and
  `Finished({ node })` (phase 3), `signal` being `"Next"` or
  `"Ended"`: a trace carries no values unless asked (thoth T5).
- **Nothing a tracer is handed grants access** (owner, #357): records are
  plain data and subject ids, never a node, view, subscription, observer
  or internal key.
- **How a tracer reaches a node.** `channel({ panics, tracer?, label? })`,
  mini and main, passes it to the kernel, which opens the node (`Opened`)
  as it is built. A receiver's params hold its node's tracer under an
  internal key (`TRACER`), so an operator built over it (`operate`) is
  traced by the same tracer, as it inherits its `panics`; `merge` and the
  flattens inherit their first (primary) source's (thoth T5). Reaching the
  tracer through `getStructParams` is the documented break-glass (thoth
  T3). _Superseded by R32 (#357): the tracer is in the receiver's sealed
  kernel, and nothing a user holds reaches it._ A presence stream's node is never traced (R27: it is invisible).
- **A send is a span, and its delivery names it.** A traced node wraps
  each send it takes in a `Sent` span, and each delivery in a `Delivery`
  span whose `causes` is that send. A delivery that runs at once nests in
  its send; one queued behind another delivery (a send from inside a
  delivery) runs later, inside whatever span the drain is in, and still
  names its own send: while traced, the node keeps a FIFO of the ids of
  the sends in its mailbox (`NodeTrace.sent`), shifted as each signal is
  delivered. _Departs from the design_, which made `Sent` an instant: an
  instant send recorded outside any span leaves the trace quiet for a
  moment before its delivery begins, and thoth delivers to consumers when
  the trace is quiet (thoth T8), so a consumer would run inside `deliver`,
  before the signal is posted, and a send from it would overtake the one
  being made. As a span, the send and its delivery are one unit.
  _Amended after the phase 0-3 review (2026-12-13):_ an observer that
  attaches to a node whose end was delivered hears the end at once, and
  a replaying node greets each new observer with its latest value; both
  were untraced. Each is now a `Delivery` span to that one observer
  (`observers: 1`), caused by the send it hears: the node keeps the id of
  its end's send, and of its latest value's, in its `NodeTrace`. This
  covers an operator that ended as it was built (`operate`'s `ended`). `Sent`
  stays a span under `begin`/`end`: nun now drives it, posting between
  the two.
- **The topology is traced where the kernel records a link** (phase 3,
  #344's deferred option C as records): as an observer that feeds
  another node attaches, the node it reads records
  `Linked({ from, to })` (from itself to the reader), and `Unlinked` as
  it detaches; a node records `Finished({ node })` as it finishes (ended,
  its last observer gone). A link is recorded only when both nodes report
  to the same tracer (`Feed.subject(tracer)`, internal), since another
  recorder's ids mean nothing here. Topology facts nest in whatever span
  is open, a `Delivery` for a close heard mid-delivery.
- **A tracer may name handles** (phase 3): `Tracer.identify({ subject,
  handle })`, optional, is called as a node builds a graph handle of
  either form (R27 builds each once, on first ask), so a recorder can map
  a handle to its subject id with no module state. A handle is a
  representation, so handing it over grants nothing; thoth T9 records the
  alternatives. Confirmed by the owner (2026-12-14, #373), with thoth T9.
- **The cost when untraced:** one field per node, and one `undefined`
  check per send and per delivery, on a field already loaded. A bench of
  1,000 sends through a `map` to a subscriber, and of 1,000 sends to a
  channel nobody hears, measured the same before and after (within 1-3%,
  run to run). No `deno bench` is checked in: the gate runs none.

### R32. A view's intrinsics are sealed, not hidden (owner, 2026-12-13, #357)

D9 kept a receiver's way to its node, its census, audience, closer and
tracer under symbols no public path exported, and said so: the keys hid,
they didn't seal. #357's design found what that cost. Reflection on
`getStructParams(receiver)` found `OBSERVE`; calling it with a fake
`into` made the kernel run `into.addSource(this)`, handing over the `Nun`
with its public `deliver`, so a receiver's holder could send on its
channel (F1, against P8). And nun passed `GRAPH_KEY` to functions it read
off values the caller supplied (a census in spread params, a sink's
`[PLACE]`), so a substituted value captured the key that opened every
node's place (F2, against R27). The owner decided the three-tier model
(primordials decision 3, `.claude/skills/patterns/reference.md`, "Access tiers"), and this
is nun's phase 1 of it.

- **One box per view, from a sealer the package keeps** (owner). The
  internal module `src/kernel/seal.ts`, which the export map doesn't list,
  makes one `sealer()` (`@sekhmet/primordials/seal`) per kind of view: a
  receiver's, a sender's and an operator's sink's. Each view holds one box
  under the registered `sealed` key, and in it its kernel: a receiver's
  way to observe its node, census, audience, lifetime, panic runtime,
  closer and tracer; a sender's way to send, audience and panic runtime; a
  sink's audience and its output's place. Every hidden symbol key is gone
  (`OBSERVE`, `CENSUS`, `AUDIENCE`, `PLACE`, `PANICS`, `CLOSED`, `TRACER`,
  and `operate`'s `STARTED`, now a plain `started` hook that the public
  `operator` strips from a user's handlers).
- **A box opens for its own view alone.** Each box holds its view beside
  its kernel, and opening checks it: spread params or a spread sink (the
  real box on another object), and a Proxy of a real view (which passes
  the box through), are refused like a forgery.
- **Every entry point opens the view first** (owner). `subscribe`, `close`,
  `lifetime`, `values`, `operate` (so every combinator and `operator`),
  `follow` (`merge`'s arms and the flattens' inners), `graphNode`,
  `audience`, `meta`, `Receiver.fromMini`, `preprocess`, `filter` and
  `fanOut` (its targets too) unseal before anything else, and never call
  a function read off the view they were given. They do call functions
  the caller passed in for nun to call (observers, mappings, an
  operator's `start`, a tracer, and the panic runtime), and what nun
  hands those is bounded by the next bullets. A
  value nun didn't build panics with **`nun/ForeignView`**, whose
  `ForeignViewInfo` holds the kinds of view the entry point takes
  (`accepts`) and the `typeof` of what it got; the message reads nothing
  else off the value. A forged arm or inner fails its operator like any
  throw in its code: the output ends `Panicked` with that panic.
- **A receiver is built only from params nun made.** Its params are one
  box, `ReceiverParams<T, R>` (exported; its slot's type names the
  kernel, which stays unexported, as below). Its constructor takes params only `receiverParams` makes and
  replaces them with a fresh, frozen box for that receiver, under a struct
  key it makes read-only, so neither its own spread params nor another
  receiver's build one, and no holder rebinds a shared receiver.
  `Receiver.fromMini` builds its main view from the mini receiver's
  kernel, with `observe` wrapped and `closed` converted, as R19 did with
  its params.
- **A planted setter never hears a receiver's seeds** (2026-12-13).
  `Struct`'s constructor assigns its params (`this[struct] = params`), so
  a setter planted on `Object.prototype` for the struct key heard every
  receiver's seeds, and `new Receiver(seeds)` built a second receiver
  over the same node. Struct params are tier 2 by design, and giving
  `Struct` a `defineProperty` cost every struct 32 times as much to build
  (4.8 to 156 ns), which enums can't pay, so this is nun's own fix:
  `Receiver`'s constructor hands `super` a frozen placeholder holding a
  box of nothing that no code opens (`RECEIVER_PLACEHOLDER`, internal),
  and `installReceiver` then defines the real slot, which no setter
  hears. Every receiver goes through that constructor, both forms and
  every kind nun builds (channels, operator outputs, presence streams,
  main views). `packages/nun/tests/sealed-views.test.ts` pins it (it
  failed before), and building receivers costs what it did: 500 channels
  and 500 `map` outputs measured 236-244 iterations a second before and
  232-247 after, interleaved runs on the same machine (`deno bench`, not
  checked in).
- **A sender seals at construction.** Its constructor stays public (R9): a
  sender over your own `deliver` grants nothing, and its kernel holds only
  what it was given, and the way to end its own lifetime. A derived
  sender sends through its source's kernel and closes itself through its
  own. Main's `fanOut` opens every target first, then sends to a main
  target through that sender's own private `deliver`, which hands back a
  main `Result` of a main `Ending` as it is, with no conversion; only a
  mini target (passed past the types) goes through its kernel's `send`,
  its result converted to main. The first cut sent every target through
  the kernel and converted twice, three to four objects a send per
  target: 1,000 sends to two targets measured 375-386 iterations a second
  then and 437-446 now, interleaved runs on the same machine
  (`deno bench`, channels and subscriptions included, not checked in).
- **The senders nun builds are frozen,** and so is a main sender's
  `meta` (2026-12-13). A derived sender used to close itself with
  `view.close()`, read off a view any holder could write, so one holder's
  `derived.close = evil` was called by nun (with `this` the view), the
  real close never happened, and every holder's next send panicked with
  `enum/UnexpectedVariant`; this predated the seal. Now a derived sender
  closes through its kernel, and `channel`, `preprocess`, `filter` and
  `fanOut` hand out frozen senders, so there is nothing to plant. A
  sender you build with the public constructor is yours, and stays
  unfrozen, so a subclass can still add fields.
  `packages/nun/tests/sealed-views.test.ts` pins it (it failed before).
- **A sink is frozen,** both forms, with its box in its `sealed` slot.
- **The kernel hands out closures, never itself** (owner; the patterns skill,
  rule 4). A node hands the node it feeds a frozen `Feed` of closures,
  built once, not `this`, and operators link with that feed, so nothing
  that reaches a feed can deliver, observe or read the tracer. Audiences,
  censuses and `meta` objects are frozen too.
- **A caller's panic runtime gets nothing it can reuse** (owner,
  2026-12-13). The runtime is the caller's own, and nun runs its own work
  under it: each delivery to an observer, an operator's handlers and
  `start`, a sender's callbacks and each tracer call. The first cut handed
  `catchUnwind` those closures as they were, so a wrapper runtime that
  kept them replayed a delivery (a filter's subscriber heard one send six
  times), read a built-in `map`'s handlers from what `start`'s closure
  returned and injected a signal through them, and ran `start` again. Now
  every site goes through one internal helper, `isolated` (with
  `isolatedValue` for work whose result nun needs, in
  `src/kernel/isolated.ts`): the closure it hands the boundary is spent
  after its first call and returns `undefined`, and a result is written
  to a local on nun's side, so a kept closure runs nothing and reveals
  nothing. A boundary that settles `Ok` without the work returning (one
  that swallows a throw, say) leaves a **`nun/BoundarySkippedWork`**
  panic in place of a result, since nun can't go on as if the work ran
  (a new issue code, confirmed by the owner, 2026-12-13). The runtime's own
  `Vow` and `Outcome` are still trusted as it hands them back; making
  `PanicBoundary` itself tier 3 in `@sekhmet/panic` is a follow-up
  (#357). The cost is two flags in the closure each site already
  allocated: 1,000 sends through a `map`, channel and subscription
  included, measured 494-500 iterations a second before and 500-507
  after, interleaved runs on the same machine (`deno bench`, not checked
  in). `packages/nun/tests/hostile-runtime.test.ts` pins it (each test
  failed before: the replay, the handler read, `start` run again, and a
  derived sender's callback replayed), and a second walk in
  `src/kernel/seal.test.ts` starts from every function a recording
  runtime was handed and reaches none of nun's intrinsics.
- **Where nun still reads a caller's value.** `snapshot` walks the
  handles it is given by calling their `sources()`, `listeners()` and
  `ended()` and reading their `label`: functions read off a caller's
  value, called with no arguments, so
  nothing of nun's goes out through them, and what they return is copied
  into plain data. And a revoked Proxy of a view throws the engine's own
  `TypeError` when an entry point opens it, before nun can raise
  `nun/ForeignView`; either way nothing on it runs.
- **`GRAPH_KEY` and `nun/ForgedGraphKey` are retired** (owner, the
  design's decision 12a). Nothing outside a kernel reaches a place, so a
  second key guards nothing; per R27's rule, nothing a user holds opens a
  place, and the cache behind a handle stays nun's.
- **The tracer stays a kernel field** for now (phase 2 moves it, with
  thoth's records): it is no longer reachable from a receiver, which
  retires R31's "documented break-glass".
- **Proof.** `packages/nun/tests/sealed-views.test.ts` pins F1 and F2 (both
  failed before the seal: F1's fake `into` was handed the `Nun`, F2's
  probes captured `Symbol(nun.graphKey)` three times), hands every public
  entry point three forgeries of each kind of view (a probe under the
  reflected key, a spread, a Proxy), and checks that each panics with
  `nun/ForeignView` and no probe runs. `src/kernel/seal.test.ts` walks
  (`tests/support/reach.ts`) from every public view, sink, graph handle,
  audience and `meta`, traced and not, in both forms, and reaches no `Nun`,
  no kernel or part of one, no seal function and no tracer.
- **The cost.** A box is sealed once per view, and opened once per
  `subscribe` or operator build; sends run through closures the kernel
  already holds. 1,000 sends through a `map` measured 983-989 µs before and
  970-989 µs after, within run-to-run noise, on the same machine
  (`deno bench`, three runs each, not checked in).

Confirmed by the owner (2026-12-13):

- **One issue for every kind of view, `nun/ForeignView`**, its
  `accepts` naming the kinds, rather than `nun/ForeignReceiver`,
  `nun/ForeignSender` and `nun/ForeignSink`. `graphNode` and `audience`
  take several kinds, so a per-kind code would have to pick one for a
  value that is none of them; "view" is the glossary's word for all three.
- **`getStructParams(receiver)` shows only the sealed box,** one key,
  `[sealed]`, holding a frozen, empty-looking box.
- **`Receiver.fromMini` checks nothing.** Its generated `instanceof`
  shortcut returns a main-looking forgery as it is; the forgery panics
  with `nun/ForeignView` at its first use, and nothing on it runs.
- **Main's `fanOut` goes through the senders' internals,** opening every
  target first: a main target's private `deliver`, a mini one's kernel.
- **`merge`'s `STARTED` became the internal `started` option** of
  `operate`'s handlers, which the public `operator` strips from a user's
  handlers.
- **`nun/BoundarySkippedWork`**, the new issue a panic runtime leaves
  when it settles `Ok` without running nun's work to its end (see "A
  caller's panic runtime gets nothing it can reuse" above).
- **A receiver's struct slot is read-only.** Struct params are tier 2,
  readable and writable by any code; a receiver's are a box, and rule 8
  (a slot that holds a box can't be written) extends to the struct key
  that holds them, so a holder can't swap a shared receiver's params for
  another receiver's. This is the same choice as `getStructParams(receiver)`
  showing only the sealed box.

Done since (2026-12-13):

- **No type assertion is left in nun.** `@sekhmet/primordials/seal` now
  types its box (`Sealed<out T>`, `seal: <U extends F>(value: U) =>
  Sealed<U>`, `unseal: <U extends F>(box: Sealed<U>) => U | undefined`,
  #361), so each view's slot names what its box holds and opens to it
  with no cast: a receiver's struct params are
  `Sealed<Held<ReceiverKernel<T, R>> | undefined>` (the `undefined` is
  the placeholder's box), redeclared read-only on `Receiver` so it stays
  covariant; a sender's slot is `Sealed<Held<SenderKernel<T>>>`,
  contravariant as `Sender<in T>` is; a sink's is
  `Sealed<Held<SinkKernel>>`. `receiverKernelOf` and `senderKernelOf`
  are gone. `graphNode` and `audience`, which take several kinds of view,
  route by class (`instanceof Receiver`, `instanceof Sender`) before
  opening a box; the class check only picks which box to try, and the
  open box is the proof, so a forgery still raises `nun/ForeignView`.
- **Doc lint skips a sealed slot's kernel** (owner, 2026-12-13). Naming
  the kernel in the slot's type makes `deno doc --lint` report each one
  (`Held`, `ReceiverKernel`, `SenderKernel`, `SinkKernel`) as a
  `private-type-ref`. Those kernels are tier 3 by design, so readiness's
  doc-lint check skips a `private-type-ref` from a sealed slot's own
  line, a member keyed `[sealed]` whose type is a `Sealed<…>`, and flags a
  private type named anywhere else (`.claude/skills/patterns/reference.md`, "Access
  tiers", rule 8; CONTRIBUTING.md). No allowlist entry was added.

### R33. Every receiver and subscription nun builds is frozen (owner, 2026-12-14, #362)

R32 froze the senders nun builds, but not its receivers or
subscriptions. A review of #362 found that one holder of a shared
receiver could `Object.defineProperty(receiver, "subscribe", …)`, or
assign `receiver.meta = …`, and every other holder then called the
planted method or read the planted `meta`; a subscription and its
`ended` signal were open the same way. The owner's decision
(2026-12-14): freeze them, as R32 did for senders.

- **Every receiver nun builds is frozen,** both forms and every kind:
  channels, operator outputs, presence streams and main views
  (`Receiver.fromMini`). A receiver's constructor takes only params nun
  makes (R32), so nun builds every receiver, and freezes it where it
  builds it, once a main receiver's `meta` is set.
- **Every subscription is frozen,** both forms, and so is its `ended`
  signal, which nun makes for that subscription alone.
- `packages/nun/tests/sealed-views.test.ts` pins it ("a holder can't
  plant a method or a meta on a shared receiver or subscription"; it
  failed before), and the reach walk in `src/kernel/seal.test.ts` stays
  green.

### R34. `let` is renamed `through` (owner, 2026-12-14, #373)

P15 named the combinator that hands a receiver to a function `let`. `let`
can't be a binding's name, so the mini function was declared `letIn` and
exported `as let`, and every mini import had to rename it
(`import { let as apply }`). The owner's decision (2026-12-14): rename it
`through`, in both forms, declared and exported under that one name. It
replaces P15.

- **Why `through`:** it reads as "pass it through my combinator":
  `receiver.map(f).through(stamp({ scheduler }))`. The owner weighed and
  turned down `letIn` (it reads oddly as a method, and `let … in` means a
  binding in the ML languages), `pipe` (`@sekhmet/schema`'s `pipe`
  composes schemas, a different meaning) and `operate` (nun's internal
  `operate` builds operator nodes, and `fn` may return anything, not only
  a receiver).
- **What it is for:** usually just a clean way to compose your own
  operators (built with `operator({ source, start })`) into a method
  chain, in place of `stamp({ scheduler })(receiver.map(f))`. It returns
  what `fn` returns, so a one-off step works too. The README, the
  combinator recipes and the glossary say so.
- **A clean break:** nun is pre-1.0 and unpublished, so `let` is gone,
  with no alias or deprecated method. The mini module is
  `@sekhmet/nun/receiver/mini/through`, and gen-main generates main's
  `.through(fn)` from it with no special case.

## Prototype choices (yours to confirm)

_Reviewed by the owner (2026-12-14, #373): every choice still open here is
confirmed, except P15, which R34 replaces; P3's and P21's markers are
closed below._

### P1. Layout: three main/mini features, four flat ones, an internal kernel

_Confirmed by the owner (2026-12-14, #373), as amended and superseded below._

- **Main/mini, main generated by `gen-main`:** `signal` (`Signal`),
  `status` (`SubscriptionStatus`) and `receiver` (`Receiver` and every
  combinator). Each has several independently tree-shakable exports and a
  method form, which is the main/mini case in `.claude/skills/patterns/reference.md`; the
  combinators are exactly the "functional API underneath" of decision 8.
- **Flat:** `sender`, `subscription`, `scheduler` and `channel` (the main
  `channel`). Each is one cohesive file with no free functions to shake
  out: `Sender` and `Subscription` are classes with methods, as
  `@sekhmet/lifetime`'s are, and `scheduler` is an interface, a factory and a
  class. _Superseded for `sender` and `subscription` (owner, 2026-12-08):
  each is a hand-written main/mini feature, so mini never hands out main
  values (R7)._
- **Internal, never exported:** `kernel/nun.ts` (the node) and
  `receiver/mini/node.ts` (how a combinator builds a receiver over a node it
  holds). Combinator code holds nodes; application code holds only views.
  _Extended 2026-12-08: `ending` (`Ending`) is a fourth main/mini feature
  (D1), and every combinator is built with the public `operator` (F6)._
- There are two `channel` functions: the mini one
  (`@sekhmet/nun/receiver/mini`) hands out a mini `Receiver`, the main one
  (`@sekhmet/nun`, `@sekhmet/nun/channel`) a main one. The generated main
  module omits the mini one, since `gen-main` can't convert a returned
  object's properties.

### P2. The variants are `Next`, `Done`, `Failed` and `Closed`

_Superseded by D1 (2026-12-08)._

The sketch's `error` variant is `Failed`, because a constructor function per
variant (#110) named `Error` would shadow the global `Error`. `Failed(error)`
still holds the error.

### P3. Typed errors: `Signal<T, E>` (owner, 2026-11-24)

_Superseded by D2 and D7 (2026-12-08)._

_Owner-decided._ The prototype first held `unknown` in `Failed`. The owner
chose typed errors: `Signal<T, E>` with `Failed(error: E)`, carried by every
view and combinator.

- **The types:** `Signal<out T, out E>`, `Terminal<E>`,
  `SubscriptionStatus<out E>`, `Subscription<out E>`, `Sender<in T, in E>`,
  `Receiver<out T, out E>` and `Channel<T, E>`.
- **Defaults (prototype choice; _a marker inside P3, which D2 and D7
  superseded; moot, owner 2026-12-14, #373: no stream type has an `E`
  since D2 and D7_):** `E = never` everywhere a
  type or `channel` names it, so `channel<number>()` is a stream that can't
  fail: its `Failed` arm is never reached, and `sender.fail(…)` doesn't
  compile. The constructors infer it: `Failed(error)` takes `E` from its
  argument (defaulting to `unknown` when given explicit value types only),
  and `Next`, `Done` and `Closed` default it to `never`, which fits any
  error type.
- **Combinators carry `E`:** `map`, `filter`, `debounce`, `let` and `unwrap`
  keep it; `merge` unions its arms' (`Receiver<T | U, E | F>`); `stamp`
  takes it as a second type argument, defaulting to `never`
  (`stamp<Query, HttpError>({ scheduler })`), since its curried form can't
  infer it.
- **A sender's refusals erase `E`** (accepted by the owner, 2026-11-24): `send`, `done` and `fail` return
  `Result<void, Terminal<unknown>>` (see P7), since a `Terminal<E>` in a
  return would make `Sender` covariant in `E`.
- **A subscription's lifetime erases `E`** (accepted by the owner,
  2026-11-24) in its cause
  (`Lifetime<undefined, SubscriptionStatus<unknown>>`), since `Lifetime` is
  invariant in its cause and a `Subscription` should be covariant. Ending
  that lifetime from outside unsubscribes it, whatever the cause.

### P4. `Closer` is `"sender" | "receiver"` (owner, 2026-11-24)

_Owner-decided._ The prototype first kept a `"channel"` closer, reserved for
channel disposal (decision 4), though decision 12 hands out no channel to
dispose and nothing emitted it. The owner dropped it for v1:
`Closer = "sender" | "receiver"`.

- **Tearing a channel down** is closing both views, or adopting both into
  one `Lifetime` and ending that.
- **`"channel"` returns** if channels become named or get a handle of their
  own (both deferred).

### P5. One sender per channel, so its close ends the stream; the receiver lives on

_Confirmed by the owner (2026-12-14, #373)._

`channel()` makes one sender, so after it closes the node can never take
another value: `Closed({ by: "sender" })` is a terminal, and nothing follows
it. The receiver's _lifetime_ is untouched (decision 13 and the June rule
that "nothing should happen" when a receiver's last connection closes): it
stays alive until closed. A subscriber that arrives after the terminal hears
it at once, so a late `for await` ends instead of hanging.

### P6. A sender also ends the stream: `done()` and `fail(error)`

_Superseded by D2 and D3 (2026-12-08): `fail` is gone._

The sketch's sender could only `send` and `close`, so nothing could deliver
the stream terminals `Done` and `Failed`. `done()` (the producer finished)
and `fail(error)` (it failed) end the stream without ending the sender's
lifetime; `close()` severs the connection and ends it.

### P7. Each delivery returns `Result<void, Terminal<unknown>>`

_Superseded by D3 (2026-12-08): a refusal is `Result<void, Closing>`._

`send`, `done` and `fail` return a main `Result` (#109): `Ok`, or `Err` of the
terminal that already closed the node, so a sender learns why its value went
nowhere (`Done`, `Failed`, or `Closed` with its `by`). The terminal holds no
`T`, and its error type is erased to `unknown`, so `Sender` stays
contravariant in both `T` and `E`.

### P8. The views' encapsulation

_Confirmed by the owner (2026-12-14, #373), as amended and superseded below._

- **The node** keeps everything in `#private` fields.
- **`Sender`** holds only a `#deliver` function and its lifetime, both
  `#private`.
- **`Receiver`** is a `Struct` (which `gen-main`'s `construct: "params"`
  needs), so its params are reachable through `getStructParams`. They are
  read capabilities only (`observe`, its lifetime, the panic runtime), so a
  receiver never leads back to the node's write side: capabilities attenuate
  and never amplify.
- Both constructors are public: a sender over your own sink, or a receiver
  over your own source, grants nothing the caller didn't already have.
  _Superseded in part by D9 (2026-12-08): `observe` and the closer are
  keyed by symbols no public module exports, so `subscribe` is the one way
  in._ _And by R32 (2026-12-13, #357): F1 showed a receiver did lead back
  to its node's write side; its params are now one sealed box, and the
  `Receiver` constructor takes only params nun made._

### P9. Lifetimes: `Lifetime` directly, not `Resource`

_Confirmed by the owner (2026-12-14, #373)._

Each view and subscription is a `new Lifetime(...)`, owned by nothing, with
its `lifetime()` exposed so you can adopt it into a tree of your own (tested
with a subscription). `Resource` doesn't fit: making a node can't fail and is
synchronous, and `Resource.start` returns a `Vow` of an `Outcome` of a
`Lifetime` (`Panicked` when `init` panics), which would turn `channel()`'s
`{ sender, receiver }` into a vow of an outcome.

- A sender's and a receiver's cause is a `Closer`: closing ends the lifetime
  with `"sender"` or `"receiver"`, and the cleanup delivers
  `Closed({ by: cause })`. (Superseded by F9: a view's cause is `undefined`
  and its closer fixed; since R11 the close is delivered on `ending`, not
  by a cleanup.) Ending a view's lifetime with another closer
  (through `lifetime().end(...)`, or a parent's `fromParent`) closes it with
  that `by`.
- A subscription's cause is its `SubscriptionStatus`: `Ended(terminal)` when a
  terminal reaches it, `Unsubscribed()` when it is closed. The type admits
  `Active`, which nothing ends with; a narrower cause type would be a second
  enum overlapping the status.
- `using` works on all three (`Symbol.dispose` is installed only where the
  runtime has it, as `@sekhmet/lifetime` does).

### P10. The subscription status: `Active | Ended(terminal) | Unsubscribed`

_Superseded by D1 and D4 (2026-12-08): `Ended` holds an `Outcome`._

It is an Option-style enum (#110) and leads the stream: the subscription ends
before its observer hears the terminal. `Ended` takes any `Signal<never, E>`
and holds it as a `Terminal<E>`, panicking on a `Next` (which no
`Signal<never, E>` can be without a cast). Closing a subscription delivers
nothing to its own observer; its subscriber already knows.

For a short while the status had a `Panicked(payload)` variant of its own,
for an observer that threw (P11). Once `Signal` gained `Panicked` (P21),
that was two names for one concept, so it was folded into
`Ended(Panicked(payload))` (see P21).

### P11. A throwing observer is unsubscribed (owner, 2026-11-24)

_Owner-decided._ The prototype first kept a throwing observer subscribed.
The owner decided that it is unsubscribed:

- **Every observer runs in `catchUnwind`** (`channel({ panics })` gives the
  runtime), so a throw is reported once through the runtime's hook.
- **Its subscription ends with `Ended(Panicked(payload))`,** holding what
  was thrown, and it hears nothing further. The other observers still hear
  the signal. An observer that throws while handling a terminal keeps that
  terminal as its status: the terminal ended it first, and the first end
  wins.
- **The kernel does the same** for an observer attached directly through a
  receiver's params: it is detached after its first throw.
- **A throwing mapping or predicate inside a combinator** delivers
  `Panicked(payload)` downstream (P21).
- Every combinator runs under its source's runtime (`merge`: under
  `self`'s).

### P12. `merge`'s terminals (owner, 2026-11-24)

_Confirmed and extended by D8 (2026-12-08)._

Merge is a sum, so values need no policy. Its terminals do:

- **`Done` or `Closed` from an arm retires that arm.** The merge ends when
  its last arm does, with that arm's terminal as is, so `Closed`'s `by` is
  never lost (the sketch collapsed it into `Done`).
- **`Failed` from an arm ends the merge at once,** and the merge stops
  hearing its other arms (the sketch did the first, and kept hearing).
- **`Panicked` from an arm does the same** (P21).

_Owner-decided:_ keep it. The first `Failed` ends the merge at once and
unsubscribes the other arms.

### P13. `debounce`'s terminals

_Confirmed by D8 (2026-12-08), with `Failed` read as an `Err` end._

On `Done` or `Closed`, a value still waiting passes first, then the terminal
(as RxJS does on completion). On `Failed` or `Panicked`, a waiting value is
dropped (likewise). Closing the debounced receiver cancels its wait. Its options are
one object, `debounce({ delay, scheduler })`.

### P14. `stamp` counts per receiver

_Confirmed by the owner (2026-12-14, #373)._

_Its typing is superseded by D7 (2026-12-08)._

`stamp({ scheduler })` returns a combinator; each receiver it is applied to
counts `seq` from 0 on its own, and `time` is `scheduler.now()`. `unwrap` is
a main method only on a receiver of envelopes.

### P15. `let` is exported under its own name

_Replaced by the owner (2026-12-14, #373): renamed `through`, declared and
exported under one name (R34)._

`let` can't be a binding's name, so the mini function is declared as `letIn`
and exported as `let`; a mini import renames it
(`import { let as apply }`). The main method is `.let(fn)`.

### P16. The scheduler

_Confirmed by the owner (2026-12-14, #373), as amended and superseded below._

- `schedule({ work, delay })` takes one object (named arguments), and returns
  a `Cancel` that says whether it canceled pending work.
- A delay must be finite and not negative; anything else is a panic.
- `realScheduler()` is a function returning a `Scheduler` over `Date.now`,
  `setTimeout` and `clearTimeout`; `VirtualScheduler` is a class holding its
  clock and queue. Tasks due at the same time run in the order they were
  scheduled, and a task that throws propagates out of `run()`.
- Nothing has a default scheduler, and no nun module holds state: nun's
  source is now under the readiness check for module-level mutable state,
  beside schema's.

_Amended (owner, 2026-12-09, #325):_ `VirtualScheduler` gains
`pending(): readonly number[]`, the due times of its pending tasks in run
order, as a fresh frozen snapshot, so a test can see that a release canceled
its timer. The `Scheduler` interface and `realScheduler()` are unchanged.

_Amended (2026-12-12, #339, R23):_ `VirtualScheduler` gains
`advanceBy(ms)`, `runAsync()` and `advanceByAsync(ms)`, and every drive,
`run()` included, panics with `nun/RunawayTimeline` past
`VIRTUAL_TASK_LIMIT` tasks. Its constructor takes `{ turn }`, what the
async drives await between tasks (`macrotaskTurn` by default).
_Amended (2026-12-13, #113, R23):_ the default is a fresh
`defineMacrotaskTurn()`, which checks that a message is a macrotask and
falls back to `setTimeout(0)` where it isn't (workerd).

### P17. The async edge

_Confirmed by the owner (2026-12-14, #373), as amended and superseded below. The bounded edge is #372._

_Superseded in part by D5 (2026-12-08): the iterator yields values, not
signals, holds the end in `ended`, and a panic rejects the loop._

`Receiver` is async-iterable (`for await`). Each iterator subscribes when it
is made, buffers without bound (against a synchronous producer, the edge can
only drop or expand, and v1 has no buffer config), yields the terminal as a
value, then finishes. `break` closes its subscription. It never rejects.

### P18. Main hands out main signals (owner, 2026-11-24)

_Owner-decided:_ the prototype's mini signals through the main API were a bug
against #109. The main API hands out main values, so an observer subscribed
through a main `Receiver` hears main `Signal`s (`signal.isNext()` works), and
its async iterator, `iterate()` or `for await`, yields main `Signal`s. Mini
delivers mini.

- The kernel still builds mini signals, so the mini receiver never loads the
  main `Signal`. Conversion happens at the main edge, in the generated main
  `Receiver`: `subscribe` wraps its observer in one that converts each
  signal, and `iterate` wraps the mini iterator eagerly (it subscribes when
  called, as mini's does).
- This took two `gen-main` features (see P20): converting a callback
  parameter's arguments, and converting a returned async iterator, with an
  `asyncIterator` option for the main class's `[Symbol.asyncIterator]`.
  _Superseded by D5 (2026-12-08): `iterate` is gone, main's hand-written
  `values` returns a main `ended`, and the async-iterator conversion left
  gen-main; the callback conversion stays, for `let` (`through` since R34)._
- `let` (`through` since R34) hands its function a main `Receiver` too, from the same callback
  conversion.

### P19. No buffer config, no default scheduler

_Confirmed by the owner (2026-12-14, #373). The bounded edge is #372._

The sketch's `channel({ buffer })` was accepted and ignored. v1 takes only
`{ panics }`; buffer capacity and `onFull` are deferred (#113).

### P20. Supporting changes outside the package

_Confirmed by the owner (2026-12-14, #373)._

- `gen-main` passed a wrapper's call no type arguments, so a function whose
  type parameter appears in no parameter (`stamp<P>(options)`) generated a
  call inferring `unknown`. It now passes them when one without a default
  can't be inferred. Only nun's output changed.
- `gen-main` converts a callback parameter whose parameters name a wrap
  target or the primary, and a returned `AsyncIterableIterator`, and takes
  an `asyncIterator` option (`.claude/skills/patterns/reference.md`, "What the generator
  produces"). Only nun's output changed. _The async-iterator conversion was
  dropped with D5 (2026-12-08)._
- Nun's cross-package type references (`Enum`, `Option`, `Lifetime`, …) are
  allowlisted under #11, as every other package's are. _Owner, 2026-12-08:_
  nun doesn't re-export the foreign types users name (`PanicBoundary`,
  `Outcome`, `Result`, `Option`, `Vow`); re-exporting one only moves the
  error to the types it names, and #11 settles it for every package.

### P21. A combinator's panic goes downstream as `Panicked` (owner, 2026-11-24)

_Superseded in part by D1 (2026-12-08): the `Panicked` is `Outcome`'s._

_Owner-decided._ The prototype first ended a combinator's output with
`Closed({ by: "sender" })` when its callback threw. The owner added a
terminal `Panicked(payload: unknown)` variant to `Signal`:
`Next | Done | Failed(E) | Closed | Panicked`, Option-style, with its
constructor, `isPanicked`, `isPanickedAnd`, the `panicked` accessor and the
`expectPanicked`/`unwrapPanicked` unwraps. It holds no `E`: a panic is a bug,
never an expected failure.

- **A combinator whose callback throws** (a `map` mapping, a `filter`
  predicate) reports the panic once, stops hearing its source, and delivers
  `Panicked(payload)` to its own subscribers. The source and its other
  subscribers flow on, and the output receiver stays alive.
- **`merge`** (prototype choice; _a marker inside P21, which D1
  superseded in part; settled by D8, owner 2026-12-14, #373_): an arm's `Panicked` ends
  the merge at once and unsubscribes the other arms, as `Failed` does.
- **`debounce`** (prototype choice; _a marker inside P21, which D1
  superseded in part; settled by D8, owner 2026-12-14, #373_): `Panicked` drops a
  waiting value and passes at once, as `Failed` does.
- **`map`, `filter` and `stamp`** pass a `Panicked` through untouched, like
  every terminal.
- **One name for one concept** (prototype choice, flagged): a subscription a
  panic ends, whether a bug upstream (a `Panicked` signal reached it) or
  its own observer threw, reads `Ended(Panicked(payload))`. The
  subscription status no longer has a `Panicked` variant of its own. The
  cost: the status no longer says _whose_ bug it was. The panic hook saw
  both, and an observer that hears a `Panicked` signal knows it came from
  upstream. The alternative keeps the two apart, with a status variant
  under another name (`ObserverPanicked`).

## How the sketch's departures were resolved

1. No channel disposal: by design; close both views, or adopt both into one
   lifetime (P4).
2. A sender's close ended the node for everyone: with one sender per channel
   that is the stream's end; the receiver lives on (P5).
3. No `Receiver.close()`: added; it delivers `Closed({ by: "receiver" })`.
4. Ignored buffer config: removed (P19).
5. No delivery policy: deferred (#113); fan-out only broadcasts.
6. `merge` lost `closed`'s `by`: fixed (P12).
7. No connection identity on `closed`: moot, since each receiver has one
   upstream node.
8. No enum framework: `Signal` and `SubscriptionStatus` are Option-style
   enums.
9. Status didn't lead the stream: it does (P10).
10. TS `private` instead of `#private`: fixed (P8).
11. No variance annotations: `Sender<in T>`, `Receiver<out T>`, tested both
    ways.
12. No main/mini: done (P1).
13. No sender sugar: not needed.
14. A module-level mutable default scheduler: gone (P16).
15. No `using`: every view and subscription supports it.
16. A throwing observer broke delivery: it is unsubscribed, and the rest
    still hear (P11).

## Deferred (#113)

`zip` (`combineLatest` is atum's, R26); a
`broadcast` node; fan-out policies on the receiver; blocking backpressure,
buffer capacity and `onFull`; island transport, serialization and
cross-realm ordering; named channels; endpoints that own one another; an
`observeOn` scheduler pin; notifications from `@sekhmet/machine` (#102).
