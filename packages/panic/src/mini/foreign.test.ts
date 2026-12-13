/**
 * Foreign throws: what a boundary does with a throw of anything but a
 * `Panic`. It wraps the value in a `Panic` whose cause is that value, reports
 * the wrapper once, and settles `Panicked` with it. A `Panic` passes through
 * unwrapped.
 */
import { expect, isSome } from "@sekhmet/enum/option/mini";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { poll } from "@sekhmet/vow/mini/accessors";
import type { Vow } from "@sekhmet/vow/mini/core";
import { map, wait } from "@sekhmet/vow/mini/impl";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertMatch,
	assertNotStrictEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { stub } from "@std/testing/mock";
import { Panic, type PanicSource } from "@/src/mini/core.ts";
import { asPanic } from "@/src/mini/foreign.ts";
import {
	definePanicRuntime,
	hookFailureInfo,
	type PanicHookInfo,
	type PanicRuntime,
} from "@/src/mini/runtime.ts";
import { unwrapPanicked } from "@/src/outcome/mini/panic.ts";
import { unwrap } from "@/src/outcome/mini/unwrap.ts";

/** A runtime whose hook records every report instead of printing it. */
function recordingRuntime(): {
	readonly runtime: PanicRuntime;
	readonly reports: readonly PanicHookInfo[];
} {
	const runtime = definePanicRuntime();
	const reports: PanicHookInfo[] = [];
	runtime.setHook((info) => {
		reports.push(info);
	});
	return { runtime, reports };
}

/** The outcome of sync work, which a boundary settles before it returns. */
function settledNow<T>(vow: Vow<T>): T {
	return expectReady(poll(vow), "sync work settles before catchUnwind returns");
}

/** Work that throws `payload`. */
function throwing(payload: unknown): () => never {
	return () => {
		throw payload;
	};
}

/** The `Panic` a fresh, silent runtime's boundary settles a thrown value as. */
function caughtPanic(thrown: unknown): Panic<unknown> {
	const { runtime } = recordingRuntime();
	const caught = settledNow(runtime.catchUnwind(throwing(thrown)));
	const payload = unwrapPanicked(caught);

	assertInstanceOf(payload, Panic, "a boundary should settle a Panic");

	return payload;
}

Deno.test("a thrown string crossing three boundaries is reported once", () => {
	/** A primitive, which has no identity of its own. */
	const THROWN = "plain string";

	// Given: a runtime with a recording hook
	const { runtime, reports } = recordingRuntime();

	// When: three nested boundaries each catch it and unwrap it outward
	const outer = runtime.catchUnwind(() => {
		return unwrap(
			settledNow(
				runtime.catchUnwind(() => {
					return unwrap(settledNow(runtime.catchUnwind(throwing(THROWN))));
				}),
			),
		);
	});

	// Then: it was reported once, as the wrapper the outermost boundary holds
	assertEquals(
		reports.length,
		1,
		"a thrown string should be reported once, however many boundaries it crosses",
	);

	assertStrictEquals(
		unwrapPanicked(settledNow(outer)),
		reports[0]?.payload,
		"the outermost boundary should hold the wrapper the hook saw",
	);
});

