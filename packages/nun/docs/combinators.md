---
kind: how-to
---

# Combinator recipes

How-to guides for the combinators that turn a stream into state, a moment
or a batch. Each is a method on the main `Receiver` and a free function in
`@sekhmet/nun/receiver/mini`. For every export, see the
[API reference](https://jsr.io/@sekhmet/nun/doc); for the terms, see the
[glossary](./glossary.md); for why they behave as they do, see the design
record's R25.

| You want                            | Reach for                 |
| ----------------------------------- | ------------------------- |
| the state so far, after every value | `scan({ initial, step })` |
| the moment a condition first holds  | `firstWhere(predicate)`   |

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
