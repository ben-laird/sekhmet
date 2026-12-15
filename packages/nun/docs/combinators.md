---
kind: how-to
---

# Combinator recipes

How-to guides for the combinators that turn a stream into state, a moment
or a batch, and for `through`, which puts your own in a chain. Each is a
method on the main `Receiver` and a free function in
`@sekhmet/nun/receiver/mini`. For every export, see the
[API reference](https://jsr.io/@sekhmet/nun/doc); for the terms, see the
[glossary](./glossary.md); for why they behave as they do, see the design
record's R25.

| You want                            | Reach for                                   |
| ----------------------------------- | ------------------------------------------- |
| the state so far, after every value | `scan({ initial, step })`                   |
| the moment a condition first holds  | `firstWhere(predicate)`                     |
| fewer, bigger sends                 | `batch({ size, wait, scheduler, flushes })` |
| the latest value of several streams | a `memo` in `@sekhmet/atum`                 |
| your own operator in a method chain | `through(fn)`                               |

## How to keep a running state

Use `scan` when each value only makes sense together with the ones before
it: a running total, a count, the latest view of a set of updates. It is an
array's `reduce` that sends its work after every value.

1. Pick the state's starting value, `initial`. `scan` never sends it, so a
   subscriber hears nothing until the first value arrives.
2. Write `step(accumulated, value)`, returning the next state. Return a new
   value rather than changing the old one: each subscriber holds what it
   was sent.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

type CartEvent =
	| { readonly kind: "added"; readonly price: number }
	| { readonly kind: "removed"; readonly price: number };
// {}

const { sender, receiver } = channel<CartEvent>({
	panics: definePanicRuntime(),
});
const totals: number[] = [];
receiver
	.scan({
		initial: 0,
		step: (total, event) => {
			if (event.kind === "added") {
				return total + event.price;
			}
			return total - event.price;
		},
	})
	.subscribe((signal) => {
		signal.inspect((total) => void totals.push(total));
	});
// {}

sender.send({ kind: "added", price: 30 });
sender.send({ kind: "added", price: 12 });
sender.send({ kind: "removed", price: 30 });

assertEquals(totals, [30, 42, 12], "each event should send the cart's total");
```

Each receiver `scan` returns folds on its own from `initial`, so a
subscriber that joins late hears the state of its own fold, not the state of
one built earlier. To share one running state, build the `scan` once and
subscribe to it from everywhere. When you only need the last state, at the
end, read the last value the fold sent.

## How to wait for a condition

Use `firstWhere` when code has to wait until something happens on a
stream: a job reports it finished, a consumer catches up to an offset, a
reading crosses a threshold. It hands out a `Vow` that settles once, so
the waiting code reads as one `await`.

1. Check whether the condition already holds. `firstWhere` hears only
   what comes after the call, so a value sent earlier is never seen.
2. If it doesn't, call `firstWhere(predicate)` and wait on the `Vow`.
3. Read how the wait ended. It says so in its type, a `Vow` of an
   `Outcome` of a `Result`: `Ok(Ok(value))` is the first value that
   passed; `Ok(Err(end))` means the stream ended first, with its end;
   `Panicked` is a bug upstream or in the predicate.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, type Receiver } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

/** Resolves once a consumer has read up to `offset`, or says why it can't. */
async function caughtUp({
	committed,
	current,
	offset,
}: {
	readonly committed: Receiver<number>;
	readonly current: number;
	readonly offset: number;
}): Promise<string> {
	if (current >= offset) {
		return "caught up";
	}
	const outcome = await committed.firstWhere((at) => at >= offset).wait();
	if (outcome.isPanicked()) {
		return "a bug";
	}
	return outcome.unwrap().isOk() ? "caught up" : "stream ended first";
}

const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
const waiting = caughtUp({ committed: receiver, current: 3, offset: 10 });

sender.send(7);
sender.send(12);

assertEquals(await waiting, "caught up", "the wait should settle at 12");

assertEquals(
	await caughtUp({ committed: receiver, current: 12, offset: 10 }),
	"caught up",
	"a condition that already holds should not wait",
);
```

Once it settles, `firstWhere` closes its subscription and stops observing
the source, so a wait leaves nothing behind. A wait whose stream never
ends and never passes a value stays pending; to give it up, close the
receiver it waits on (a view of its own, such as a `map`, when others read
that receiver too), which settles it with `Ok(Err(Closed({ by:
"receiver" })))`.

## How to batch values

Use `batch` where each send costs more than each value: shipping logs or
telemetry to a collector, writing rows to a database, rendering a burst of
updates once. It sends non-empty arrays, so the consumer does its costly
work once per batch.

1. Pick the bounds you need; each is optional.
   - `size`: send a batch once it holds this many values.
   - `wait` with its `scheduler`: send a batch once its first value has
     waited this long, so a value never sits for more than `wait`. The
     timer starts at a batch's first value, so a quiet stream schedules
     nothing.
   - `flushes`: a receiver whose every value means "send what you hold
     now", for a force-flush before a shutdown or a page hide.
2. Read the batches as you would any receiver. The end flushes what is
   held first, so a consumer that ships until the end loses nothing,
   whatever the end is.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, VirtualScheduler } from "@sekhmet/nun";
