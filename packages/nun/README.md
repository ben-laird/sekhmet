# @sekhmet/nun

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#113](https://github.com/ben-laird/sekhmet/issues/113).

Synchronous push streams inside one realm: one page, or one Node or Deno
process. One kernel node, the _Nun_ (the primordial waters of Egyptian myth,
the undifferentiated thing the views are made of), holds its observers and
delivers to them synchronously, in order, through a trampoline. Nobody holds
the node itself. `channel()` hands out two narrow views of it: a `Sender`,
which only sends, and a `Receiver`, which only receives. Senders send,
receivers receive, and that's it.

Because the internals are synchronous, data flow is deterministic, and a
`VirtualScheduler` can play a whole timeline in one synchronous call. The
async world is only at the edge, where a consumer reads with `for await`.

## Example

Two islands of one page each own a sender; one graph merges, filters,
debounces and stamps what they send, on whatever scheduler it is given.

```ts
import { match } from "@sekhmet/enum/core/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, stamp, VirtualScheduler } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

type Query =
	| { readonly kind: "text"; readonly text: string }
	| { readonly kind: "filter"; readonly tag: string };
// {}

const scheduler = new VirtualScheduler();
const panics = definePanicRuntime();
const search = channel<string>({ panics });
const filters = channel<string>({ panics });

const queries = search.receiver
	.map((text): Query => ({ kind: "text", text }))
	.filter((query) => query.kind !== "text" || query.text.length >= 2)
	.debounce({ delay: 40, scheduler })
	.merge([filters.receiver.map((tag): Query => ({ kind: "filter", tag }))])
	.through(stamp({ scheduler }));
// {}

const heard: string[] = [];
queries.subscribe((signal) => {
	heard.push(
		match(signal)({
			Next: ({ seq, time, payload }) => `#${seq} @${time} ${payload.kind}`,
			Ended: (outcome) => {
				if (outcome.isPanicked()) {
					return "panicked";
				}
				return match(outcome.unwrap())({
					Done: () => "done",
					Closed: ({ by }) => `closed by ${by}`,
				});
			},
		}),
	);
});

["r", "re", "rea"].forEach((text, i) => {
	scheduler.schedule({
		work: () => void search.sender.send(text),
		delay: i * 10,
	});
});
scheduler.schedule({ work: () => void filters.sender.send("ts"), delay: 100 });
scheduler.schedule({ work: () => filters.sender.close(), delay: 110 });
scheduler.schedule({ work: () => search.sender.close(), delay: 120 });
scheduler.run();

assertEquals(heard, ["#0 @60 text", "#1 @100 filter", "closed by sender"]);
```

## Testing with virtual time

A `VirtualScheduler` moves its clock only when a test drives it. `run()`
plays a whole timeline synchronously; `advanceBy(ms)` plays it up to a time,
so a timer that re-arms itself stops there. Code that `await`s needs its
continuations to run between timers: `await runAsync()` and
`await advanceByAsync(ms)` do the same with a macrotask turn between tasks,
so an `await sleep(30)` wakes reading 30:

```ts
import { assertEquals } from "@std/assert";
import { VirtualScheduler } from "@sekhmet/nun";

const scheduler = new VirtualScheduler();
const sleep = (delay: number): Promise<void> => {
	return new Promise((resolve) => {
		scheduler.schedule({ work: () => resolve(), delay });
	});
};
const woke = (async () => {
	await sleep(30);
	return scheduler.now();
})();
scheduler.schedule({ work: () => {}, delay: 100 });

