import { union } from "@sekhmet/enum/core/mini";
import { wait } from "@sekhmet/vow/mini";
import { assert, assertEquals } from "@std/assert";
import { succeed } from "@/src/recovery/mini/core.ts";
import * as stateGuards from "@/src/state/mini/predicates.ts";
import { state } from "./accessors.ts";
import { type Issue, issue } from "./core.ts";
import { attempt, handle } from "./handling.ts";
import {
	isHandled,
	isHandledAnd,
	isUnhandled,
	isUnhandledAnd,
} from "./predicates.ts";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<string, number> {
	return issue<string, number>({
		value: path,
		code: "config/NotFound",
		message: "No config file.",
	});
}

Deno.test("isUnhandled and isHandled are complements that track the switch", () => {
	// Given: an unhandled issue
	const subject = notFound("app.json");

	// When: it is asked before and after handling
	const before = [isUnhandled(subject), isHandled(subject)];
	handle(subject, 8080);
	const after = [isUnhandled(subject), isHandled(subject)];

	// Then: exactly one holds each time, and they swapped
	assertEquals(
		before,
		[true, false],
		"before handling, only isUnhandled should hold",
	);

	assertEquals(
		after,
		[false, true],
		"after handling, only isHandled should hold",
	);
});

Deno.test("isUnhandledAnd tests the value while unhandled", () => {
	// Given: an unhandled issue, then the same issue handled
	const subject = notFound("app.json");
	const json = (path: string): boolean => path.endsWith(".json");
	const yaml = (path: string): boolean => path.endsWith(".yaml");

	// When: predicates are asked before and after handling
	const before = [isUnhandledAnd(subject, json), isUnhandledAnd(subject, yaml)];
	handle(subject, 8080);
	const after = isUnhandledAnd(subject, json);

	// Then: it holds only while unhandled and the value passes
	assertEquals(
		before,
		[true, false],
		"while unhandled, isUnhandledAnd should hold only for a passing value",
	);

	assertEquals(
		after,
		false,
		"once handled, isUnhandledAnd should no longer hold",
	);
});

Deno.test("isHandledAnd tests the residue once handled", () => {
	// Given: an unhandled issue
	/** The highest port `highPort` rejects. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	const subject = notFound("app.json");
	const highPort = (port: number): boolean => port > PRIVILEGED_PORT_LIMIT;

	// When: it is asked before and after handling
	const before = isHandledAnd(subject, highPort);
	handle(subject, 8080);
	const after = [
		isHandledAnd(subject, highPort),
		isHandledAnd(subject, (port) => port < PRIVILEGED_PORT_LIMIT),
	];

	// Then: it holds only once handled and the residue passes
	assertEquals(before, false, "while unhandled, isHandledAnd should not hold");

	assertEquals(
		after,
		[true, false],
		"once handled, isHandledAnd should hold only for a passing residue",
	);
});

Deno.test("a state snapshot keeps its narrowing after the issue is handled", async () => {
	// Given: an unhandled issue, and its state read and narrowed before an attempt
	/** The config path the issue starts with. */
	const PATH = "app.json";

	const subject = notFound(PATH);
	const snapshot = state(subject);

	assert(
		stateGuards.isUnhandled(snapshot),
		"the snapshot should narrow to Unhandled",
	);

	// When: an attempt handles the issue
	await wait(attempt(subject, succeed(8080)));

	// Then: the issue reads handled, but the snapshot is unchanged, so its
	// narrowing still holds
	assertEquals(
		isHandled(subject),
		true,
		"the attempt should have handled the issue",
	);

	assertEquals(
		stateGuards.isUnhandled(snapshot),
		true,
		"the earlier snapshot should still be Unhandled",
	);
	const path: string = union(snapshot);

	assertEquals(path, PATH, "the earlier snapshot should still hold the path");

	assertEquals(
		stateGuards.isHandled(state(subject)),
		true,
		"a fresh snapshot should be Handled",
	);
});
