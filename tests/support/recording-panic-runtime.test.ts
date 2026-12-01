import { Panic } from "@sekhmet/panic";
import { Panicked } from "@sekhmet/panic/outcome";
import { assertEquals } from "@std/assert";
import { recordingPanicRuntime } from "./recording-panic-runtime.ts";

Deno.test("a recording panic runtime records each payload it reports, once, in order", () => {
	// Given: a recording runtime, and two payloads to throw
	const { panics, reported } = recordingPanicRuntime();
	const first = new Panic({ message: "first", cause: null });
	const second = new Panic({ message: "second", cause: null });

	// When: each is thrown inside a boundary, the first passing through two
	const outcome = panics
		.catchUnwind(() => {
			return panics
				.catchUnwind(() => {
					throw first;
				})
				.poll()
				.expectReady("a sync boundary should settle at once")
				.unwrap();
		})
		.poll()
		.expectReady("a sync boundary should settle at once");
	panics.catchUnwind(() => {
		throw second;
	});

	// Then: the outer boundary settles Panicked with the first payload, and
	// each payload is recorded once, in the order thrown
	assertEquals(
		outcome,
		Panicked(first),
		"a panic rethrown through an outer boundary should settle it Panicked",
	);

	assertEquals(
		reported,
		[first, second],
		"each payload should be recorded once, however many boundaries it crosses",
	);
});

Deno.test("recording panic runtimes are independent", () => {
	// Given: two recording runtimes
	const one = recordingPanicRuntime();
	const other = recordingPanicRuntime();
	const payload = new Panic({ message: "boom", cause: null });

	// When: only the first catches a panic
	one.panics.catchUnwind(() => {
		throw payload;
	});

	// Then: only the first records it
	assertEquals(
		one.reported,
		[payload],
		"the runtime that caught the panic should record it",
	);

	assertEquals(other.reported, [], "another runtime should record nothing");
});