await scheduler.advanceByAsync(50);
assertEquals(await woke, 30);
assertEquals(scheduler.pending(), [100]);
```

The guide [Testing with virtual time](./docs/testing-with-virtual-time.md)
shows which drive to use when.

## Ubiquitous language

The package's terms, from _realm_ and _Nun_ to _envelope_ and _edge_, are
defined in its [glossary](./docs/glossary.md).

## API

| Export                                                                        | Does                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `channel<T>({ panics })`                                                      | a new node as `{ sender, receiver }`; a stream that can fail is a `channel<Result<T, E>>`                                                                                                                                                                                                                                                                                                                                                    |
| `sender.send(value)`, `.done()`                                               | deliver `Next(value)` or `Ended(Ok(Done()))`; `Ok`, or once the node has ended `Err(ending)`, how it ended: `Err(Done())` after `done()`, `Err(Closed({ by }))` after a close                                                                                                                                                                                                                                                                |
| `sender.preprocess(f)`, `.filter(p)`, `.fanOut(targets)`                      | derived senders, each its own lifetime: `done()` and `close()` end only the view, never the stream it writes to; `preprocess` runs `f: U → T` before each send (a contramap), `filter` takes a dropped value as `Ok`, `fanOut` sends to every target, drops one that refuses, and ends with the last one's ending                                                                                                                            |
| `sender.close()`, `receiver.close()`                                          | end that view's lifetime, delivering `Ended(Ok(Closed({ by })))` with the view's own closer; idempotent                                                                                                                                                                                                                                                                                                                                      |
| `receiver.subscribe(observer)`                                                | a `Subscription`; the observer, `(signal, subscription)`, hears every signal from now on and can close its own subscription                                                                                                                                                                                                                                                                                                                  |
| `subscription.status()`, `.close()`                                           | `Active`, `Ended(outcome)` or `Unsubscribed`; stop hearing                                                                                                                                                                                                                                                                                                                                                                                   |
| `subscription.ended`                                                          | dispatches its `FinalStatus` once, `Ended(outcome)` or `Unsubscribed`, as the subscription starts ending; a late `whenDispatched` still hears it                                                                                                                                                                                                                                                                                             |
| `.values(options)`, `for await (const v of receiver)`                         | the async edge: each value, then `ended`, a `Vow` of the end; a panic rejects (an `Err` too, with `rejectErr`); `break` unsubscribes, so `ended` stays pending unless the end had already arrived; with `preventCancel`, `break` pauses the iterator and the next loop over it resumes                                                                                                                                                       |
| `.firstWhere(predicate)`                                                      | a `Vow` of the first value that passes: `Ok(Ok(value))`; `Ok(Err(end))` if the stream ends first; `Panicked` on a panic upstream or in the predicate; it lets go of the source once settled, and never sees a value sent before the call                                                                                                                                                                                                     |
| `.distinct({ equals? })`                                                      | drop each value equal to the last value passed (`Object.is` by default), so a tolerance `equals` filters jitter; the end passes through                                                                                                                                                                                                                                                                                                      |
| `.map(f)`, `.filter(p)`                                                       | map values, keep values; the end passes through                                                                                                                                                                                                                                                                                                                                                                                              |
| `.failFast()`                                                                 | a receiver of `Result`s as one of `Ok` values, ending with `Ended(Ok(Err(error)))` at the first `Err`                                                                                                                                                                                                                                                                                                                                        |
| `.merge([b, c])`, `.merge({ inputs, onErr })`                                 | fan-in, unioning the arms' values and the primary arms' ends; ends with the last primary arm's end, or at once on a primary's `Err` (`onErr: "stop"`) or any arm's panic; `onErr: "drain"` retires an erring primary and ends with its `Err` once every primary has ended. A bare receiver is a primary arm; `{ input, mode: "secondary" }` is heard until the primaries end, then let go (see [Feedback loops](#feedback-loops))            |
| `.debounce({ delay, scheduler })`                                             | the last value of each burst, once the source is quiet                                                                                                                                                                                                                                                                                                                                                                                       |
| `.batch({ size, wait, scheduler, flushes })`                                  | groups values into non-empty arrays, flushed once a batch holds `size`, once its first value has waited `wait`, whenever `flushes` sends, and at the end, just before it; every bound is optional                                                                                                                                                                                                                                            |
| `.scan({ initial, step })`                                                    | a running fold: the accumulated value after each value (`initial` is never sent); the end passes through                                                                                                                                                                                                                                                                                                                                     |
| `.switchLatest()`, `.mergeAll()`                                              | flatten a receiver of receivers: `switchLatest` follows the newest inner receiver and unsubscribes from the one it drops (without closing it); `mergeAll` follows every one. Each ends as `merge` does: once the outer and the inners it follows have ended, with the last end; at once on an `Err` or a panic, passed on unchanged                                                                                                          |
| `operator({ source, start, carry?, label? })`                                 | write a combinator: `start(sink)` hears the source and sends through the sink; `label` names its node in the event graph; `sink.end(r)` ends it on its own terms with `Ok(r)`, `sink.forward(outcome)` passes a source's end through, a panic included; `carry` maps ends into a new end type; to compose after one that changes the end (`failFast`), be generic in it: `throttle<T, R>`, not `throttle<T>`                                 |
| `.meta.audience()`                                                            | who is listening to a view's node, read from its `meta` (on a receiver, a sender and an operator's sink): `observers()`, the count now; `presence()`, a new receiver of `Joined({ count })` and `Left({ count })`, the current count first; mini's is `audience(view)`                                                                                                                                                                       |
| `.meta.node()`                                                                | the view's node in the event graph, a read-only `GraphNode` handle (on a receiver and an operator's sink; a sender is no node): `sources()`, what it reads; `listeners()`, what reads it, each a `Listener`, `Operator({ node })` or `Subscriber()`; `ended()`. A representation of the node, never a way in; mini's is `graphNode(view)` (see [Inspecting the graph](#inspecting-the-graph))                                                |
| `.closeWhenUnobserved()`                                                      | opt-in refcounting: a view that closes itself when its count drops to 0 after having been above 0, and so lets go of its source                                                                                                                                                                                                                                                                                                              |
| `.through(fn)`, `stamp({ scheduler })`, `.unwrap()`                           | compose your own operator (`operator({ source, start })`, or any function of a receiver) into the chain: `receiver.map(f).through(stamp({ scheduler }))` for `stamp({ scheduler })(receiver.map(f))`; it returns what `fn` returns, so a one-off step works too. `stamp` wraps payloads in envelopes, and `.unwrap()` unwraps them                                                                                                           |
| `realScheduler()`, `new VirtualScheduler()`                                   | the runtime's clock and timers; a virtual clock a test drives: `.run()` and `.advanceBy(ms)` play the whole timeline or up to a time, synchronously; `.runAsync()` and `.advanceByAsync(ms)` do the same, letting `await` continuations run between timers; `.pending()` lists the due times still queued; `new VirtualScheduler({ turn })` takes the turn its async drives wait between tasks, a fresh `defineMacrotaskTurn()` unless given |
| `Receiver.fromMini(miniReceiver)`                                             | view a mini receiver as main, sharing its node and lifetime, with its ends made main: a mini `Ending` comes out a main `Ending`, a mini `Result` (`failFast`'s, or your own) a main `Result` whose `Ok`'s `Ending` is main; any other end as it is                                                                                                                                                                                           |
| `SignalValue<S>`, `SignalEnd<S>`                                              | a signal type's value and end types, mini or main, read from its variants; what a mini function's whole-signal overload infers with                                                                                                                                                                                                                                                                                                          |
| `Signal`, `Ending`, `SubscriptionStatus`, `Presence`, `Listener`, `NunRecord` | enums structured like `Option`: constructors, predicates, accessors, unwraps, main/mini; match one with `match` from `@sekhmet/enum/core/mini`                                                                                                                                                                                                                                                                                               |

Every combinator also has a tree-shakable form: `@sekhmet/nun/receiver/mini`
exports `map(receiver, f)` and the rest as free functions, and
`@sekhmet/nun/signal/mini`, `@sekhmet/nun/ending/mini` and
`@sekhmet/nun/status/mini` do the same for the enums. The mini path hands
out only mini values: mini's `channel` gives a mini `Sender`
(`@sekhmet/nun/sender/mini`), whose `send` and `done` return mini
`Result`s, and mini's `subscribe` a mini `Subscription`
(`@sekhmet/nun/subscription/mini`), whose status is mini.

A receiver built with mini meets main code through `Receiver.fromMini`,
which every main method calls on a mini argument's result too: its ends
come out main, so an app built with main hears main `Ending`s from a
widget built with mini. It converts per value: a mini `Result` end of your
own comes out a main `Result` too. To type a merged mini arm's end as
main, view it first:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, Ending, Receiver } from "@sekhmet/nun";
import * as mini from "@sekhmet/nun/receiver/mini";

const panics = definePanicRuntime();
const app = channel<number>({ panics });
const widget = mini.channel<number>({ panics });
const merged: Receiver<number, Ending> = app.receiver.merge([
	Receiver.fromMini(widget.receiver),
]);
const ends: Ending[] = [];
merged.subscribe((signal) => {
	signal.ended().inspect((outcome) => void ends.push(outcome.unwrap()));
});

app.sender.done();
widget.sender.done();
assertEquals(ends[0] instanceof Ending && ends[0].isDone(), true);
```