Deno.test("every foreign value is wrapped in a Panic whose cause is the value", async (t) => {
	const thrown: [kind: string, value: unknown, message: string][] = [
		["an Error", new TypeError("bad port"), "TypeError: bad port"],
		["an Error with no message", new RangeError(""), "RangeError"],
		["a string", "offline", "offline"],
		["an empty string", "", "an empty string"],
		["undefined", undefined, "undefined"],
		["null", null, "null"],
		["a symbol", Symbol("stop"), "Symbol(stop)"],
		["an object with a message", { message: "busy", code: 7 }, "busy"],
		["a plain object", { code: 7 }, "[object Object]"],
		["a null-prototype object", Object.create(null), "[object Object]"],
		["a function", () => {}, "[object Function]"],
	];

	for (const [kind, value, message] of thrown) {
		await t.step(kind, () => {
			// Given: a runtime with a recording hook
			const { runtime, reports } = recordingRuntime();

			// When: sync work throws the value
			const caught = settledNow(runtime.catchUnwind(throwing(value)));

			// Then: the Panicked holds a Panic with the value as its cause
			const payload = unwrapPanicked(caught);

			assertInstanceOf(
				payload,
				Panic,
				"a foreign throw should settle as a Panic",
			);

			assertStrictEquals(
				payload.cause,
				value,
				"the wrapper's cause should be the value thrown",
			);

			assertEquals(
				[payload.name, payload.message],
				["Panic (Foreign)", message],
				"the wrapper should say it is foreign, and describe the value",
			);

			// Then: the hook saw that wrapper, once, with its stack
			assertEquals(
				reports,
				[{ payload, stack: payload.stack }],
				"the hook should see the wrapper once, with a stack",
			);
		});
	}
});

Deno.test("a rejection is wrapped as a throw is, once across async boundaries", async () => {
	/** A rejection reason with no identity. */
	const REASON = "offline";

	// Given: a runtime with a recording hook
	const { runtime, reports } = recordingRuntime();

	// When: an inner boundary adopts a rejection and an outer one unwraps it
	const outer = await wait(
		runtime.catchUnwind(async () => {
			return unwrap(
				await wait(runtime.catchUnwind(() => Promise.reject(REASON))),
			);
		}),
	);

	// Then: one report, of the wrapper the outer boundary holds
	const payload = unwrapPanicked(outer);

	assertInstanceOf(payload, Panic, "a rejection should settle as a Panic");

	assertStrictEquals(
		payload.cause,
		REASON,
		"the wrapper's cause should be the rejection's reason",
	);

	assertEquals(
		reports.map((report) => report.payload),
		[payload],
		"a rejection should be reported once, as its wrapper",
	);
});

Deno.test("a thenable that rejects is wrapped, whether it rejects or throws", async (t) => {
	/** What the thenable fails with. */
	const REASON = "offline";

	const failing: [kind: string, work: () => PromiseLike<never>][] = [
		[
			"rejects at once",
			() => ({
				// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
				then: (_onFulfilled, onRejected) => {
					onRejected?.(REASON);
					return Promise.race([]);
				},
			}),
		],
		[
			"throws from then",
			() => ({
				// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
				then: () => {
					throw REASON;
				},
			}),
		],
	];

	for (const [kind, work] of failing) {
		await t.step(kind, () => {
			// Given: a runtime with a recording hook
			const { runtime, reports } = recordingRuntime();

			// When: a boundary adopts the thenable
			const payload = unwrapPanicked(settledNow(runtime.catchUnwind(work)));

			// Then: the wrapper was settled, and reported once
			assertInstanceOf(
				payload,
				Panic,
				"a thenable's failure should be wrapped",
			);

			assertStrictEquals(
				payload.cause,
				REASON,
				"the wrapper's cause should be what the thenable failed with",
			);

			assertEquals(
				reports.map((report) => report.payload),
				[payload],
				"a thenable's failure should be reported once, as its wrapper",
			);
		});
	}
});

Deno.test("a Panic passes through a boundary unwrapped", async (t) => {
	/** A `Panic` class of a program's own. */
	class ConfigPanic extends Panic<string> {
		constructor(source: PanicSource<string>) {
			super(source);
		}
	}

	const panics: [kind: string, build: () => Panic<unknown>][] = [
		["a Panic", () => new Panic({ message: "boom", cause: null })],
		["a subclass", () => new ConfigPanic({ message: "boom", cause: "port" })],
		[
			"a frozen Panic",
			() => {
				const frozen = new Panic({ message: "boom", cause: null });
				Object.freeze(frozen);

				return frozen;
			},
		],
	];

	for (const [kind, build] of panics) {
		await t.step(kind, () => {
			// Given: a panic
			const payload = build();

			// When: a boundary catches it
			const caught = caughtPanic(payload);

			// Then: the Panicked holds that very panic
			assertStrictEquals(
				caught,
				payload,
				"a Panic should travel as itself, never wrapped",
			);
		});
	}
});

