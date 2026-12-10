/**
 * Mini's `fanOut`: one sender that sends each value to several.
 *
 * @module
 */

import type { Ending } from "@/src/ending/mini/core.ts";
import { AUDIENCE, PANICS } from "@/src/kernel/nun.ts";
import { miniAudience } from "@/src/receiver/mini/node.ts";
import { derivedDeliver, fanningOut, summedCensus } from "./derive.ts";
import { Sender } from "./sender.ts";

/**
 * A sender that sends each value to `self` and every target, in that
 * order: a log and a metrics sink fed by one producer.
 *
 * - **A target that refuses has ended for good** (its stream ended), so the
 *   fan-out drops it. A send is `Ok` while at least one target took the
 *   value.
 * - **When the last target goes, the fan-out has ended:** that send and
 *   every later one are refused with that last target's `Ending`.
 * - **Its own `Lifetime`.** Its `done()` and `close()` end only the
 *   fan-out, and refuse its later sends with that `Ending`; its targets go
 *   on. It writes to them and owns none.
 * - **Its audience** sums its targets': `observers()` is the sum of
 *   theirs, and its presence stream hears each change with the sum it
 *   leaves, and ends once every target's has. A target the fan-out dropped
 *   is still counted: its stream has ended, so a channel's sender counts
 *   nobody.
 *
 * Its lifetime runs under `self`'s panic runtime.
 *
 * @template T The type of the values
 * @param self The first target
 * @param targets The other targets
 * @returns A sender to every target
 *
 * @example
 * ```ts
 * import { isOk, unwrapErr } from "@sekhmet/enum/result/mini";
 * import { Done } from "@sekhmet/nun/ending/mini";
 * import { channel } from "@sekhmet/nun/receiver/mini";
 * import { fanOut } from "@sekhmet/nun/sender/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * const log = channel<string>({ panics });
 * const metrics = channel<string>({ panics });
 * const both = fanOut(log.sender, [metrics.sender]);
 *
 * metrics.sender.done();
 * assertEquals(isOk(both.send("still logged")), true);
 * log.sender.done();
 * assertEquals(unwrapErr(both.send("lost")), Done());
 * ```
 */
export function fanOut<T>(
	self: Sender<T>,
	targets: readonly Sender<T>[],
): Sender<T> {
	const panics = self[PANICS];
	const all = [self, ...targets];
	const view: Sender<T> = new Sender<T>({
		deliver: derivedDeliver<T, Ending>({
			pass: fanningOut({
				sends: all.map((target) => (value: T) => target.send(value)),
			}),
			close: () => view.close(),
		}),
		audience: miniAudience({
			census: summedCensus({
				audiences: all.map((target) => target[AUDIENCE]),
			}),
			panics,
		}),
		panics,
	});
	return view;
}
