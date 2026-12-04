/**
 * The rising edge: {@linkcode Resource}, one adapter over any kind of setup
 * and teardown. Why what its `init` acquired was released is a
 * `SetupEnd` (`@sekhmet/lifetime/setup-end`).
 *
 * @module
 */

import { union } from "@sekhmet/enum/core/mini";
import { isReady } from "@sekhmet/enum/poll/mini";
import { isErr, unwrapErr } from "@sekhmet/enum/result/mini";
import { code, value as issueValue } from "@sekhmet/issue/issue/mini/accessors";
import { type Issue, issue } from "@sekhmet/issue/issue/mini/core";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { asPanic, Panic, type PanicBoundary } from "@sekhmet/panic/mini";
import { Outcome } from "@sekhmet/panic/outcome";
import {
	isPanicked,
	type Outcome as MiniOutcome,
	Ok as OutcomeOk,
	unwrap as unwrapOutcome,
	unwrapPanicked,
} from "@sekhmet/panic/outcome/mini";
import { block } from "@sekhmet/primordials/scoping";
import { Vow } from "@sekhmet/vow";
import {
	andThen,
	type Vow as MiniVow,
	poll,
	resolved,
} from "@sekhmet/vow/mini";
import type { EndReport } from "./end-report.ts";
import { Lifetime } from "./lifetime.ts";
import { Ended, InitPanicked, type SetupEnd } from "./setup-end/main/mod.ts";

/**
 * The rising edge of RAII, one adapter over any kind of setup and teardown:
 * `init` acquires a `T` from an input, and `deinit` releases it. Each
 * `start` acquires one `T` and hands back a {@linkcode Lifetime} that
 * guarantees its teardown.
 *
 * `init` also receives `setup`, a lifetime of its own: whatever it defers
 * or adopts there is released after `deinit`, so a resource built on
 * others (a repository on a connection) tears down in the right order. If
 * `init` panics, `setup` is torn down at once.
 *
 * `setup` belongs to the resource: `init` shouldn't adopt it into another
 * lifetime. If it does, `setup` still ends right after `deinit`, as its
 * last cleanup; its failures then go to the panic hook only, not into the
 * lifetime's report, since another owner holds it.
 *
 * @template I The type of the input `init` acquires from
 * @template T The type of the acquired value
 * @template C The type of the cause its lifetimes end with
 *
 * @example
 * ```ts
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { Resource } from "@sekhmet/lifetime";
 * import { assertEquals } from "@std/assert";
 *
 * const log: string[] = [];
 * const database = new Resource<string, { readonly url: string }, string>({
 * 	init: (url) => {
 * 		log.push(`open ${url}`);
 * 		return { url };
 * 	},
 * 	deinit: (client, cause) => {
 * 		log.push(`close ${client.url}: ${cause}`);
 * 	},
 * });
 *
 * const db = database
 * 	.start({ input: "postgres://a", panics: definePanicRuntime() })
 * 	.poll()
 * 	.expectReady("a sync init settles at once")
 * 	.unwrap();
 * // {}
 * db.end("done");
 *
 * assertEquals(log, ["open postgres://a", "close postgres://a: done"]);
 * ```
 */