Deno.test("a look-alike Panic is wrapped, so a Panicked always holds a real one", async (t) => {
	const real = new Panic({ message: "boom", cause: null });
	const lookAlikes: [kind: string, value: unknown][] = [
		["a Proxy of a Panic", new Proxy(real, {})],
		["an object with Panic's prototype", Object.create(Panic.prototype)],
		["Panic's prototype", Panic.prototype],
		[
			"another copy's Panic, by name",
			Object.assign(new Error("boom"), { name: "Panic", id: "1" }),
		],
	];

	for (const [kind, value] of lookAlikes) {
		await t.step(kind, () => {
			// Given: a value that only looks like a Panic

			// When: a boundary catches it
			const caught = caughtPanic(value);

			// Then: it is the cause of a Panic whose fields can be read
			assertStrictEquals(
				caught.cause,
				value,
				"a look-alike should be wrapped like any foreign value",
			);

			assertMatch(
				caught.id,
				/^[0-9a-f-]{36}$/,
				"the wrapper should have an id",
			);
		});
	}
});

Deno.test("a hostile value never makes the boundary throw", async (t) => {
	const fail = (): never => {
		throw new Error("trap");
	};
	const revoked = Proxy.revocable({}, {});
	revoked.revoke();
	const circular = new Error("loop");
	circular.cause = circular;
	const hostile: [kind: string, value: unknown][] = [
		["a revoked Proxy", revoked.proxy],
		[
			"a throwing message getter",
			{
				get message() {
					return fail();
				},
			},
		],
		[
			"a throwing name getter",
			Object.defineProperty(new Error("x"), "name", { get: fail }),
		],
		[
			"a throwing stack getter",
			Object.defineProperty(new Error("x"), "stack", { get: fail }),
		],
		["a throwing toString", { toString: fail }],
		[
			"a throwing tag",
			{
				get [Symbol.toStringTag]() {
					return fail();
				},
			},
		],
		[
			"a throwing cause",
			{
				get cause() {
					return fail();
				},
			},
		],
		["a message that is no string", { message: { toString: fail } }],
		["every read trapped", new Proxy(new Error("x"), { get: fail })],
		["a trapped prototype", new Proxy({}, { getPrototypeOf: fail })],
		["a trapped has", new Proxy({}, { has: fail })],
		["a circular cause", circular],
	];

	for (const [kind, value] of hostile) {
		await t.step(kind, () => {
			// Given: a fresh runtime, with the default hook writing to a stub
			using error = stub(console, "error");
			const runtime = definePanicRuntime();

			// When: two boundaries of it catch the hostile value raw
			const caught = settledNow(runtime.catchUnwind(throwing(value)));
			const again = settledNow(runtime.catchUnwind(throwing(value)));

			// Then: both settled one Panic wrapping it, reported once
			const payload = unwrapPanicked(caught);

			assertStrictEquals(
				unwrapPanicked(again),
				payload,
				"a hostile value should be remembered like any object",
			);

			assertInstanceOf(
				payload,
				Panic,
				"a hostile value should settle as a Panic",
			);

			assertStrictEquals(
				payload.cause,
				value,
				"the wrapper's cause should be the hostile value",
			);

			assertEquals(
				error.calls.length,
				1,
				"the default hook should report a hostile value once",
			);
		});
	}
});

Deno.test("the default hook reports a value the console can't print", () => {
	/** What the console throws when it can't print the value. */
	const UNPRINTABLE = new Error("cannot inspect");

	// Given: a console that fails on the value, and prints only text
	const printed: unknown[] = [];
	using _error = stub(console, "error", (...args: unknown[]) => {
		if (args.length > 1) throw UNPRINTABLE;
		printed.push(...args);
	});

	// When: a boundary with the default hook catches the value
	const caught = settledNow(
		definePanicRuntime().catchUnwind(throwing({ code: 7 })),
	);

	// Then: the boundary still recovered, and the report's text was printed
	assertInstanceOf(
		unwrapPanicked(caught),
		Panic,
		"a value the console can't print should not be a double fault",
	);

	assertEquals(printed.length, 1, "the report's text should still be printed");

	assertMatch(
		String(printed[0]),
		/^panicked: Panic \(Foreign\): \[object Object\]/,
		"the text should still name the panic",
	);
});

