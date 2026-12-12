---
kind: explanation
---

# Feedback loops and shutdown

A feedback loop is a stream that the consumer of a merge writes to itself.
A telemetry SDK is the usual example. It merges metrics and spans, and its
exporters export what comes out. Each exporter also reports on itself
("exported 12 spans, 3 retries"), and those self-metrics are telemetry
too, so they go back into the merge the exporter reads.

```txt
metrics ──┐
spans ────┼── merge ──> exporter ──┐
self ─────┘    ▲                   │
               └──── self-metrics ─┘
```

This page explains why such a loop needs a **secondary arm**, what a
secondary arm costs at shutdown, and a limit of the "hang the wait on the
producer" rule when a consumer reads several producers.

## Why an ordinary arm hangs

A merge ends when its last arm ends. A feedback arm ends when its sender
closes, and the exporter is the one that can say it has nothing more to
report. It knows that only once it has drained, and it drains when the
merge ends. Each end waits on the other, so shutdown has two outcomes,
both bad:

- **The self-metrics sender is adopted into the app's `Lifetime`.** It
  closes at shutdown with the other senders, so the merge ends. But the
  exporter is still draining, and the self-metrics it sends for what it
  drains are refused (`Err(Closed({ by: "sender" }))`) and lost.
- **It isn't adopted.** Nothing ever closes it, the merge never ends, and
  a wait on the exporter keeps shutdown pending forever, with no report.

Hanging the exporter's wait on a producer's lifetime (the README's rule,
and see [One producer or several](#one-producer-or-several)) doesn't help:
the producer whose close the merge waits for is the exporter itself.

## Primary and secondary arms

A merge's arms come in two modes. A **primary** arm keeps the merge going:
the merge ends when its last primary arm does, with that arm's end. A
**secondary** arm is heard while any primary is live. When the primaries
end, the merge unsubscribes from the secondary and lets it go. It never
closes it, as a merge never closes any of its arms.

A bare receiver is a primary arm, and `self` always is. A secondary arm is
written as an object with its mode:

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const panics = definePanicRuntime();
const metrics = channel<string>({ panics });
const spans = channel<string>({ panics });
const selfMetrics = channel<string>({ panics });

const telemetry = metrics.receiver.merge([
	spans.receiver,
	{ input: selfMetrics.receiver, mode: "secondary" },
]);

const exported: string[] = [];
telemetry.subscribe((signal) => {
	if (!signal.isNext()) return;
	const value = signal.unwrap();
	exported.push(value);
	// The exporter reports on everything but its own reports
	if (!value.startsWith("self")) selfMetrics.sender.send(`self: ${value}`);
});

metrics.sender.send("requests=1");
spans.sender.send("GET /");
metrics.sender.done();
spans.sender.done();

assertEquals(
	exported,
	["requests=1", "self: requests=1", "GET /", "self: GET /"],
	"every value and its self-metric should be exported",
);
```

The merge ends when metrics and spans do, whatever the self-metrics arm is
doing, so shutdown can't hang on the loop. Adopting the self-metrics
sender into the app is fine too: its close only retires the arm.

A secondary arm's ends are never the merge's:

- **Its type isn't in the merge's end type.** Merging a `Receiver<string,
  Ending>` with a secondary `Receiver<number, Result<Ending, E>>` gives a
  `Receiver<string | number, Ending>`.
- **Its clean end or its `Err` end retires only that arm,** whatever the
  merge's `onErr` says. `onErr` is about primary arms. A feedback stream
  whose failures matter can send `Result`s as values, and they reach the
  consumer as values.
- **Its panic ends the merge at once,** as any arm's does: a panic is a
  bug, not an end.

## What a secondary arm costs: drain-time feedback can be lost

When the primaries end, the merge ends at once, and from then on the
secondary arm reaches nobody. Whether the exporter's last self-metrics are
heard depends on when it sends them.

- **A synchronous exporter loses nothing.** nun delivers synchronously, so
  a subscriber that sends its self-metric while it handles a value sends
  it before the primaries' end has reached the merge. The example above is
  that shape: every self-metric is exported.
- **An async exporter loses what it reports while it drains.** A
  `for await` loop over `values()` reads from a buffer. At shutdown the
  primaries' end reaches the merge, and the merge ends, while values are
  still waiting in that buffer. The self-metric the loop sends for each of
  them comes after the merge has let the arm go. The send is accepted,
  since the arm was never closed and a send with no observer is `Ok`, and
  the value is dropped.

That's the trade a feedback loop makes, and telemetry SDKs make the same
one: what an exporter reports after its final flush is dropped. If an
exporter's self-metrics must all be exported, handle each value
synchronously in `subscribe` and do the slow work (the network call)
after recording the self-metric, rather than reading the merge with
`for await`.

The merge can't tell when an async consumer has caught up: only the
consumer knows it has finished the value it holds. A merge that waited for
that would need the consumer to report it, which nun doesn't do
([#340](https://github.com/ben-laird/sekhmet/issues/340), R24 in the design
record).

## One producer or several

The README's rule for flushing an async consumer at shutdown is to hang
its wait on its producer's lifetime,
`sender.lifetime().defer(async () => void (await shipper))`, which works in
either order ([#331](https://github.com/ben-laird/sekhmet/issues/331)).
That holds for **a single producer.** A consumer of a merge of several
producers has several lifetimes to choose from, and a wait hung on one of
them resolves only if that producer is torn down last.

Two senders, spans and metrics, both adopted by the app in that order,
with the consumer's wait deferred on each in turn, gave:

```txt
wait hung on metrics: still pending after 100ms
wait hung on spans: resolved
wait hung on app-after-adopt: still pending after 100ms
```

Teardown is last in, first out, so metrics closes first. A wait on its
lifetime runs while spans is still open and the merge still live, and it
hangs. A wait on spans, torn down last, runs after every primary has
closed and the merge has ended. So for now, hang the wait on the producer
the app tears down last: the one it adopted first. That depends on
registration order, which the rule meant to avoid. A rule that doesn't is
an open question for the owner (R24).
