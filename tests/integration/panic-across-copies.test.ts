/**
 * A panic from a second copy of `@sekhmet/primordials` is a panic everywhere.
 * npm and Bun load two copies when an app installs primordials and another
 * Sekhmet package uses it too. Here the app panics with a copy of its own,
 * while the panic runtime (`@sekhmet/panic`) and a recovery
 * (`@sekhmet/breaker`) are built on the packages' copy.
 */
import { fromPromise } from "@sekhmet/breaker/recovery";
import { asPanic, Panic } from "@sekhmet/panic";
// Its own module instance, so its own classes (see `tests/deno.json`)
import * as appCopy from "@sekhmet/primordials/panic?copy";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

/** Whether the two copies are one: a bundler, as compat's, merges them. */
const ONE_COPY: boolean = Object.is(Panic, appCopy.Panic);

/** The app's own panic class, on the app's copy of primordials. */
class LedgerPanic extends appCopy.Panic<number> {
	constructor(offBy: number) {
		super({ name: "Ledger", message: "unbalanced", cause: offBy });
	}
}

/** What the app throws: a panic of its copy, plain or of its own class. */
const APP_PANICS: [kind: string, build: () => appCopy.Panic<unknown>][] = [
	[
		"a Panic",
		() => new appCopy.Panic({ message: "unbalanced", cause: undefined }),
	],
	["a subclass of Panic", () => new LedgerPanic(1)],
];

Deno.test({
	name: "the app's copy of Panic is a second one",
	ignore: typeof Deno.Command !== "function",
	fn: () => {
		// Given: the class the packages use, and the app's

		// When: comparing them
		const isOneClass = Object.is(Panic, appCopy.Panic);

		// Then: they differ, so the tests below cross two copies on Deno
		assert(!isOneClass, "the app's Panic should be a class of its own");
	},
});

Deno.test({
	name: "a boundary keeps another copy's panic as is, and reports it once",
	ignore: ONE_COPY,
	fn: async (t) => {
		for (const [kind, build] of APP_PANICS) {
			await t.step(kind, () => {
				// Given: a runtime on the packages' copy, and a panic of the app's
				const { panics, reported } = recordingPanicRuntime();
				const panic = build();

				// When: two nested boundaries catch it, and the outer code resumes it
				const outcome = panics
					.catchUnwind(() => {
						return panics
							.catchUnwind((): void => {
								throw panic;
							})
							.poll()
							.expectReady("the inner work is sync")
							.unwrap();
					})
					.poll()
					.expectReady("the outer work is sync");
				// {}

				// Then: the panic itself travelled, with no wrapper
				assertStrictEquals(
					outcome.unwrapPanicked(),
					panic,
					"another copy's panic should be the Panicked payload itself",
				);

				// Then: it was reported once
				assertEquals(
					reported,
					[panic],
					"the two boundaries should report another copy's panic once",
				);
			});
		}
	},
});

Deno.test({
	name: "a rejection with another copy's panic is kept as is, and reported once",
	ignore: ONE_COPY,
	fn: async () => {
		// Given: async work that rejects with the app's panic
		const { panics, reported } = recordingPanicRuntime();
		const panic = new LedgerPanic(1);

		// When: a boundary adopts its promise
		const outcome = await panics
			.catchUnwind((): Promise<void> => Promise.reject(panic))
			.wait();
		// {}

		// Then: the panic itself is the payload
		assertStrictEquals(
			outcome.unwrapPanicked(),
			panic,
			"a rejection with another copy's panic should not be wrapped",
		);

		// Then: it was reported once
		assertEquals(
			reported,
			[panic],
			"a rejection with another copy's panic should be reported once",
		);
	},
});

Deno.test({
	name: "asPanic returns another copy's panic as is",
	ignore: ONE_COPY,
	fn: () => {
		// Given: a panic of the app's copy
		const panic = new LedgerPanic(1);

		// When: asking for the panic it is, under a wrapper's name
		const result = asPanic({ thrown: panic, name: "CleanupFailed" });

		// Then: it is that very panic
		assertStrictEquals(
			result,
			panic,
			"asPanic should not wrap another copy's panic",
		);
	},
});

Deno.test({
	name: "fromPromise settles another copy's panic as Panicked, never as an Err",
	ignore: ONE_COPY,
	fn: async (t) => {
		for (const [kind, build] of APP_PANICS) {
			await t.step(kind, async () => {
				// Given: a repair that rejects with the app's panic
				const { panics, reported } = recordingPanicRuntime();
				const panic = build();
				const refetch = fromPromise({
					repair: (_path: string): Promise<number> => Promise.reject(panic),
					panics,
				});

				// When: the recovery runs
				const outcome = await refetch.run("app.json").wait();

				// Then: it is a panic, not an expected failure
				assert(
					outcome.isPanicked(),
					"a repair's panic from another copy should settle as Panicked",
				);

				assertStrictEquals(
					outcome.unwrapPanicked(),
					panic,
					"the Panicked payload should be the app's panic itself",
				);

				// Then: it was reported once
				assertEquals(
					reported,
					[panic],
					"a repair's panic from another copy should be reported once",
				);
			});
		}
	},
});