Deno.test("a wrapped Error keeps its own stack, so a report shows where it was thrown", () => {
	/** The wrapped error's message. */
	const MESSAGE = "bad port";

	// Given: an Error made on an earlier line than the boundary that catches it,
	// and its own frames, without the header some engines open a stack with
	const thrown = new TypeError(MESSAGE);
	const own = thrown.stack ?? "";
	const header = `TypeError: ${MESSAGE}\n`;
	const frames = own.startsWith(header) ? own.slice(header.length) : own;

	// When: a boundary catches it
	const payload = caughtPanic(thrown);

	// Then: the wrapper's stack is its own header over the error's frames. Whole
	// frames, since Bun leaves some functions' names out of a stack
	assert(frames.trim() !== "", "the engine should record the error's frames");

	assertEquals(
		payload.stack?.trimEnd(),
		`Panic (Foreign): TypeError: ${MESSAGE}\n${frames}`.trimEnd(),
		"the wrapper's stack should be its header over the error's own frames",
	);
});

Deno.test("the console prints the thrown value as the wrapper's cause", () => {
	// Given: a caught foreign throw
	const payload = caughtPanic(new TypeError("bad port"));

	// When: reading its cause's property, as a console does
	const cause = Object.getOwnPropertyDescriptor(payload, "cause");

	// Then: it is an own, non-enumerable property, as `new Error`'s is
	assertEquals(
		cause,
		Object.getOwnPropertyDescriptor(
			new Error("", { cause: payload.cause }),
			"cause",
		),
		"the wrapper's cause should be a standard Error.cause",
	);
});

Deno.test("asPanic() gives a foreign throw's wrapper a name", async (t) => {
	/** The name the wrapper is given. */
	const NAME = "CleanupFailed";

	await t.step("a foreign value is wrapped under it", () => {
		// Given: a thrown Error
		const thrown = new TypeError("bad port");

		// When: it is made a panic by name
		const wrapped = asPanic({ thrown, name: NAME });

		// Then: the panic has the name, the Error's text, frames and identity
		assertEquals(
			[wrapped.name, wrapped.message],
			[`Panic (${NAME})`, "TypeError: bad port"],
			"the wrapper should carry its name and say what was thrown",
		);

		assert(
			wrapped.stack?.startsWith(`Panic (${NAME}): TypeError: bad port\n`),
			"the wrapper's stack should open with its own header",
		);

		assertStrictEquals(
			wrapped.cause,
			thrown,
			"the wrapper's cause should be the thrown value",
		);
	});

	await t.step("a Panic stays as it is", () => {
		// Given: a Panic
		const panic = new Panic({ message: "boom", cause: null });

		// When: it is made a panic by name
		const kept = asPanic({ thrown: panic, name: NAME });

		// Then: it is the same panic
		assertStrictEquals(kept, panic, "a Panic should never be wrapped");
	});

	await t.step("a boundary reports a wrapper thrown inside it as it is", () => {
		// Given: a runtime with a recording hook, and a named wrapper
		const { runtime, reports } = recordingRuntime();
		const wrapped = asPanic({ thrown: "offline", name: NAME });

		// When: a boundary catches it
		const caught = settledNow(runtime.catchUnwind(throwing(wrapped)));

		// Then: it was reported once, and settled, unwrapped
		assertStrictEquals(
			unwrapPanicked(caught),
			wrapped,
			"a named wrapper should travel as itself",
		);

		assertEquals(reports.length, 1, "a named wrapper should be reported once");
	});
});

