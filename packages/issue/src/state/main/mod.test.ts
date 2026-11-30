/** The main IssueState, and the main Issue's `state()`. */

import * as enumMini from "@sekhmet/enum/core/mini";
import { Some } from "@sekhmet/enum/option";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { issue } from "@/src/issue/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Handled, IssueState, Unhandled } from "./mod.ts";

Deno.test("main IssueState is a mini one, and fromMini views a mini one", () => {
	// Given: a mini state, its main view, and a main state
	const miniState = new mini.IssueState<string, number>("Handled", 8080);
	const view = IssueState.fromMini(miniState);
	const main = new IssueState<string, number>("Unhandled", "app.json");

	// When: each is checked against both classes

	// Then: both are main and mini, and a main state views as itself
	assertInstanceOf(
		view,
		IssueState,
		"fromMini should view a mini state as a main one",
	);

	assertInstanceOf(
		main,
		mini.IssueState,
		"a main state should also be a mini one",
	);

	assertEquals(
		enumMini.unionKinds(view),
		"Handled",
		"the main view should keep the mini state's variant",
	);

	assertStrictEquals(
		IssueState.fromMini(main),
		main,
		"fromMini should return a main state unchanged",
	);
});

Deno.test("main Issue's state() returns a main IssueState", () => {
	// Given: a main issue
	const notFound = issue<string, number>({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});

	// When: its state is read before and after handling
	const before = notFound.state();
	notFound.handle(8080);
	const after = notFound.state();

	// Then: both are main states, and the earlier one is unchanged
	assertInstanceOf(
		before,
		IssueState,
		"state() before handling should be a main IssueState",
	);

	assertInstanceOf(
		after,
		IssueState,
		"state() after handling should be a main IssueState",
	);

	assertEquals(
		enumMini.unionKinds(before),
		"Unhandled",
		"the snapshot taken before handling should stay Unhandled",
	);

	assertEquals(
		enumMini.unionKinds(after),
		"Handled",
		"the snapshot taken after handling should be Handled",
	);
});

Deno.test("main state methods narrow the snapshot from state()", () => {
	// Given: a main issue and its state, read before handling
	/** The config path the issue starts with. */
	const PATH = "app.json";

	/** The port the issue is handled with. */
	const PORT = 8080;

	/** The highest port the narrowing predicate rejects. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	const notFound = issue<string, number>({
		value: PATH,
		code: "config/NotFound",
		message: "No config file.",
	});
	const before = notFound.state();

	// When: the issue is handled, and both states are asked
	notFound.handle(PORT);
	const after = notFound.state();

	// Then: each method narrows its own snapshot, so the value reads directly
	if (before.isUnhandled()) {
		const path: string = enumMini.union(before);

		assertEquals(
			path,
			PATH,
			"isUnhandled should narrow the earlier snapshot to its path",
		);
	} else {
		assert(false, "the earlier snapshot should stay Unhandled");
	}
	if (after.isHandled()) {
		const port: number = enumMini.union(after);

		assertEquals(
			port,
			PORT,
			"isHandled should narrow the later snapshot to its port",
		);
	} else {
		assert(false, "the later snapshot should be Handled");
	}
	if (before.isUnhandledAnd((path) => path === PATH)) {
		const path: string = enumMini.union(before);

		assertEquals(
			path,
			PATH,
			"isUnhandledAnd should narrow the earlier snapshot to its path",
		);
	} else {
		assert(false, "the earlier snapshot should hold app.json");
	}
	if (after.isHandledAnd((port) => port > PRIVILEGED_PORT_LIMIT)) {
		const port: number = enumMini.union(after);

		assertEquals(
			port,
			PORT,
			"isHandledAnd should narrow the later snapshot to its port",
		);
	} else {
		assert(false, "the later snapshot should hold a high port");
	}
});

Deno.test("main …And methods keep a narrowed state in their false branch", () => {
	// Given: a main state already narrowed to Unhandled
	/** The config path the state holds. */
	const PATH = "app.json";

	const current = new IssueState<string, number>("Unhandled", PATH);

	assert(current.isUnhandled(), "the state should narrow to Unhandled");

	// When: isUnhandledAnd's predicate fails on it

	// Then: the false branch still holds the narrowed state, not never
	if (!current.isUnhandledAnd((path) => path.endsWith(".toml"))) {
		const path: string = enumMini.union(current);
		// @ts-expect-error: the narrowed state isn't collapsed to never
		const _gone: never = current;

		assertEquals(
			path,
			PATH,
			"the false branch should still read the narrowed state's path",
		);
	} else {
		assert(false, "app.json shouldn't pass as a .toml path");
	}
});

Deno.test("main IssueState reads its value and residue as main Options", () => {
	// Given: main states built with the main constructors
	/** The config path the unhandled state holds. */
	const PATH = "app.json";

	/** The port the handled state settled on. */
	const PORT = 8080;

	/** The port to fall back to. */
	const FALLBACK_PORT = 80;

	/** The config path to fall back to. */
	const FALLBACK_PATH = "dev.json";

	const pending = Unhandled<string, number>(PATH);
	const done = Handled<string, number>(PORT);

	// When: they are read with methods

	// Then: the accessors give main Options, and the unwraps the residue
	assertInstanceOf(
		pending,
		IssueState,
		"the main Unhandled should construct a main IssueState",
	);

	assertEquals(
		done.handled(),
		Some(PORT),
		"handled() should read a handled state's residue as a main Some",
	);

	assertEquals(
		pending.unhandled(),
		Some(PATH),
		"unhandled() should read an unhandled state's value as a main Some",
	);

	assertEquals(
		done.unwrapHandled(),
		PORT,
		"unwrapHandled() should give a handled state's residue",
	);

	assertEquals(
		pending.handledOr(FALLBACK_PORT),
		FALLBACK_PORT,
		"handledOr() should give the fallback for an unhandled state",
	);

	assertEquals(
		pending.unwrapUnhandled(),
		PATH,
		"unwrapUnhandled() should give an unhandled state's value",
	);

	assertEquals(
		done.unhandledOr(FALLBACK_PATH),
		FALLBACK_PATH,
		"unhandledOr() should give the fallback for a handled state",
	);
});
