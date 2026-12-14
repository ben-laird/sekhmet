---
kind: tutorial
---

# Your first trace

In this tutorial you trace a small nun pipeline, a channel of numbers
doubled by a `map`, and read back what it did: which node sent what, which
delivery each send caused, and how one delivery can cause another. Along
the way you meet a trace's two halves, its events, and the two links
every event carries, `parent` and `causes`.

Every block below runs on its own, so each repeats the setup it needs.

## 1. Make a recorder

`tracing()` makes a recorder and hands out its two halves, as `channel()`
does: the **tracer**, which you give to the code you want to watch, and
the **trace**, which you read. Code holding the tracer can record but not
read; code holding the trace can read but not record what the graph did.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { tracing } from "@sekhmet/thoth";

const { tracer, trace } = tracing({ panics: definePanicRuntime() });

// Nothing has happened yet
assertEquals(trace.events(), []);
```

## 2. Trace a channel

Pass the tracer to `channel`. Its node opens itself in the trace with an
`Opened` record, which gives it a **subject id**: later records name the
node by it, never by the node itself. Every operator built over the
receiver is traced too, by the same tracer, and the link between them is
recorded as `Linked`.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { tracing } from "@sekhmet/thoth";

const panics = definePanicRuntime();
const { tracer, trace } = tracing({ panics });
const { receiver } = channel<number>({ panics, tracer, label: "numbers" });
receiver.map((n) => n * 2);

// Two nodes opened, the channel's and the map's, and the map reads the channel
assertEquals(
	trace.events().map((event) => event.record.toJSON()),
	[
		{ kind: "Opened", subject: 1, label: "numbers" },
		{ kind: "Opened", subject: 2, label: "map" },
		{ kind: "Linked", from: 1, to: 2 },
	],
);
```

## 3. Send, and read the timeline

Put a **mark** in the trace before you act, and read what came after it
with `since`. A send is a **span**: a `begin` event, everything it caused,
then an `end` event. The channel's node wraps the send in a `Sent` span,
delivers it in a `Delivery` span, and the map, hearing it, sends and
delivers in turn, inside the channel's delivery.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { tracing } from "@sekhmet/thoth";

const panics = definePanicRuntime();
const { tracer, trace } = tracing({ panics });
const { sender, receiver } = channel<number>({ panics, tracer });
receiver.map((n) => n * 2).subscribe(() => {});
const act = trace.mark("act");

sender.send(1);

const begun = trace.since(act).filter((event) => event.phase === "begin");
assertEquals(
	begun.map((event) => event.record.toJSON()),
	[
		{ kind: "Sent", node: 1, signal: "Next" },
		{ kind: "Delivery", node: 1, signal: "Next", observers: 1 },
		{ kind: "Sent", node: 2, signal: "Next" },
		{ kind: "Delivery", node: 2, signal: "Next", observers: 1 },
	],
);
```

## 4. Follow parent and causes

Every event carries two links back:

- **`parent`**: the span it happened inside. The map's send happened
  inside the channel's delivery.
- **`causes`**: what pushed it, where that isn't its parent. A delivery
  names the send that queued it.

They differ when a delivery is queued. Here a subscriber sends a second
value while the first is being delivered. A node never delivers in the
middle of a delivery, so the second value waits; it is delivered once the
first delivery ends, still inside the first send's span, and its
`causes` names its own send.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { tracing } from "@sekhmet/thoth";

const panics = definePanicRuntime();
const { tracer, trace } = tracing({ panics });
const { sender, receiver } = channel<number>({ panics, tracer });
receiver.subscribe((signal) => {
	signal.inspect((n) => {
		if (n === 1) sender.send(2);
	});
});
const act = trace.mark("act");

sender.send(1);

const [firstSent, firstDelivery, secondSent, secondDelivery] = trace
	.since(act)
	.filter((event) => event.phase === "begin");
// The second send happened during the first delivery
assertEquals(secondSent?.parent, firstDelivery?.id);
// Its delivery ran later, in the first send's span, and names its own send
assertEquals(secondDelivery?.parent, firstSent?.id);
assertEquals(secondDelivery?.causes[0], secondSent?.id);
```

## 5. Keep it, or send it somewhere

