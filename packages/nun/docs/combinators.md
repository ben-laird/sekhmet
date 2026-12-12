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