The root, `@sekhmet/nun`, exports classes, functions and types, but no
variant constructors, since `Ended` names both a `Signal` and a
`SubscriptionStatus`. Import them from their feature paths: `Next` and
`Ended` from `@sekhmet/nun/signal`, `Done` and `Closed` from
`@sekhmet/nun/ending`, `Active`, `Ended` and `Unsubscribed` from
`@sekhmet/nun/status`, `Joined` and `Left` from
`@sekhmet/nun/presence`, `Operator` and `Subscriber` from
`@sekhmet/nun/listener`, and `Opened`, `Sent`, `Delivery`, `Linked`,
`Unlinked` and `Finished` from `@sekhmet/nun/trace-record`.

A mini free function infers its types from a main `Signal` too, an object
payload included: its second overload reads the signal as a whole
(`SignalValue` and `SignalEnd`), so it needs no type arguments.

```ts
import { assertEquals } from "@std/assert";
import { Next, type Signal } from "@sekhmet/nun/signal";
import * as mini from "@sekhmet/nun/signal/mini";

type Hit = { id: string };
const signal: Signal<Hit> = Next({ id: "a" });
const seen: string[] = [];
mini.inspect(signal, (hit) => void seen.push(hit.id));
assertEquals(seen, ["a"]);
```

Explicit type arguments (`mini.inspect<Hit, Ending>(signal, …)`) still pick the
first overload. Enum's free `match` infers too, and so do the main signal's
own methods (`signal.inspect(…)`).

