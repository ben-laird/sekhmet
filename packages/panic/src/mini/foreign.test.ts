/**
 * Foreign throws: what a boundary does with a throw of anything but a
 * `Panic`. It wraps the value in a `Panic` whose cause is that value, reports
 * the wrapper once, and settles `Panicked` with it. A `Panic` passes through
 * unwrapped.
 */
import { expectReady } from "@sekhmet/enum/poll/mini";
import { poll } from "@sekhmet/vow/mini/accessors";
import type { Vow } from "@sekhmet/vow/mini/core";
import { wait } from "@sekhmet/vow/mini/impl";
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
	isPanicHookFailure,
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

			// When: a boundary catches the hostile value
			const caught = settledNow(runtime.catchUnwind(throwing(value)));

			// Then: it settled a Panic wrapping it, reported once
			const payload = unwrapPanicked(caught);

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

	// Given: an Error, with its stack's frames
	const thrown = new TypeError(MESSAGE);
	const frames = (thrown.stack ?? "").split("\n").slice(-1).join("");

	// When: a boundary catches it
	const payload = caughtPanic(thrown);

	// Then: the wrapper's stack opens with the wrapper's header
	assert(
		payload.stack?.startsWith(`Panic (Foreign): TypeError: ${MESSAGE}\n`),
		"the wrapper's stack should open with its own header",
	);

	// Then: the frames are the error's
	assert(
		payload.stack?.endsWith(frames),
		"the wrapper's frames should be the thrown error's",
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

Deno.test("the same value thrown again is a new panic, reported again", async (t) => {
	const values: [kind: string, value: unknown][] = [
		["a string", "offline"],
		["an Error", new Error("offline")],
	];

	for (const [kind, value] of values) {
		await t.step(kind, () => {
			// Given: a runtime that has caught the value once
			const { runtime, reports } = recordingRuntime();
			const first = settledNow(runtime.catchUnwind(throwing(value)));

			// When: later work throws the value again
			const second = settledNow(runtime.catchUnwind(throwing(value)));

			// Then: it is another panic, with its own report
			assertNotStrictEquals(
				unwrapPanicked(first),
				unwrapPanicked(second),
				"each foreign throw should be its own panic",
			);

			assertEquals(
				reports.map((report) => report.payload),
				[unwrapPanicked(first), unwrapPanicked(second)],
				"each foreign throw should be reported once",
			);
		});
	}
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

	// Then: the Panic (PanicHook) is thrown as itself, holding the wrapper
	assert(
		isPanicHookFailure(thrown),
		"the double fault should be a Panic (PanicHook)",
	);

	assertInstanceOf(
		thrown.cause.payload,
		Panic,
		"the payload the hook was reporting should be the wrapper",
	);

	assertStrictEquals(
		thrown.cause.payload.cause,
		THROWN,
		"the wrapper should hold the thrown value",
	);

	// Then: what the hook threw is kept as it is
	assertStrictEquals(
		thrown.cause.thrown,
		hookFailure,
		"what the hook threw should be kept raw",
	);
});
