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
import { definePanicRuntime } from "@sekhmet/panic";
import { match } from "@sekhmet/enum/core/mini";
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
	.merge(filters.receiver.map((tag): Query => ({ kind: "filter", tag })))
	.let(stamp<Query>({ scheduler }));
// {}

const heard: string[] = [];
queries.subscribe((signal) => {
	heard.push(
		match(signal)({
			Next: ({ seq, time, payload }) => `#${seq} @${time} ${payload.kind}`,
			Done: () => "done",
			Failed: (error) => `failed: ${String(error)}`,
			Closed: ({ by }) => `closed by ${by}`,
			Panicked: () => "panicked",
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

## Ubiquitous language

The package's terms, from _realm_ and _Nun_ to _envelope_ and _edge_, are
defined in its [glossary](./docs/glossary.md).

## API

| Export                                                | Does                                                                                                      |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `channel<T, E = never>({ panics })`                   | a new node as `{ sender, receiver }`; `E = never` is a stream that can't fail                             |
| `sender.send(value)`, `.done()`, `.fail(error)`       | deliver `Next`, `Done` or `Failed`; `Ok`, or `Err(terminal)` once the node is closed                      |
| `sender.close()`, `receiver.close()`                  | end that view's lifetime, delivering `Closed({ by })`; idempotent                                         |
| `receiver.subscribe(observer)`                        | a `Subscription`; the observer hears every signal from now on                                             |
| `subscription.status()`, `.close()`                   | `Active`, `Ended(terminal)` or `Unsubscribed`; stop hearing                                               |
| `for await (const signal of receiver)`                | the async edge: every signal, the terminal last; `break` unsubscribes                                     |
| `.map(f)`, `.filter(p)`                               | map values, keep values; terminals pass through                                                           |
| `.merge(...others)`                                   | fan-in, unioning the arms' values and errors; ends with the last arm's terminal, or at once on a `Failed` |
| `.debounce({ delay, scheduler })`                     | the last value of each burst, once the source is quiet                                                    |
| `.let(fn)`, `stamp({ scheduler })`, `.unwrap()`       | apply a userland combinator; wrap payloads in envelopes, and unwrap them                                  |
| `realScheduler()`, `new VirtualScheduler()`, `.run()` | the runtime's clock and timers; a virtual clock that plays a timeline synchronously                       |
| `Signal`, `SubscriptionStatus`                        | enums structured like `Option`: constructors, predicates, accessors, unwraps, main/mini                   |

Every combinator also has a tree-shakable form: `@sekhmet/nun/receiver/mini`
exports `map(receiver, f)` and the rest as free functions, and
`@sekhmet/nun/signal/mini` and `@sekhmet/nun/status/mini` do the same for the
enums.

## Design record

The package's
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/nun.md)
keeps the owner's decisions, the choices made while prototyping, and what is
deferred.

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/LICENSE.md).
