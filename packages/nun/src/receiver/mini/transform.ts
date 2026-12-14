/**
 * Value-by-value combinators: `map` and `filter`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Receiver } from "./core.ts";
import { operator } from "./operator.ts";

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
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(map(receiver, (n) => n * 2), (signal) => {
 * 	match(signal)({
 * 		Next: (n) => void heard.push(n),
 * 		Ended: () => undefined,
 * 	});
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
	return operator<T, R, U>({
		source: self,
		label: "map",
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => sink.send(mapping(value)),
						Ended: sink.forward,
					});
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
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number | string>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(filter(receiver, (v): v is number => typeof v === "number"), (signal) => {
 * 	match(signal)({
 * 		Next: (n) => void heard.push(n),
 * 		Ended: () => undefined,
 * 	});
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
 * import { match } from "@sekhmet/enum/core/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(filter(receiver, (n) => n > 1), (signal) => {
 * 	match(signal)({
 * 		Next: (n) => void heard.push(n),
 * 		Ended: () => undefined,
 * 	});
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
	return operator<T, R, T>({
		source: self,
		label: "filter",
		start: (sink) => {
			return {
				observer: (signal) => {
					match(signal)({
						Next: (value) => {
							if (predicate(value)) sink.send(value);
						},
						Ended: sink.forward,
					});
				},
			};
		},
	});
}
