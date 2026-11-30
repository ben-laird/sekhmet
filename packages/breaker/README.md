# @sekhmet/breaker

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#103](https://github.com/ben-laird/sekhmet/issues/103).

A circuit breaker: it stops calling a dependency that keeps failing, waits,
then lets one trial through to probe it again. It is a machine
(`@sekhmet/machine`) with three states, its rules and clock are parameters,
and `breaker.guard(…)` wraps an `@sekhmet/issue` `Recovery`.

## Example

A guard wraps the call to a dependency, here a price service. Every call
the breaker lets through runs it, and the guard reports how it went: an
`Ok` counts as a success, an `Err` or a panic as a failure. Once the trip
rule says the failures in a row are too many, the breaker opens and turns
calls away without running them. The guard's open-state policy,
`whenOpen`, answers each one: `FailedOpen(standIn)` settles it `Ok` with the
stand-in, so the caller goes on, and `failClosed` blocks it, settling it
`Err(Blocked(turnaway))`. After the cooldown, the probe rule lets one call
through as the trial, and its result closes the breaker or opens it again.

```ts
import { FailedOpen } from "@sekhmet/enum/failure-mode";
import { Recovery } from "@sekhmet/issue/recovery";
import { definePanicRuntime } from "@sekhmet/panic";
import { Err, Ok } from "@sekhmet/panic/outcome";
import { resolved } from "@sekhmet/vow";
import { Breaker, consecutiveFailures, cooldown } from "@sekhmet/breaker";
import { assert, assertEquals } from "@std/assert";

/** How many failures in a row open the breaker. */
const THRESHOLD = 2;

/** How long the breaker stays open before it lets a trial through. */
const COOLDOWN_MS = 1_000;

/** The price the service answers with once it is back. */
const LIVE_PRICE = 42;

/** The cached price a turned-away call is answered with. */
const CACHED_PRICE = 40;

let now = 0; // a fake clock: no real timers
let healthy = false;
const breaker = new Breaker({
	clock: () => now,
	panics: definePanicRuntime(),
	trips: consecutiveFailures(THRESHOLD),
	probes: cooldown(COOLDOWN_MS),
});

// The call the guard wraps: it fails while the service is down.
const fetchPrice = new Recovery((sku: string) => {
	return resolved(healthy ? Ok(LIVE_PRICE) : Err(`price service down: ${sku}`));
});
const price = breaker.guard({
	recovery: fetchPrice,
	whenOpen: () => FailedOpen(CACHED_PRICE),
});

// Two failures in a row trip the breaker, at time 0.
await price.run("apple").wait();
await price.run("apple").wait();

assertEquals(
	breaker.state().unwrapOpen(),
	0,
	"the second failure in a row should open the breaker at time 0",
);

// While open, the service is not called: the stand-in answers.
assertEquals(
	(await price.run("apple").wait()).unwrapOr(0),
	CACHED_PRICE,
	"a call turned away should be answered with the cached price",
);

// After the cooldown, one call runs as the trial, and its success closes it.
healthy = true;
now = COOLDOWN_MS;

assertEquals(
	(await price.run("apple").wait()).unwrapOr(0),
	LIVE_PRICE,
	"the trial should reach the service and get its price",
);

assert(breaker.isClosed(), "a successful trial should close the breaker");
```
## Ubiquitous language

| Term                  | Meaning                                                                                                                      | In code                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Breaker**           | The handle that guards calls to a dependency; its predicates are booleans                                                    | `Breaker`                                                                                                 |
| **Closed**            | Calls go through; failures in a row are counted, in the current era                                                          | `Closed({ failures, era })`                                                                               |
| **Era**               | The machine generation a breaker closed at; a result admitted before it doesn't count                                        | `ClosedCount["era"]`                                                                                      |
| **Open**              | Calls are turned away until the probe rule allows a trial (an open breaker _blocks_, the electrical sense)                   | `Open(since)`                                                                                             |
| **Half open**         | One trial at a time probes the dependency; its result closes or reopens the breaker                                          | `HalfOpen(trials)`                                                                                        |
| **Snapshot**          | The state at one moment, to narrow; it never changes                                                                         | `BreakerState` (`@sekhmet/breaker/state`), `state()`                                                      |
| **Trip rule**         | Should `Closed` open, after a failure?                                                                                       | `TripRule`, `consecutiveFailures(n)`                                                                      |
| **Probe rule**        | May `Open` let a trial through now?                                                                                          | `ProbeRule`, `cooldown(ms)`                                                                               |
| **Clock**             | The time now; a parameter, never `Date.now()`                                                                                | `Clock`                                                                                                   |
| **Admission**         | How a call got through (closed, or as the trial) and at which machine generation; its result carries it                      | `Admission`: `{ through, generation }`                                                                    |
| **Event**             | What the breaker's machine is sent: a call's result, a probe, a trial or a release; each constructor returns its own variant | `BreakerEvent` (`@sekhmet/breaker/event`): `success(a)`, `failure(a)`, `probe()`, `trial()`, `release(a)` |
| **Trial**             | The one call a half-open breaker lets through                                                                                | `trial()`                                                                                                 |
| **Release**           | Frees the trial slot of a call whose result panicked while being reported (a clock or rule that threw); reads neither        | `release(admitted)`                                                                                       |
| **Turnaway**          | A call the breaker would not let through, and why                                                                            | `Turnaway`                                                                                                |
| **Open-state policy** | What a guard answers a turnaway with: a stand-in of the residue's own type (`FailedOpen`) or a block (`FailedClosed`)        | `OpenPolicy`, `failClosed`                                                                                |
| **Guard error**       | How a guarded call failed: its own error, or blocked                                                                         | `GuardError` (`@sekhmet/breaker/guard-error`): `Failed(e)`, `Blocked(c)`                                  |

Its enums are structured like `Option` and `Result`: each has a
tree-shakable `…/mini` path (the class, its constructors, and its
predicates, accessors, unwraps and transforms as functions) and a main
path, whose class adds them as methods. The root export hands out the
main forms.

**"Open" means opposite things in two terms, and both are kept.** An open
_breaker_ blocks calls. Failing _open_ (`FailedOpen`, from
`@sekhmet/enum/failure-mode`) lets the caller through, here with a stand-in
residue.

## Design record

The open questions and the first choice made on each are in the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/breaker.md).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/breaker/LICENSE.md).