Deno.test("the default hook prints a Panic's object cause", async (t) => {
	await t.step("a typed cause is handed to the console", () => {
		// Given: a stubbed console.error, and a Panic with a typed cause
		using error = stub(console, "error");
		const cause = { field: "port" };

		// When: the default hook reports it
		definePanicRuntime().catchUnwind(
			throwing(new Panic({ message: "bad config", cause })),
		);

		// Then: the cause is printed after the report
		assertStrictEquals(
			error.calls[0]?.args[1],
			cause,
			"a Panic's object cause should be handed to the console",
		);
	});

	await t.step("a cause that throws when read is left out", () => {
		// Given: a stubbed console.error, and a subclass whose cause throws
		using error = stub(console, "error");
		class Secretive extends Panic<unknown> {
			override get cause(): unknown {
				throw new Error("no cause for you");
			}
		}

		// When: the default hook reports it
		definePanicRuntime().catchUnwind(
			throwing(new Secretive({ message: "boom", cause: null })),
		);

		// Then: the report's text is printed alone
		assertEquals(
			error.calls[0]?.args.length,
			1,
			"an unreadable cause should leave the report's text alone",
		);
	});
});

Deno.test("the default hook prints what was thrown", async (t) => {
	await t.step("an Error's name, message and frames", () => {
		// Given: a stubbed console.error
		using error = stub(console, "error");

		// When: the default hook reports a thrown Error
		definePanicRuntime().catchUnwind(throwing(new TypeError("bad port")));

		// Then: one line names the wrapper and the error, and frames follow
		const [header, ...frames] = String(error.calls[0]?.args[0]).split("\n");

		assertEquals(
			header,
			"panicked: Panic (Foreign): TypeError: bad port",
			"the report should name the error and its message",
		);

		assert(
			frames.every((frame) => !frame.includes("bad port")),
			"the report should not repeat the message among the frames",
		);
	});

	await t.step("an object with no stack, by handing it to the console", () => {
		// Given: a stubbed console.error, and a thrown object
		using error = stub(console, "error");
		const thrown = { code: 7 };

		// When: the default hook reports it
		definePanicRuntime().catchUnwind(throwing(thrown));

		// Then: the object is printed after the report
		assertStrictEquals(
			error.calls[0]?.args[1],
			thrown,
			"a thrown object should be handed to the console to format",
		);
	});
});