## Senders over senders

A sender can be narrowed into a derived sender: `preprocess(f)` takes
another type and runs `f` before each send, `filter(p)` sends on only the
values `p` keeps, and `fanOut(targets)` sends to several. A derived sender
is its own lifetime, a narrower capability than the sender it writes to:
its `done()` and `close()` end only the view, so an island can write onto
the app's bus without being able to end it.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { Done } from "@sekhmet/nun/ending";

type AppEvent = { island: string; added: string };
const bus = channel<AppEvent>({ panics: definePanicRuntime() });
const heard: string[] = [];
bus.receiver.subscribe((signal) => {
	signal.inspect(({ island, added }) => void heard.push(`${island} ${added}`));
});

const cart = bus.sender.preprocess((added: string) => ({
	island: "cart",
	added,
}));
cart.send("lamp");
cart.done(); // ends the cart's view, not the bus
assertEquals(cart.send("rug").unwrapErr(), Done());
bus.sender.send({ island: "app", added: "banner" });
assertEquals(heard, ["cart lamp", "app banner"]);
```

A dropped value is `Ok` for a `filter`: the sender took it and chose not to
pass it on, so `Err` still means only that the sender has ended. A
`fanOut` drops a target that refuses, since it has ended for good, and is
`Ok` while one target took the value; when the last target goes, it
refuses with that target's ending. A throw from `f` or `p` is reported once
through the sender's panic runtime and closes the view, whose later sends
are refused with `Closed({ by: "sender" })`. A derived sender's
`meta.audience()` describes where its sends would go: while the view is
live it counts the inner sender's audience, and a fan-out's sums its live
targets', so a dropped target leaves the sum. Once the view has ended it
counts nobody, and its presence stream falls to `Left({ count: 0 })` and
ends, as a closed receiver's does.
Mini's forms are `preprocess(sender, f)`, `filter(sender, p)` and
`fanOut(sender, targets)` from `@sekhmet/nun/sender/mini`.

## Streams of streams

A `Receiver<Receiver<T>>` emits whole streams, and does nothing until it is
**flattened** into a `Receiver<T>`. Each flatten is a policy for which inner
receivers are heard now: `switchLatest()` follows only the newest, as a
reconnecting feed or an autocomplete does, and `mergeAll()` follows every
one, as a log collector does. A changing set of sources is then a channel
of receivers, with no hand-wired sender, and an inner receiver's panic
comes out a panic, not a close.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, type Receiver } from "@sekhmet/nun";

const panics = definePanicRuntime();
const connections = channel<Receiver<string>>({ panics });
const heard: string[] = [];
connections.receiver.switchLatest().subscribe((signal) => {
	signal.inspect((message) => void heard.push(message));
});

const first = channel<string>({ panics });
connections.sender.send(first.receiver);
first.sender.send("hello");
const second = channel<string>({ panics });
connections.sender.send(second.receiver); // drops `first`
first.sender.send("stale");
second.sender.send("welcome back");
assertEquals(heard, ["hello", "welcome back"]);
```

