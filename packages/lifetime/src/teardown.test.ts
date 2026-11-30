import * as miniResult from "@sekhmet/enum/result/mini";
import { definePanicRuntime, type Panic } from "@sekhmet/panic";
import * as miniVow from "@sekhmet/vow/mini";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { Lifetime } from "./lifetime.ts";
import { installDisposers, runCleanup, suppressedError } from "./teardown.ts";

/**
 * Runs `cleanup` under a fresh recording runtime: the panic it failed with,
 * and everything the runtime's hook was given.
 */
async function failureOf(cleanup: () => unknown): Promise<{
	readonly failure: Panic<unknown>;
	readonly reported: readonly unknown[];
}> {
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const ran = runCleanup({
		cleanup,
		panics,
	});

	return { failure: miniResult.unwrapErr(await miniVow.wait(ran)), reported };
}

Deno.test("suppressedError uses the platform's SuppressedError where there is one", () => {
	// Given: a runtime with SuppressedError, or without it
	/** The error raised last, which the chain puts outermost. */
	const NEWER = "newer";

	/** The error raised first, which the chain suppresses. */
	const OLDER = "older";

	const native: unknown = Reflect.get(globalThis, "SuppressedError");

	// When: two errors are chained
	const chained = suppressedError({ error: NEWER, suppressed: OLDER });

	// Then: the native class when there is one; the same shape either way
	if (typeof native === "function") {
		assert(
			chained instanceof globalThis.SuppressedError,
			"a runtime with SuppressedError should chain with its own class",
		);
	}

	assertEquals(
		chained.name,
		"SuppressedError",
		"the chain should be named SuppressedError",
	);

	assertEquals(
		Reflect.get(chained, "error"),
		NEWER,
		"the chain's error should be the newer error",
	);

	assertEquals(
		Reflect.get(chained, "suppressed"),
		OLDER,
		"the chain should suppress the older error",
	);
});

Deno.test("suppressedError falls back to an Error of the same shape, without installing a global", () => {
	// Given: a runtime without SuppressedError
	/** The error raised last, which the chain puts outermost. */
	const NEWER = "newer";

	/** The error raised first, which the chain suppresses. */
	const OLDER = "older";

	const native = Object.getOwnPropertyDescriptor(globalThis, "SuppressedError");
	Reflect.deleteProperty(globalThis, "SuppressedError");
	try {
		// When: two errors are chained
		const chained = suppressedError({ error: NEWER, suppressed: OLDER });

		// Then: an Error named SuppressedError, holding both; no global appeared
		assert(
			chained instanceof Error,
			"without a native class the chain should still be an Error",
		);

		assertEquals(
			chained.name,
			"SuppressedError",
			"the fallback should be named SuppressedError",
		);

		assertEquals(
			Reflect.get(chained, "error"),
			NEWER,
			"the fallback's error should be the newer error",
		);

		assertEquals(
			Reflect.get(chained, "suppressed"),
			OLDER,
			"the fallback should suppress the older error",
		);

		assertEquals(
			Reflect.get(globalThis, "SuppressedError"),
			undefined,
			"the fallback should not install a global SuppressedError",
		);
	} finally {
		if (native !== undefined) {
			Object.defineProperty(globalThis, "SuppressedError", native);
		}
	}
});

Deno.test("a cleanup's panic names what was thrown, and is the one the hook saw", async (t) => {
	const thrown: [kind: string, value: unknown, message: string][] = [
		["an Error", new TypeError("boom"), "TypeError: boom"],
		["an Error with no message", new RangeError(""), "RangeError"],
		["a string", "bare", "bare"],
		["a named object", { name: "N", message: "m" }, "N: m"],
		["a null-prototype object", Object.create(null), "[object Object]"],
	];

	for (const [kind, value, message] of thrown) {
		await t.step(kind, async () => {
			// Given: a cleanup that throws the value

			// When: it runs
			const { failure, reported } = await failureOf(() => {
				throw value;
			});

			// Then: its panic has lifetime's name, what was thrown, and its cause
			assertEquals(
				[failure.name, failure.message],
				["Panic (CleanupFailed)", message],
				"the panic should be named for the cleanup, and say what was thrown",
			);

			assertStrictEquals(
				failure.cause,
				value,
				"the panic's cause should be the value thrown",
			);

			assertEquals(reported, [failure], "the hook should see that panic, once");

			assertStrictEquals(
				reported[0],
				failure,
				"the hook's panic should be the very one the cleanup failed with",
			);
		});
	}
});

Deno.test("a cleanup's panic has its own header over the thrown Error's frames", async () => {
	// Given: an Error
	const error = new TypeError("boom");
	const frame = (error.stack ?? "").trimEnd().split("\n").slice(-1).join("");

	// When: a cleanup throws it
	const { failure } = await failureOf(() => {
		throw error;
	});

	// Then: the stack names the cleanup's panic, then where the Error was thrown
	assert(
		failure.stack?.startsWith("Panic (CleanupFailed): TypeError: boom\n"),
		"the stack should open with the panic's own header",
	);

	assert(
		failure.stack?.trimEnd().endsWith(frame),
		"the stack's frames should be the thrown Error's",
	);
});

Deno.test("a cleanup that throws an unreadable value fails with a panic holding it", async () => {
	// Given: a Proxy whose every read throws
	const hostile = new Proxy(new Error("x"), {
		get: () => {
			throw new Error("trap");
		},
	});

	// When: a cleanup throws it
	const { failure } = await failureOf(() => {
		throw hostile;
	});

	// Then: the panic holds it as its cause
	assertStrictEquals(
		failure.cause,
		hostile,
		"an unreadable value should still be the panic's cause",
	);
});