A trace is plain data: each event is a frozen object, and its record
serializes through `toJSON`, so the whole trace survives
`JSON.stringify`, to save beside a failing test or to load into a tool.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { tracing } from "@sekhmet/thoth";

const { trace } = tracing({ panics: definePanicRuntime() });
trace.mark("start");

assertEquals(JSON.parse(JSON.stringify(trace.events())), [
	{
		id: 1,
		phase: "instant",
		causes: [],
		record: { kind: "Mark", label: "start" },
	},
]);
```

A long-running program can bound the log with `tracing({ panics, keep })`,
which keeps only the newest `keep` events.

## 6. Watch it live

`trace.receiver()` hands out a nun receiver of every event delivered
after its first `subscribe`. It hears them once the recorder is **quiet**, when no span of its
nodes is open: a send's events arrive together, after the send is over,
never in the middle of a delivery of a traced node. So a consumer may act on the graph it watches; what
it causes is recorded at once, and heard after the batch it is hearing.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { tracing } from "@sekhmet/thoth";

const panics = definePanicRuntime();
const { tracer, trace } = tracing({ panics });
const { sender, receiver } = channel<number>({ panics, tracer });
const heard: string[] = [];
receiver.subscribe((signal) => {
	signal.inspect((n) => void heard.push(`subscriber heard ${n}`));
});
trace.receiver().subscribe((signal) => {
	signal.inspect((event) => {
		if (event.phase === "begin") heard.push(event.record.toJSON().kind);
	});
});

sender.send(1);

// The consumer heard the send only once it was over
assertEquals(heard, ["subscriber heard 1", "Sent", "Delivery"]);
```

A consumer that throws is reported through the recorder's `panics` and
detached; the other consumers, and the graph, carry on. Once every
subscription to a receiver has ended, it closes and the recorder stops
feeding it: ask for a new one with `trace.receiver()`.

Quiet is per recorder: it knows only the spans of the nodes it traces.
Here the consumer ran inside `sender.send`, once the send's deliveries
were over, and a send made from an untraced node's subscriber would have
the consumer run inside that untraced delivery. To keep consumers out of
every delivery (a devtools panel that renders into your app, say), give
the recorder a nun `Scheduler`: the drain then waits for a task on it.

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { VirtualScheduler } from "@sekhmet/nun/scheduler";
import { tracing } from "@sekhmet/thoth";

const panics = definePanicRuntime();
const scheduler = new VirtualScheduler();
const { tracer, trace } = tracing({ panics, scheduler });
const { sender, receiver } = channel<number>({ panics, tracer });
receiver.subscribe(() => {});
let heard = 0;
trace.receiver().subscribe(() => {
	heard++;
});

sender.send(1);
// Nothing yet: the drain waits for the scheduler
assertEquals(heard, 0);

scheduler.run();
// The send's two begins and two ends
assertEquals(heard, 4);
```

## 7. See the graph

The trace records the topology too: each node it opened, each link as an
operator's node starts reading another (`Linked`) and stops (`Unlinked`),
and each node that finished. `graph` folds those records into plain nodes
and links, and `trace.idOf` tells you which node a graph handle is:

```ts
import { assertEquals } from "@std/assert";
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { graph, tracing } from "@sekhmet/thoth";

const panics = definePanicRuntime();
const { tracer, trace } = tracing({ panics });
const { receiver } = channel<number>({ panics, tracer, label: "numbers" });
const doubled = receiver.map((n) => n * 2);

// Two nodes, the map's reading the channel's
assertEquals(graph(trace.events()), {
	nodes: [
		{ id: 1, label: "numbers", finished: false },
		{ id: 2, label: "map", finished: false },
	],
	links: [{ from: 1, to: 2 }],
});
// A handle is named by the id its node opened with
assertEquals(trace.idOf(doubled.meta.node()).unwrapOr(0), 2);

doubled.close();

// Closing the map unlinked it
assertEquals(graph(trace.events()).links, []);
```

Because `graph` reads only the events it is given, `graph(trace.since(m))`
or any slice of `events()` shows the graph as those events left it.

## Next

- The [glossary](./glossary.md) names every term used here.
- nun's [tracing](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/README.md#tracing) section says what each node
  reports.