Both end as `merge` does: an inner's clean end retires it; the flatten ends
once the outer has ended and so have the inners it follows, with the last
end as is; an `Err` end or a panic, from the outer or an inner, ends it at
once. A flatten unsubscribes from an inner receiver it stops hearing, and
never closes it, since nothing owns a receiver it is handed: hand it an
inner viewed through `.closeWhenUnobserved()` to close it when the switch
drops it.

## Feedback loops

A merge ends when its last **primary** arm ends. A bare receiver is a
primary arm, and `self` always is; an arm written
`{ input, mode: "secondary" }` is heard while a primary is live, then let
go: the merge unsubscribes from it and never closes it. A stream the
merge's own consumer writes to, such as an exporter's self-metrics fed
back into the telemetry it exports, is a secondary arm. As a primary it
would hold the merge open until the consumer stopped, and the consumer
stops when the merge ends, so shutdown would hang.

```ts ignore
const telemetry = metrics.receiver.merge([
	spans.receiver,
	{ input: selfMetrics.receiver, mode: "secondary" },
]); // Receiver<string, Ending>: the end type is the primaries'
```

A secondary arm's clean or `Err` end retires only that arm, and its panic
ends the merge, as any arm's does. The cost: once the primaries end, a
value sent to the secondary reaches nobody, and the send is still `Ok`. A
consumer that handles each value synchronously sends its feedback in
time; an async one (`for await`) loses what it reports while it drains its
buffer, as telemetry SDKs drop what comes after their final flush. The
[feedback loops guide](docs/feedback-loops.md) explains why, and what to
do about it.

## Who's listening

Closing a view never reaches upstream: each view and subscription is its own
lifetime, owned by nothing. To tell a producer, or an operator in the middle
of a chain, that nobody reads it any more, nun counts who is attached to
each node and lets anyone ask:

- **`meta.audience()`** is who's listening, read from the view's `meta`,
  which holds what you read about a view, never what you do to it. Each
  view builds its audience once. Mini's is the free `audience(view)`
  (`@sekhmet/nun/receiver/mini`).
- **`observers()`** is the count now: the node's subscriptions, and the
  operators reading it. An operator stays attached until its output ends or
  closes.
- **`presence()`** is a separate receiver of `Presence` events,
  `Joined({ count })` and `Left({ count })`. A subscriber hears the current
  count first (`Left({ count: 0 })` for nobody), then each change, behind
  the mail queued before it, never in the middle of a delivery. An event's
  count is the one it left when it happened, so it can be stale against
  `observers()`: act on `observers()`. When the stream ends it hears the
  leaves down to `Left({ count: 0 })`, then ends with `Done()`. Each call
  makes a new one, so closing it stops only yours.

An audience is on a receiver, a sender and an operator's sink, so a producer can
pause when nobody is listening and an operator can stop its timers. Nothing
changes for anyone who doesn't ask: the data stream gains no signals.

Refcounting is opt-in too: `receiver.closeWhenUnobserved()` returns a view
that closes itself once its last subscription or operator leaves (its count
drops to 0 after having been above 0). Its close stops it hearing its
source, so the source's count drops in turn.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
const { observers, presence } = sender.meta.audience();
let listening = false;
presence().subscribe((signal) => {
	signal.inspect((event) => {
		listening = event.isJoined();
	});
});

