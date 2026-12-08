/**
 * Transforming a receiver's values: `map` and `filter`.
 *
 * @module
 */

import { isolate, union } from "@sekhmet/enum/core/mini";
import { map as mapSignal } from "@/src/signal/mini/transform.ts";
import type { Receiver } from "./core.ts";
import { lift } from "./node.ts";

/**
 * Maps each value; every terminal passes through unchanged, `Closed`'s
 * `by` included. A mapping that throws is a panic: it is reported once,
 * through the runtime's hook, and ends the mapped receiver's stream with
 * `Panicked`, while the source and its other subscribers flow on.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @template U The type of the mapped values
 * @param self The source
 * @param mapping Maps each value
 * @returns A receiver of the mapped values
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { map, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { isNext, unwrapNext } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: string[] = [];
 * subscribe(map(receiver, (n) => `#${n}`), (signal) => {
 * 	if (isNext(signal)) heard.push(unwrapNext(signal));
 * });
 *
 * sender.send(1);
 * assertEquals(heard, ["#1"]);
 * ```
 */
export function map<T, E, U>(
	self: Receiver<T, E>,
	mapping: (value: T) => U,
): Receiver<U, E> {
	return lift<T, U, E>({
		source: self,
		step: (node) => {
			return {
				observer: (signal) => {
					node.deliver(mapSignal(signal, mapping));
				},
			};
		},
	});
}

/**
 * Keeps the values a predicate holds for; every terminal passes through.
 * A type-guard predicate narrows the values' type. A predicate that throws
 * is a panic, as a throwing mapping is in {@linkcode map}: reported once,
 * it ends the filtered receiver's stream with `Panicked`.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @template U The type a type-guard predicate guards
 * @param self The source
 * @param predicate Tests each value
 * @returns A receiver of the values kept
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { filter, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { isNext, unwrapNext } from "@sekhmet/nun/signal/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(filter(receiver, (n) => n % 2 === 0), (signal) => {
 * 	if (isNext(signal)) heard.push(unwrapNext(signal));
 * });
 *
 * for (const n of [1, 2, 3, 4]) sender.send(n);
 * assertEquals(heard, [2, 4]);
 * ```
 */
export function filter<T, E, U extends T>(
	self: Receiver<T, E>,
	predicate: (value: T) => value is U,
): Receiver<U, E>;
/**
 * Keeps the values a boolean predicate holds for; every terminal passes
 * through.
 *
 * @template T The type of the values
 * @template E The type of the error a failure holds
 * @param self The source
 * @param predicate Tests each value
 * @returns A receiver of the values kept
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { channel } from "@sekhmet/nun/channel";
 * import { filter, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<string>({ panics: definePanicRuntime() });
 * let count = 0;
 * subscribe(filter(receiver, (text) => text.length >= 2), () => {
 * 	count += 1;
 * });
 *
 * sender.send("r");
 * sender.send("re");
 * assertEquals(count, 1);
 * ```
 */
export function filter<T, E>(
	self: Receiver<T, E>,
	predicate: (value: T) => boolean,
): Receiver<T, E>;
export function filter<T, E>(
	self: Receiver<T, E>,
	predicate: (value: T) => boolean,
): Receiver<T, E> {
	return lift<T, T, E>({
		source: self,
		step: (node) => {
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
