---
kind: explanation
---

# How atum stays glitch-free on nun

atum builds its reactive graph out of nun nodes. nun delivers events, and
a value combined by hand from nun streams can briefly be inconsistent: a
_glitch_, in the reactive literature's term. This page explains why, and
how atum gets one run per change, always consistent, without changing nun:
**push marks, pull values**.

## The glitch a hand-combined pair shows

Take one source `s`, two derived values `a = s × 10` and `b = s × 100`, and
a consumer that wants the pair. Built from nun streams, each arm is a
`map`, and the consumer remembers the latest value of each:

```ts
import { channel } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const s = channel<number>({ panics: definePanicRuntime() });
const latest = { a: 10, b: 100 };
const pairs: string[] = [];
s.receiver
	.map((n) => n * 10)
	.subscribe((signal) => {
		signal.inspect((a) => {
			latest.a = a;
			pairs.push(`${latest.a},${latest.b}`);
		});
	});
s.receiver
	.map((n) => n * 100)
	.subscribe((signal) => {
		signal.inspect((b) => {
			latest.b = b;
			pairs.push(`${latest.a},${latest.b}`);
		});
	});

s.sender.send(2);
assertEquals(pairs, ["20,100", "20,200"]);
```

`20,100` never existed: `s` was never both 2 and 1. nun is right to deliver
it. A node delivers to its observers synchronously and in order, so the
`a` arm runs to completion, including the consumer, before the `b` arm hears
anything. Delivery is depth-first, and a push-only graph has no moment at
which "everything has heard about `s`".

## Two phases instead of one

atum splits each change into two phases.

**Push: marks, not values.** Every cell (signal or memo) owns a nun
`channel<void>`. A computation that reads a cell subscribes to that channel,
so an edge of the graph is exactly a nun subscription. A write stores the
value in the signal itself, ticks its version, and sends one `void` mark.
The mark says only "I may have changed".

Each computation has a **color**:

- `Clean`: up to date.
- `Check`: a memo it read may have changed; ask it first.
- `Dirty`: a signal it read changed; recompute.

A mark from a signal makes its reader `Dirty`; a mark from a memo makes it
`Check`. A marked memo forwards one mark to its own readers, then nothing
more until a read refreshes it. A marked effect queues itself on the realm,
once until it runs.

Because marking only ever moves a color up, the order nun delivers in no
longer matters. In the diamond, `s`'s mark reaches `a` (now `Dirty`, which
forwards a mark: the effect is `Check` and queued), then `b` (now `Dirty`,
which forwards a mark: the effect is already marked, so nothing happens).
Every edge is crossed at most once per change.

**Pull: values, in order.** When the write returns (or its transaction commits), the realm
flushes its queue. A queued effect that is `Check` asks its sources, in the
order it last read them, whether they changed: it refreshes each one and
compares its version with the version it saw. Refreshing `a` recomputes
it (`Dirty`) to 20, a new version, so the effect runs. As it runs it reads
`a` (now `Clean`: 20) and `b`, which is still `Dirty`, so the read
recomputes it to 200 before returning. The effect sees `20,200`.

```ts
import { effect, memo, realm, root, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const s = signal({ realm: world, initial: 1 });
const a = memo({ realm: world, compute: () => s.reader.get() * 10 });
const b = memo({ realm: world, compute: () => s.reader.get() * 100 });
const pairs: string[] = [];
root({
	realm: world,
	run: () => {
		effect({
			realm: world,
			run: () => void pairs.push(`${a.get()},${b.get()}`),
		});
	},
});

s.writer.set(2);
assertEquals(pairs, ["10,100", "20,200"]);
```

Values never travel through nun. They stay in the cells, and a computation
reads them only after every mark has landed, so it can't see half a change.

The same holds between an effect and the effects it owns. An effect made
inside another's run belongs to that run, and the owner's next run disposes
it. When one change reaches both, the owner runs first, so the child never
runs on a change its owner is about to replace it for: a greeting owned by a
session effect never greets the name a logout just cleared.

## Why the pull asks in order

A computation asks its sources in the order it last read them, and stops at
the first that changed. The order matters when a later read depends on an
earlier one:

```ts ignore
compute: () => (showDetails.get() ? details.get() : summary.get());
```

