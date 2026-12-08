/**
 * The machine's engine: its snapshot, its queue of events and its table.
 * Internal: a {@linkcode Machine} reads it and a {@linkcode Writer} drives
 * it, and neither hands it out.
 *
 * @module
 */

import { isolate, match, unionKinds } from "@sekhmet/enum/core/mini";
import {
	isNone,
	None,
	type Option,
	Some,
	unwrap,
} from "@sekhmet/enum/option/mini";
import {
	type Result,
	Err as ResultErr,
	Ok as ResultOk,
} from "@sekhmet/enum/result";
import type { Result as MiniResult } from "@sekhmet/enum/result/mini";
import { value as issueValue } from "@sekhmet/issue/issue/mini/accessors";
import {
	isPanicHookFailure,
	type PanicBoundary,
} from "@sekhmet/panic/mini/runtime";
import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome";
import { Vow } from "@sekhmet/vow";
import {
	type Vow as MiniVow,
	map,
	resolved,
	value,
	vowWithResolver,
} from "@sekhmet/vow/mini";
import { unreachable } from "@sekhmet/workflow/unreachable";
import {
	Refused,
	type Rejection,
	Stale,
	Unhandled,
} from "./rejection/main/mod.ts";
import type {
	Accepted,
	Arrival,
	Event,
	EventKind,
	MaybePromise,
	Refusal,
	Row,
	SomeSpec,
	State,
	StateKind,
	Table,
} from "./spec.ts";
import type { Transition } from "./transition.ts";
import type { Sending, Writer } from "./writer.ts";

/**
 * How a send settles: `Ok` of a main `Result` (the transition, or why the
 * machine refused the event), or `Panicked` with what the handler threw.
 */
type Sent<M extends SomeSpec> = Outcome<Result<Transition<M>, Rejection<M>>>;

interface Queued<M extends SomeSpec> {
	readonly event: Event<M>;
	readonly expected: Option<State<M>>;
	readonly resolve: (outcome: Sent<M>) => void;
}

/** The snapshot, queue and table one machine and its writer share. */
export class Engine<in out M extends SomeSpec> {
	#current: State<M>;
	#generation = 0;
	#busy = false;
	readonly #table: Table<M>;
	readonly #panics: PanicBoundary;
	readonly #queue: Queued<M>[] = [];

	constructor({
		initial,
		table,
		panics,
	}: {
		readonly initial: State<M>;
		readonly table: Table<M>;
		readonly panics: PanicBoundary;
	}) {
		this.#current = initial;
		this.#table = table;
		this.#panics = panics;
	}

	state(): State<M> {
		return this.#current;
	}

	generation(): number {
		return this.#generation;
	}

	isBusy(): boolean {
		return this.#busy;
	}

