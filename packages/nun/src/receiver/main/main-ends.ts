/**
 * Internal: how main's `Receiver.fromMini` views a mini receiver with its
 * ends made main. The generated `Receiver` reads `fromMini`'s overloads
 * from {@linkcode withMainEnds} (gen-main's `fromMini`). The package never
 * exports this module.
 *
 * @module
 */

import { map as mapOption } from "@sekhmet/enum/option/mini";
import { Result } from "@sekhmet/enum/result";
import { Result as MiniResult } from "@sekhmet/enum/result/mini";
import {
	isOk,
	Ok,
	type Outcome,
	unwrap as unwrapOutcome,
} from "@sekhmet/panic/outcome/mini";
import { Ending } from "@/src/ending/main/mod.ts";
import { Ending as MiniEnding } from "@/src/ending/mini/core.ts";
import { frozen, openReceiver, receiverParams } from "@/src/kernel/seal.ts";
import type { Receiver as MiniReceiver } from "@/src/receiver/mini/mod.ts";
import {
	Ended,
	isEnded,
	type Signal,
	unwrapEnded,
} from "@/src/signal/mini/mod.ts";
import { Receiver } from "./receiver.ts";

/**
 * Views a mini `Receiver` as a main `Receiver` whose ends are main
 * values, so a receiver built with mini meets main code with no operator
 * in between; a main receiver comes back as it is. The view shares the
 * receiver's state: its lifetime, its audience and its subscriptions'
 * presence are the mini receiver's own.
 *
 * Its ends convert per value, as they pass: every mini `Ending` comes out a
 * main `Ending`, and every mini `Result` a main `Result`, whose `Ok`'s mini
 * `Ending` comes out main too. That includes a `Result` end of your own,
 * not only `failFast`'s; a main value is a mini one too, so its type still
 * holds. Any other end passes through unchanged, and so does an end that
 * is already main. Values are untouched.
 *
 * Its first overload takes a main receiver, which comes back with its type
 * as it is: a main receiver's ends are main already.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver to view
 * @returns A main `Receiver` over `self`'s node, handing out main ends
 * @example
 * ```ts
 * import { Ending } from "@sekhmet/nun/ending";
 * import { Receiver } from "@sekhmet/nun/receiver";
 * import { channel } from "@sekhmet/nun/receiver/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { assert } from "@std/assert";
 *
 * const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });
 * const ends: Ending[] = [];
 * Receiver.fromMini(receiver).subscribe((signal) => {
 * 	signal.ended().inspect((outcome) => void ends.push(outcome.unwrap()));
 * });
 *
 * sender.done();
 * assert(ends[0] instanceof Ending, "the end should be a main Ending");
 * assert(ends[0].isDone(), "the end should be Done");
 * ```
 */
export function withMainEnds<T, R = Ending>(
	self: Receiver<T, R>,
): Receiver<T, R>;
/**
 * Views a mini receiver of `Ending`s as main: its ends come out main
 * `Ending`s.
 *
 * @template T The type of the values
 * @param self The receiver to view
 * @returns A main `Receiver` ending with main `Ending`s
 */
export function withMainEnds<T>(
	self: MiniReceiver<T, MiniEnding>,
): Receiver<T, Ending>;
/**
 * Views a mini receiver of `Result` ends as main (`failFast`'s): its ends
 * come out main `Result`s, whose `Ok`'s `Ending` is main.
 *
 * @template T The type of the values
 * @template E The type of the error
 * @param self The receiver to view
 * @returns A main `Receiver` ending with main `Result`s of main `Ending`s
 */
export function withMainEnds<T, E>(
	self: MiniReceiver<T, MiniResult<MiniEnding, E>>,
): Receiver<T, Result<Ending, E>>;
/**
 * Views any other mini receiver as main, its end type as it is; a mini
 * `Ending` or `Result` end still comes out main at runtime, a main value
 * being a mini one too.
 *
 * @template T The type of the values
 * @template R The type of the end
 * @param self The receiver to view
 * @returns A main `Receiver` over `self`'s node
 */
export function withMainEnds<T, R = Ending>(
	self: MiniReceiver<T, R>,
): Receiver<T, R>;
export function withMainEnds<T, R>(self: MiniReceiver<T, R>): Receiver<T, R> {
	if (self instanceof Receiver) return self;

	const kernel = openReceiver(self);
	const { observe } = kernel;
	return frozen(
		new Receiver<T, R>(
			receiverParams({
				...kernel,
				observe: ({ observer, into }) => {
					return observe({
						into,
						observer: (signal) => void observer(withMainEnd(signal)),
					});
				},
				closed: mapOption(kernel.closed, toMainEnd),
			}),
		),
	);
}

/** A signal with its end made main; a `Next`, or an end already main, as is. */
function withMainEnd<T, R>(signal: Signal<T, R>): Signal<T, R> {
	if (!isEnded(signal)) return signal;

	const outcome: Outcome<R> = unwrapEnded(signal);
	if (!isOk(outcome)) return signal;

	const end = unwrapOutcome(outcome);
	const converted = toMainEnd(end);
	return converted === end ? signal : Ended(Ok(converted));
}

/**
 * An end made main: a mini `Ending` as a main one, and a mini `Result` as a
 * main one whose `Ok`'s `Ending` is main. Anything else, and an end already
 * main, is returned as is.
 *
 * Typed `R` to `R` through its one overload: the value it returns is the
 * main view of one `R` admitted, and a main class extends its mini one.
 */
function toMainEnd<R>(end: R): R;
function toMainEnd(end: unknown): unknown {
	if (end instanceof MiniEnding) return Ending.fromMini(end);
	if (!(end instanceof MiniResult)) return end;

	const result = Result.fromMini(end);
	if (!result.isOk()) return result;

	const value = result.unwrap();
	if (!(value instanceof MiniEnding) || value instanceof Ending) return result;

	return result.map(() => Ending.fromMini(value));
}
