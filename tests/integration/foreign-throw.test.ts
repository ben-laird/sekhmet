/**
 * A foreign throw is wrapped in a `Panic` at the first boundary it meets
 * (`@sekhmet/panic`), so it is reported once however many boundaries it
 * crosses, primitives included. A thrown string crosses a schema's boundary
 * (`@sekhmet/schema`), a resource's init (`@sekhmet/lifetime`) and the app's
 * own, and every one of them hands on the same wrapper.
 */
import { Lifetime, Resource } from "@sekhmet/lifetime";
import { Panic } from "@sekhmet/panic";
import { string } from "@sekhmet/schema/primitives";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

Deno.test("a thrown string crossing three boundaries is reported once, as one Panic", () => {
	/** What the refinement throws: a foreign throw, with no identity. */
	const THROWN = "rate-limit table not loaded";

	// Given: one recording runtime, and a schema whose refinement throws a string
	const { panics, reported } = recordingPanicRuntime();
	const region = string().filter({
		predicate: (_region): _region is string => {
			throw THROWN;
		},
		error: () => "not served",
	});

	// Given: a resource whose init unwraps the parse
	const settings = new Resource<string, string, "done">({
		init: (input) => {
			const parsed = region.parse({ input, panics });

			return parsed.poll().expectReady("the schema is sync").unwrap();
		},
		deinit: () => {},
	});

	// When: the app starts the resource and unwraps it, under its own boundary
	const ended = panics
		.catchUnwind(() => {
			const started = settings.start({ input: "eu-west", panics });

			return { lifetime: started.poll().expectReady("init is sync").unwrap() };
		})
		.poll()
		.expectReady("the app is sync");
	// {}

	// Then: it was reported once, though three boundaries caught it
	assertEquals(
		reported.length,
		1,
		"a foreign throw should be reported once, however many boundaries it crosses",
	);

	const [payload] = reported;

	assert(
		payload instanceof Panic,
		"the report should be of a Panic wrapping the string",
	);

	assertStrictEquals(
		payload.cause,
		THROWN,
		"the wrapper's cause should be the string itself",
	);

	// Then: the outermost boundary holds that same wrapper
	assertStrictEquals(
		ended.unwrapPanicked(),
		payload,
		"every boundary should hand on the wrapper the hook saw",
	);
});

Deno.test("a throwing cleanup's end report holds the panic the hook saw", () => {
	/** What the cleanup throws: a foreign throw. */
	const THROWN = new TypeError("socket already closed");

	// Given: one recording runtime, and a lifetime whose cleanup throws
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, "done">({ value: undefined, panics });
	app.defer(() => {
		throw THROWN;
	});

	// When: it ends
	app.end("done");

	// Then: the report holds the one panic the hook saw
	const ended = app.ended.poll().expectReady("a sync teardown ends at once");
	const [failure] = ended.unwrapErr().panics;

	assertStrictEquals(
		failure?.cause,
		THROWN,
		"the cleanup's panic should have the thrown error as its cause",
	);

	assertEquals(
		reported.length,
		1,
		"a throwing cleanup should be reported once",
	);

	assertStrictEquals(
		reported[0],
		failure,
		"the hook should see the very panic the end report holds",
	);
});