	isTerminal(): boolean {
		return Object.keys(this.#table[unionKinds(this.#current)]).length === 0;
	}

	/** The writer for this engine: two functions, sharing nothing else. */
	writer(): Writer<M> {
		return {
			send: (event) => this.#enqueue({ event, expected: None() }),
			sendFrom: ({ state, event }) => {
				return this.#enqueue({ event, expected: Some(state) });
			},
		};
	}

	#enqueue({
		event,
		expected,
	}: {
		readonly event: Event<M>;
		readonly expected: Option<State<M>>;
	}): Sending<M> {
		const { vow, resolve } = vowWithResolver<Sent<M>>();
		this.#queue.push({ event, expected, resolve });
		if (!this.#busy) this.#drain();

		return Vow.fromMini(vow);
	}

	/**
	 * Takes queued events until the queue is empty or a handler is in flight.
	 * A double fault (a throwing hook) still lets the queue drain and leaves
	 * no send pending; the first one is rethrown once the drain stops.
	 */
	#drain(): void {
		this.#busy = true;
		let doubleFault: { readonly thrown: unknown } | undefined;
		const surviving = (work: () => void): void => {
			try {
				work();
			} catch (thrown: unknown) {
				doubleFault ??= { thrown };
			}
		};
		for (;;) {
			const next = this.#queue.shift();
			if (next === undefined) {
				this.#busy = false;
				break;
			}
			let attempt: MiniVow<Sent<M>>;
			try {
				attempt = this.#attempt(next);
			} catch (thrown: unknown) {
				doubleFault ??= { thrown };
				attempt = resolved(Panicked(payloadOf(thrown)));
			}
			const now = value(attempt);
			if (isNone(now)) {
				map(attempt, (outcome) => {
					allOf([
						() => this.#settle({ queued: next, outcome }),
						() => this.#drain(),
					]);
				});
				break;
			}
			surviving(() => this.#settle({ queued: next, outcome: unwrap(now) }));
		}
		if (doubleFault !== undefined) throw doubleFault.thrown;
	}

	#settle({
		queued,
		outcome,
	}: {
		readonly queued: Queued<M>;
		readonly outcome: Sent<M>;
	}): void {
		match(outcome)({
			Ok: (result) => {
				match(result)({
					Ok: ({ to, toGeneration }) => {
						this.#current = to;
						this.#generation = toGeneration;
					},
					Err: () => {},
				});
			},
			Panicked: () => {},
		});
		// The machine moves first; a dependent that throws is reported, not lost,
		// and a double fault one met passes through, held, never reported again.
		let doubleFault: { readonly thrown: unknown } | undefined;
		this.#panics.catchUnwind(() => {
			try {
				queued.resolve(outcome);
			} catch (thrown: unknown) {
				if (!isPanicHookFailure(thrown)) throw thrown;
				doubleFault = { thrown };
			}
		});
		if (doubleFault !== undefined) throw doubleFault.thrown;
	}

	#attempt({ event, expected }: Queued<M>): MiniVow<Sent<M>> {
		const state = this.#current;
		const fromGeneration = this.#generation;
		const settled = (outcome: Sent<M>): MiniVow<Sent<M>> => {
			const { vow, resolve } = vowWithResolver<Sent<M>>();
			resolve(outcome);
			return vow;
		};

		if (!isNone(expected) && unwrap(expected) !== state) {
			return settled(
				Ok(ResultErr(Stale<M>({ expected: unwrap(expected), state, event }))),
			);
		}

		const handling = arrive({
			table: this.#table,
			state,
			kind: unionKinds(state),
			event,
			generation: fromGeneration,
		});
		if (isNone(handling)) {
			return settled(Ok(ResultErr(Unhandled<M>({ state, event }))));
		}

		// A throw or a rejection unwinds to the boundary, which reports it once.
		const caught = this.#panics.catchUnwind(unwrap(handling));
		// The caught outcome and result are mini; a send settles with main ones.
		return map(caught, (outcome) => {
			return match(outcome)<Sent<M>>({
				Ok: (result) => {
					return Ok(
						match(result)<Result<Transition<M>, Rejection<M>>>({
							Ok: (to) => {
								return ResultOk({
									from: state,
									event,
									to,
									fromGeneration,
									toGeneration: fromGeneration + 1,
								});
							},
							Err: (refusal) => {
								return ResultErr(Refused<M>({ state, event, refusal }));
							},
						}),
					);
				},
				Panicked: (payload) => Panicked(payload),
			});
		});
	}
}

/**
 * Runs every piece of work even when one throws (a double fault), then
 * rethrows the first throw.
 */
function allOf(works: readonly (() => void)[]): void {
	let first: { readonly thrown: unknown } | undefined;
	for (const work of works) {
		try {
			work();
		} catch (thrown: unknown) {
			first ??= { thrown };
		}
	}
	if (first !== undefined) throw first.thrown;
}

/**
 * What a send that met a double fault settles with: the payload the hook
 * was reporting, as an async double fault's send settles with it.
 */
function payloadOf(thrown: unknown): unknown {
	return isPanicHookFailure(thrown) ? issueValue(thrown.cause).payload : thrown;
}

/**
 * The handler for `event` in `state`, ready to run, or `None` when the
 * state has no handler for it. Generic in the state kind, so the row,
 * the narrowed snapshot and the narrowed event correlate without a cast.
 */
function arrive<M extends SomeSpec, K extends StateKind<M>>({
	table,
	state,
	kind,
	event,
	generation,
}: {
	readonly table: Table<M>;
	readonly state: State<M>;
	readonly kind: K;
	readonly event: Event<M>;
	readonly generation: number;
}): Option<() => MaybePromise<MiniResult<State<M>, Refusal<M>>>> {
	if (!isolate(state, kind)) unreachable();
	const row: Row<M, K> = table[kind];
	const eventKind = unionKinds(event);
	if (!accepts(row, eventKind)) return None();
	if (!isolate(event, eventKind)) unreachable();

	return Some(() => {
		return fire<M, K, typeof eventKind>({
			row,
			kind: eventKind,
			arrival: { state, event, generation },
		});
	});
}

function accepts<M extends SomeSpec, K extends StateKind<M>>(
	row: Row<M, K>,
	kind: EventKind<M>,
): kind is Accepted<M, K> {
	return Object.hasOwn(row, kind);
}

function fire<
	M extends SomeSpec,
	K extends StateKind<M>,
	J extends Accepted<M, K>,
>({
	row,
	kind,
	arrival,
}: {
	readonly row: Row<M, K>;
	readonly kind: J;
	readonly arrival: Arrival<M, K, J>;
}): MaybePromise<MiniResult<State<M>, Refusal<M>>> {
	return row[kind](arrival);
}