Deno.test("one failure that reaches several boundaries raw is reported once", async (t) => {
	await t.step("a rejected promise given to two boundaries", async () => {
		// Given: a promise that rejects, adopted by two boundaries
		const { runtime, reports } = recordingRuntime();
		const error = new Error("offline");
		const rejected = Promise.reject(error);
		const first = runtime.catchUnwind(() => rejected);
		const second = runtime.catchUnwind(() => rejected);

		// When: both settle
		const payloads = [
			unwrapPanicked(await wait(first)),
			unwrapPanicked(await wait(second)),
		];

		// Then: they hold one wrapper, reported once
		assertStrictEquals(
			payloads[0],
			payloads[1],
			"both boundaries should settle with the same wrapper",
		);

		assertEquals(
			reports.map((report) => report.payload),
			[payloads[0]],
			"one rejection should be reported once",
		);
	});

	await t.step("a cached rejection awaited by five boundaries", async () => {
		/** How many boundaries await the one cached promise. */
		const AWAITERS = 5;

		// Given: a cached load that rejects
		const { runtime, reports } = recordingRuntime();
		const cached = Promise.reject(new Error("offline"));

		// When: five boundaries await it, in async work of their own
		const caught = Array.from({ length: AWAITERS }, () => {
			return runtime.catchUnwind(async () => await cached);
		});
		await Promise.all(caught.map((vow) => wait(vow)));

		// Then: the rejection was reported once
		assertEquals(
			reports.length,
			1,
			"a cached rejection should be reported once, however many await it",
		);
	});

	await t.step("an aborted signal's reason thrown by four workers", () => {
		/** How many workers watch the signal. */
		const WORKERS = 4;

		// Given: a signal aborted with an error
		const { runtime, reports } = recordingRuntime();
		const controller = new AbortController();
		controller.abort(new Error("shutting down"));

		// When: four workers each throw its reason, under a boundary each
		const payloads = Array.from({ length: WORKERS }, () => {
			return unwrapPanicked(
				settledNow(
					runtime.catchUnwind(() => controller.signal.throwIfAborted()),
				),
			);
		});

		// Then: all hold one wrapper, reported once
		assertEquals(
			new Set(payloads).size,
			1,
			"every worker's boundary should settle with one wrapper",
		);

		assertEquals(reports.length, 1, "one abort should be reported once");
	});

	await t.step("a raw error rethrown after being caught", () => {
		// Given: an inner boundary that catches an error
		const { runtime, reports } = recordingRuntime();
		const error = new Error("offline");

		// When: the outer work throws the raw error on, not the payload
		const outer = settledNow(
			runtime.catchUnwind(() => {
				runtime.catchUnwind(throwing(error));
				throw error;
			}),
		);

		// Then: the outer boundary holds the wrapper reported by the inner one
		assertEquals(
			reports.map((report) => report.payload),
			[unwrapPanicked(outer)],
			"a raw rethrow should be the panic already reported",
		);
	});

	await t.step("a raw value resumed, then thrown", () => {
		// Given: a runtime that has resumed a raw error
		const { runtime, reports } = recordingRuntime();
		const error = new Error("offline");
		const resumed = assertThrows(
			() => runtime.resumeUnwind(error),
			"resumeUnwind should throw",
		);

		// When: the raw error is thrown into one of its boundaries
		const caught = settledNow(runtime.catchUnwind(throwing(error)));

		// Then: it is the panic resumed, which the runtime never reports
		assertStrictEquals(
			unwrapPanicked(caught),
			resumed,
			"the boundary should settle with the wrapper resumed",
		);

		assertEquals(
			reports,
			[],
			"a runtime should not report a value it has resumed",
		);
	});

	await t.step(
		"a raw error thrown by a dependent of the boundary's vow",
		async () => {
			// Given: async work, and a dependent that throws an error caught before
			const { runtime, reports } = recordingRuntime();
			const error = new Error("offline");
			const caught = settledNow(runtime.catchUnwind(throwing(error)));
			const work = runtime.catchUnwind(() => Promise.resolve("settled"));
			map(work, throwing(error));

			// When: the work settles, and its dependent runs
			await wait(work);

			// Then: the dependent's throw is the panic already reported
			assertEquals(
				reports.map((report) => report.payload),
				[unwrapPanicked(caught)],
				"a dependent's raw throw should be remembered too",
			);
		},
	);

	await t.step("an error whose getter throws it into the same runtime", () => {
		// Given: an error that, read once by the boundary, is caught by another
		const { runtime, reports } = recordingRuntime();
		const error = new Error("offline");
		let caughtWhileRead = false;
		Object.defineProperty(error, "message", {
			get: () => {
				if (!caughtWhileRead) {
					caughtWhileRead = true;
					runtime.catchUnwind(throwing(error));
				}
				return "offline";
			},
		});

		// When: a boundary catches the error, and reads it to wrap it
		const outer = settledNow(runtime.catchUnwind(throwing(error)));

		// Then: both boundaries hold one wrapper, reported once
		assertEquals(
			reports.map((report) => report.payload),
			[unwrapPanicked(outer)],
			"an error caught again while it is wrapped should have one wrapper",
		);
	});

	await t.step("a thrown function", () => {
		// Given: a function to throw
		const { runtime, reports } = recordingRuntime();
		const thrown = (): void => {};

		// When: two boundaries catch it raw
		runtime.catchUnwind(throwing(thrown));
		runtime.catchUnwind(throwing(thrown));

		// Then: it was reported once, as an object is
		assertEquals(reports.length, 1, "a function should be remembered too");
	});
});

