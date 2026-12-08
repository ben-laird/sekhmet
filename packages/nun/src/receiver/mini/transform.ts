/**
 * Value-by-value combinators: `map` and `filter`.
 *
 * @module
 */

import { isolate, union } from "@sekhmet/enum/core/mini";
import { getStructParams } from "@sekhmet/primordials/struct";
import { map as mapSignal } from "@/src/signal/mini/transform.ts";
import type { Receiver } from "./core.ts";
import { lift } from "./node.ts";

/**
 * Maps each value, and passes the end through. A mapping that throws is a
 * bug: the panic is reported once, the output stops hearing `self`, and
 * its subscribers hear `Ended(Panicked(payload))`. `self` and its other
 * subscribers flow on.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template U The type of the mapped values
 * @param self The receiver
 * @param mapping Maps each value
 * @returns A receiver of the mapped values
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, map, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { inspect } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(map(receiver, (n) => n * 2), (signal) => {
 * 	inspect(signal, (n) => void heard.push(n));
 * });
 *
 * sender.send(21);
 * assertEquals(heard, [42]);
 * ```
 */
export function map<T, R, U>(
	self: Receiver<T, R>,
	mapping: (value: T) => U,
): Receiver<U, R> {
	return lift<T, U, R>({
		source: self,
		closed: getStructParams(self).closed,
		step: ({ node }) => {
			return {
				observer: (signal) => {
					node.deliver(mapSignal(signal, mapping));
				},
			};
		},
	});
}

/**
 * Passes only the values that satisfy a type-guard predicate, narrowed to
 * the type it guards, and passes the end through. A predicate that throws
 * ends the output with `Ended(Panicked(payload))`, as `map` does.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @template U The type the predicate guards
 * @param self The receiver
 * @param predicate Tests each value
 * @returns A receiver of the values that pass
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, filter, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { inspect } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number | string>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(filter(receiver, (v): v is number => typeof v === "number"), (signal) => {
 * 	inspect(signal, (n) => void heard.push(n));
 * });
 *
 * sender.send("a");
 * sender.send(1);
 * assertEquals(heard, [1]);
 * ```
 */
export function filter<T, R, U extends T>(
	self: Receiver<T, R>,
	predicate: (value: T) => value is U,
): Receiver<U, R>;
/**
 * Passes only the values that satisfy a predicate, and passes the end
 * through. A predicate that throws ends the output with
 * `Ended(Panicked(payload))`, as `map` does.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver
 * @param predicate Tests each value
 * @returns A receiver of the values that pass
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel, filter, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { inspect } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(filter(receiver, (n) => n > 1), (signal) => {
 * 	inspect(signal, (n) => void heard.push(n));
 * });
 *
 * for (const n of [1, 2, 3]) sender.send(n);
 * assertEquals(heard, [2, 3]);
 * ```
 */
export function filter<T, R>(
	self: Receiver<T, R>,
	predicate: (value: T) => boolean,
): Receiver<T, R>;
export function filter<T, R>(
	self: Receiver<T, R>,
	predicate: (value: T) => boolean,
): Receiver<T, R> {
	return lift<T, T, R>({
		source: self,
		closed: getStructParams(self).closed,
		step: ({ node }) => {
			return {
				observer: (signal) => {
					if (!isolate(signal, "Next") || predicate(union(signal))) {
						node.deliver(signal);
					}
				},
			};
		},
	});
}
