# @sekhmet/sync

> **Prototype, unpublished** (`"publish": false`). The API may change
> before it is released.

Concurrency primitives on `@sekhmet/lifetime`, in any JavaScript runtime.
Every guard is a `Lifetime`, so `using` gives it back when the scope exits,
even on a panic.

- **`Semaphore`:** `n` permits and a FIFO-fair wait queue. `acquire` returns
  a `Vow` of an `Acquisition`, `Acquired(permit)` or `Cancelled(reason)`
  through an optional `DispatchSignal`; `tryAcquire` returns an `Option`.
- **`Pool`:** a pool of lifetime `Resource`s, started lazily up to a max
  size and reused when idle, on a `Semaphore`. `checkout` returns a `Vow`
  of a `Checkout`: `CheckedOut(guard)`, `Cancelled(reason)`,
  `Refused(cause)` once the pool's lifetime is ending, or `Panicked` when
  starting a resource panicked. Ending the pool's lifetime tears every
  resource down, newest first.

## Example

```ts
import { Resource } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import { Pool } from "@sekhmet/sync";
import { wait } from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";

const log: string[] = [];
const database = new Resource<string, { readonly url: string }, string>({
	init: (url) => {
		log.push("connect");
		return { url };
	},
	deinit: (_connection, cause) => void log.push(`disconnect: ${cause}`),
});
const pool = new Pool({
	resource: database,
	input: "postgres://localhost",
	max: 2,
	panics: definePanicRuntime(),
	disposeCause: "returned",
});

async function query(): Promise<void> {
	using connection = (await wait(pool.checkout())).expectCheckedOut(
		"the pool is open",
	);
	connection.with((conn) => log.push(`query ${conn.url}`));
}

await query();
await query();
await pool.lifetime.end("shutdown").wait();

assertEquals(log, [
	"connect",
	"query postgres://localhost",
	"query postgres://localhost",
	"disconnect: shutdown",
]);
```

## API

| Export                                                              | Does                                                                                               |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `new Semaphore<C>({ permits, panics, disposeCause })`               | `permits` permits, handed out first come, first served                                             |
| `semaphore.acquire({ signal? })`                                    | a `Vow` of `Acquired(permit)`, or `Cancelled(reason)` when `signal` dispatches                     |
| `semaphore.tryAcquire()`                                            | `Some(permit)` when one is free and nobody waits, else `None`                                      |
| `semaphore.available()`, `semaphore.waiting()`                      | free permits, and queued waits                                                                     |
| `Permit<C>`                                                         | a `Lifetime<undefined, C>`: ending it gives the permit back                                        |
| `new Pool<I, T, C>({ resource, input, max, panics, disposeCause })` | a lazy pool of `resource`'s values, at most `max` at once                                          |
| `pool.checkout({ signal? })`                                        | a `Vow` of `CheckedOut(guard)`, `Cancelled`, `Refused` or `Panicked`                               |
| `pool.lifetime`                                                     | the pool's own `Lifetime`: end it (or its owner) to shut the pool down                             |
| `pool.size()`, `pool.idle()`                                        | resources that exist, and those idle                                                               |
| `Acquisition`, `Checkout`                                           | the result enums; constructors and free functions on `./acquisition` and `./checkout` (and `mini`) |

## Learn more

- **Tutorial:** [Getting started](./docs/getting-started.md) limits
  concurrent work with a semaphore, adds a timeout, then pools database
  connections and shuts the pool down.
- **Design record:** the decisions behind fairness, cancellation, guards
  and shutdown are in
  [docs/decisions/sync.md](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/sync.md).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/sync/LICENSE.md).