import { assertEquals } from "@std/assert";

const scheduler = new VirtualScheduler();
const panics = definePanicRuntime();
const logs = channel<string>({ panics });
const forceFlush = channel<"flush">({ panics });
const shipped: string[] = [];

logs.receiver
	.batch({ size: 3, wait: 100, scheduler, flushes: forceFlush.receiver })
	.subscribe((signal) => {
		signal.inspect((lines) => {
			shipped.push(`${lines.join("+")} @${scheduler.now()}`);
		});
	});
// {}

scheduler.schedule({ work: () => void logs.sender.send("boot"), delay: 0 });
scheduler.schedule({ work: () => void logs.sender.send("ready"), delay: 40 });
scheduler.schedule({ work: () => void logs.sender.send("GET /"), delay: 300 });
scheduler.schedule({
	work: () => void forceFlush.sender.send("flush"),
	delay: 310,
});
scheduler.schedule({ work: () => void logs.sender.send("bye"), delay: 320 });
scheduler.schedule({ work: () => void logs.sender.done(), delay: 330 });
scheduler.run();

assertEquals(
	shipped,
	["boot+ready @100", "GET / @310", "bye @330"],
	"batches should flush on the wait, on request, and at the end",
);
```

`boot` started a batch's timer, so it and `ready` went out at 100; the
request at 310 sent `GET /` early; and `done()` flushed `bye` just before
the end. With `size` alone a batch is full or last; with no bounds at all,
the one batch is everything, sent at the end. Closing the batched receiver
drops what it holds, since nobody is listening, and cancels its timer.

## How to put your own operator in a chain

Use `through` to compose an operator of your own (one built with
`operator({ source, start })`, or any function from a receiver) into a
method chain. That is usually all it is for: it hands the receiver to the
function and returns what the function returns, so the chain reads in the
order the values flow.

1. Write the operator as a function of a receiver: `stamp({ scheduler })`
   is one, made by a factory that takes its options.
2. Pass the chain through it. Without `through`, the operator wraps the
   chain and reads inside out:
   `stamp({ scheduler })(receiver.map((n) => n * 10))`. With it, the step
   sits where it runs:
   `receiver.map((n) => n * 10).through(stamp({ scheduler }))`.

```ts
import { definePanicRuntime } from "@sekhmet/panic";
import { channel, VirtualScheduler } from "@sekhmet/nun";
import { type Envelope, stamp } from "@sekhmet/nun/receiver";
import { assertEquals } from "@std/assert";

const scheduler = new VirtualScheduler();
const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
const heard: Envelope<number>[] = [];

receiver
	.map((n) => n * 10)
	.through(stamp({ scheduler }))
	.subscribe((signal) => signal.inspect((value) => void heard.push(value)));
// {}

sender.send(1);

assertEquals(
	heard,
	[{ seq: 0, time: 0, payload: 10 }],
	"the stamped value should follow the map",
);
```

Since the function may return anything, not only a receiver, a one-off step
works too: `receiver.through((r) => r.firstWhere(isReady))`. In mini,
`through(receiver, fn)` is the same call as a free function.

## How to combine the latest values of several streams

Reach for `@sekhmet/atum`, not a nun combinator. "The latest of each
stream" is a current value, and nun deals in events: it delivers every
event, in order, depth-first. If you keep the latest value of each arm by
hand and act on every arrival, you will briefly act on a combination that
never existed. A source that goes from 1 to 2 feeds `a = s × 10` and
`b = s × 100`. The `a` arm is delivered first, so you see `20,100` before
`20,200`. The reactive literature calls that a _glitch_.

atum settles a change before anything reacts to it:

1. Keep each stream's latest value in an atum signal: a nun observer that
   calls the signal writer's `set`.
2. Combine the signals' readers in a `memo`.
3. React to the memo in an effect.

atum's phase 6 adds `hold`, which does step 1 for you, and `changes`, which
turns a signal or memo back into a nun stream; neither exists yet.

One send then reaches the effect once, with a consistent value.
[How atum stays glitch-free on nun](https://github.com/ben-laird/sekhmet/blob/main/packages/atum/docs/glitch-freedom.md)
shows the diamond both ways; the design record's R26 explains why this
lives in atum.
