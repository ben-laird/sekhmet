/**
 * Internal: how a derived sender delivers, in either form, and the census a
 * fan-out's audience sums. Mini's `preprocess`, `filter` and `fanOut` and
 * main's methods are built on it, each building its sender in its own form.
 * The package never exports this module.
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
import type { Census, Watcher } from "@/src/kernel/nun.ts";
import { count } from "@/src/presence/mini/accessors.ts";
import { isJoined } from "@/src/presence/mini/predicates.ts";
import { close, type Receiver, subscribe } from "@/src/receiver/mini/core.ts";
import type { Signal } from "@/src/signal/mini/core.ts";
import { isNext } from "@/src/signal/mini/predicates.ts";
import { unwrap as unwrapSignal } from "@/src/signal/mini/unwrap.ts";
import type { Audience } from "./sender.ts";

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
 * `Closed({ by: "sender" })`.
 *
 * @param options What it does with a value, and how it closes itself
 * @returns Its `deliver`, in mini types; main converts what it returns
 */
export function derivedDeliver<U, E>({
	pass,
	close,
}: {
	readonly pass: Pass<U, E>;
	readonly close: () => void;
}): (signal: Signal<U, E>) => Result<void, E> {
	let ended: Option<E> = None();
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
				if (isErr(result)) ended = Some(unwrapErr(result));
				return result;
			},
			Ended: (outcome): Result<void, E> => {
				ended = Some(unwrapOutcome(outcome));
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

/**
 * `fanOut`'s pass: each value goes to every target still live, in order. A
 * target that refuses has ended for good and is dropped. The send is `Ok`
 * while at least one target took it; once the last one goes, it is that
 * target's refusal.
 *
 * @param options Each target's `send`
 * @returns The pass
 */
export function fanningOut<T, E>({
	sends,
}: {
	readonly sends: readonly ((value: T) => Result<void, E>)[];
}): Pass<T, E> {
	let live = sends;
	return (value) => {
		const kept: ((value: T) => Result<void, E>)[] = [];
		let refusal: Option<E> = None();
		for (const send of live) {
			const sent = send(value);
			if (isErr(sent)) refusal = Some(unwrapErr(sent));
			else kept.push(send);
		}
		live = kept;
		if (kept.length > 0) return Returned(Ok(undefined));
		return Returned(Err(expect(refusal, "a fan-out ends only by a refusal")));
	};
}

/**
 * The census a fan-out's audience counts: the sum of its targets'. It hears
 * each target's presence stream, past its greeting, and reports every
 * change with the sum it leaves; it has finished once every target's has.
 *
 * @param options The targets' audiences
 * @returns The summed census
 */
export function summedCensus({
	audiences,
}: {
	readonly audiences: readonly Audience[];
}): Census {
	return {
		observers: () => {
			return audiences.reduce((sum, audience) => sum + audience.observers(), 0);
		},
		watch: (watcher) => watchAll({ audiences, watcher }),
	};
}

/** Watches every audience's presence, summing their counts for `watcher`. */
function watchAll({
	audiences,
	watcher,
}: {
	readonly audiences: readonly Audience[];
	readonly watcher: Watcher;
}): () => void {
	const counts = audiences.map((audience) => audience.observers());
	let open = audiences.length;
	let watching = true;
	const streams: Receiver<unknown, unknown>[] = audiences.map(
		(audience, index) => {
			const stream = audience.presence();
			let greeted = false;
			subscribe(stream, (signal) => {
				if (!watching) return;
				if (!isNext(signal)) {
					open -= 1;
					if (open === 0) watcher.finished();
					return;
				}
				const presence = unwrapSignal(signal);
				counts[index] = count(presence);
				// Each stream greets with where it stands, which the sum already holds
				if (!greeted) {
					greeted = true;
					return;
				}
				const sum = counts.reduce((total, each) => total + each, 0);
				if (isJoined(presence)) watcher.joined(sum);
				else watcher.left(sum);
			});
			return stream;
		},
	);
	return () => {
		if (!watching) return;
		watching = false;
		for (const stream of streams) close(stream);
	};
}