Deno.test("A frozen object payload is reported once per runtime", () => {
	// Given: a runtime and a frozen payload
	const { runtime, reports } = recordingRuntime();
	const payload = Object.freeze(new Error("frozen"));

	// When: an inner boundary catches it and an outer one re-catches it
	runtime.catchUnwind(() => {
		runtime.catchUnwind(throwing(payload));
		throw payload;
	});

	// Then: the hook ran once
	assertEquals(
		reports.length,
		1,
		"a frozen payload should still be reported only once",
	);
});

Deno.test("a shared Error thrown for a second failure is the first panic, not reported again", () => {
	// The accepted cost of remembering: the runtime can't tell two failures
	// that throw one object from one failure seen twice.

	// Given: one Error object that code throws whenever it fails
	const { runtime, reports } = recordingRuntime();
	const shared = new Error("offline");

	// When: it is thrown for one failure, changed, then for another
	const first = settledNow(runtime.catchUnwind(throwing(shared)));
	shared.message = "offline again";
	const second = settledNow(runtime.catchUnwind(throwing(shared)));

	// Then: both are one panic: its id, timestamp, message and stack are the first's
	const panic = unwrapPanicked(second);

	assertStrictEquals(
		panic,
		unwrapPanicked(first),
		"the second failure should be the first one's panic",
	);

	assertInstanceOf(panic, Panic, "the shared Error's panic should be a Panic");

	assertEquals(
		panic.message,
		"Error: offline",
		"the panic should describe the Error as it was first thrown",
	);

	// Then: the second failure was not reported
	assertEquals(
		reports.length,
		1,
		"a second failure throwing the same object should not be reported",
	);
});

Deno.test("a primitive thrown again is a new panic, reported again", () => {
	/** A primitive two failures throw. */
	const THROWN = "offline";

	// Given: a runtime that has caught the string once
	const { runtime, reports } = recordingRuntime();
	const first = settledNow(runtime.catchUnwind(throwing(THROWN)));

	// When: later work throws it again
	const second = settledNow(runtime.catchUnwind(throwing(THROWN)));

	// Then: it is another panic, with its own report
	assertNotStrictEquals(
		unwrapPanicked(first),
		unwrapPanicked(second),
		"a primitive should get a fresh wrapper each time",
	);

	assertEquals(
		reports.map((report) => report.payload),
		[unwrapPanicked(first), unwrapPanicked(second)],
		"each throw of a primitive should be reported once",
	);
});

Deno.test("a raw error seen by two runtimes is reported once by each, as its own wrapper", () => {
	// Given: two runtimes, and one error
	const one = recordingRuntime();
	const other = recordingRuntime();
	const error = new Error("offline");

	// When: each catches it raw, twice
	for (const { runtime } of [one, other, one, other]) {
		runtime.catchUnwind(throwing(error));
	}

	// Then: each reported once, its own wrapper: a runtime's memory is its own
	assertEquals(
		[one.reports.length, other.reports.length],
		[1, 1],
		"each runtime should report the error once",
	);

	assertNotStrictEquals(
		one.reports[0]?.payload,
		other.reports[0]?.payload,
		"each runtime should wrap a raw error for itself",
	);
});

Deno.test("a runtime handed another's wrapper, then the raw error, reports both", () => {
	// Given: two runtimes, one of which has wrapped an error
	const one = recordingRuntime();
	const other = recordingRuntime();
	const error = new Error("offline");
	const wrapped = settledNow(one.runtime.catchUnwind(throwing(error)));

	// When: the other catches that wrapper, then the error raw
	other.runtime.catchUnwind(() => unwrap(wrapped));
	other.runtime.catchUnwind(throwing(error));

	// Then: it can't tell they are one failure, so it reports two panics
	assertEquals(
		other.reports.map((report) => report.payload === unwrapPanicked(wrapped)),
		[true, false],
		"a runtime should know only the wrappers it made",
	);
});

