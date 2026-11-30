import { Vow } from "@sekhmet/vow";
import { Vow as MiniVow } from "@sekhmet/vow/mini/core";
import { vowWithResolver } from "@sekhmet/vow/mini/impl";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	definePanicRuntime,
	Panic,
	type PanicBoundary,
	type PanicHookInfo,
	type PanicRuntime,
} from "@/src/main/mod.ts";
import * as mini from "@/src/mini/mod.ts";
import { Ok, Outcome } from "@/src/outcome/main/mod.ts";
import { Outcome as MiniOutcome } from "@/src/outcome/mini/core.ts";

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
		const { runtime } = recordingRuntime();

		// When: catching sync work
		const caught = runtime.catchUnwind(() => 21);

		// Then: the vow and the outcome are main, and they chain
		assertInstanceOf(caught, Vow);
		const outcome = caught.poll().expectReady("sync work");

		assertInstanceOf(outcome, Outcome);

		assertEquals(
			outcome.map((n) => n * 2),
			Ok(42),
		);
	});

	await t.step("async work, adopted", async () => {
		// Given: a main runtime
		const { runtime } = recordingRuntime();

		// When: catching async work and chaining on its vow
		const doubled = runtime
			.catchUnwind(() => Promise.resolve(21))
			.map((outcome) => outcome.map((n) => n * 2));
		// {}

		// Then: the chained vow settles with a main Ok
		assertEquals(await doubled.wait(), Ok(42));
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
		assert(outcome.isPanicked());

		assertStrictEquals(outcome.unwrapPanicked(), payload);

		assertEquals(reports.length, 1);
	});
});

Deno.test("main catchUnwind() is typed with main values", () => {
	// Given: a main runtime
	const runtime = definePanicRuntime();

	// When: catching sync and async work
	const sync = runtime.catchUnwind(() => 1);
	const async = runtime.catchUnwind(() => Promise.resolve("a"));

	// Then: each is a main Vow of a main Outcome of the value
	assertType<IsExact<typeof sync, Vow<Outcome<number, never, unknown>>>>(true);
	assertType<IsExact<typeof async, Vow<Outcome<string, never, unknown>>>>(true);
});

Deno.test("A main vow's dependents run inside the boundary", async (t) => {
	await t.step("a throwing dependent is reported once", async () => {
		// Given: async work and a dependent of the main vow that throws
		const { runtime, reports } = recordingRuntime();
		const bug = new TypeError("bug");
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
		assertEquals(reports.length, 1);

		assertStrictEquals(reports[0]?.payload, payload);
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
		assertEquals(reports.length, 0);
	});

	await t.step("takeHook() returns the hook setHook installed", () => {
		// Given: a main runtime with a hook of its own
		const runtime = definePanicRuntime();
		const hook = (): void => {};
		runtime.setHook(hook);

		// When: taking the hook back
		const taken = runtime.takeHook();

		// Then: it is the same hook
		assertStrictEquals(taken, hook);
	});

	await t.step("a resolve inside the boundary reports one waiter once", () => {
		// Given: a waiter that throws, on a vow resolved on another stack
		const { runtime, reports } = recordingRuntime();
		const bug = new TypeError("bug");
		const { vow, resolve } = vowWithResolver<number>();
		Vow.fromMini(vow).map(() => {
			throw bug;
		});

		// When: waking it inside the boundary
		runtime.catchUnwind(() => resolve(1));

		// Then: the throw was reported once
		assertEquals(
			reports.map(({ payload }) => payload),
			[bug],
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
			assertInstanceOf(caught, MiniVow);

			assertInstanceOf(caught, Vow);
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

		assertEquals(outcome instanceof Vow, false);

		assertStrictEquals(panics, runtime);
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
		assertInstanceOf(outcome, MiniOutcome);
	});
});
