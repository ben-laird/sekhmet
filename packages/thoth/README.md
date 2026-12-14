# @sekhmet/thoth

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#356](https://github.com/ben-laird/sekhmet/issues/356). Phases 1 to 3
> are built: nun's trace protocol, the recorder, live consumers and the
> topology.

A debug layer for [`@sekhmet/nun`](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/README.md)
and, later, `@sekhmet/atum`. Named for Thoth, the Egyptian god of writing
and record-keeping, Seshat's counterpart: it keeps the record of what a
graph did.

A **trace** answers four questions about a graph: what happened, in what
order; why something ran; what the graph looks like now; and what went
wrong. `tracing()` hands out its two halves, as `channel()` does: a
**tracer**, which you pass to the code you want to watch, and the
**trace**, which reads what it did.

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

// The channel's send and delivery, then map's, each delivery caused by its send
const begun = trace.since(act).filter((event) => event.phase === "begin");
assertEquals(
	begun.map((event) => event.record.toJSON().kind),
	["Sent", "Delivery", "Sent", "Delivery"],
);
assertEquals(begun[1]?.causes[0], begun[0]?.id);
```

- **Events are plain data.** Each is a `TraceEvent`, frozen all the way
  down, record included: its `id`
  (dense from 1), its `phase` (`"instant"`, or a span's `"begin"` or
  `"end"`), its `parent` (the span it happened in), its `causes` (what
  pushed it, where that isn't its parent) and its `record`, an enum of
  what happened (nun's `NunRecord`, or thoth's own `ThothRecord`) that
  serializes through `toJSON`. A trace survives `JSON.stringify`.
- **Nothing in a trace grants access.** No event, and nothing handed to a
  tracer, is a node, a view or a subscription: records name nodes by id.
- **Watch it live.** `trace.receiver()` is a nun receiver of the events
  delivered after its first `subscribe`, once the recorder is quiet: never in
  the middle of a delivery of a node it traces, so a consumer can send
  into the graph it watches, and a consumer that throws is reported and
  detached alone. Quiet is per recorder; pass `tracing({ panics,
  scheduler })` to deliver in a task on a nun `Scheduler`, outside every
  delivery.
- **The graph, from the trace.** `graph(events)` folds the topology
  records (`Opened`, `Linked`, `Unlinked`, `Finished`) into plain nodes
  and links, so a slice of the trace gives the graph as it was then; and
  `trace.idOf(handle)` names a nun graph handle (`receiver.meta.node()`,
  or mini's `graphNode(view)`) by its node's id, as a main `Option`.
- **It costs nothing when absent.** An untraced channel pays one
  `undefined` check per send and per delivery.
- **No module-level state.** A recorder holds its log in the value
  `tracing()` returns.

Start with the tutorial, [your first trace](./docs/getting-started.md).

## Phases

The package is built in phases, each shown by a test (#356):

0. The scaffold and its decision record. _Built._
1. nun's trace protocol and the recorder: `tracing`, `events`, `mark` and
   `since`. _Built._
2. Delivery to consumers when the graph is quiet: `trace.receiver()`.
   _Built._
3. The topology: which nodes exist and what reads what (`graph`,
   `trace.idOf`). _Built._
4. atum's protocol: writes, marks, recomputes and effect runs.
5. Transactions and failures, with seshat's rollback reason.
6. Detectors: leaks, hot loops, rollbacks, panics, storms.
7. Values and time: `tracing({ values, clock })`.

## Design record

The decisions behind this package are in
[`docs/decisions/thoth.md`](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/thoth.md).