Deno.test("a cleanup's thenable keeps the cleanup's name, however it fails", async (t) => {
	/** What each thenable fails with. */
	const REASON = "disk full";

	type Callback = (value: unknown) => unknown;
	type Subscribe = (onFulfilled: Callback, onRejected: Callback) => unknown;

	/** A thenable with this `then`, which need not return a promise. */
	const thenable = (then: Subscribe): unknown => ({ then });
	const rejecting = thenable((_, reject) => reject(REASON));
	const throwingGetter = {
		// biome-ignore lint/suspicious/noThenProperty: a hostile then getter is the subject under test
		get then(): never {
			throw REASON;
		},
	};
	const failing: [kind: string, build: () => unknown][] = [
		["rejecting at once", () => rejecting],
		[
			"rejecting later, its then returning nothing",
			() => {
				return thenable((_, reject) => {
					queueMicrotask(() => void reject(REASON));
				});
			},
		],
		[
			"throwing from then",
			() => {
				return thenable(() => {
					throw REASON;
				});
			},
		],
		[
			"fulfilled with one that rejects",
			() => {
				return thenable((fulfil) => fulfil(rejecting));
			},
		],
		[
			"fulfilled twice over with one that rejects",
			() => {
				return thenable((fulfil) => {
					return fulfil(thenable((inner) => inner(rejecting)));
				});
			},
		],
		[
			"fulfilled later with a value whose then getter throws",
			() => {
				return thenable((fulfil) => {
					queueMicrotask(() => void fulfil(throwingGetter));
				});
			},
		],
		[
			"fulfilled with a value whose then getter throws",
			() => {
				return thenable((fulfil) => fulfil(throwingGetter));
			},
		],
		["a value whose then getter throws", () => throwingGetter],
		["a rejected promise", () => Promise.reject(REASON)],
		[
			"a callable thenable",
			() => {
				return Object.assign(() => {}, {
					// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
					then: (_: Callback, reject: Callback) => reject(REASON),
				});
			},
		],
	];

	for (const [kind, build] of failing) {
		await t.step(kind, async () => {
			// Given: a cleanup that returns the thenable

			// When: it runs
			const { failure, reported } = await failureOf(build);

			// Then: the cleanup failed with its own named panic, reported once
			assertEquals(
				[failure.name, failure.cause],
				["Panic (CleanupFailed)", REASON],
				"the failure should be named for the cleanup, caused by the reason",
			);

			assertEquals(reported, [failure], "the failure should be reported once");
		});
	}
});

Deno.test("a cleanup whose thenable fulfils with another is waited for", async () => {
	// Given: a thenable that fulfils with a promise that resolves later
	let done = false;
	const later = Promise.resolve().then(() => {
		done = true;
	});

	// When: a cleanup returns it
	const ran = await miniVow.wait(
		runCleanup({
			cleanup: () => ({
				// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
				then: (fulfil: () => void) => Promise.resolve(later).then(fulfil),
			}),
			panics: definePanicRuntime(),
		}),
	);

	// Then: it succeeded, once the inner promise had
	assert(
		miniResult.isOk(ran) && done,
		"the cleanup should wait for the inner promise",
	);
});

Deno.test("installDisposers installs each disposer only under a symbol the runtime defines", () => {
	// Given: symbol tables with both, one, or neither of the well-known symbols
	const dispose = Symbol("dispose");
	const asyncDispose = Symbol("asyncDispose");
	const tables = [
		{ dispose, asyncDispose },
		{ dispose },
		{ asyncDispose: undefined },
	];
	const disposer = (): void => {};
	const asyncDisposer = (): Promise<void> => Promise.resolve();

	// When: each table installs on a fresh target
	const targets = tables.map((symbols) => {
		const target = {};
		installDisposers({
			target,
			symbols,
			dispose: disposer,
			asyncDispose: asyncDisposer,
		});
		return target;
	});

	// Then: only defined symbols got a disposer, and no string key appeared
	const [both, syncOnly, neither] = targets;

	assert(
		Reflect.get(both ?? {}, dispose) === disposer,
		"a runtime with both symbols should get the sync disposer",
	);

	assert(
		Reflect.get(both ?? {}, asyncDispose) === asyncDisposer,
		"a runtime with both symbols should get the async disposer",
	);

	assert(
		Reflect.get(syncOnly ?? {}, dispose) === disposer,
		"a runtime with only Symbol.dispose should get the sync disposer",
	);

	assertEquals(
		Reflect.ownKeys(syncOnly ?? {}).length,
		1,
		"a runtime with only Symbol.dispose should get nothing else",
	);

	assertEquals(
		Reflect.ownKeys(neither ?? {}),
		[],
		"a runtime with neither symbol should get no disposer, and no string key",
	);
});

Deno.test("Lifetime's disposers are installed under the runtime's own symbols", () => {
	// Given: the runtime's well-known symbols
	const symbols = [
		Reflect.get(Symbol, "dispose"),
		Reflect.get(Symbol, "asyncDispose"),
	];

	// When: Lifetime's prototype is inspected
	const keys = Reflect.ownKeys(Lifetime.prototype);

	// Then: each defined symbol has a disposer; no "undefined" key exists
	for (const symbol of symbols) {
		if (typeof symbol === "symbol") {
			assert(
				keys.includes(symbol),
				"each well-known dispose symbol the runtime defines should have a disposer",
			);
		}
	}

	assert(
		!keys.includes("undefined"),
		'a missing symbol should not install a disposer under the key "undefined"',
	);
});
