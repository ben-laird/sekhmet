/**
 * `@sekhmet/effect` panics never reach an `@sekhmet/panic` runtime: a
 * throwing `map` settles its fiber `Panicked` while a recording panic
 * runtime records nothing, and a throwing finalizer is only logged to
 * `console.error`. Both are pinned (#212), with the expected behavior
 * ignored until it lands, and the workaround shown: a joiner that throws a
 * `Panicked` payload inside the app's `catchUnwind`, which reports it once.
 *
 * @module
 */

import { Success } from "@sekhmet/effect/effect";
import { type Fiber, fork } from "@sekhmet/effect/fiber";
import { Panicked } from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { microtask, Scheduler, sync } from "@sekhmet/effect/scheduler";
import { Err } from "@sekhmet/enum/result";
import { Panic, type PanicRuntime } from "@sekhmet/panic";
import type { Vow } from "@sekhmet/vow";
import { assert, assertEquals } from "@std/assert";
import { stub } from "@std/testing/mock";
import {
	effectRuntime,
	fiberToVow,
	recordingPanicRuntime,
} from "../support/mod.ts";

/** The price the effect starts from. */
const PRICE = 100;

/**
 * A fiber whose effect maps a price with a mapping that throws `bug`.
 *
 * @param options.runtime The runtime to fork it on
 * @param options.bug What the mapping throws
 * @returns The fiber
 */
function forkThrowingMap({
	runtime,
	bug,
}: {
	readonly runtime: Runtime<undefined>;
	readonly bug: Error;
}): Fiber<undefined, number, never> {
	return fork(
		runtime,
		Success(PRICE).map((): number => {
			throw bug;
		}),
	);
}

/**
 * Joins `fiber` with a finalizer that hands a `Panicked` payload to
 * `panics`, by throwing it inside `catchUnwind`, so the app's hook reports
 * it once. The workaround until the runtime takes a boundary (#212).
 *
 * @param options.fiber The fiber to watch
 * @param options.panics The app's panic runtime
 * @returns A vow of whether the fiber panicked, so its payload was reported
 */
function reportPanicked<I, T, E>({
	fiber,
	panics,
}: {
	readonly fiber: Fiber<I, T, E>;
	readonly panics: PanicRuntime;
}): Vow<boolean> {
	return fiberToVow(fiber).map((result) => {
		if (!result.isErr() || !result.unwrapErr().isPanicked()) return false;
		const payload = result.unwrapErr().unwrapPanicked();
		panics.catchUnwind(() => {
			throw payload;
		});
		return true;
	});
}

Deno.test("a throwing map settles its fiber Panicked, and no panic runtime records it (pins #212)", () => {
	// Given: an app's recording panic runtime, and a bug in a mapping
	const { reported } = recordingPanicRuntime();
	const bug = new Error("tax table missing");

	// When: a fiber runs the throwing map
	const fiber = forkThrowingMap({ runtime: effectRuntime(sync()), bug });

	// Then: the fiber settled Panicked with the bug, which nothing reported
	assertEquals(
		fiberToVow(fiber).poll().expectReady("a sync fiber should be done"),
		Err(Panicked(bug)),
		"a throwing map should settle the fiber Panicked with the thrown value",
	);

	assertEquals(
		reported,
		[],
		"today the app's panic runtime should never see the fiber's panic",
	);
});

Deno.test("a throwing finalizer is only logged to console.error, and the other finalizers still run (pins #212)", async () => {
	// Given: a fiber on a microtask runtime, so its finalizers join before it
	// completes
	/** The value the fiber succeeds with. */
	const ANSWER = 42;

	const { reported } = recordingPanicRuntime();
	const fiber = fork(effectRuntime(microtask()), Success(ANSWER));
	using errorLog = stub(console, "error");

	// Given: a joiner that throws, then one that waits for the result
	const bug = new Error("joiner bug");
	fiber.join(() => {
		throw bug;
	});
	const result = fiberToVow(fiber);

	// When: the fiber completes
	const settled = await result.wait();

	// Then: the later joiner still saw the success
	assertEquals(
		settled.unwrap(),
		ANSWER,
		"a throwing finalizer should not stop the later ones",
	);

	// Then: the throw went to console.error, and no panic runtime saw it
	assertEquals(
		errorLog.calls.map((call) => call.args[1]),
		[bug],
		"the finalizer's throw should be logged to console.error once",
	);

	assertEquals(
		reported,
		[],
		"today no panic runtime should see the finalizer's throw",
	);
});