const subscription = receiver.subscribe(() => {});
assertEquals([listening, observers()], [true, 1]);
subscription.close();
assertEquals([listening, observers()], [false, 0]);
```

## Inspecting the graph

nun records the event graph as it runs: each operator's output reads its
source, so every node knows what it reads and what reads it. Ask a view
for its node with `meta.node()` (mini's `graphNode(view)`) and you get a
`GraphNode` handle:

- **`sources()`**: the nodes it reads, one per link.
- **`listeners()`**: what reads it now, each a `Listener`:
  `Operator({ node })` for an operator feeding `node`, or `Subscriber()`
  for a subscription. There are as many as its audience's `observers()`.
- **`ended()`**: whether its stream has ended.
- **`label`**: what it is called: a built-in operator's name (`"map"`,
  `"merge"`, …), or the `label` you gave `channel({ panics, label })` or
  `operator({ source, start, label })`.

A handle is a representation of its node, never a way in: nothing
reachable from it can subscribe to the node, send to it or close it, so
seeing a private upstream channel grants nothing. Every main view of a
node hands out the same main handle (mini's `graphNode` the same mini
handle, listing mini `Listener`s), and a node builds each only when asked, so a
program that never looks pays nothing. A test can find a leak with it:
closing the end of a chain stops only that view, so the middle of the
chain still reads the source until it closes too:

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const { receiver } = channel<number>({ panics: definePanicRuntime() });
const doubled = receiver.map((n) => n * 2);
const evens = doubled.filter((n) => n % 4 === 0);
evens.subscribe(() => {});
const source = receiver.meta.node();

evens.close();
assertEquals(source.listeners().length, 1); // the map still reads it
doubled.close();
assertEquals(source.listeners().length, 0);
```

To see more than one node at a time, `snapshot({ from, direction, depth? })`
(`@sekhmet/nun/graph`) walks the graph from some handles, `"down"`,
`"up"` or `"both"`, into plain data: nodes numbered in walk order, with
their labels and counts, and the links between them, ready to draw or to
compare in a test. See the [inspecting the graph](./docs/inspecting-the-graph.md) guide.

## Tracing

A handle reads the graph as it is now; a **trace** records what it did.
Pass a `Tracer` (`@sekhmet/nun/trace`) to `channel({ panics, tracer })`,
and the channel's node, and every operator built over its receiver,
reports to it: each node opens itself (`Opened`), wraps each send it
takes in a `Sent` span and each delivery in a `Delivery` span, which names
the send that queued it even when it runs later. The node does the work
itself, between the tracer's `begin` and `end`, so a tracer can't repeat,
skip or delay it, and a tracer that throws is reported through the node's
`panics` as `nun/TracerThrew` while the node carries on. Topology is traced too:
`Linked({ from, to })` as an operator's node starts reading a traced
node, `Unlinked` as it stops, and `Finished` once a node has ended and let
its last observer go. A tracer with an `identify` member also hears each
graph handle as a node builds it, so it can name `meta.node()` by its
subject id. The records are a
`NunRecord` enum (`@sekhmet/nun/trace-record`) of plain data and ids that
serializes through `toJSON`; nothing nun hands a tracer is a node, a view
or an observer. An untraced node pays one `undefined` check per send and
per delivery.

nun only calls a tracer; it never keeps a log. `@sekhmet/thoth`'s
`tracing({ panics })` is the recorder: it hands out the `tracer` and a
`trace` to read.

## Closing order and the async edge

- **Bind the receiver first and the sender second.** `using` disposes in
  reverse, so the sender closes first and every subscriber hears
  `Closed({ by: "sender" })`. The other way around, the receiver closes
  first, its subscribers hear `Closed({ by: "receiver" })`, and the sender's
  close is refused.

  ```ts ignore
  using receiver = room.receiver;
  using sender = room.sender;
  ```

