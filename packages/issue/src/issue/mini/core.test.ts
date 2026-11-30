import { isolate, union } from "@sekhmet/enum/core/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import { resolved } from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertFalse,
	assertInstanceOf,
} from "@std/assert";
import { Recovery } from "@/src/recovery/mini/core.ts";
import { IssueState } from "@/src/state/mini/core.ts";
import { state } from "./accessors.ts";
import { Issue, issue } from "./core.ts";
import { attempt } from "./handling.ts";

interface Config {
	readonly port: number;
}
interface Path {
	readonly path: string;
}

/** The hint every NotFound issue gives. */
const NOT_FOUND_HINT = "Create one, or run with the default config.";

/** A NotFound issue for a config path. */
function notFound(path: string): Issue<Path, Config> {
	return issue<Path, Config>({
		value: { path },
		code: "config/NotFound",
		message: `No config file at \`${path}\`.`,
		hint: NOT_FOUND_HINT,
	});
}

Deno.test("a new issue is unhandled and holds its value", () => {
	// Given: a NotFound issue
	/** The config path the issue is built with. */
	const PATH = "app.json";

	const notFoundIssue = notFound(PATH);

	// When: it is read
	const { code, hint, docs } = getStructParams(notFoundIssue);
	const current = state(notFoundIssue);

	// Then: it is unhandled, holding the path, with only the wording given
	assert(isolate(current, "Unhandled"), "a new issue should be unhandled");

	assertEquals(
		union(current),
		{ path: PATH },
		"a new issue should hold the value it was given",
	);

	assertEquals(
		code,
		"config/NotFound",
		"a new issue should hold the code it was given",
	);

	assertEquals(
		hint,
		NOT_FOUND_HINT,
		"a new issue should hold the hint it was given",
	);

	assertEquals(
		docs,
		undefined,
		"a new issue should have no docs link when given none",
	);
});

Deno.test("issue() builds a Struct whose state is an IssueState", () => {
	// Given: an issue with every field of wording
	/** The message the issue is given. */
	const MESSAGE = "No config file.";

	/** The docs link the issue is given. */
	const DOCS = "https://example.com/config";

	const subject = issue<string, number>({
		value: "app.json",
		code: "config/NotFound",
		message: MESSAGE,
		hint: "Create one.",
		docs: DOCS,
	});

	// When: its params are read
	const params = getStructParams(subject);

	// Then: it is an Issue and a Struct, holding the wording and an IssueState
	assertInstanceOf(subject, Issue, "issue() should build an Issue");

	assertInstanceOf(subject, Struct, "an Issue should be a Struct");

	assertInstanceOf(
		params.state,
		IssueState,
		"an issue's state should be an IssueState",
	);

	assertEquals(
		params.message,
		MESSAGE,
		"an issue should hold the message it was given",
	);

	assertEquals(
		params.docs,
		DOCS,
		"an issue should hold the docs link it was given",
	);
});

Deno.test("issue() leaves out the optional wording it wasn't given", () => {
	// Given: an issue with no hint or docs
	const subject = issue<string, number>({
		value: "app.json",
		code: "config/NotFound",
		message: "No config file.",
	});

	// When: its params are read
	const params = getStructParams(subject);

	// Then: the keys are absent, not set to undefined
	assertFalse("hint" in params, "a hint not given should be absent");

	assertFalse("docs" in params, "a docs link not given should be absent");
});

Deno.test("an issue can't be widened, so nothing writes the wrong residue", () => {
	// Given: a NotFound issue, and a recovery producing a number
	const notFoundIssue = notFound("app.json");
	const toNumber = new Recovery((_: Path) => resolved(Ok<number, never>(7)));

	// When: widening it, or recovering it with a number, is written (never run)
	const misuses = (): void => {
		// @ts-expect-error: widening R is rejected, so Issue isn't covariant in R
		const _widened: Issue<Path, unknown> = notFoundIssue;
		// @ts-expect-error: a plain type mismatch, not a variance check: the
		// recovery must yield NotFound's residue type, Config
		attempt(notFoundIssue, toNumber);
	};

	// Then: it doesn't type-check, and the issue is untouched
	assert(
		typeof misuses === "function",
		"the misuses should only be written, never run",
	);

	assert(
		isolate(state(notFoundIssue), "Unhandled"),
		"the issue should stay unhandled, since nothing ran",
	);
});

Deno.test("an issue can't be narrowed either: it is invariant in its value", () => {
	// Given: an issue whose value is a string or a number
	const wide = issue<string | number, Config>({
		value: 1,
		code: "config/Bad",
		message: "Bad value.",
	});

	// When: narrowing its value type is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: narrowing T is rejected, so Issue isn't contravariant in T
		const _narrowed: Issue<string, Config> = wide;
		// @ts-expect-error: widening T is rejected, so it isn't covariant either
		const _widened: Issue<unknown, Config> = wide;
	};

	// Then: it doesn't type-check
	assert(
		typeof misuse === "function",
		"the misuse should only be written, never run",
	);
});

Deno.test("an issue's residue can't be narrowed either: it is invariant in R", () => {
	// Given: an issue whose residue is a Config or a number
	const wide = issue<Path, Config | number>({
		value: { path: "app.json" },
		code: "config/NotFound",
		message: "No config file.",
	});

	// When: narrowing its residue type is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: narrowing R is rejected, so Issue isn't contravariant in R
		const _narrowed: Issue<Path, Config> = wide;
	};

	// Then: it doesn't type-check; with the widening test above, an
	// accidental `in R` or `out R` fails the suite
	assert(
		typeof misuse === "function",
		"the misuse should only be written, never run",
	);
});
