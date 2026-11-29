# @sekhmet/breaker

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#103](https://github.com/ben-laird/sekhmet/issues/103).

A circuit breaker: it stops calling a dependency that keeps failing, waits,
then lets one trial through to probe it again. It is a machine
(`@sekhmet/machine`) with three states, its rules and clock are parameters,
and `breaker.guard(…)` wraps an `@sekhmet/issue` `Recovery`.

## Example

```ts
import { union } from "@sekhmet/enum/core/mini";
import { FailedOpen } from "@sekhmet/enum/failure-mode/mini";
import { Recovery } from "@sekhmet/issue/recovery/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import { Err, Ok } from "@sekhmet/panic/outcome/mini";
import { resolved } from "@sekhmet/vow/mini";
import { Breaker, consecutiveFailures, cooldown } from "@sekhmet/breaker";
import { assert, assertEquals } from "@std/assert";

let now = 0; // a fake clock: no real timers
let healthy = false;
const breaker = new Breaker({
	clock: () => now,
	panics: definePanicRuntime(),
	trips: consecutiveFailures(2),
	probes: cooldown(1_000),
});

const fetchPrice = new Recovery((sku: string) => {
	return resolved(healthy ? Ok(42) : Err(`price service down: ${sku}`));
});
const price = breaker.guard({
	recovery: fetchPrice,
	whenOpen: () => FailedOpen(40), // a cached price while the breaker is open
});

await price.run("apple").wait(); // a main Vow
await price.run("apple").wait();
const opened = breaker.state();
assert(opened.isOpen()); // a main BreakerState
assertEquals(union(opened), 0); // opened at time 0

// While open, the service is not called: the stand-in answers
assertEquals((await price.run("apple").wait()).unwrapOr(0), 40);

// After the cooldown, one call runs as the trial, and its success closes it
healthy = true;
now = 1_000;
assertEquals((await price.run("apple").wait()).unwrapOr(0), 42);
assert(breaker.isClosed());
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
