import { None, type Option, Some } from "@sekhmet/enum/option";
import { Vow, vowWithResolver } from "@sekhmet/vow";
import * as miniVow from "@sekhmet/vow/mini/core";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	definePanicRuntime,
	type HookFailureInfo,
	hookFailureInfo,
	Panic,
	type PanicBoundary,
	type PanicHookInfo,
	type PanicRuntime,
} from "@/src/main/mod.ts";
import * as mini from "@/src/mini/mod.ts";
import { Ok, Outcome } from "@/src/outcome/main/mod.ts";
import * as miniOutcome from "@/src/outcome/mini/core.ts";

/** A main runtime whose hook records every report instead of printing it. */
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

Deno.test("main catchUnwind() settles a main Vow of a main Outcome", async (t) => {
	await t.step("sync work, settled before it returns", () => {
		// Given: a main runtime
		/** The value the sync work returns. */
		const VALUE = 21;

		const { runtime } = recordingRuntime();

		// When: catching sync work
		const caught = runtime.catchUnwind(() => VALUE);

		// Then: the vow and the outcome are main, and they chain
		assertInstanceOf(caught, Vow, "a main boundary should hand out a main Vow");
		const outcome = caught.poll().expectReady("sync work");

		assertInstanceOf(
			outcome,
			Outcome,
			"a main boundary's vow should settle a main Outcome",
		);

		assertEquals(
			outcome.map((n) => n * 2),
			Ok(VALUE * 2),
			"a main Outcome should chain with its methods",
		);
	});

	await t.step("async work, adopted", async () => {
		// Given: a main runtime
		/** The value the async work resolves with. */
		const VALUE = 21;

		const { runtime } = recordingRuntime();

		// When: catching async work and chaining on its vow
		const doubled = runtime
			.catchUnwind(() => Promise.resolve(VALUE))
			.map((outcome) => outcome.map((n) => n * 2));
		// {}

		// Then: the chained vow settles with a main Ok
		assertEquals(
			await doubled.wait(),
			Ok(VALUE * 2),
			"a main vow of async work should chain and settle a main Ok",
		);
	});

	await t.step("a panic, reported once", () => {
		// Given: a main runtime and a panic
		const { runtime, reports } = recordingRuntime();
		const payload = new Panic({ message: "boom", cause: null });

		// When: catching it
		const outcome = runtime
			.catchUnwind((): number => {
				throw payload;
			})
			.poll()
			.expectReady("sync work");
		// {}

		// Then: it is a main Panicked of the payload, reported once
		assert(outcome.isPanicked(), "a caught panic should settle Panicked");

		assertStrictEquals(
			outcome.unwrapPanicked(),
			payload,
			"the Panicked should hold the thrown panic",
		);

		assertEquals(reports.length, 1, "a caught panic should be reported once");
	});
});

Deno.test("main hookFailureInfo() hands out a main Option of the info", () => {
	// Given: a runtime whose hook throws, and the hook failure it throws
	const runtime = definePanicRuntime();
	const hookError = new Error("hook broke");
	runtime.setHook(() => {
		throw hookError;
	});
	const payload = new Panic({ message: "bad state", cause: null });
	const thrown = assertThrows(() => {
		runtime.catchUnwind(() => {
			throw payload;
		});
	}, "a boundary whose hook throws should throw");

	// When: reading its info, and the info of a plain panic
	const info = hookFailureInfo(thrown);
	const none = hookFailureInfo(payload);

	// Then: each is a main Option, Some of the info and None
	assertType<IsExact<typeof info, Option<HookFailureInfo>>>(true);

	assertEquals(
		[info, none],
		[Some({ payload, thrown: hookError }), None()],
		"hookFailureInfo should be a main Some of the info, and None for a plain panic",
	);
});

Deno.test("main catchUnwind() is typed with main values", () => {
	// Given: a main runtime
	const runtime = definePanicRuntime();

	// When: catching sync and async work
	const sync = runtime.catchUnwind(() => 1);
	const async = runtime.catchUnwind(() => Promise.resolve("a"));

	// Then: each is a main Vow of a main Outcome of the value
	assertType<IsExact<typeof sync, Vow<Outcome<number>>>>(true);
	assertType<IsExact<typeof async, Vow<Outcome<string>>>>(true);
});

