/**
 * Mini's sender combinators that reshape what a sender takes: `preprocess`
 * (a contramap) and `filter`. Each hands out a derived sender, its own
 * `Lifetime`, whose `done()` and `close()` end only that view.
 *
 * @module
 */

import type { Ending } from "@/src/ending/mini/core.ts";
import { AUDIENCE, PANICS, PLACE } from "@/src/kernel/nun.ts";
import { miniAudience } from "@/src/receiver/mini/node.ts";
import { derivedDeliver, filtering, preprocessing } from "./derive.ts";
import { reachOf } from "./reach.ts";
import { Sender } from "./sender.ts";

/**
 * A sender of `U` that runs `f` on each value before sending it to `self`:
 * a contramap, turning a `Sender<T>` into a `Sender<U>` given `U → T`. An
 * island writes its own events onto a wider bus with it.
 *
 * The derived sender is its own `Lifetime`, a narrower capability than
 * `self`: its `done()` and `close()` end only the view, and refuse its
 * later sends with that `Ending`, while `self`'s stream goes on for every
 * other writer. Only a holder of `self` can end the stream.
 *
 * - **Refusals.** A send returns what `self` returns. Once `self` refuses
 *   (its stream has ended for good), the view keeps that `Ending` and
 *   refuses every later send and `done()` with it.
 * - **A throwing `f`** runs under `self`'s panic runtime: the throw is
 *   reported once, the view closes itself, and that send and every later
 *   one are refused with `Closed({ by: "sender" })`. `self` is untouched.
 * - **Its audience** counts `self`'s while the view is live, since it
 *   describes where the view's sends would go. Once the view has ended
 *   (closed, done, panicked, or keeping a refusal of `self`'s), it counts
 *   nobody, and its presence stream hears a last `Left({ count: 0 })` if
 *   its count was above 0, then ends, as a closed receiver's does.
 *
 * @template T The type of the values `self` sends
 * @template U The type of the values the derived sender takes
 * @param self The sender to write to
 * @param f Turns each value into one `self` sends
 * @returns A sender of `U`
 *
 * @example
 * ```ts
 * import { isOk } from "@sekhmet/enum/result/mini";
 * import { isNext, unwrap } from "@sekhmet/nun/signal/mini";
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { preprocess } from "@sekhmet/nun/sender/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(receiver, (signal) => {
 * 	if (isNext(signal)) heard.push(unwrap(signal));
 * });
 *
 * const words = preprocess(sender, (word: string) => word.length);
 * words.send("hello");
 * words.close();
 * assertEquals(isOk(sender.send(1)), true);
 * assertEquals(heard, [5, 1]);
 * ```
 */
export function preprocess<T, U>(
	self: Sender<T>,
	f: (value: U) => T,
): Sender<U> {
	const panics = self[PANICS];
	const reach = reachOf({
		audiences: [self[AUDIENCE]],
		place: self[AUDIENCE][PLACE],
	});
	const view: Sender<U> = new Sender<U>({
		deliver: derivedDeliver<U, Ending>({
			pass: preprocessing({ panics, f, send: (value) => self.send(value) }),
			close: () => view.close(),
			reach,
		}),
		audience: miniAudience({ census: reach.census, panics }),
		panics,
	});
	return view;
}

/**
 * A sender that sends to `self` only the values a predicate keeps. A value
 * it drops is still `Ok`: the sender took it and chose not to pass it on,
 * so `Err` still means only that the sender has ended.
 *
 * The derived sender is its own `Lifetime`, as `preprocess`'s is: its
 * `done()` and `close()` end only the view, and `self`'s stream goes on.
 * Once `self` refuses, the view keeps that `Ending` and refuses with it. A
 * throwing predicate runs under `self`'s panic runtime, as `preprocess`'s
 * `f` does: the throw is reported once, and the view closes itself. Its
 * audience counts `self`'s while the view is live, and nobody once it has
 * ended, as `preprocess`'s does.
 *
 * @template T The type of the values
 * @param self The sender to write to
 * @param predicate Keeps a value by returning `true`
 * @returns A sender of the same values
 *
 * @example
 * ```ts
 * import { isOk } from "@sekhmet/enum/result/mini";
 * import { isNext, unwrap } from "@sekhmet/nun/signal/mini";
 * import { channel, subscribe } from "@sekhmet/nun/receiver/mini";
 * import { filter } from "@sekhmet/nun/sender/mini";
 * import { definePanicRuntime } from "@sekhmet/panic/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const heard: number[] = [];
 * subscribe(receiver, (signal) => {
 * 	if (isNext(signal)) heard.push(unwrap(signal));
 * });
 *
 * const evens = filter(sender, (n) => n % 2 === 0);
 * assertEquals(isOk(evens.send(1)), true);
 * evens.send(2);
 * assertEquals(heard, [2]);
 * ```
 */
export function filter<T>(
	self: Sender<T>,
	predicate: (value: T) => boolean,
): Sender<T> {
	const panics = self[PANICS];
	const reach = reachOf({
		audiences: [self[AUDIENCE]],
		place: self[AUDIENCE][PLACE],
	});
	const view: Sender<T> = new Sender<T>({
		deliver: derivedDeliver<T, Ending>({
			pass: filtering({
				panics,
				predicate,
				send: (value) => self.send(value),
			}),
			close: () => view.close(),
			reach,
		}),
		audience: miniAudience({ census: reach.census, panics }),
		panics,
	});
	return view;
}
