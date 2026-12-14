---
kind: how-to
---

# Inspecting the graph

How-to guides for reading nun's event graph: which node reads which, and
who is listening now. Each receiver and operator sink hands out its node's `GraphNode` handle,
from main's `view.meta.node()` or mini's `graphNode(view)`
(`@sekhmet/nun/receiver/mini`). For every export, see the
[API reference](https://jsr.io/@sekhmet/nun/doc); for the terms, see the
[glossary](./glossary.md#the-event-graph); for why it works as it does, see
the design record's R27.

A handle is a representation of its node, never a way in. It is a frozen
plain object whose members return plain data or other handles, so walking
the graph can't subscribe to a node, send to it or close it, even a
private channel upstream of yours. A node builds its handle the first time
one is asked for, and every view of the node hands out that same one: one
main handle for `meta.node()`, and one mini handle for mini's
`graphNode`, whose `listeners()` are mini `Listener`s and whose
`sources()` are mini handles.

## How to see what reads a node

`listeners()` lists what reads a node now, in the order they attached: an
`Operator({ node })` for each operator, carrying the handle of the node it
feeds, and a `Subscriber()` for each subscription. There are as many as
the node's audience counts.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const { receiver } = channel<number>({ panics: definePanicRuntime() });
const doubled = receiver.map((n) => n * 2);
receiver.subscribe(() => {});

const listeners = receiver.meta.node().listeners();
assertEquals(
	listeners.map((listener) => listener.isOperator()),
	[true, false],
);
assertEquals(listeners[0]?.unwrapOperator().node, doubled.meta.node());
assertEquals(listeners.length, receiver.meta.audience().observers());
```

## How to find a leak

Closing a view stops only that view: an operator in the middle of a chain
goes on reading its source until it closes or its stream ends. A test can
walk from the source to show what still reads it.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const { receiver } = channel<number>({ panics: definePanicRuntime() });
const doubled = receiver.map((n) => n * 2);
const evens = doubled.filter((n) => n % 4 === 0);
const source = receiver.meta.node();

evens.close();
assertEquals(source.listeners().length, 1); // the map still reads it
assertEquals(doubled.meta.node().listeners(), []); // and nobody reads the map

doubled.close();
assertEquals(source.listeners(), []);
```

To have a chain let go of its source as its last reader leaves, build it
with `closeWhenUnobserved()`.

## How to name a node

A built-in operator labels its own node with its name (`"map"`,
`"filter"`, `"merge"`, `"switchLatest"`, …). Give a channel or an operator
of your own a name with the optional `label` option; a node nobody named
has the label `undefined`.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, operator } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const { receiver } = channel<number>({
	panics: definePanicRuntime(),
	label: "prices",
});
const quiet = operator({
	source: receiver.map((n) => n * 2),
	label: "quiet",
	start: () => {
		return { observer: () => {} };
	},
});

const map = quiet.meta.node().sources()[0];
assertEquals(quiet.meta.node().label, "quiet");
assertEquals(map?.label, "map");
assertEquals(map?.sources()[0]?.label, "prices");
```

## How to draw the graph

`snapshot({ from, direction, depth? })` walks the graph from some handles
into plain data, read once: `"down"` through listeners, `"up"` through
sources, or `"both"`, at most `depth` links out. Nodes are numbered in the
order the walk reaches them, so the same graph always gives the same
snapshot, and a snapshot holds no handle, so a devtools panel can receive
it as JSON.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { snapshot } from "@sekhmet/nun/graph";
import { assertEquals } from "@std/assert";

const { receiver } = channel<number>({
	panics: definePanicRuntime(),
	label: "clicks",
});
const merged = receiver
	.map((n) => n * 2)
	.merge([receiver.filter((n) => n > 0)]);
merged.subscribe(() => {});

const { nodes, links } = snapshot({
	from: [receiver.meta.node()],
	direction: "down",
});
const edges = links.map(({ from, to }) => {
	return `${nodes[from]?.label} -> ${nodes[to]?.label}`;
});
assertEquals(edges, [
	"clicks -> map",
	"clicks -> filter",
	"map -> merge",
	"filter -> merge",
]);

merged.close();
const after = snapshot({ from: [receiver.meta.node()], direction: "down" });
assertEquals(
	after.nodes.map(({ label }) => label),
	["clicks", "map", "filter"],
);
```

## How to see what a node reads

`sources()` lists the nodes a node reads, one per link. A channel reads
nothing; an operator reads its source.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const { receiver } = channel<number>({ panics: definePanicRuntime() });
const doubled = receiver.map((n) => n * 2);

assertEquals(doubled.meta.node().sources(), [receiver.meta.node()]);
```

nun's own combinators that follow other receivers record those links too:
a merge reads every arm, secondaries included, and `switchLatest` reads
the outer stream and the newest inner, letting the old one go. A receiver
your own operator subscribes to in `start` shows as a `Subscriber()` of
it instead.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, type Receiver } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const panics = definePanicRuntime();
const outer = channel<Receiver<number>>({ panics });
const first = channel<number>({ panics });
const second = channel<number>({ panics });
const latest = outer.receiver.switchLatest();
latest.subscribe(() => {});

outer.sender.send(first.receiver);
outer.sender.send(second.receiver);
assertEquals(latest.meta.node().sources(), [
	outer.receiver.meta.node(),
	second.receiver.meta.node(),
]);
assertEquals(first.receiver.meta.node().listeners(), []);
```

A sender is no node in the graph: a receiver and an operator's sink offer
`meta.node()`, and a sender's `meta` has `audience()` alone. A channel's
node is reached through its receiver, so wherever a node is offered its
`listeners()` are as many as the view's audience counts.
