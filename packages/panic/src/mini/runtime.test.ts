import { expect, isSome } from "@sekhmet/enum/option/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Err, type Result, unwrapErr } from "@sekhmet/enum/result/mini";
import { code, value } from "@sekhmet/issue/issue/mini/accessors";
import { issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { wrap } from "@sekhmet/issue/issue/mini/transform";
import { struct } from "@sekhmet/primordials/struct";
import { poll } from "@sekhmet/vow/mini/accessors";
import type { Vow } from "@sekhmet/vow/mini/core";
import {
	andThen,
	map,
	resolved,
	vowWithResolver,
	wait,
	zip,
} from "@sekhmet/vow/mini/impl";
import { isPending, isResolved } from "@sekhmet/vow/mini/predicates";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { stub } from "@std/testing/mock";
import { assertType, type IsExact } from "@std/testing/types";
import { Panic, panic } from "@/src/mini/core.ts";
import {
	defaultPanicHook,
	definePanicRuntime,
	hookFailureInfo,
	type PanicHook,
	type PanicHookInfo,
	type PanicRuntime,
} from "@/src/mini/runtime.ts";
import { Ok, type Outcome } from "@/src/outcome/mini/core.ts";
import { recover, unwrapPanicked } from "@/src/outcome/mini/panic.ts";
import { isPanicked } from "@/src/outcome/mini/predicates.ts";
import { unwrap } from "@/src/outcome/mini/unwrap.ts";

/**
 * An object shaped like an issue built by another copy of `@sekhmet/issue`:
 * its params under the shared struct key, with no class of ours behind it.
 */
function issueFromAnotherCopy(params: object): object {
	return { [struct]: params };
}

/** A runtime whose hook records every report instead of printing it. */
function recordingRuntime(): {
	runtime: PanicRuntime;
	reports: PanicHookInfo[];
} {
	const runtime = definePanicRuntime();
	const reports: PanicHookInfo[] = [];
	runtime.setHook((info) => {
		reports.push(info);
	});
	return { runtime, reports };
}

const boom = (): Panic<null> => new Panic({ message: "boom", cause: null });

/**
 * A promise that keeps every promise its `then` returns, so a test can see
 * how the callbacks it was given settle, without an unhandled rejection.
 */
class WatchedPromise<T> extends Promise<T> {
	readonly derived: Promise<unknown>[] = [];

	// biome-ignore lint/suspicious/noThenProperty: it overrides Promise's own then
	override then<A = T, B = never>(
		onFulfilled?: ((value: T) => A | PromiseLike<A>) | null,
		onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
	): Promise<A | B> {
		const next = super.then(onFulfilled, onRejected);
		this.derived.push(next);
		return next;
	}
}

/** The outcome of sync work, which a boundary settles before it returns. */
function settledNow<T>(vow: Vow<T>): T {
	return expectReady(poll(vow), "sync work settles before catchUnwind returns");
}

/** A PromiseLike that is not a Promise, settled by `executor`. */
function thenable<T>(
	executor: (
		resolve: (value: T) => void,
		reject: (reason: unknown) => void,
	) => void,
): PromiseLike<T> {
	return {
		// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
		then: (onFulfilled, onRejected) =>
			new Promise<T>(executor).then(onFulfilled, onRejected),
	};
}

Deno.test("catchUnwind() of a returning fn is Ok and reports nothing", () => {
	// Given: a runtime with a recording hook
	/** The value the caught function returns. */
	const VALUE = 42;

	const { runtime, reports } = recordingRuntime();

	// When: catching a function that returns normally
	const caught = runtime.catchUnwind(() => VALUE);

	// Then: the vow is already settled with Ok of the value, and the hook never ran
	assert(
		isResolved(caught),
		"a boundary over sync work should settle before it returns",
	);

	assertEquals(
		settledNow(caught),
		Ok(VALUE),
		"a function that returns should settle Ok of its value",
	);

	assertEquals(reports, [], "a function that returns should report nothing");
});

Deno.test("catchUnwind() turns a thrown Panic into Panicked of the same payload", () => {
	// Given: a runtime and a function that throws a Panic
	const { runtime } = recordingRuntime();
	const payload = boom();

	// When: catching it
	const result = settledNow(
		runtime.catchUnwind(() => {
			throw payload;
		}),
	);

	// Then: the result is Panicked holding that very payload
	assert(isPanicked(result), "a thrown Panic should settle Panicked");

	assertStrictEquals(
		unwrapPanicked(result),
		payload,
		"the Panicked should hold the very Panic thrown",
	);
});

Deno.test("catchUnwind() infers the value type from sync and async work", () => {
	// Given: a runtime
	const { runtime } = recordingRuntime();

	// When: catching sync work, a promise, a thenable, any, and a divergence
	const sync = runtime.catchUnwind(() => 1);
	const promised = runtime.catchUnwind(() => Promise.resolve(1));
	const then = runtime.catchUnwind(() => thenable<number>((r) => r(1)));
	const parsed = runtime.catchUnwind(() => JSON.parse("1"));
	const diverged = runtime.catchUnwind(() => {
		return panic({ message: "m", cause: null });
	});

	// Then: each is a vow of an Outcome of the settled value
	assertType<IsExact<typeof sync, Vow<Outcome<number>>>>(true);
	assertType<IsExact<typeof promised, typeof sync>>(true);
	assertType<IsExact<typeof then, typeof sync>>(true);
	assertType<IsExact<typeof diverged, Vow<Outcome<never>>>>(true);

	assertEquals(
		settledNow(parsed),
		Ok(1),
		"work typed any should settle Ok of its value",
	);

	assert(
		isPanicked(settledNow(diverged)),
		"work that diverges by panicking should settle Panicked",
	);
});

Deno.test("catchUnwind() reports the payload and its stack to the hook once", () => {
	// Given: a runtime with a recording hook and a Panic
	const { runtime, reports } = recordingRuntime();
	const payload = boom();

	// When: catching a function that throws it
	runtime.catchUnwind(() => {
		throw payload;
	});

	// Then: the hook saw exactly that payload, with its stack
	assertEquals(reports.length, 1, "a caught throw should be reported once");

	assertStrictEquals(
		reports[0]?.payload,
		payload,
		"the report should carry the thrown payload",
	);

	assertStrictEquals(
		reports[0]?.stack,
		payload.stack,
		"the report should carry the payload's stack",
	);
});

Deno.test("Nested boundaries report a payload only at the innermost", () => {
	// Given: one runtime with a recording hook and a Panic
	const { runtime, reports } = recordingRuntime();
	const payload = boom();

	// When: an inner boundary catches it and the outer one re-catches it
	const outer = runtime.catchUnwind(() => {
		runtime.catchUnwind(() => {
			throw payload;
		});
		throw payload;
	});

	// Then: the hook ran once, and the outer boundary still holds the payload
	assertEquals(
		reports.length,
		1,
		"a payload should be reported only by the innermost boundary",
	);

	assertStrictEquals(
		unwrapPanicked(settledNow(outer)),
		payload,
		"the outer boundary should still hold the payload",
	);
});

Deno.test("Every runtime a payload passes through reports it once", () => {
	// Given: an outer and an inner runtime, each with a recording hook
	const outer = recordingRuntime();
	const inner = recordingRuntime();
	const payload = boom();

	// When: the inner runtime catches it twice and the outer one twice
	outer.runtime.catchUnwind(() => {
		outer.runtime.catchUnwind(() => {
			inner.runtime.catchUnwind(() => {
				inner.runtime.catchUnwind(() => {
					throw payload;
				});
				throw payload;
			});
			throw payload;
		});
		throw payload;
	});

	// Then: each runtime's hook saw it exactly once
	assertEquals(
		inner.reports.length,
		1,
		"the inner runtime should report the payload once",
	);

	assertEquals(
		outer.reports.length,
		1,
		"the outer runtime should report the payload once",
	);
});

Deno.test("Reporting never mutates the payload", () => {
	// Given: a runtime and an Error payload
	const { runtime } = recordingRuntime();
	const payload = new Error("untouched");
	const keysBefore = Reflect.ownKeys(payload);

	// When: the runtime catches and reports it
	runtime.catchUnwind(() => {
		throw payload;
	});

	// Then: the payload has exactly the own keys it had before
	assertEquals(
		Reflect.ownKeys(payload),
		keysBefore,
		"reporting a payload should leave its own keys as they were",
	);
});

Deno.test("Nested async boundaries report a payload once", async () => {
	// Given: a runtime with a recording hook and a Panic
	const { runtime, reports } = recordingRuntime();
	const payload = boom();

	// When: an inner async boundary catches it and an outer one re-catches it
	const outer = await wait(
		runtime.catchUnwind(async () => {
			await wait(runtime.catchUnwind(() => Promise.reject(payload)));
			throw payload;
		}),
	);

	// Then: the hook ran once and the outer boundary holds the payload
	assertEquals(
		reports.length,
		1,
		"a payload through nested async boundaries should be reported once",
	);

	assertStrictEquals(
		unwrapPanicked(outer),
		payload,
		"the outer async boundary should hold the payload",
	);
});

Deno.test("resumeUnwind() hands the outer boundary the same payload without re-reporting", () => {
	// Given: a runtime with a recording hook and a Panic
	const { runtime, reports } = recordingRuntime();
	const payload = boom();

	// When: an inner boundary catches it and resumes the unwind outward
	const outer = runtime.catchUnwind(() => {
		const inner = runtime.catchUnwind(() => {
			throw payload;
		});
		runtime.resumeUnwind(unwrapPanicked(settledNow(inner)));
	});

	// Then: the outer boundary holds the same payload, reported once
	assertStrictEquals(
		unwrapPanicked(settledNow(outer)),
		payload,
		"a resumed unwind should hand the outer boundary the same payload",
	);

	assertEquals(
		reports.length,
		1,
		"a resumed unwind should not report the payload again",
	);
});

Deno.test("resumeUnwind() throws a Panic unchanged and never reports", () => {
	// Given: a runtime with a recording hook and a fresh payload
	const { runtime, reports } = recordingRuntime();
	const payload = boom();

	// When: resuming the unwind outside any boundary
	const thrown = assertThrows(
		() => runtime.resumeUnwind(payload),
		"resumeUnwind() should throw",
	);

	// Then: the same payload is thrown and the hook never ran
	assertStrictEquals(
		thrown,
		payload,
		"resumeUnwind() should throw the payload unchanged",
	);

	assertEquals(reports, [], "resumeUnwind() should never report");
});

Deno.test("resumeUnwind() of a fresh payload is never reported by its own runtime", () => {
	// Given: a runtime with a recording hook
	const { runtime, reports } = recordingRuntime();

	// When: a boundary of that runtime catches a payload it never saw
	runtime.catchUnwind(() => runtime.resumeUnwind(new Error("fresh")));

	// Then: the hook never ran
	assertEquals(
		reports,
		[],
		"a runtime should not report a payload it resumed itself",
	);
});

Deno.test("resumeUnwind() into another runtime is reported there once", () => {
	// Given: runtimes A and B, each with a recording hook
	const a = recordingRuntime();
	const b = recordingRuntime();

	// When: A resumes a payload into B's boundary
	b.runtime.catchUnwind(() => a.runtime.resumeUnwind(new Error("handed off")));

	// Then: B, which never saw it, reports it; A does not
	assertEquals(
		a.reports,
		[],
		"the resuming runtime should not report the payload",
	);

	assertEquals(
		b.reports.length,
		1,
		"the runtime that catches a resumed payload it never saw should report it once",
	);
});

Deno.test("Two runtimes are isolated", () => {
	// Given: runtimes A and B, each with its own recording hook
	const a = recordingRuntime();
	const b = recordingRuntime();

	// When: B catches a panic
	b.runtime.catchUnwind(() => panic({ message: "in B", cause: null }));

	// Then: A's hook never saw it
	assertEquals(a.reports, [], "a runtime should not see another's panics");

	assertEquals(b.reports.length, 1, "the catching runtime should report once");
});

Deno.test("takeHook() returns the current hook and restores the default", () => {
	// Given: a runtime with a custom hook
	const runtime = definePanicRuntime();
	const custom: PanicHook = () => {};
	runtime.setHook(custom);

	// When: taking the hook twice
	const first = runtime.takeHook();
	const second = runtime.takeHook();

	// Then: the first take is the custom hook, the second the default
	assertStrictEquals(
		first,
		custom,
		"the first take should return the custom hook",
	);

	assertStrictEquals(
		second,
		defaultPanicHook,
		"taking a hook should restore the default, so the second take returns it",
	);
});

Deno.test("A new runtime starts with the default hook", () => {
	// Given: a fresh runtime
	const runtime = definePanicRuntime();

	// When: taking its hook
	const hook = runtime.takeHook();

	// Then: it is the default hook
	assertStrictEquals(
		hook,
		defaultPanicHook,
		"a new runtime's hook should be the default hook",
	);
});

Deno.test("Chained hooks both run, the new one first", () => {
	// Given: a runtime with a first hook, then a second chained onto it
	/** What the first hook records. */
	const FIRST = "first";

	/** What the second, chained hook records. */
	const SECOND = "second";

	const runtime = definePanicRuntime();
	const calls: string[] = [];
	runtime.setHook(() => {
		calls.push(FIRST);
	});
	const previous = runtime.takeHook();
	runtime.setHook((info) => {
		calls.push(SECOND);
		previous(info);
	});

	// When: a panic is caught
	runtime.catchUnwind(() => panic({ message: "m", cause: null }));

	// Then: both hooks ran, in chain order
	assertEquals(
		calls,
		[SECOND, FIRST],
		"the chained hook should run first, then the hook it took",
	);
});

Deno.test("A throwing hook panics out of the boundary", async (t) => {
	await t.step("the boundary throws a hook-failure panic", () => {
		// Given: a runtime whose hook throws
		/** The name of the panic a boundary throws when its hook throws. */
		const HOOK_FAILURE = "Panic (panic/HookFailure)";

		/** The code of the issue that causes it. */
		const HOOK_FAILURE_CODE = "panic/HookFailure";

		const runtime = definePanicRuntime();
		const hookError = new Error("hook broke");
		runtime.setHook(() => {
			throw hookError;
		});
		const payload = boom();

		// When: the boundary catches an unwind
		const thrown = assertThrows(
			() =>
				runtime.catchUnwind(() => {
					throw payload;
				}),
			"a boundary whose hook throws should throw",
		);

		// Then: a Panic escapes, carrying both the payload and the hook's throw
		assertInstanceOf(thrown, Panic, "what escapes should be a Panic");

		assertEquals(
			thrown.name,
			HOOK_FAILURE,
			"the escaping Panic should be named for the hook failure",
		);

		const cause = readIssue(thrown.cause);

		assertEquals(
			cause === undefined ? undefined : code(cause),
			HOOK_FAILURE_CODE,
			"the escaping Panic's cause should be the hook-failure issue",
		);

		assertEquals(
			cause === undefined ? undefined : value(cause),
			{ payload, thrown: hookError },
			"the issue should hold the payload and the hook's throw",
		);

		assertEquals(
			thrown.message,
			"The panic hook threw Error: hook broke while reporting Panic: boom.",
			"the message should name what the hook threw and what it reported",
		);
	});

	await t.step("hostile values never stop the hook failure", () => {
		/** The message when neither value can be read. */
		const MESSAGE =
			"The panic hook threw an unreadable object while reporting Panic: boom.";

		// Given: a runtime whose hook throws a Proxy that refuses every read
		const refuse = (): never => {
			throw new Error("no reads here");
		};
		const hostile = new Proxy(
			{},
			{ get: refuse, has: refuse, ownKeys: refuse, getPrototypeOf: refuse },
		);
		const runtime = definePanicRuntime();
		runtime.setHook(() => {
			throw hostile;
		});

		// When: the boundary catches an unwind
		const thrown = assertThrows(
			() =>
				runtime.catchUnwind(() => {
					throw boom();
				}),
			Panic,
			undefined,
			"a hostile throw from the hook should still make a hook failure",
		);

		// Then: the message describes the hostile value without reading it
		assertEquals(
			thrown.message,
			MESSAGE,
			"an unreadable throw should be described, never read",
		);

		assert(
			isSome(hookFailureInfo(thrown)),
			"the panic should still be a hook failure",
		);
	});

	await t.step("the original payload stays reported in that runtime", () => {
		// Given: a runtime whose hook throws once, then records
		const runtime = definePanicRuntime();
		runtime.setHook(() => {
			throw new Error("hook broke");
		});
		const payload = boom();

		assertThrows(
			() =>
				runtime.catchUnwind(() => {
					throw payload;
				}),
			"a boundary whose hook throws should throw",
		);
		const reports: PanicHookInfo[] = [];
		runtime.setHook((info) => {
			reports.push(info);
		});

		// When: the same runtime catches the original payload again
		const result = settledNow(
			runtime.catchUnwind(() => {
				throw payload;
			}),
		);

		// Then: it is recovered without being reported a second time
		assertStrictEquals(
			unwrapPanicked(result),
			payload,
			"the payload should be recovered as Panicked",
		);

		assertEquals(
			reports,
			[],
			"a payload whose report failed should still count as reported",
		);
	});

	await t.step("an outer boundary reports and catches it", () => {
		// Given: an outer runtime with a recording hook around a throwing one
		/** The name of the panic a boundary throws when its hook throws. */
		const HOOK_FAILURE = "Panic (panic/HookFailure)";

		const outer = recordingRuntime();
		const inner = definePanicRuntime();
		inner.setHook(() => {
			throw new Error("hook broke");
		});
		const payload = boom();

		// When: the inner boundary's hook throws
		const result = outer.runtime.catchUnwind(() => {
			return inner.catchUnwind(() => {
				throw payload;
			});
		});

		// Then: the outer boundary reports the hook-failure panic, not the payload
		const caught = unwrapPanicked(settledNow(result));

		assertInstanceOf(caught, Panic, "the outer boundary should catch a Panic");

		assertEquals(
			caught.name,
			HOOK_FAILURE,
			"the outer boundary should catch the hook-failure panic",
		);

		assertEquals(
			outer.reports.length,
			1,
			"the outer runtime should report once",
		);

		assertStrictEquals(
			outer.reports[0]?.payload,
			caught,
			"the outer runtime should report the hook-failure panic, not the payload",
		);
	});
});

Deno.test("hookFailureInfo() reads a hook failure by its cause issue's code", async (t) => {
	/** The code of the issue that causes a hook failure. */
	const HOOK_FAILURE_CODE = "panic/HookFailure";

	await t.step("the panic a boundary throws when its hook throws", () => {
		// Given: a runtime whose hook throws, and a payload
		const runtime = definePanicRuntime();
		const hookError = new Error("hook broke");
		runtime.setHook(() => {
			throw hookError;
		});
		const payload = boom();

		// When: the boundary's hook fails and hookFailureInfo reads what escaped
		const thrown = assertThrows(
			() =>
				runtime.catchUnwind(() => {
					throw payload;
				}),
			"a boundary whose hook throws should throw",
		);

		// Then: it is Some of the info, read without a cast
		assert(
			isSome(hookFailureInfo(thrown)),
			"hookFailureInfo should find a boundary's hook-failure info",
		);

		assertStrictEquals(
			expect(hookFailureInfo(thrown), "a hook failure").payload,
			payload,
			"the info should hold the payload",
		);

		assertStrictEquals(
			expect(hookFailureInfo(thrown), "a hook failure").thrown,
			hookError,
			"the info should hold the hook's throw",
		);
	});

	await t.step("one whose cause is an issue from another copy", () => {
		// Given: a Panic whose cause has an issue's shape, built by no class of ours
		const failure = { payload: boom(), thrown: new Error("hook broke") };
		const theirs = new Panic({
			name: HOOK_FAILURE_CODE,
			message: "the panic hook threw while reporting a panic",
			cause: issueFromAnotherCopy({
				value: failure,
				code: HOOK_FAILURE_CODE,
				message: "the panic hook threw while reporting a panic",
			}),
		});

		// When: reading its info
		const recognized = isSome(hookFailureInfo(theirs));

		// Then: it is recognized by the issue's shape and code
		assert(recognized, "another copy's hook failure should be recognized");

		assertStrictEquals(
			expect(hookFailureInfo(theirs), "a hook failure"),
			failure,
			"the info should be the issue's value itself",
		);
	});

	await t.step("a Panic built by hand with that cause", () => {
		// Given: a Panic built by hand around an issue with the hook failure's code
		const forged = new Panic({
			message: "forged",
			cause: issue({
				value: { payload: 1, thrown: 2 },
				code: HOOK_FAILURE_CODE,
				message: "forged",
			}),
		});

		// When: reading its info
		const recognized = isSome(hookFailureInfo(forged));

		// Then: it passes, the accepted cost of recognizing by code
		assert(recognized, "a Panic caused by that issue should be recognized");
	});

	await t.step("other causes and other payloads", () => {
		// Given: panics with the old name, another code, a value of another
		// shape, or a cause that throws, and values that aren't panics
		const revoked = Proxy.revocable({}, {});
		revoked.revoke();
		const others: unknown[] = [
			new Panic({
				name: "PanicHook",
				message: "old name",
				cause: { payload: 1, thrown: 2 },
			}),
			new Panic({
				message: "another code",
				cause: issue({
					value: { payload: 1, thrown: 2 },
					code: "panic/Other",
					message: "another code",
				}),
			}),
			new Panic({
				message: "another value",
				cause: issue({ value: null, code: HOOK_FAILURE_CODE, message: "m" }),
			}),
			new (class extends Panic<null> {
				override get cause(): never {
					throw new Error("no cause here");
				}
			})({ message: "cause getter throws", cause: null }),
			new Error("plain"),
			HOOK_FAILURE_CODE,
			undefined,
			revoked.proxy,
		];

		// When: reading the info of each
		const accepted = others.filter((other) => isSome(hookFailureInfo(other)));

		// Then: each is None, and none threw
		assertEquals(
			accepted,
			[],
			"hookFailureInfo should be None for every other cause and payload",
		);
	});
});

Deno.test("catchUnwind() adopts async work", async (t) => {
	await t.step("a resolving promise settles Ok later", async () => {
		// Given: a runtime with a recording hook
		/** The value the promise resolves with. */
		const VALUE = 7;

		const { runtime, reports } = recordingRuntime();

		// When: catching a function that returns a resolving promise
		const caught = runtime.catchUnwind(() => Promise.resolve(VALUE));

		// Then: the vow is pending, then settles Ok, and nothing was reported
		assert(
			isPending(caught),
			"a boundary over a promise should be pending at first",
		);

		assertEquals(
			await wait(caught),
			Ok(VALUE),
			"a resolving promise should settle Ok of its value",
		);

		assertEquals(reports, [], "a resolving promise should report nothing");
	});

	await t.step("a rejection is Panicked, reported once", async () => {
		// Given: a runtime with a recording hook and a payload
		const { runtime, reports } = recordingRuntime();
		const payload = boom();

		// When: catching an async function that rejects with it
		const result = await wait(
			runtime.catchUnwind(() => Promise.reject(payload)),
		);

		// Then: the result is Panicked of the payload, reported once
		assertStrictEquals(
			unwrapPanicked(result),
			payload,
			"a rejection should settle Panicked of its reason",
		);

		assertEquals(reports.length, 1, "a rejection should be reported once");
	});

	await t.step("a throw before any promise settles at once", () => {
		// Given: a runtime with a recording hook and a payload
		const { runtime, reports } = recordingRuntime();
		const payload = boom();

		// When: catching a function that throws before returning a promise
		const result = settledNow(
			runtime.catchUnwind((): Promise<number> => {
				throw payload;
			}),
		);

		// Then: the result is Panicked of the payload, reported once
		assertStrictEquals(
			unwrapPanicked(result),
			payload,
			"a throw before any promise should settle Panicked at once",
		);

		assertEquals(
			reports.length,
			1,
			"a throw before any promise should be reported once",
		);
	});

	await t.step("a resolving thenable is Ok", async () => {
		// Given: a runtime and a thenable (not a Promise) that resolves
		/** The value the thenable resolves with. */
		const VALUE = 3;

		const { runtime, reports } = recordingRuntime();

		// When: catching a function that returns it
		const result = await wait(
			runtime.catchUnwind(() => thenable<number>((resolve) => resolve(VALUE))),
		);

		// Then: the result is Ok and nothing was reported
		assertEquals(
			result,
			Ok(VALUE),
			"a resolving thenable should settle Ok of its value",
		);

		assertEquals(reports, [], "a resolving thenable should report nothing");
	});

	await t.step("a rejecting thenable is Panicked", async () => {
		// Given: a runtime and a thenable that rejects with a payload
		const { runtime, reports } = recordingRuntime();
		const payload = boom();

		// When: catching a function that returns it
		const result = await wait(
			runtime.catchUnwind(() => {
				return thenable<number>((_resolve, reject) => reject(payload));
			}),
		);

		// Then: the result is Panicked of the payload, reported once
		assertStrictEquals(
			unwrapPanicked(result),
			payload,
			"a rejecting thenable should settle Panicked of its reason",
		);

		assertEquals(
			reports.length,
			1,
			"a rejecting thenable should be reported once",
		);
	});

	await t.step("a thenable whose then throws is Panicked", async () => {
		// Given: a runtime and a thenable whose then method throws a payload
		const { runtime, reports } = recordingRuntime();
		const payload = boom();
		const hostile: PromiseLike<number> = {
			// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
			then: () => {
				throw payload;
			},
		};

		// When: catching a function that returns it
		const result = await wait(runtime.catchUnwind(() => hostile));

		// Then: the result is Panicked of the payload, reported once
		assertStrictEquals(
			unwrapPanicked(result),
			payload,
			"a thenable whose then throws should settle Panicked of the throw",
		);

		assertEquals(reports.length, 1, "a throwing then should be reported once");
	});

	await t.step("a then getter that throws is Panicked at once", () => {
		// Given: a runtime and a value whose then getter throws a payload
		const { runtime, reports } = recordingRuntime();
		const payload = boom();
		const hostile = {
			// biome-ignore lint/suspicious/noThenProperty: a hostile then getter is the subject under test
			get then(): never {
				throw payload;
			},
		};

		// When: catching a function that returns it
		const result = settledNow(runtime.catchUnwind(() => hostile));

		// Then: reading then was user code, so it is Panicked, reported once
		assertStrictEquals(
			unwrapPanicked(result),
			payload,
			"a throwing then getter should settle Panicked at once",
		);

		assertEquals(
			reports.length,
			1,
			"a throwing then getter should be reported once",
		);
	});

	await t.step("a thenable returned as data is flattened", async () => {
		// Given: a runtime and sync work whose value is a promise
		/** The value the promise returned as data resolves with. */
		const INNER = "inner";

		const { runtime } = recordingRuntime();
		const data = Promise.resolve(INNER);

		// When: catching it bare, and boxed
		const bare = runtime.catchUnwind(() => data);
		const boxed = settledNow(runtime.catchUnwind(() => ({ data })));

		// Then: bare is adopted as await adopts it, and the box keeps the value
		assertEquals(
			await wait(bare),
			Ok(INNER),
			"a bare promise should be adopted, as await adopts it",
		);

		assertStrictEquals(
			unwrap(boxed).data,
			data,
			"a promise inside a box should be kept as data",
		);
	});
});

Deno.test("catchUnwind() follows a thenable a thenable fulfills with", async () => {
	// Given: a thenable that fulfills with another thenable
	/** The value the inner thenable resolves with. */
	const VALUE = 5;

	const { runtime, reports } = recordingRuntime();
	const inner = thenable<number>((resolve) => resolve(VALUE));
	// A non-conforming thenable: it hands over a thenable, not a value
	const outer = {
		// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
		then: (onFulfilled: (value: PromiseLike<number>) => void): void => {
			onFulfilled(inner);
		},
	};

	// When: catching a function that returns the outer one
	const result = await wait(runtime.catchUnwind<unknown>(() => outer));

	// Then: the inner thenable's value is the Ok, as await would give
	assertEquals(
		result,
		Ok(VALUE),
		"a thenable fulfilled with a thenable should settle Ok of the inner value",
	);

	assertEquals(reports, [], "following a thenable should report nothing");
});

Deno.test("catchUnwind() reads a thenable's then once", async () => {
	// Given: a thenable whose then getter counts its reads, and one it fulfills with
	/** The value at the bottom of the thenable chain. */
	const VALUE = 3;

	/** One read per thenable in the chain: the outer and the inner. */
	const THENABLES = 2;

	const { runtime } = recordingRuntime();
	let reads = 0;
	const counted = (value: unknown) => {
		return {
			// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
			get then() {
				reads++;
				return (onFulfilled: (value: unknown) => void) => onFulfilled(value);
			},
		};
	};

	// When: catching a function that returns a thenable of a thenable of 3
	const result = await wait(
		runtime.catchUnwind<unknown>(() => counted(counted(VALUE))),
	);

	// Then: each then was read once, as await reads it
	assertEquals(
		result,
		Ok(VALUE),
		"a chain of thenables should settle Ok of the innermost value",
	);

	assertEquals(
		reads,
		THENABLES,
		"each thenable's then should be read once, as await reads it",
	);
});

Deno.test("catchUnwind() heeds only a thenable's first callback", () => {
	// Given: a thenable that fulfills, then rejects, then throws
	/** The value the thenable first fulfills with. */
	const VALUE = 1;

	const { runtime, reports } = recordingRuntime();
	const fickle: PromiseLike<number> = {
		// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
		then: (onFulfilled, onRejected) => {
			onFulfilled?.(VALUE);
			onRejected?.(boom());
			throw boom();
		},
	};

	// When: catching a function that returns it
	const result = settledNow(runtime.catchUnwind(() => fickle));

	// Then: it settled with the first callback, at once, and reported nothing
	assertEquals(
		result,
		Ok(VALUE),
		"a thenable should settle with its first callback, at once",
	);

	assertEquals(
		reports,
		[],
		"callbacks after the first should be ignored, so nothing is reported",
	);
});

Deno.test("A hook that throws on async work escapes after the vow settles", async () => {
	// Given: a runtime whose hook throws, and async work over a watched promise
	const runtime = definePanicRuntime();
	runtime.setHook(() => {
		throw new Error("reporter offline");
	});
	const payload = boom();
	let fail!: (reason: unknown) => void;
	const source = new WatchedPromise<number>((_resolve, reject) => {
		fail = reject;
	});
	const caught = runtime.catchUnwind(() => source);

	// When: the promise rejects; the callback's promise is caught here, since
	// in a program nothing holds it and it would crash the process
	const [callback] = source.derived;

	assert(
		callback !== undefined,
		"the boundary should have subscribed to the promise",
	);
	const escaped = callback.then(
		() => undefined,
		(reason: unknown) => reason,
	);
	fail(payload);
	const reason = await escaped;

	// Then: the vow settled as Panicked, and the Panic (panic/HookFailure) escaped
	assertEquals(
		source.derived.length,
		1,
		"the boundary should subscribe to the promise once",
	);

	assertStrictEquals(
		unwrapPanicked(settledNow(caught)),
		payload,
		"the vow should settle Panicked of the rejection before the hook fails",
	);

	assert(
		isSome(hookFailureInfo(reason)),
		"the hook-failure panic should escape the callback",
	);

	assertStrictEquals(
		expect(hookFailureInfo(reason), "a hook failure").payload,
		payload,
		"the escaping panic should carry the rejection",
	);
});

Deno.test("A hook that throws on a synchronous rejection escapes catchUnwind", async (t) => {
	const brokenRuntime = (): PanicRuntime => {
		const runtime = definePanicRuntime();
		runtime.setHook(() => {
			throw new Error("reporter offline");
		});
		return runtime;
	};
	const rejectsAtOnce = (payload: unknown): PromiseLike<number> => {
		return {
			// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
			then: (_onFulfilled, onRejected) => {
				onRejected?.(payload);
				return new Promise<never>(() => {});
			},
		};
	};

	await t.step("a thenable that rejects synchronously", () => {
		// Given: a runtime whose hook throws, and a thenable that rejects at once
		const runtime = brokenRuntime();
		const payload = boom();

		// When: catching a function that returns it
		const thrown = assertThrows(() => {
			runtime.catchUnwind(() => rejectsAtOnce(payload));
		}, "a hook failing on a synchronous rejection should escape catchUnwind");

		// Then: the Panic (panic/HookFailure) escapes synchronously, as when then throws
		assert(
			isSome(hookFailureInfo(thrown)),
			"what escapes should be the hook-failure panic",
		);

		assertStrictEquals(
			expect(hookFailureInfo(thrown), "a hook failure").payload,
			payload,
			"the escaping panic should carry the rejection",
		);
	});

	await t.step("a thenable whose then throws", () => {
		// Given: a runtime whose hook throws, and a thenable whose then throws
		const runtime = brokenRuntime();
		const payload = boom();
		const hostile: PromiseLike<number> = {
			// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
			then: () => {
				throw payload;
			},
		};

		// When: catching a function that returns it
		const thrown = assertThrows(
			() => runtime.catchUnwind(() => hostile),
			"a hook failing on a throwing then should escape catchUnwind",
		);

		// Then: the Panic (panic/HookFailure) escapes synchronously
		assert(
			isSome(hookFailureInfo(thrown)),
			"what escapes should be the hook-failure panic",
		);

		assertStrictEquals(
			expect(hookFailureInfo(thrown), "a hook failure").payload,
			payload,
			"the escaping panic should carry then's throw",
		);
	});

	await t.step("a nested thenable that rejects synchronously", () => {
		// Given: a thenable that fulfills at once with one that rejects at once
		const runtime = brokenRuntime();
		const payload = boom();
		const outer = {
			// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
			then: (onFulfilled: (value: PromiseLike<number>) => void): void => {
				onFulfilled(rejectsAtOnce(payload));
			},
		};

		// When: catching a function that returns the outer one
		const thrown = assertThrows(() => {
			runtime.catchUnwind<unknown>(() => outer);
		}, "a hook failing on a nested synchronous rejection should escape catchUnwind");

		// Then: the Panic (panic/HookFailure) escapes through both levels
		assert(
			isSome(hookFailureInfo(thrown)),
			"what escapes should be the hook-failure panic",
		);

		assertStrictEquals(
			expect(hookFailureInfo(thrown), "a hook failure").payload,
			payload,
			"the escaping panic should carry the inner rejection",
		);
	});
});

Deno.test("A hook that throws on a throwing dependent escapes its callback", async () => {
	// Given: a runtime whose hook throws, async work, and a throwing dependent
	/** The value the async work fulfills with. */
	const VALUE = 1;

	const runtime = definePanicRuntime();
	runtime.setHook(() => {
		throw new Error("reporter offline");
	});
	const bug = boom();
	let fulfill!: (value: number) => void;
	const source = new WatchedPromise<number>((resolve) => {
		fulfill = resolve;
	});
	const caught = runtime.catchUnwind(() => source);
	map(caught, () => {
		throw bug;
	});

	// When: the promise fulfills, with the callback's promise caught here
	const [callback] = source.derived;

	assert(
		callback !== undefined,
		"the boundary should have subscribed to the promise",
	);
	const escaped = callback.then(
		() => undefined,
		(reason: unknown) => reason,
	);
	fulfill(VALUE);
	const reason = await escaped;

	// Then: the vow still resolved, and the Panic (panic/HookFailure) escaped
	assertEquals(
		settledNow(caught),
		Ok(VALUE),
		"the vow should still settle Ok despite the throwing dependent",
	);

	assert(
		isSome(hookFailureInfo(reason)),
		"the hook-failure panic should escape the callback",
	);

	assertStrictEquals(
		expect(hookFailureInfo(reason), "a hook failure").payload,
		bug,
		"the escaping panic should carry the dependent's throw",
	);
});

Deno.test("A hook that throws on a rejection and a dependent lets the first escape", async () => {
	// Given: a runtime whose hook always throws, async work that will reject,
	// and a dependent that throws too
	const runtime = definePanicRuntime();
	const seen: unknown[] = [];
	runtime.setHook(({ payload }) => {
		seen.push(payload);
		throw new Error("reporter offline");
	});
	const rejection = boom();
	const bug = boom();
	let fail!: (reason: unknown) => void;
	const source = new WatchedPromise<number>((_, reject) => {
		fail = reject;
	});
	const caught = runtime.catchUnwind(() => source);
	map(caught, () => {
		throw bug;
	});

	// When: the promise rejects, with the callback's promise caught here
	const [callback] = source.derived;

	assert(
		callback !== undefined,
		"the boundary should have subscribed to the promise",
	);
	const escaped = callback.then(
		() => undefined,
		(reason: unknown) => reason,
	);
	fail(rejection);
	const reason = await escaped;

	// Then: both were reported, the vow settled, and the rejection's failure escaped
	assertEquals(
		seen,
		[rejection, bug],
		"the hook should be offered the rejection, then the dependent's throw",
	);

	assert(
		isPanicked(settledNow(caught)),
		"the vow should settle Panicked of the rejection",
	);

	assert(
		isSome(hookFailureInfo(reason)),
		"a hook-failure panic should escape the callback",
	);

	assertStrictEquals(
		expect(hookFailureInfo(reason), "a hook failure").payload,
		rejection,
		"the first failure, the rejection's, should be the one that escapes",
	);
});

Deno.test("Dependents of an async boundary's vow run inside it", async () => {
	// Given: a runtime with a recording hook and async work
	/** The value the async work resolves with. */
	const VALUE = 1;

	const { runtime, reports } = recordingRuntime();
	const bug = boom();
	const caught = runtime.catchUnwind(() => Promise.resolve(VALUE));
	const seen: unknown[] = [];

	// When: one dependent throws, and another records the outcome
	map(caught, () => {
		throw bug;
	});
	map(caught, (outcome) => seen.push(outcome));
	await wait(caught);

	// Then: every dependent ran, and the throw itself was reported, not left unhandled
	assertEquals(
		seen,
		[Ok(VALUE)],
		"a dependent after a throwing one should still run",
	);

	assertEquals(
		reports.length,
		1,
		"the dependent's throw should be reported once",
	);

	assertStrictEquals(
		reports[0]?.payload,
		bug,
		"the report should carry the dependent's throw",
	);
});

Deno.test("A dependent that unwraps a Panicked doesn't report it again", async () => {
	// Given: async work that rejects with a panic, and a dependent that unwraps it
	const { runtime, reports } = recordingRuntime();
	const payload = boom();
	const caught = runtime.catchUnwind(() => Promise.reject(payload));
	map(caught, unwrap);

	// When: the work settles, and the dependent rethrows the same payload
	await wait(caught);

	// Then: the hook saw the payload once; the single throw kept its identity
	assertEquals(
		reports.length,
		1,
		"a payload rethrown by a dependent should not be reported again",
	);

	assertStrictEquals(
		reports[0]?.payload,
		payload,
		"the one report should carry the payload",
	);
});

Deno.test("catchUnwind() of a resolve reports a single throwing waiter once", async (t) => {
	await t.step("a waiter that unwraps a reported Panicked", () => {
		// Given: a payload this runtime already reported, and a waiter that
		// unwraps the Panicked it was caught into
		const { runtime, reports } = recordingRuntime();
		const payload = boom();
		const exit = settledNow(
			runtime.catchUnwind((): number => {
				throw payload;
			}),
		);
		const { vow, resolve } = vowWithResolver<number>();
		map(vow, () => unwrap(exit));

		// When: waking the waiter inside a boundary
		const caught = settledNow(runtime.catchUnwind(() => resolve(1)));

		// Then: the payload was reported once, and is the one caught
		assertEquals(
			reports.length,
			1,
			"a payload already reported should not be reported again by the waiter",
		);

		assertStrictEquals(
			unwrapPanicked(caught),
			payload,
			"the boundary should catch the waiter's rethrown payload",
		);
	});

	await t.step("a single throw at the end of a nested derived chain", () => {
		// Given: one throwing waiter three derivations down
		const { runtime, reports } = recordingRuntime();
		const bug = boom();
		const { vow, resolve } = vowWithResolver<number>();
		map(
			andThen(
				zip(
					map(vow, (n) => n * 2),
					resolved("x"),
				),
				([n]) => {
					return resolved(n);
				},
			),
			() => {
				throw bug;
			},
		);

		// When: resolving the source inside a boundary
		runtime.catchUnwind(() => resolve(1));

		// Then: the throw surfaced unchanged and was reported once
		assertEquals(
			reports.map(({ payload }) => payload),
			[bug],
			"a single throw down a derived chain should surface unchanged and be reported once",
		);
	});

	await t.step("async work's single throw down a derived chain", async () => {
		// Given: async work and one throwing waiter two derivations down
		const { runtime, reports } = recordingRuntime();
		const payload = boom();
		const caught = runtime.catchUnwind(() => Promise.reject(payload));
		map(
			map(caught, (outcome) => outcome),
			(outcome) => unwrap(outcome),
		);

		// When: the work settles, and the waiter rethrows the payload
		await wait(caught);

		// Then: the payload was reported once
		assertEquals(
			reports.map(({ payload: reported }) => reported),
			[payload],
			"a payload rethrown down a derived chain should be reported once",
		);
	});
});

/**
 * The throws a vow's `vow/DependentsThrew` panic holds, read by shape from
 * its issue cause; `undefined` if `payload` is not such a panic.
 */
function dependentsThrewOf(payload: unknown): readonly unknown[] | undefined {
	if (!(payload instanceof Panic)) return undefined;
	const cause = readIssue(payload.cause);
	if (cause === undefined || code(cause) !== "vow/DependentsThrew") {
		return undefined;
	}
	const facts = value(cause);
	if (typeof facts !== "object" || facts === null || !("thrown" in facts)) {
		return undefined;
	}
	const { thrown } = facts;
	return Array.isArray(thrown) ? thrown : undefined;
}

Deno.test("Several throwing dependents are one vow panic's report", async (t) => {
	await t.step("fresh throws", async () => {
		// Given: async work with two dependents that throw different payloads
		const { runtime, reports } = recordingRuntime();
		const first = new Error("first");
		const second = "second";
		const caught = runtime.catchUnwind(() => Promise.resolve(1));
		map(caught, () => {
			throw first;
		});
		map(caught, () => {
			throw second;
		});

		// When: the work settles
		await wait(caught);

		// Then: one report, of vow's own panic holding both, in order
		assertEquals(
			reports.length,
			1,
			"several throwing dependents should make one report",
		);
		const [report] = reports;

		assertInstanceOf(report?.payload, Panic, "the report should be a Panic");

		assertEquals(
			report.payload.name,
			"Panic (vow/DependentsThrew)",
			"the report should be vow's own panic, not a foreign wrapper",
		);

		assertEquals(
			dependentsThrewOf(report.payload),
			[first, second],
			"the panic's issue should hold every throw, in order",
		);
	});

	await t.step("an entry reported before is accepted again", () => {
		// Given: a payload already reported, and two waiters, one unwrapping it
		/** The payload's report, then the vow panic's. */
		const REPORTS = 2;

		const { runtime, reports } = recordingRuntime();
		const payload = boom();
		const exit = settledNow(
			runtime.catchUnwind((): number => {
				throw payload;
			}),
		);
		const other = new Error("other");
		const { vow, resolve } = vowWithResolver<number>();
		map(vow, () => unwrap(exit));
		map(vow, () => {
			throw other;
		});

		// When: waking both inside a boundary
		runtime.catchUnwind(() => resolve(1));

		// Then: the payload, then the vow panic holding it again
		assertEquals(
			reports.length,
			REPORTS,
			"the payload and then the vow panic should each be reported",
		);

		assertStrictEquals(
			reports[0]?.payload,
			payload,
			"the first report should be the payload's own",
		);
		const second = reports[1]?.payload;

		// Report-once is by identity: it never looks inside the issue's value
		assertEquals(
			dependentsThrewOf(second),
			[payload, other],
			"the vow panic's issue should hold the already-reported payload again",
		);
	});
});

Deno.test("A user's own AggregateError is reported as one payload", async (t) => {
	await t.step("thrown by sync work", () => {
		// Given: work that throws a plain AggregateError
		const { runtime, reports } = recordingRuntime();
		const aggregate = new AggregateError([new Error("a"), new Error("b")]);

		// When: catching it
		runtime.catchUnwind(() => {
			throw aggregate;
		});

		// Then: the hook saw it once, whole
		assertEquals(
			reports.length,
			1,
			"a thrown AggregateError should be reported once",
		);

		const payload = reports[0]?.payload;

		assertInstanceOf(payload, Panic, "the report should be a Panic");

		assertStrictEquals(
			payload.cause,
			aggregate,
			"the report should wrap the AggregateError whole",
		);
	});

	await t.step("thrown by a single dependent", async () => {
		// Given: async work whose one dependent throws a plain AggregateError
		const { runtime, reports } = recordingRuntime();
		const aggregate = new AggregateError([new Error("a"), new Error("b")]);
		const caught = runtime.catchUnwind(() => Promise.resolve(1));
		map(caught, () => {
			throw aggregate;
		});

		// When: the work settles
		await wait(caught);

		// Then: the hook saw that very error once, untouched
		assertEquals(
			reports.length,
			1,
			"a dependent's AggregateError should be reported once",
		);

		const payload = reports[0]?.payload;

		assertInstanceOf(payload, Panic, "the report should be a Panic");

		assertStrictEquals(
			payload.cause,
			aggregate,
			"the report should wrap that very AggregateError, untouched",
		);
	});
});

Deno.test("recover() converts a caught payload into an app error", () => {
	// Given: a runtime and an app-level conversion
	const { runtime } = recordingRuntime();
	const toAppError = (payload: unknown): Result<number, string> => {
		return Err(
			payload instanceof Panic ? `panic: ${payload.message}` : "unknown",
		);
	};
	const work = (): Result<number, string> => {
		return panic({ message: "bad state", cause: null });
	};

	// When: catching a panic around fallible work and recovering from it
	const result = recover(settledNow(runtime.catchUnwind(work)), toAppError);

	// Then: the handler's Err is the work's Result
	assertEquals(
		unwrapErr(result),
		"panic: bad state",
		"recover() should turn the caught panic into the app's error",
	);
});

Deno.test("defaultPanicHook writes a 'panicked:' report to console.error", async (t) => {
	await t.step("Error payload prints its own header once, then frames", () => {
		// Given: a stubbed console.error and a Panic with this engine's stack
		using error = stub(console, "error");
		const payload = boom();

		// When: the default hook reports it
		defaultPanicHook({ payload, stack: payload.stack });

		// Then: the first line is the header, whatever the engine's stack format,
		// and the engine's own header (if any) is not repeated below it
		assertEquals(
			error.calls.length,
			1,
			"the default hook should write one report",
		);
		const [header, next] = String(error.calls[0]?.args[0]).split("\n");

		assertEquals(
			header,
			"panicked: Panic: boom",
			"the report should open with a 'panicked:' header naming the payload",
		);

		assert(
			next === undefined || !next.endsWith(": boom"),
			"the engine's own header should not be repeated below ours",
		);
	});

	const stacks: [
		engine: string,
		payload: Error,
		stack: string,
		report: string,
	][] = [
		[
			"V8",
			boom(),
			"Panic: boom\n    at f (a.js:1:1)",
			"panicked: Panic: boom\n    at f (a.js:1:1)",
		],
		[
			"Bun, whose header names the base class",
			boom(),
			"Error: boom\n    at f (a.js:1:1)",
			"panicked: Panic: boom\n    at f (a.js:1:1)",
		],
		[
			"Firefox and WebKit, frames only",
			boom(),
			"f@a.js:1:1\n@a.js:2:1\n",
			"panicked: Panic: boom\nf@a.js:1:1\n@a.js:2:1",
		],
		[
			"a multi-line message",
			new Panic({ message: "one\ntwo", cause: null }),
			"Panic: one\ntwo\n    at f (a.js:1:1)",
			"panicked: Panic: one\ntwo\n    at f (a.js:1:1)",
		],
		[
			"a multi-line message, frames only",
			new Panic({ message: "one\ntwo", cause: null }),
			"f@a.js:1:1",
			"panicked: Panic: one\ntwo\nf@a.js:1:1",
		],
		["no frames", boom(), "Panic: boom", "panicked: Panic: boom"],
		[
			"an empty message (V8)",
			new Error(""),
			"Error\n    at f (a.js:1:1)",
			"panicked: Error\n    at f (a.js:1:1)",
		],
		[
			"an empty message, frames only",
			new Error(""),
			"f@a.js:1:1",
			"panicked: Error\nf@a.js:1:1",
		],
	];

	for (const [engine, payload, stack, report] of stacks) {
		await t.step(`stack format: ${engine}`, () => {
			// Given: a stubbed console.error and an Error with that stack format
			using error = stub(console, "error");

			// When: the default hook reports it
			defaultPanicHook({ payload, stack });

			// Then: the payload's header comes first, then the frames alone
			assertEquals(
				error.calls[0]?.args,
				[report],
				"the report should be the payload's header, then the frames alone",
			);
		});
	}

	await t.step("primitive payload prints as a string", () => {
		// Given: a stubbed console.error
		using error = stub(console, "error");

		// When: the default hook reports a symbol
		defaultPanicHook({ payload: Symbol("s"), stack: undefined });

		// Then: it prints the payload's string form
		assertEquals(
			error.calls[0]?.args,
			["panicked: Symbol(s)"],
			"a primitive payload should print as its string form",
		);
	});

	await t.step("object payload is handed to the console to format", () => {
		// Given: a stubbed console.error and an object payload
		/** The console.error arguments: the header, then the object itself. */
		const ARGUMENTS = 2;

		using error = stub(console, "error");
		const payload = Object.create(null);

		// When: the default hook reports it
		defaultPanicHook({ payload, stack: undefined });

		// Then: the object is passed through unformatted
		assertEquals(
			error.calls[0]?.args.length,
			ARGUMENTS,
			"the hook should pass a header and the object as two arguments",
		);

		assertStrictEquals(
			error.calls[0]?.args[1],
			payload,
			"the object payload should be handed to the console unformatted",
		);
	});

	await t.step("a fresh runtime reports through it", () => {
		// Given: a stubbed console.error and a fresh runtime
		using error = stub(console, "error");
		const runtime = definePanicRuntime();

		// When: the runtime catches a panic
		runtime.catchUnwind(() => panic({ message: "default", cause: null }));

		// Then: the default hook printed one report
		assertEquals(
			error.calls.length,
			1,
			"a fresh runtime should report through the default hook",
		);
	});
});

Deno.test("defaultPanicHook renders an issue cause with issue's render", async (t) => {
	/** A stack as V8 writes it for the panic below: its header, then frames. */
	const STACK =
		"Panic (config/LoadFailed): Couldn't load the config.\n    at load (app.js:1:1)";

	/**
	 * The report: the panic's header, the rendered issue without its heading
	 * (which would repeat the header's message), then the frames.
	 */
	const REPORT = [
		"panicked: Panic (config/LoadFailed): Couldn't load the config.",
		"caused by config/NotFound: No config file at `app.json`.",
		"  hint: Create one, or run with the default config.",
		"    at load (app.js:1:1)",
	].join("\n");

	/** A panic message of the caller's own, which the issue's doesn't start. */
	const CALLER_MESSAGE = "Startup stopped.";

	/** A stack as V8 writes it for a panic with the caller's message. */
	const CALLER_STACK =
		"Panic (config/LoadFailed): Startup stopped.\n    at load (app.js:1:1)";

	/** What a struct's params are stored under, as the console would show it. */
	const STRUCT_KEY = "Symbol(@sekhmet/struct@1)";

	/** The wording of the issue at the bottom of the chain. */
	const NOT_FOUND = {
		code: "config/NotFound",
		message: "No config file at `app.json`.",
		hint: "Create one, or run with the default config.",
	};

	/** The wording of the issue that wraps it, and names the panic. */
	const LOAD_FAILED = {
		code: "config/LoadFailed",
		message: "Couldn't load the config.",
	};

	await t.step("raised with no message, the heading prints once", () => {
		// Given: a stubbed console.error and a panic raised from an issue chain,
		// whose message is the issue's
		using error = stub(console, "error");
		const notFound = issue({ value: "app.json", ...NOT_FOUND });
		const payload = assertThrows(
			() => raiseToPanic(wrap(notFound, LOAD_FAILED)),
			Panic,
			undefined,
			"raising an issue should throw a Panic",
		);

		// When: the default hook reports it
		defaultPanicHook({ payload, stack: STACK });

		// Then: one string: the header, the rest of the issue, then the frames
		assertEquals(
			error.calls[0]?.args,
			[REPORT],
			"the report should say the issue's message once, then its causes",
		);

		assert(
			!String(error.calls[0]?.args[0]).includes(STRUCT_KEY),
			"the report should not show the issue's struct",
		);
	});

	await t.step("an issue from another copy", () => {
		// Given: a stubbed console.error and a panic whose cause is another
		// copy's issue, wrapping another copy's issue
		using error = stub(console, "error");
		const notFound = issueFromAnotherCopy({ value: "app.json", ...NOT_FOUND });
		const payload = new Panic({
			name: LOAD_FAILED.code,
			message: LOAD_FAILED.message,
			cause: issueFromAnotherCopy({
				value: { cause: notFound },
				...LOAD_FAILED,
			}),
		});

		// When: the default hook reports it
		defaultPanicHook({ payload, stack: STACK });

		// Then: it renders as this copy's issue would, recognized by its shape
		assertEquals(
			error.calls[0]?.args,
			[REPORT],
			"another copy's issue should render as this copy's does",
		);
	});

	await t.step("raised with a message of its own, both print", () => {
		/** The report: the caller's message, the whole issue, then the frames. */
		const BOTH = [
			"panicked: Panic (config/LoadFailed): Startup stopped.",
			"config/LoadFailed: Couldn't load the config.",
			"caused by config/NotFound: No config file at `app.json`.",
			"  hint: Create one, or run with the default config.",
			"    at load (app.js:1:1)",
		].join("\n");

		// Given: a stubbed console.error and a panic raised with the caller's
		// message
		using error = stub(console, "error");
		const notFound = issue({ value: "app.json", ...NOT_FOUND });
		const payload = assertThrows(
			() => {
				return raiseToPanic(wrap(notFound, LOAD_FAILED), {
					message: CALLER_MESSAGE,
				});
			},
			Panic,
			undefined,
			"raising an issue should throw a Panic",
		);

		// When: the default hook reports it
		defaultPanicHook({ payload, stack: CALLER_STACK });

		// Then: the header says the caller's message, and the issue its own
		assertEquals(
			error.calls[0]?.args,
			[BOTH],
			"a different message should leave the issue's heading in",
		);
	});

	await t.step("a multi-line message that starts with the issue's", () => {
		/** Facts a caller adds after the issue's message, as workflow's do. */
		const FACTS = "\n  expected: 1\n  actual: 2";

		/** The report: the multi-line header, the issue's causes, the frames. */
		const ONCE = [
			"panicked: Panic (config/LoadFailed): Couldn't load the config.",
			"  expected: 1",
			"  actual: 2",
			"caused by config/NotFound: No config file at `app.json`.",
			"  hint: Create one, or run with the default config.",
			"    at load (app.js:1:1)",
		].join("\n");

		// Given: a stubbed console.error and a panic whose message is the
		// issue's, followed by facts on lines of their own
		using error = stub(console, "error");
		const notFound = issue({ value: "app.json", ...NOT_FOUND });
		const said = `${LOAD_FAILED.message}${FACTS}`;
		const payload = assertThrows(
			() => raiseToPanic(wrap(notFound, LOAD_FAILED), { message: said }),
			Panic,
			undefined,
			"raising an issue should throw a Panic",
		);

		// When: the default hook reports it
		defaultPanicHook({
			payload,
			stack: `Panic (config/LoadFailed): ${said}\n    at load (app.js:1:1)`,
		});

		// Then: the issue's message prints once, in the header
		assertEquals(
			error.calls[0]?.args,
			[ONCE],
			"a message that starts with the issue's should not repeat it",
		);
	});

	await t.step("an issue is read once", () => {
		/** The report, rendered from what the cause held at its first read. */
		const FIRST_READ = [
			"panicked: Panic (config/LoadFailed): Startup stopped.",
			"config/LoadFailed: Couldn't load the config.",
			"    at load (app.js:1:1)",
		].join("\n");

		// Given: a stubbed console.error and a panic whose cause has an issue's
		// shape at the first read, then throws on every read after
		using error = stub(console, "error");
		let reads = 0;
		const params = {
			value: null,
			get code(): string {
				reads++;
				if (reads > 1) throw new Error("read once only");
				return LOAD_FAILED.code;
			},
			message: LOAD_FAILED.message,
		};
		const payload = new Panic({
			name: LOAD_FAILED.code,
			message: CALLER_MESSAGE,
			cause: issueFromAnotherCopy(params),
		});

		// When: the default hook reports it
		defaultPanicHook({ payload, stack: CALLER_STACK });

		// Then: it renders the one read, never reading the cause again
		assertEquals(
			error.calls[0]?.args,
			[FIRST_READ],
			"the issue should render from a single read, without throwing",
		);
	});

	await t.step("a hostile cause", () => {
		/** The report's header for the panic below. */
		const HEADER = "panicked: Panic: bad state";

		// Given: a stubbed console.error and a panic whose cause refuses every read
		using error = stub(console, "error");
		const refuse = (): never => {
			throw new Error("no reads here");
		};
		const hostile = new Proxy(
			{},
			{ get: refuse, has: refuse, ownKeys: refuse, getPrototypeOf: refuse },
		);
		const payload = new Panic({ message: "bad state", cause: hostile });

		// When: the default hook reports it
		defaultPanicHook({ payload, stack: "Panic: bad state" });

		// Then: it reports without throwing, the cause left to the console
		assertEquals(
			error.calls[0]?.args[0],
			HEADER,
			"a hostile cause should not stop the report",
		);
	});

	await t.step("a hook failure shows what the hook threw and reported", () => {
		/** The panic's message, which names what the hook threw and reported. */
		const MESSAGE =
			"The panic hook threw Error: reporter offline while reporting Panic: bad state.";

		/** The issue's message: stable wording, with no runtime values. */
		const ISSUE_MESSAGE = "The panic hook threw while reporting a panic.";

		// Given: a stubbed console.error, and an outer runtime with the default
		// hook around one whose hook throws
		using error = stub(console, "error");
		const outer = definePanicRuntime();
		const inner = definePanicRuntime();
		inner.setHook(() => {
			throw new Error("reporter offline");
		});

		// When: the inner hook fails, and the outer default hook reports it
		outer.catchUnwind(() => {
			return inner.catchUnwind(() =>
				panic({ message: "bad state", cause: null }),
			);
		});

		// Then: the header names the two values, and the issue follows it in its
		// stable wording, before the engine's frames
		const lines = String(error.calls[0]?.args[0]).split("\n");

		assertEquals(
			lines.slice(0, 2),
			[
				`panicked: Panic (panic/HookFailure): ${MESSAGE}`,
				`panic/HookFailure: ${ISSUE_MESSAGE}`,
			],
			"the header should name both values, with the issue right under it",
		);
	});
});