export class Resource<I, T, C> {
	readonly #init: (
		input: I,
		setup: Lifetime<undefined, SetupEnd<C>>,
	) => T | PromiseLike<T>;
	readonly #deinit: (value: T, cause: C) => void | PromiseLike<void>;

	/**
	 * A resource from its two edges.
	 *
	 * @param options `init`, the rising edge: it acquires a `T` from the
	 *   input, synchronously or not, and what it defers or adopts on `setup`
	 *   is released after `deinit` (with `Ended(cause)`), or at once if it
	 *   panics (with `InitPanicked(panic)`). `deinit`, the falling edge: it
	 *   releases the value, given the cause its lifetime ended with.
	 */
	constructor({
		init,
		deinit,
	}: {
		readonly init: (
			input: I,
			setup: Lifetime<undefined, SetupEnd<C>>,
		) => T | PromiseLike<T>;
		readonly deinit: (value: T, cause: C) => void | PromiseLike<void>;
	}) {
		this.#init = init;
		this.#deinit = deinit;
	}

	/**
	 * Acquires a `T` for `input`. It settles synchronously when `init` is
	 * sync, so anything that may be sync or async comes back as a `Vow`.
	 *
	 * It settles an `Outcome`, as the panic boundary it runs `init` under
	 * does: `Ok(lifetime)`, or `Panicked(payload)` when `init` panicked (a
	 * throw, or a rejection). The panic was reported to the hook once, and
	 * `setup` was torn down with `InitPanicked(panic)` first. There is no
	 * `Err`: an expected failure is `init` returning a `Result` of its own.
	 * Unwrapping a `Panicked` throws the payload again, as Rust's
	 * `resume_unwind` does.
	 *
	 * The payload is `init`'s panic, a `Panic (InitFailed)` around what it
	 * threw unless that already was a `Panic`. That wrapper is what the hook
	 * reports, once, with the original payload as its cause, so unwrapping it
	 * into an outer boundary of the same runtime doesn't report it again. If tearing `setup` down fails
	 * too, the payload carries both: a `Panic (lifetime/SetupTeardownFailed)`
	 * whose cause is an issue of that code, whose value, a
	 * {@linkcode SetupTeardownFailure}, holds `init`'s panic and
	 * each of setup's cleanup panics. Read it with
	 * {@linkcode isSetupTeardownPanic}.
	 *
	 * A double fault in `init` (the hook throwing while it reports `init`'s
	 * throw) follows `Lifetime.end`'s rule: in a synchronous `init`, setup
	 * is torn down and `start` rethrows the `Panic (panic/HookFailure)`. In an async
	 * one, `init`'s panic is still the payload, and the `Panic (panic/HookFailure)`
	 * escapes as an unhandled rejection, as `catchUnwind`'s contract says.
	 *
	 * @param options The input; the panic runtime; and the lifetime's
	 *   dispose cause, for `using`, optional
	 * @returns A vow of `Ok` of the started lifetime, or `Panicked` of
	 *   `init`'s panic
	 * @throws The `Panic (panic/HookFailure)` of a double fault in a synchronous
	 *   `init`
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime } from "@sekhmet/panic";
	 * import { Resource } from "@sekhmet/lifetime";
	 * import { assertEquals } from "@std/assert";
	 *
	 * const log: string[] = [];
	 * const pool = new Resource<number, { readonly size: number }, string>({
	 * 	init: async (size) => {
	 * 		await Promise.resolve();
	 * 		return { size };
	 * 	},
	 * 	deinit: async (_pool, cause) => {
	 * 		await Promise.resolve();
	 * 		log.push(`drained: ${cause}`);
	 * 	},
	 * });
	 *
	 * {
	 * 	const starting = pool.start({
	 * 		input: 4,
	 * 		panics: definePanicRuntime(),
	 * 		disposeCause: "shutdown",
	 * 	});
	 * 	await using connections = (await starting.wait()).unwrap();
	 * 	connections.with((p) => void log.push(`size ${p.size}`));
	 * }
	 * assertEquals(log, ["size 4", "drained: shutdown"]);
	 * ```
	 */
	start({
		input,
		panics,
		disposeCause,
	}: {
		readonly input: I;
		readonly panics: PanicBoundary;
		readonly disposeCause?: C;
	}): Vow<Outcome<Lifetime<T, C>, never, unknown>> {
		const started = this.#start({
			input,
			panics,
			...(disposeCause === undefined ? {} : { disposeCause }),
		});
		return Vow.fromMini(started).map(Outcome.fromMini);
	}

	/** `start`, settling mini values; `start` converts them to main. */
	#start({
		input,
		panics,
		disposeCause,
	}: {
		readonly input: I;
		readonly panics: PanicBoundary;
		readonly disposeCause?: C;
	}): MiniVow<MiniOutcome<Lifetime<T, C>, never, unknown>> {
		type Started = MiniOutcome<Lifetime<T, C>, never, unknown>;
		const setup = new Lifetime<undefined, SetupEnd<C>>({
			value: undefined,
			panics,
		});
		const succeed = (value: T): Started => {
			const lifetime = new Lifetime<T, C>({
				value,
				panics,
				...(disposeCause === undefined ? {} : { disposeCause }),
			});
			// Adopted first, so it sits beneath deinit and outlives it.
			const adoption = lifetime.adopt({
				child: setup,
				fromParent: (cause) => Ended(cause),
			});
			if (adoption.isAlreadyOwned()) {
				// init gave setup another owner: it still ends after deinit.
				lifetime.defer((cause) => endSetup({ setup, cause }));
			}
			lifetime.defer((cause) => this.#deinit(value, cause));
			return OutcomeOk(lifetime);
		};
		// Settles as Panicked once setup is torn down, with its failures too. The
		// carrier holds panics already reported, so it is resumed into the
		// boundary: recorded as reported without reaching the hook again.
		const afterSetup = (failure: Panic<unknown>): MiniVow<Started> => {
			return andThen(setup.ended.toVow(), (report) => {
				const payload = withSetupFailures({ init: failure, report });
				return panics.catchUnwind(() => panics.resumeUnwind(payload));
			});
		};
		// Tears setup down; throws only on a synchronous double fault in it.
		const fail = (failure: Panic<unknown>): MiniVow<Started> => {
			setup.end(InitPanicked(failure));
			return afterSetup(failure);
		};

		let caught: MiniVow<MiniOutcome<T, never, unknown>>;
		try {
			// init's panic is thrown as its wrapper, so the wrapper is what's reported
			caught = panics.catchUnwind(
				throwingInitFailed(() => this.#init(input, setup)),
			);
		} catch (doubleFault: unknown) {
			try {
				fail(initFailed(doubleFault));
			} catch {
				// A second double fault, in setup's teardown: the first one wins.
			}
			throw doubleFault;
		}
		const now = poll(caught);
		if (isReady(now)) {
			const settled = union(now);
			if (isPanicked(settled)) {
				return fail(initFailed(unwrapPanicked(settled)));
			}
			return resolved(succeed(unwrapOutcome(settled)));
		}

		// In a promise continuation, a double fault from setup's teardown can't
		// be thrown; it is in setup's report, which the payload carries.
		return andThen(caught, (settled) => {
			if (!isPanicked(settled)) {
				return resolved(succeed(unwrapOutcome(settled)));
			}
			const failure = initFailed(unwrapPanicked(settled));
			try {
				setup.end(InitPanicked(failure));
			} catch {
				// Recorded in setup's report; see above.
			}
			return afterSetup(failure);
		});
	}
}

function initFailed(payload: unknown): Panic<unknown> {
	return asPanic({ thrown: payload, name: "InitFailed" });
}

/**
 * `init`, throwing or rejecting with its `Panic (InitFailed)` wrapper in
 * place of what it threw or rejected with. Run inside the boundary, the
 * wrapper is what gets reported, once, and what travels in `Panicked`: an
 * outer boundary it is unwrapped into doesn't report it again, and the
 * original payload, its cause, is never reported apart from it. A returned
 * thenable's `then` is read once and called with the wrapping callbacks.
 */
function throwingInitFailed<T>(
	init: () => T | PromiseLike<T>,
): () => T | PromiseLike<T> {
	return () => {
		try {
			const returned = init();
			const then: unknown =
				typeof returned === "object" && returned !== null
					? Reflect.get(returned, "then")
					: undefined;
			if (typeof then !== "function") return returned;
			return Reflect.apply(then, returned, [
				(value: T) => value,
				(reason: unknown) => {
					throw initFailed(reason);
				},
			]);
		} catch (payload: unknown) {
			throw initFailed(payload);
		}
	};
}

/**
 * The cause of the panic `start` settles as `Panicked` when `init` panicked
 * and tearing its `setup` down failed too: `init`'s panic, and each of setup's cleanup
 * panics, in the order they ran. Each was reported to the panic hook once,
 * when it happened; the panic that carries them is not reported again.
 *
 * @example
 * ```ts
 * import { value } from "@sekhmet/issue/issue/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { isSetupTeardownPanic, Resource } from "@sekhmet/lifetime";
 * import { assert, assertEquals } from "@std/assert";
 *
 * const panics = definePanicRuntime();
 * panics.setHook(() => {}); // keep the example quiet
 * const flaky = new Resource<undefined, never, string>({
 * 	init: (_input, setup) => {
 * 		setup.defer(() => {
 * 			throw new Error("temp dir already gone");
 * 		});
 * 		throw new Error("handshake failed");
 * 	},
 * 	deinit: () => {},
 * });
 *
 * const result = flaky
 * 	.start({ input: undefined, panics })
 * 	.poll()
 * 	.expectReady("a sync init settles at once");
 * // {}
 * assert(result.isPanicked());
 * const failure = result.unwrapPanicked();
 * assert(isSetupTeardownPanic(failure));
 * const { init, teardown } = value(failure.cause);
 * assertEquals(init.message, "Error: handshake failed");
 * assertEquals(
 * 	teardown.map((panic) => panic.message),
 * 	["Error: temp dir already gone"],
 * );
 * ```
 */
export interface SetupTeardownFailure {
	/** The panic `init` threw or rejected with */
	readonly init: Panic<unknown>;
	/** Each of setup's cleanup panics, in the order they ran */
	readonly teardown: readonly Panic<unknown>[];
}

/** The code of the issue a {@linkcode SetupTeardownFailure}'s panic carries. */
const SETUP_TEARDOWN_FAILED = "lifetime/SetupTeardownFailed";

/** The issue's message: stable wording, with no runtime values. */
const SETUP_TEARDOWN_FAILED_MESSAGE =
	"A resource's init panicked, and tearing its setup down failed too.";

/**
 * Whether `value` is the panic `start` settles as `Panicked` when `init`
 * panicked and tearing its `setup` down failed too: a `Panic`, from any
 * copy, whose cause is an issue of code `lifetime/SetupTeardownFailed`
 * whose value is a {@linkcode SetupTeardownFailure} (`init` a `Panic`, and
 * `teardown` an array of them). A `Panic` built by hand with such a cause
 * passes too. It reads the cause once and never throws: a getter or Proxy
 * trap that throws makes it `false`.
 *
 * It narrows to the mini `Issue`, since another copy's issue has no
 * methods: read it with `value(payload.cause)` from
 * `@sekhmet/issue/issue/mini`, or `Issue.fromMini(payload.cause).value()`.
 *
 * @param value Any value, usually the payload of `start`'s `Panicked`
 * @returns True if `value` is such a panic, narrowing it to
 *   `Panic<Issue<SetupTeardownFailure>>`
 *
 * @example
 * ```ts
 * import { issue } from "@sekhmet/issue/issue/mini";
 * import { Panic } from "@sekhmet/panic";
 * import { isSetupTeardownPanic } from "@sekhmet/lifetime";
 * import { assert, assertFalse } from "@std/assert";
 *
 * // A panic named after the code, without the issue, is not one.
 * const lookalike = new Panic({
 * 	name: "lifetime/SetupTeardownFailed",
 * 	message: "",
 * 	cause: null,
 * });
 * assertFalse(isSetupTeardownPanic(lookalike));
 *
 * // One whose cause has the code and the facts' shape is.
 * const init = new Panic({ message: "handshake failed", cause: null });
 * const carrier = new Panic({
 * 	message: "",
 * 	cause: issue({
 * 		code: "lifetime/SetupTeardownFailed",
 * 		message: "",
 * 		value: { init, teardown: [] },
 * 	}),
 * });
 * assert(isSetupTeardownPanic(carrier));
 * ```
 */
export function isSetupTeardownPanic(
	value: unknown,
): value is Panic<Issue<SetupTeardownFailure>> {
	if (!(value instanceof Panic)) {
		return false;
	}
	try {
		const cause = readIssue(value.cause);
		if (cause === undefined || code(cause) !== SETUP_TEARDOWN_FAILED) {
			return false;
		}
		return isSetupTeardownFailure(issueValue(cause));
	} catch {
		// The `cause` getter, or a getter or Proxy trap of the value, threw
		return false;
	}
}

/** Whether `facts` has a {@linkcode SetupTeardownFailure}'s fields and types. */
function isSetupTeardownFailure(facts: unknown): boolean {
	if (typeof facts !== "object" || facts === null) {
		return false;
	}
	const init: unknown = Reflect.get(facts, "init");
	const teardown: unknown = Reflect.get(facts, "teardown");
	return (
		init instanceof Panic &&
		Array.isArray(teardown) &&
		teardown.every((panic) => panic instanceof Panic)
	);
}

/** `init`'s panic, or one carrying setup's teardown failures with it. */
function withSetupFailures<C>({
	init,
	report,
}: {
	readonly init: Panic<unknown>;
	readonly report: EndReport<SetupEnd<C>>;
}): Panic<unknown> {
	if (!isErr(report)) {
		return init;
	}
	const facts: SetupTeardownFailure = {
		init,
		teardown: unwrapErr(report).panics,
	};
	const initMessage = messageOf(init);
	// Built, not raised: start resumes it into the boundary, which reports it as already reported
	return new Panic({
		name: SETUP_TEARDOWN_FAILED,
		message: block(() => {
			if (initMessage === undefined) {
				return SETUP_TEARDOWN_FAILED_MESSAGE;
			}
			return `init panicked (${initMessage}), and tearing its setup down failed too`;
		}),
		cause: issue({
			code: SETUP_TEARDOWN_FAILED,
			message: SETUP_TEARDOWN_FAILED_MESSAGE,
			value: facts,
		}),
	});
}

/** A panic's message, or `undefined` when reading it throws or gives no string. */
function messageOf(panic: Panic<unknown>): string | undefined {
	try {
		const message: unknown = Reflect.get(panic, "message");
		return typeof message === "string" ? message : undefined;
	} catch {
		// A subclass's getter threw
		return undefined;
	}
}

/**
 * Ends a `setup` that `init` gave another owner, with `Ended(cause)`. It
 * settles synchronously when setup's teardown does, so `using` still works.
 */
function endSetup<C>({
	setup,
	cause,
}: {
	readonly setup: Lifetime<undefined, SetupEnd<C>>;
	readonly cause: C;
}): void | Promise<void> {
	const ended = setup.end(Ended(cause));
	if (ended.poll().isReady()) {
		return;
	}
	return ended.wait().then(() => {});
}
