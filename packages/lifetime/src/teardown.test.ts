import { Err, Ok } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { readIssue } from "@sekhmet/issue/issue";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import * as miniVow from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import type { EndReport } from "./end-report.ts";
import { Lifetime } from "./lifetime.ts";
import type { EndFailure } from "./phase/main/mod.ts";
import { installDisposers, runCleanup, throwIfFailed } from "./teardown.ts";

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

/** A failed end report, of a lifetime ended with "done", holding `panics`. */
function failedReport(panics: readonly Panic<unknown>[]): EndReport<string> {
	const failure: EndFailure<string> = { cause: "done", panics };
	return Err(failure);
}

Deno.test("throwIfFailed throws nothing for a clean report, and a single failure as it is", () => {
	// Given: a clean report, and one with a single cleanup's panic
	const only = new Panic({ message: "socket already closed", cause: null });
	const clean: EndReport<string> = Ok("done");

	// When: each is checked
	throwIfFailed(clean);
	const thrown = assertThrows(
		() => throwIfFailed(failedReport([only])),
		"a failed report should throw",
	);

	// Then: the clean one threw nothing; the single panic was thrown unchanged
	assertStrictEquals(thrown, only, "a single failure should be thrown as is");
});

Deno.test("throwIfFailed throws several failures as one lifetime/CleanupsFailed panic, in the order they ran", () => {
	/** The code of the issue several failures are thrown under. */
	const CODE = "lifetime/CleanupsFailed";

	// Given: a report of two cleanups' panics, in the order they ran
	const ranFirst = new Panic({ message: "lock already released", cause: null });
	const ranLast = new Panic({ message: "temp dir already gone", cause: null });

	// When: it's checked
	const thrown = assertThrows(
		() => throwIfFailed(failedReport([ranFirst, ranLast])),
		Panic,
		"2 cleanups failed while the lifetime ended.",
		"several failures should throw one Panic counting them",
	);

	// Then: it is named after its issue, which holds both panics in run order
	assertEquals(
		thrown.name,
		`Panic (${CODE})`,
		"the panic should be named after its issue's code",
	);
	const cause = readIssue(thrown.cause);

	assertEquals(
		cause?.code(),
		CODE,
		"the cause should be the issue of the code",
	);

	assertEquals(
		cause?.message(),
		"Several cleanups failed while the lifetime ended.",
		"the issue's message should say several cleanups failed",
	);

	assertEquals(
		cause?.value(),
		{ panics: [ranFirst, ranLast] },
		"the issue should hold the panics in the order the cleanups ran",
	);
});

Deno.test("throwIfFailed still throws a Panic when the panics it holds are hostile", () => {
	// Given: two panics whose message and name getters throw
	const hostile = (): Panic<unknown> => {
		const panic = new Panic({ message: "", cause: null });
		for (const key of ["message", "name"]) {
			Object.defineProperty(panic, key, {
				get() {
					throw new Error(`${key} unreadable`);
				},
			});
		}
		return panic;
	};

	// When: a report of both is checked
	const thrown = assertThrows(
		() => throwIfFailed(failedReport([hostile(), hostile()])),
		"a failed report should throw",
	);

	// Then: what it threw is a Panic of its own
	assert(thrown instanceof Panic, "it should throw a Panic all the same");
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
				return thenable((fulfill) => fulfill(rejecting));
			},
		],
		[
			"fulfilled twice over with one that rejects",
			() => {
				return thenable((fulfill) => {
					return fulfill(thenable((inner) => inner(rejecting)));
				});
			},
		],
		[
			"fulfilled later with a value whose then getter throws",
			() => {
				return thenable((fulfill) => {
					queueMicrotask(() => void fulfill(throwingGetter));
				});
			},
		],
		[
			"fulfilled with a value whose then getter throws",
			() => {
				return thenable((fulfill) => fulfill(throwingGetter));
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

Deno.test("a cleanup whose thenable fulfills with another is waited for", async () => {
	// Given: a thenable that fulfills with a promise that resolves later
	let done = false;
	const later = Promise.resolve().then(() => {
		done = true;
	});

	// When: a cleanup returns it
	const ran = await miniVow.wait(
		runCleanup({
			cleanup: () => ({
				// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
				then: (fulfill: () => void) => Promise.resolve(later).then(fulfill),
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
