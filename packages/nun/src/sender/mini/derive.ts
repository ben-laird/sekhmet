/**
 * Internal: how a derived sender delivers, in either form. Mini's
 * `preprocess`, `filter` and `fanOut` and main's methods are built on it,
 * each building its sender in its own form, with an audience over its
 * reach (`reach.ts`). The package never exports this module.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import {
	expect,
	isSome,
	None,
	type Option,
	Some,
	unwrap as unwrapOption,
} from "@sekhmet/enum/option/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import {
	Err,
	isErr,
	Ok,
	type Result,
	unwrapErr,
} from "@sekhmet/enum/result/mini";
import type { PanicBoundary } from "@sekhmet/panic/mini";
import {
	isPanicked,
	map as mapOutcome,
	type Outcome,
	Ok as Returned,
	unwrap as unwrapOutcome,
} from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import type { Signal } from "@/src/signal/mini/core.ts";
import type { Reach } from "./reach.ts";

/**
 * What a derived sender does with a value it is sent: what its inner
 * sender (or senders) answered, `Ok` of a `Result`, or `Panicked` when its
 * callback threw, which closes the view.
 *
 * @template U The type of the values the derived sender takes
 * @template E The type of a refusal
 */
export type Pass<U, E> = (value: U) => Outcome<Result<void, E>>;

/**
 * A derived sender's `deliver`: the view is its own, so its `done()` and
 * close end only it, and refuse its later sends with that `Ending`. A
 * refusal from what it writes to means that has ended for good (R16), so
 * the view keeps it and refuses every later send and `done()` with it. A
 * `Panicked` pass closes the view, whose refusal is then its close,
 * `Closed({ by: "sender" })`. However the view ends, its reach ends with
 * it, so its audience counts nobody.
 *
 * @param options What it does with a value, how it closes itself, and its
 *   reach
 * @returns Its `deliver`, in mini types; main converts what it returns
 */
export function derivedDeliver<U, E>({
	pass,
	close,
	reach,
}: {
	readonly pass: Pass<U, E>;
	readonly close: () => void;
	readonly reach: Reach;
}): (signal: Signal<U, E>) => Result<void, E> {
	let ended: Option<E> = None();
	const end = (ending: E): void => {
		ended = Some(ending);
		reach.end();
	};
	return (signal) => {
		if (isSome(ended)) return Err(unwrapOption(ended));
		return match(signal)({
			Next: (value): Result<void, E> => {
				const passed = pass(value);
				if (isPanicked(passed)) {
					// The close is delivered on the view's `ending`, which records it
					close();
					return Err(expect(ended, "a closed view has recorded its close"));
				}
				const result = unwrapOutcome(passed);
				if (isErr(result)) end(unwrapErr(result));
				return result;
			},
			Ended: (outcome): Result<void, E> => {
				end(unwrapOutcome(outcome));
				return Ok(undefined);
			},
		});
	};
}

/** Runs a callback under the boundary, which reports a throw once. */
function guard<V>({
	panics,
	run,
}: {
	readonly panics: PanicBoundary;
	readonly run: () => V;
}): Outcome<V> {
	// Boxed, so a thenable it returns is kept as data, not adopted
	const caught = panics.catchUnwind(() => ({ value: run() }));
	return mapOutcome(
		expectReady(poll(caught), "a sender's callback runs synchronously"),
		({ value }) => value,
	);
}

/**
 * `preprocess`'s pass: `f` runs under the boundary, and its result goes to
 * the inner sender.
 *
 * @param options The boundary, the function, and the inner sender's `send`
 * @returns The pass
 */
export function preprocessing<T, U, E>({
	panics,
	f,
	send,
}: {
	readonly panics: PanicBoundary;
	readonly f: (value: U) => T;
	readonly send: (value: T) => Result<void, E>;
}): Pass<U, E> {
	return (value) => {
		return mapOutcome(guard({ panics, run: () => f(value) }), send);
	};
}

/**
 * `filter`'s pass: the predicate runs under the boundary; a value it keeps
 * goes to the inner sender, and a value it drops is taken, `Ok`.
 *
 * @param options The boundary, the predicate, and the inner sender's `send`
 * @returns The pass
 */
export function filtering<T, E>({
	panics,
	predicate,
	send,
}: {
	readonly panics: PanicBoundary;
	readonly predicate: (value: T) => boolean;
	readonly send: (value: T) => Result<void, E>;
}): Pass<T, E> {
	return (value) => {
		return mapOutcome(
			guard({ panics, run: () => predicate(value) }),
			(kept): Result<void, E> => {
				if (kept) return send(value);
				return Ok(undefined);
			},
		);
	};
}

/** A fan-out's target: its `send`, and its index in the reach. */
interface Target<T, E> {
	readonly send: (value: T) => Result<void, E>;
	readonly index: number;
}

/**
 * `fanOut`'s pass: each value goes to every target still live, in order. A
 * target that refuses has ended for good, so it is dropped, and leaves the
 * reach as it goes. The send is `Ok` while at least one target took it;
 * once the last one goes, it is that target's refusal.
 *
 * @param options Each target's `send`, in the reach's order, and the reach
 * @returns The pass
 */
export function fanningOut<T, E>({
	sends,
	reach,
}: {
	readonly sends: readonly ((value: T) => Result<void, E>)[];
	readonly reach: Reach;
}): Pass<T, E> {
	let live: readonly Target<T, E>[] = sends.map((send, index) => {
		return { send, index };
	});
	return (value) => {
		const kept: Target<T, E>[] = [];
		let refusal: Option<E> = None();
		for (const target of live) {
			const sent = target.send(value);
			if (isErr(sent)) {
				refusal = Some(unwrapErr(sent));
				reach.drop(target.index);
			} else {
				kept.push(target);
			}
		}
		live = kept;
		if (kept.length > 0) return Returned(Ok(undefined));
		return Returned(Err(expect(refusal, "a fan-out ends only by a refusal")));
	};
}