Deno.test("unwrapping a Panicked rethrows the wrapper", () => {
	/** What the work throws. */
	const THROWN = "offline";

	// Given: a foreign throw caught and reported
	const { runtime, reports } = recordingRuntime();
	const caught = settledNow(runtime.catchUnwind(throwing(THROWN)));

	// When: it is unwrapped with no boundary around
	const thrown = assertThrows(
		() => unwrap(caught),
		Panic,
		THROWN,
		"unwrap should throw the wrapper",
	);

	// Then: it is the panic the hook saw, with the value as its cause
	assertStrictEquals(
		thrown,
		reports[0]?.payload,
		"unwrap should throw the very wrapper the hook saw",
	);

	assertStrictEquals(
		thrown.cause,
		THROWN,
		"the original value should be the rethrown wrapper's cause",
	);
});

Deno.test("resumeUnwind() of a raw value throws its wrapper, unreported by its runtime", () => {
	/** A raw value, such as a wrapper's cause. */
	const RAW = "offline";

	// Given: a runtime, and another
	const { runtime, reports } = recordingRuntime();
	const other = recordingRuntime();

	// When: the first resumes a raw value through its own boundary and the other's
	const caught = settledNow(
		other.runtime.catchUnwind(() => {
			return unwrap(
				settledNow(runtime.catchUnwind(() => runtime.resumeUnwind(RAW))),
			);
		}),
	);

	// Then: what travelled is a Panic of it
	const payload = unwrapPanicked(caught);

	assertInstanceOf(payload, Panic, "resumeUnwind should throw a Panic");

	assertStrictEquals(
		payload.cause,
		RAW,
		"the Panic's cause should be the raw value resumed",
	);

	// Then: only the other runtime reported it
	assertEquals(reports, [], "a runtime should not report what it resumed");

	assertEquals(
		other.reports.map((report) => report.payload),
		[payload],
		"another runtime should report the wrapper once",
	);
});

Deno.test("two runtimes each report the one wrapper once", () => {
	// Given: an inner and an outer runtime
	const inner = recordingRuntime();
	const outer = recordingRuntime();

	// When: a string crosses two boundaries of each, unwrapped outward
	outer.runtime.catchUnwind(() => {
		const caught = outer.runtime.catchUnwind(() => {
			const deep = inner.runtime.catchUnwind(() => {
				return unwrap(settledNow(inner.runtime.catchUnwind(throwing("x"))));
			});
			return unwrap(settledNow(deep));
		});
		return unwrap(settledNow(caught));
	});

	// Then: each reported it once, and both saw the same panic
	assertEquals(inner.reports.length, 1, "the inner runtime should report once");

	assertEquals(outer.reports.length, 1, "the outer runtime should report once");

	assertStrictEquals(
		outer.reports[0]?.payload,
		inner.reports[0]?.payload,
		"both runtimes should report the same wrapper",
	);
});

Deno.test("a double fault's cause holds the wrapper the hook was reporting", () => {
	/** What the work throws. */
	const THROWN = "offline";

	// Given: a runtime whose hook throws
	const runtime = definePanicRuntime();
	const hookFailure = new Error("reporter offline");
	runtime.setHook(() => {
		throw hookFailure;
	});

	// When: a boundary catches a foreign throw
	const thrown = assertThrows(
		() => runtime.catchUnwind(throwing(THROWN)),
		"the boundary should throw its hook's failure",
	);

	// Then: the hook failure is thrown as itself, holding the wrapper
	assert(
		isSome(hookFailureInfo(thrown)),
		"the double fault should be a hook failure",
	);
	const failure = expect(hookFailureInfo(thrown), "a hook failure");

	assertInstanceOf(
		failure.payload,
		Panic,
		"the payload the hook was reporting should be the wrapper",
	);

	assertStrictEquals(
		failure.payload.cause,
		THROWN,
		"the wrapper should hold the thrown value",
	);

	// Then: what the hook threw is kept as it is
	assertStrictEquals(
		failure.thrown,
		hookFailure,
		"what the hook threw should be kept raw",
	);
});