Deno.test("a joiner that throws a Panicked payload inside catchUnwind reports it once (the workaround for #212)", () => {
	// Given: an app's recording panic runtime, and a bug in a mapping
	const { panics, reported } = recordingPanicRuntime();
	const bug = new Panic({ message: "tax table missing", cause: null });

	// When: a fiber runs the throwing map, watched by the workaround
	const fiber = forkThrowingMap({ runtime: effectRuntime(sync()), bug });
	const handedOn = reportPanicked({ fiber, panics });

	// Then: the joiner handed the panic on, and the app's hook reported it once
	assertEquals(
		handedOn.poll().expectReady("a sync fiber's joiner should run at once"),
		true,
		"the joiner should see the fiber Panicked and hand its payload on",
	);

	assertEquals(
		reported,
		[bug],
		"a Panicked payload thrown inside catchUnwind should be reported once",
	);
});

Deno.test("handing a Panicked payload to resumeUnwind inside catchUnwind reports nothing, so it is no workaround", () => {
	// Given: an app's recording panic runtime, and a fiber that panicked
	const { panics, reported } = recordingPanicRuntime();
	const bug = new Error("tax table missing");
	const fiber = forkThrowingMap({ runtime: effectRuntime(sync()), bug });

	// When: a joiner resumes the payload inside the app's boundary
	const resumed = fiberToVow(fiber).andThen((result) => {
		return panics.catchUnwind(() => {
			return panics.resumeUnwind(result.unwrapErr().unwrapPanicked());
		});
	});

	// Then: the boundary caught the payload, yet reported nothing:
	// resumeUnwind marks what it throws as already reported
	assert(
		resumed
			.poll()
			.expectReady("a sync boundary should settle at once")
			.isPanicked(),
		"the boundary should catch the resumed payload as Panicked",
	);

	assertEquals(
		reported,
		[],
		"a payload passed to resumeUnwind should not be reported by the same runtime",
	);
});

Deno.test({
	name: "a fiber's panic and a throwing finalizer are each reported once through the runtime's panic boundary (ignored until #212)",
	ignore: true,
	fn: async () => {
		// Given: an effect runtime under the app's recording panic runtime, on
		// a microtask schedule so a joiner joins before its fiber completes
		const { panics, reported } = recordingPanicRuntime();
		using errorLog = stub(console, "error");
		const runtime = new Runtime({
			input: undefined,
			config: {
				scheduler: new Scheduler({ schedule: microtask() }),
				// @ts-expect-error: the runtime takes no panic boundary yet (#212)
				panics,
			},
		});

		// Given: a bug in a mapping, and one in a joiner
		const mapBug = new Error("tax table missing");
		const joinerBug = new Error("joiner bug");

		// When: a fiber runs the throwing map, and a throwing joiner joins
		// another fiber, and both complete
		const panicking = forkThrowingMap({ runtime, bug: mapBug });
		const succeeding = fork(runtime, Success(PRICE));
		succeeding.join(() => {
			throw joinerBug;
		});
		await fiberToVow(panicking).wait();
		await fiberToVow(succeeding).wait();

		// Then: each bug was reported once, and nothing was logged
		assertEquals(
			reported,
			[mapBug, joinerBug],
			"a fiber's panic and a finalizer's throw should each be reported once",
		);

		assertEquals(
			errorLog.calls.length,
			0,
			"nothing should be written to console.error",
		);
	},
});