- **Hang a consumer's wait on its producer's lifetime.** A cleanup that
  awaits a consumer (a `for await` loop over `values()`) belongs on the
  sender's lifetime, not the app's. The sender delivers its close as its
  lifetime starts ending, before its cleanups run, so by the time the wait
  runs the loop has heard the end, whatever order the app adopted and
  deferred things in. On the app's lifetime, after the sender is adopted,
  the wait runs first (teardown is last in, first out) and awaits a close
  that only the next cleanup would send: shutdown hangs, with no report
  ([#331](https://github.com/ben-laird/sekhmet/issues/331)).

  ```ts ignore
  app.adopt({ child: sender.lifetime(), fromParent: () => undefined });
  sender.lifetime().defer(async () => void (await shipper)); // either order
  ```

  "Either order" holds for a consumer of **one** producer. A consumer of a
  merge of several has a lifetime per producer, and a wait hung on one
  resolves only if that producer is torn down last (the one the app
  adopted first); on any other it hangs. That depends on registration
  order again, and is an open question
  ([Feedback loops](docs/feedback-loops.md#one-producer-or-several)).

- **A view's close comes before its cleanups.** Closing a view (by
  `close()`, `using`, or its lifetime ending) delivers the close to its
  subscribers as its lifetime starts ending, before any cleanup deferred
  on (or child adopted into) that lifetime runs. So a cleanup that closes
  the other view can't change the closer subscribers hear. An operator's
  `release` runs last, after the close or the end has been heard, with its
  sink inert: flush what it holds in the observer's `Ended` arm, not in
  `release`.

- **A send with no observers is taken and lost.** nun is hot: `send`
  returns `Ok` whether anyone heard or not, and a view built before its
  first subscriber misses what is sent in between. A producer that cares
  asks `sender.meta.audience().observers()` first, or waits on its
  `presence()` for a sink; the answer can't go stale between the check and the send. A buffer
  that keeps startup records until a sink arrives is a construct of its own
  ([#330](https://github.com/ben-laird/sekhmet/issues/330)).

- **On a shared upstream, construction order decides who hears first.** An
  operator attaches to its source when it is built, so in
  `receiver.merge([receiver.map((n) => n * 10)])` the mapped view, built
  first, hears a send before the merge's own arm does: `send(1)` gives
  `10`, then `1`.

- **Merge before `failFast` when arms carry `Result`s:**
  `a.merge([b]).failFast()` ends at the first `Err` from either arm, where
  `a.failFast().merge([b])` fails fast on `a` alone and passes `b`'s `Err`s
  on as values.

- **An observer closes its own subscription through its second
  parameter,** not the `const` `subscribe` returns: on a stream that has
  already ended, the observer hears the end during `subscribe`, before that
  `const` is assigned.

  ```ts ignore
  receiver.subscribe((signal, subscription) => {
  	if (signal.isNext()) {
  		handle(signal.unwrap());
  		subscription.close(); // hear one message
  	}
  });
  ```

- **Supervise a sink through its own `ended`,** not a lifetime cleanup or
  the panic hook: `ended` dispatches how that subscription finished,
  `Ended(Panicked(payload))` when its observer threw (the hook still
  reports the panic). It leads the stream, as the status does: it
  dispatches before the subscription's cleanups, before its observer hears
  an `Ended` signal, and before the receiver's presence hears it leave.

  ```ts ignore
  const sink = receiver.subscribe(write);
  sink.ended.whenDispatched((end) => {
  	if (end.isEndedAnd((outcome) => outcome.isPanicked())) restart();
  });
  ```

- **`values()` subscribes when it is called,** not when the loop starts, so
  it buffers what is sent between the two. A loop started later hears only
  what is sent from then on, and the end.

- **Read a header, then hand the rest on, with `preventCancel`.** A `break`
  then pauses the iterator instead of finishing it, as
  `ReadableStream.values({ preventCancel: true })` leaves its stream to
  another reader: the subscription stays, values keep buffering, and the
  next `for await` over the same iterator resumes where the last one
  stopped. An end that arrives while it is paused settles `ended` at once;
  the next loop reads what was buffered, then finishes, or rejects once on
  a panic. A paused iterator nobody resumes buffers until the stream ends,
  so give it up by closing the receiver it reads (a view of its own, such
  as a `map`, when others read that receiver too).

  ```ts ignore
  const lines = upload.values({ preventCancel: true });
  for await (const line of lines) {
  	columns = line.split(",");
  	break; // pauses
  }
  const rows = await readRows({ lines, columns }); // resumes
  ```

- **Without `preventCancel`, whether `ended` settles after a `break`
  depends on timing.** The break closes the subscription, so an end that
  comes later never reaches `ended`; an end that arrived before the break
  (a `for await` takes several microtasks per value) has already settled
  it.

## Design record

The package's
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/nun.md)
keeps the owner's decisions, the choices made while prototyping, and what is
deferred.

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/LICENSE.md).
