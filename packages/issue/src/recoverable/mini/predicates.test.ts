import { match, union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals, assertFalse } from "@std/assert";
import { Recoverable } from "./core.ts";
import {
	isHandled,
	isHandledAnd,
	isUnhandled,
	isUnhandledAnd,
} from "./predicates.ts";

Deno.test("isUnhandled and isHandled hold for their own variant only", () => {
	// Given: one state of each variant
	const unhandled = new Recoverable<string, number>("Unhandled", "app.json");
	const handled = new Recoverable<string, number>("Handled", 8080);

	// When: each predicate is asked of each

	// Then: it holds for its own variant only
	assertEquals(
		[unhandled, handled].map(isUnhandled),
		[true, false],
		"isUnhandled should hold for the Unhandled state only",
	);

	assertEquals(
		[unhandled, handled].map(isHandled),
		[false, true],
		"isHandled should hold for the Handled state only",
	);
});

Deno.test("the …And forms also test the value held", () => {
	// Given: a predicate on the value and one on the residue
	/** The extension a config path must end with to pass `isJson`. */
	const JSON_EXTENSION = ".json";

	/** The highest port `highPort` rejects. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	const unhandled = new Recoverable<string, number>("Unhandled", "app.json");
	const handled = new Recoverable<string, number>("Handled", 8080);
	const isJson = (path: string): boolean => path.endsWith(JSON_EXTENSION);
	const highPort = (port: number): boolean => port > PRIVILEGED_PORT_LIMIT;

	// When: each …And form is asked of each state

	// Then: it holds only for its variant with a value that passes
	assert(
		isUnhandledAnd(unhandled, isJson),
		"an Unhandled state with a .json path should pass isUnhandledAnd",
	);

	assertFalse(
		isUnhandledAnd(
			new Recoverable<string, number>("Unhandled", "app.toml"),
			isJson,
		),
		"an Unhandled state with a .toml path should fail isUnhandledAnd",
	);

	assertFalse(
		isUnhandledAnd(handled, isJson),
		"a Handled state should fail isUnhandledAnd whatever the predicate",
	);

	assert(
		isHandledAnd(handled, highPort),
		"a Handled state with a high port should pass isHandledAnd",
	);

	assertFalse(
		isHandledAnd(new Recoverable<string, number>("Handled", 80), highPort),
		"a Handled state with a low port should fail isHandledAnd",
	);

	assertFalse(
		isHandledAnd(unhandled, highPort),
		"an Unhandled state should fail isHandledAnd whatever the predicate",
	);
});

Deno.test("the …And forms narrow a state to their variant", () => {
	// Given: states typed as either variant
	/** The config path the unhandled state holds. */
	const PATH = "app.json";

	/** The port the handled state holds. */
	const PORT = 8080;

	/** The highest port the narrowing predicate rejects. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	const unhandledState: Recoverable<string, number> = new Recoverable<
		string,
		number
	>("Unhandled", PATH);
	const handledState: Recoverable<string, number> = new Recoverable<
		string,
		number
	>("Handled", PORT);

	// When: each is narrowed with its …And form

	// Then: the value reads directly, typed as the variant's, and the type
	// parameters stay as they were
	if (isUnhandledAnd(unhandledState, (path) => path.endsWith(".json"))) {
		const path: string = union(unhandledState);
		const same: Recoverable<string, number> = unhandledState;

		assertEquals(path, PATH, "the narrowed state should read its path");

		assertEquals(
			same,
			unhandledState,
			"the narrowed state should still be the same Recoverable",
		);
	} else {
		assert(false, "an Unhandled state with a .json path should narrow");
	}
	if (isHandledAnd(handledState, (port) => port > PRIVILEGED_PORT_LIMIT)) {
		const port: number = union(handledState);
		const line = match(handledState)({ Handled: (held) => `port ${held}` });

		assertEquals(port, PORT, "the narrowed state should read its port");

		assertEquals(
			line,
			`port ${PORT}`,
			"a match on the narrowed state should need only the Handled arm",
		);
	} else {
		assert(false, "a Handled state with a high port should narrow");
	}
});

Deno.test("isUnhandled narrows a state to its Unhandled variant", () => {
	// Given: a state typed as either variant
	/** The config path the state holds. */
	const PATH = "app.json";

	const current: Recoverable<string, number> = new Recoverable<string, number>(
		"Unhandled",
		PATH,
	);

	// When: it is narrowed with isUnhandled

	// Then: its value reads directly, and match needs only the Unhandled arm
	if (isUnhandled(current)) {
		const path: string = union(current);
		const same: Recoverable<string, number> = current;
		const line = match(current)({ Unhandled: (held) => `missing ${held}` });

		assertEquals(path, PATH, "the narrowed state should read its path");

		assertEquals(
			same,
			current,
			"the narrowed state should still be the same Recoverable",
		);

		assertEquals(
			line,
			`missing ${PATH}`,
			"a match on the narrowed state should need only the Unhandled arm",
		);
	} else {
		assert(false, "an Unhandled state should narrow");
	}
});

Deno.test("isHandled narrows a state to its Handled variant", () => {
	// Given: a state typed as either variant
	/** The port the state holds. */
	const PORT = 8080;

	const current: Recoverable<string, number> = new Recoverable<string, number>(
		"Handled",
		PORT,
	);

	// When: it is narrowed with isHandled

	// Then: its residue reads directly, and match needs only the Handled arm
	if (isHandled(current)) {
		const port: number = union(current);
		const line = match(current)({ Handled: (held) => `port ${held}` });

		assertEquals(port, PORT, "the narrowed state should read its port");

		assertEquals(
			line,
			`port ${PORT}`,
			"a match on the narrowed state should need only the Handled arm",
		);
	} else {
		assert(false, "a Handled state should narrow");
	}
});

Deno.test("the …And forms keep a narrowed state in their false branch", () => {
	// Given: states already narrowed to their variant
	/** The config path the unhandled state holds. */
	const PATH = "app.json";

	/** The port the handled state holds. */
	const PORT = 8080;

	/** The port the failing predicate must stay under. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	const unhandledState: Recoverable<string, number> = new Recoverable<
		string,
		number
	>("Unhandled", PATH);
	const handledState: Recoverable<string, number> = new Recoverable<
		string,
		number
	>("Handled", PORT);

	assert(
		isUnhandled(unhandledState),
		"the unhandled state should narrow to Unhandled",
	);

	assert(isHandled(handledState), "the handled state should narrow to Handled");

	// When: an …And form's predicate fails on each

	// Then: the false branch still holds the narrowed state, not never
	if (!isUnhandledAnd(unhandledState, (path) => path.endsWith(".toml"))) {
		const path: string = union(unhandledState);
		// @ts-expect-error: the narrowed state isn't collapsed to never
		const _gone: never = unhandledState;

		assertEquals(
			path,
			PATH,
			"the false branch should still read the narrowed state's path",
		);
	} else {
		assert(false, "app.json shouldn't pass as a .toml path");
	}
	if (!isHandledAnd(handledState, (port) => port < PRIVILEGED_PORT_LIMIT)) {
		const port: number = union(handledState);
		// @ts-expect-error: the narrowed state isn't collapsed to never
		const _gone: never = handledState;

		assertEquals(
			port,
			PORT,
			"the false branch should still read the narrowed state's port",
		);
	} else {
		assert(false, "8080 shouldn't pass as a low port");
	}
});