If `showDetails` changed, the next run may not read `details` at all, so
there is no point refreshing it first. Asking in order means the pull does
the same work the compute would, and no more.

## Equality stops a change early

Each cell compares a new value with the old one (`Object.is` unless you
pass `equals`). A write of an equal value sends no mark. A recompute to an
equal value keeps the old version, so a `Check` reader finds nothing
changed, goes back to `Clean` and doesn't run:

```ts
import { effect, memo, realm, root, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const n = signal({ realm: world, initial: 1 });
const parity = memo({ realm: world, compute: () => n.reader.get() % 2 });
const shown: string[] = [];
root({
	realm: world,
	run: () => {
		effect({
			realm: world,
			run: () => void shown.push(parity.get() === 0 ? "even" : "odd"),
		});
	},
});

n.writer.set(3); // parity recomputes to 1 again: the effect doesn't run
n.writer.set(4);
assertEquals(shown, ["odd", "even"]);
```

## Lazy memos pull without listening

A memo subscribes to its sources only while something tracks it, so a memo
nobody reads holds no nun subscriptions and costs nothing on a write. When
its last reader lets go, it closes its edges but keeps its cache and the
versions it last saw. A later read can't rely on marks it never heard, so it
revalidates by pulling: it asks its sources whether they changed, and
recomputes only if one did. The realm counts writes, so a detached memo
read twice with no write in between doesn't even ask.

An `eagerMemo` is the other way around. It is owned, like an effect, and
stays attached while its owner lives, whoever reads it: a write marks it,
and the flush refreshes it, so a later read finds it warm. Its owner's end
lets go of its edges, and from then on it is a lazy memo.

## When effects run

A `set` outside any transaction flushes on its own, and `batch` (a
`@sekhmet/seshat` transaction) makes one flush of many writes. Marks
propagate at once, inside the write, so a memo read inside a batch is
already up to date. Effects wait for the write to return, or the outermost
transaction to commit, then run in passes: an effect that writes a signal marks more
effects, which run in the next pass. A pass that never empties (an effect
writing a signal it reads, without converging) is a runaway loop, and a
flush panics with `atum/RunawayFlush` after 100 passes.

Owners run first. Before an effect runs, every effect above it in its
chain of owners that is queued runs, outermost first, whether it was
queued in the same pass or marked by an effect earlier in that pass. An
owner's re-run disposes the effects its last run made, so a child it
replaces never runs; one it keeps (an owner that turned out `Clean`, or a
child it didn't make again) runs after it.

A realm can defer its flushes: `realm({ panics, scheduleFlush })` hands
each flush to `scheduleFlush`, for example `queueMicrotask`, instead of
running it before the write returns.

## What nun is asked for

Nothing new. atum uses nun's public API only: `channel`, `subscribe`,
`Subscription.close`, and `meta.audience().observers()` to notice a memo's
first and last reader, and `meta.node()` to hand out a cell's place in
nun's event graph. nun stays the events layer; values, versions and the
pull live in atum.

## Seeing who listens

Each reader's `meta.node()` is its cell's node in nun's event graph, named
by the `label` you gave `signal` or `memo`. Its `listeners()` counts the
memos and effects subscribed to it, so a memo nobody observes, which pulls
without listening, doesn't show:

```ts
import { memo, realm, signal } from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

const world = realm({ panics: definePanicRuntime() });
const { reader: price } = signal({ realm: world, initial: 10, label: "price" });
const doubled = memo({
	realm: world,
	label: "doubled",
	compute: () => price.get() * 2,
});

assertEquals(doubled.get(), 20, "an unobserved memo should still compute");

assertEquals(
	price.meta.node().listeners().length,
	0,
	"a memo nobody observes should not listen to its source",
);

assertEquals(
	price.meta.node().label,
	"price",
	"the node should carry the signal's label",
);
```

The counts follow a memo's laziness: when its last observer leaves, it
and its sources drop to no listeners, a read while detached pulls without
adding one, and the next tracked read attaches it again, revalidating its
cache rather than recomputing. An eager memo listens to its sources while
its owner lives, observed or not, and holds a lazy memo it reads attached
with it.

atum keeps its own map of which memo reads which cell, so the graph shows
each cell's listeners but not the memos that pull from it lazily.
