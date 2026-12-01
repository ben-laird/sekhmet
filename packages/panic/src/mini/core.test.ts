/**
 * The `Panic` class is `@sekhmet/primordials/panic`'s: every entrypoint of
 * this package re-exports that one class and the functions that throw it, and
 * a boundary takes a panic thrown from primordials for what it is.
 */
import { expectReady } from "@sekhmet/enum/poll/mini";
import * as main from "@sekhmet/panic";
import * as mini from "@sekhmet/panic/mini";
import * as core from "@sekhmet/panic/mini/core";
import { definePanicRuntime } from "@sekhmet/panic/mini/runtime";
import { unwrapPanicked } from "@sekhmet/panic/outcome/mini/panic";
import { unwrap } from "@sekhmet/panic/outcome/mini/unwrap";
import * as prelude from "@sekhmet/panic/prelude";
import * as primordials from "@sekhmet/primordials/panic";
import { poll } from "@sekhmet/vow/mini";
import {
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";

Deno.test("every entrypoint's Panic, panic and panicWithoutCause are primordials'", async (t) => {
	const entrypoints = {
		"@sekhmet/panic": main,
		"@sekhmet/panic/mini": mini,
		"@sekhmet/panic/mini/core": core,
		"@sekhmet/panic/prelude": prelude,
	};

	for (const [specifier, entrypoint] of Object.entries(entrypoints)) {
		await t.step(specifier, () => {
			// Given: the entrypoint

			// When: reading what it re-exports
			const { Panic, panic, panicWithoutCause } = entrypoint;

			// Then: each is the very binding primordials exports
			assertStrictEquals(
				Panic,
				primordials.Panic,
				`${specifier}'s Panic should be primordials' class`,
			);

			assertStrictEquals(
				panic,
				primordials.panic,
				`${specifier}'s panic should be primordials' function`,
			);

			assertStrictEquals(
				panicWithoutCause,
				primordials.panicWithoutCause,
				`${specifier}'s panicWithoutCause should be primordials' function`,
			);
		});
	}
});

Deno.test("instanceof Panic holds whichever entrypoint threw and whichever checks", async (t) => {
	const entrypoints = {
		"@sekhmet/panic": main,
		"@sekhmet/panic/mini": mini,
		"@sekhmet/panic/mini/core": core,
		"@sekhmet/panic/prelude": prelude,
		"@sekhmet/primordials/panic": primordials,
	};

	for (const [thrower, { panic }] of Object.entries(entrypoints)) {
		await t.step(`thrown by ${thrower}`, () => {
			// Given: the source of a panic from one entrypoint
			/** The panic's message. */
			const MESSAGE = "invariant broken";

			// When: catching what it throws
			const thrown = assertThrows(
				() => panic({ message: MESSAGE, cause: null }),
				Error,
				MESSAGE,
				`${thrower}'s panic should throw an Error with its source's message`,
			);

			// Then: it is an instance of every entrypoint's class
			for (const [checker, { Panic }] of Object.entries(entrypoints)) {
				assertInstanceOf(
					thrown,
					Panic,
					`${thrower}'s panic should be an instance of ${checker}'s Panic`,
				);
			}
		});
	}
});

Deno.test("a boundary hands on a panic thrown from primordials unwrapped, reported once", () => {
	// Given: a runtime with a recording hook, and a panic built below it
	const runtime = definePanicRuntime();
	const reported: unknown[] = [];
	runtime.setHook(({ payload }) => void reported.push(payload));
	const thrown = new primordials.Panic({ message: "m", cause: null });

	// When: a boundary catches it, and an outer one catches its rethrow
	const caught = runtime.catchUnwind(() => {
		const inner = runtime.catchUnwind(() => {
			throw thrown;
		});

		return unwrap(expectReady(poll(inner), "sync work settles at once"));
	});

	// Then: it is the payload, not the cause of a wrapper, and was reported once
	const payload = unwrapPanicked(
		expectReady(poll(caught), "sync work settles at once"),
	);

	assertStrictEquals(
		payload,
		thrown,
		"a Panic built from primordials should not be wrapped",
	);

	assertEquals(
		reported,
		[thrown],
		"a Panic built from primordials should be reported once",
	);
});

Deno.test("a look-alike of primordials' Panic is still foreign", () => {
	// Given: an object with the class's prototype that its constructor never built
	const runtime = definePanicRuntime();
	runtime.setHook(() => {});
	const lookAlike: unknown = Object.create(primordials.Panic.prototype);

	// When: a boundary catches it
	const caught = runtime.catchUnwind(() => {
		throw lookAlike;
	});

	// Then: the private-field check, across the packages, wraps it
	const payload = unwrapPanicked(
		expectReady(poll(caught), "sync work settles at once"),
	);

	assertInstanceOf(
		payload,
		primordials.Panic,
		"a look-alike should be wrapped in a real Panic",
	);

	assertStrictEquals(
		payload.cause,
		lookAlike,
		"the wrapper's cause should be the look-alike",
	);
});
