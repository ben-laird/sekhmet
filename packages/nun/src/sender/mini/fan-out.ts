/**
 * Mini's `fanOut`: one sender that sends each value to several.
 *
 * @module
 */

import type { Ending } from "@/src/ending/mini/core.ts";
import { AUDIENCE, PANICS, PLACE } from "@/src/kernel/nun.ts";
import { miniAudience } from "@/src/receiver/mini/node.ts";
import { derivedDeliver, fanningOut } from "./derive.ts";
import { reachOf } from "./reach.ts";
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
 * - **Its audience** sums its live targets', since it describes where the
 *   fan-out's sends would go: `observers()` is the sum of theirs, and its
 *   presence stream hears each change with the sum it leaves. A dropped
 *   target leaves the sum, and the stream hears `Left` with the sum left.
 *   Once the fan-out ends (its last target dropped, or it was closed or
 *   done), it counts nobody, and its presence stream hears a last
 *   `Left({ count: 0 })` if its count was above 0, then ends, as a closed
 *   receiver's does. It also ends once every target's has.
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
	const reach = reachOf({
		audiences: all.map((target) => target[AUDIENCE]),
		place: self[AUDIENCE][PLACE],
	});
	const view: Sender<T> = new Sender<T>({
		deliver: derivedDeliver<T, Ending>({
			pass: fanningOut({
				sends: all.map((target) => (value: T) => target.send(value)),
				reach,
			}),
			close: () => view.close(),
			reach,
		}),
		audience: miniAudience({ census: reach.census, panics }),
		panics,
	});
	return view;
}
