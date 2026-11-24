# @sekhmet/nun

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#113](https://github.com/ben-laird/sekhmet/issues/113).

Synchronous push streams inside one realm. One kernel node, the _Nun_, holds
its observers and delivers to them synchronously, in order. Users never see
the node: they see a `Sender`, which only sends, and a `Receiver`, which only
receives.

## Example

```ts
import { match } from "@sekhmet/enum/core/mini";
import { Closed, Next, type Signal } from "@sekhmet/nun/signal";
import { assertEquals } from "@std/assert";

const describe = (signal: Signal<number>): string =>
	match(signal)({
		Next: (value) => `next ${value}`,
		Done: () => "done",
		Failed: (error) => `failed: ${String(error)}`,
		Closed: ({ by }) => `closed by ${by}`,
	});

assertEquals(describe(Next(1)), "next 1");
assertEquals(describe(Closed({ by: "sender" })), "closed by sender");
```

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/nun/LICENSE.md).
