# @sekhmet/breaker

> **Prototype.** Unpublished (`"publish": false`) while its design settles in
> [#103](https://github.com/ben-laird/sekhmet/issues/103).

A circuit breaker: it stops calling a dependency that keeps failing, waits,
then lets one trial through to probe it again. It is a machine
(`@sekhmet/machine`) with three states, its rules and clock are parameters,
and `breaker.guard(…)` wraps a `Recovery`: a typed repair, sync or async,
`(value: T) => Vow<Outcome<Result<R, E>>>`, with combinators (`or`,
`orElse`, `firstOf`, `retry`, `when`, `fromPromise`). `Recovery` lives
here, at `@sekhmet/breaker/recovery` and `…/recovery/mini`, until
`@sekhmet/effect`'s `Effect` covers it; the
[recoveries guide](./docs/recovery.md) shows how to build one.

## Example

A guard wraps the call to a dependency, here a price service. Every call
the breaker lets through runs it, and the guard reports how it went: an
`Ok(Ok(residue))` counts as a success, an `Ok(Err(error))` or a panic as a
failure. Once the trip
rule says the failures in a row are too many, the breaker opens and turns
calls away without running them. The guard's open-state policy,
`whenOpen`, answers each one: `FailedOpen(standIn)` settles it
`Ok(Ok(standIn))`, so the caller goes on, and `failClosed` blocks it,
settling it `Ok(Err(Blocked(turnaway)))`. After the cooldown, the probe rule lets one call
through as the trial, and its result closes the breaker or opens it again.

```ts
import { FailedOpen } from "@sekhmet/enum/failure-mode";
import { Recovery } from "@sekhmet/breaker/recovery";
import { definePanicRuntime } from "@sekhmet/panic";
import * as result from "@sekhmet/enum/result";
import { Ok } from "@sekhmet/panic/outcome";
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
	if (!healthy) {
		return resolved(
			Ok(result.Err<number, string>(`price service down: ${sku}`)),
		);
	}
	return resolved(Ok(result.Ok<number, string>(LIVE_PRICE)));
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
	(await price.run("apple").wait()).unwrap().unwrapOr(0),
	CACHED_PRICE,
	"a call turned away should be answered with the cached price",
);

// After the cooldown, one call runs as the trial, and its success closes it.
healthy = true;
now = COOLDOWN_MS;

assertEquals(
	(await price.run("apple").wait()).unwrap().unwrapOr(0),
	LIVE_PRICE,
	"the trial should reach the service and get its price",
);

assert(breaker.isClosed(), "a successful trial should close the breaker");
```

## Ubiquitous language

The package's terms (breaker, closed, era, open, half open, snapshot,
recovery, residue, repair, trip rule, probe rule, clock, guard, admission,
event, trial, release, turnaway, open-state policy and guard error) are
defined in its
[glossary](./docs/glossary.md), along with why "open" means opposite things
in two of them; the terms Sekhmet's packages share are in the
[root glossary](../../docs/glossary.md).

`Recovery` and the enums, which are structured like `Option` and
`Result`, each have a tree-shakable `…/mini` path (the class, its
constructors, and its functions) and a main path, whose class adds them as
methods. The root export hands out the
main forms.

## Design record

The open questions and the first choice made on each are in the
[decision record](https://github.com/ben-laird/sekhmet/blob/main/docs/decisions/breaker.md).

## License

MIT. See
[LICENSE.md](https://github.com/ben-laird/sekhmet/blob/main/packages/breaker/LICENSE.md).