Deno.test("A main vow's dependents run inside the boundary", async (t) => {
	await t.step("a throwing dependent is reported once", async () => {
		// Given: async work and a dependent of the main vow that throws
		const { runtime, reports } = recordingRuntime();
		const bug = new Panic({ message: "bug", cause: null });
		const caught = runtime.catchUnwind(() => Promise.resolve(1));
		caught.map(() => {
			throw bug;
		});

		// When: the work settles
		await caught.wait();

		// Then: the throw was reported once, unwrapped
		assertEquals(
			reports.map(({ payload }) => payload),
			[bug],
			"a main dependent's throw should be reported once, as itself",
		);
	});

	await t.step("an unwrapped Panicked is not reported again", async () => {
		// Given: async work that rejects, and a dependent that unwraps it
		const { runtime, reports } = recordingRuntime();
		const payload = new Panic({ message: "boom", cause: null });
		const caught = runtime.catchUnwind(() => Promise.reject(payload));
		caught.map((outcome) => outcome.unwrap());

		// When: the work settles
		await caught.wait();

		// Then: the hook saw the payload once
		assertEquals(
			reports.length,
			1,
			"a payload a dependent rethrows should not be reported again",
		);

		assertStrictEquals(
			reports[0]?.payload,
			payload,
			"the one report should carry the payload",
		);
	});
});

Deno.test("A main runtime shares one report-once record and hook", async (t) => {
	await t.step("resumeUnwind() silences its own boundaries", () => {
		// Given: a main runtime and a payload it resumed
		const { runtime, reports } = recordingRuntime();
		const payload = new Panic({ message: "boom", cause: null });

		// When: resuming it into a boundary of the same runtime
		runtime.catchUnwind(() => runtime.resumeUnwind(payload));

		// Then: nothing was reported
		assertEquals(
			reports.length,
			0,
			"a main runtime should not report a payload it resumed itself",
		);
	});

	await t.step("takeHook() returns the hook setHook installed", () => {
		// Given: a main runtime with a hook of its own
		const runtime = definePanicRuntime();
		const hook = (): void => {};
		runtime.setHook(hook);

		// When: taking the hook back
		const taken = runtime.takeHook();

		// Then: it is the same hook
		assertStrictEquals(
			taken,
			hook,
			"takeHook() should return the hook setHook() installed",
		);
	});

	await t.step("a resolve inside the boundary reports one waiter once", () => {
		// Given: a waiter that throws, on a vow resolved on another stack
		const { runtime, reports } = recordingRuntime();
		const bug = new Panic({ message: "bug", cause: null });
		const { vow, resolve } = vowWithResolver<number>();
		vow.map(() => {
			throw bug;
		});

		// When: waking it inside the boundary
		runtime.catchUnwind(() => resolve(1));

		// Then: the throw was reported once
		assertEquals(
			reports.map(({ payload }) => payload),
			[bug],
			"a waiter woken inside the boundary should have its throw reported once",
		);
	});
});

Deno.test("Main and mini boundaries relate by subtyping", async (t) => {
	await t.step(
		"a main runtime passes where a mini boundary is expected",
		() => {
			// Given: an API typed with the mini boundary, and a main runtime
			const run = ({ panics }: { readonly panics: mini.PanicBoundary }) => {
				return panics.catchUnwind(() => 1);
			};
			const runtime = definePanicRuntime();

			// When: passing the main runtime
			const caught = run({ panics: runtime });

			// Then: it type-checks, and the vow it hands back is still main
			assertInstanceOf(
				caught,
				miniVow.Vow,
				"a main vow should be a mini vow too",
			);

			assertInstanceOf(
				caught,
				Vow,
				"a main runtime passed as a mini boundary should still hand out main vows",
			);
		},
	);

	await t.step("a mini runtime is not a main boundary", () => {
		// Given: a mini runtime
		const runtime = mini.definePanicRuntime();

		// When: assigning it to the main boundary
		// @ts-expect-error: its catchUnwind settles mini values, without methods
		const panics: PanicBoundary = runtime;

		// Then: only the type checker objects; its vows are mini
		const outcome = mini.definePanicRuntime().catchUnwind(() => 1);

		assertEquals(
			outcome instanceof Vow,
			false,
			"a mini runtime's vow should not be a main Vow",
		);

		assertStrictEquals(
			panics,
			runtime,
			"the assignment should only be a type error, not a conversion",
		);
	});

	await t.step("main outcomes are mini outcomes", () => {
		// Given: a main runtime
		const runtime = definePanicRuntime();

		// When: catching sync work
		const outcome = runtime
			.catchUnwind(() => 1)
			.poll()
			.expectReady("sync");

		// Then: the main Outcome is a mini one too
		assertInstanceOf(
			outcome,
			miniOutcome.Outcome,
			"a main Outcome should be a mini Outcome too",
		);
	});
});
