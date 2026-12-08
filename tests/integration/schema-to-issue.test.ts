/**
 * A schema's parse failure becomes an issue. A config parsed by
 * `@sekhmet/schema` fails on two fields; its failures become an
 * `@sekhmet/issue` issue, which a recovery chain recovers from with a default
 * after a backup repair fails. The scenario shows the schema's failures
 * carried into the issue's rendering, each on its path.
 */

import { fail, succeed } from "@sekhmet/breaker/recovery";
import * as result from "@sekhmet/enum/result";
import { issue } from "@sekhmet/issue/issue";
import { Ok } from "@sekhmet/panic/outcome";
import { object } from "@sekhmet/schema/composites";
import { entries, type Issues } from "@sekhmet/schema/core";
import { formatIssue, type SchemaIssue } from "@sekhmet/schema/issue";
import { number, string } from "@sekhmet/schema/primitives";
import { assertEquals, assertStrictEquals } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

/** The app's config, as its schema parses it. */
interface Config {
	/** The host the app serves on */
	readonly host: string;
	/** The port the app listens on */
	readonly port: number;
}

/** The issue's permanent code. */
const CONFIG_INVALID = "config/Invalid";

/** Why the backup repair fails. */
const BACKUP_UNREADABLE = "`app.bak` can't be read.";

/** The config the recovery falls back to. */
const DEFAULT_CONFIG: Config = { host: "localhost", port: 8080 };

/** A config whose host is empty and whose port is not an integer. */
const BAD_CONFIG = { host: "", port: 80.5 };

/** The config schema: a non-empty host and a positive integer port. */
function configSchema() {
	return object({
		shape: {
			host: string({ minLength: 1 }),
			port: number({ int: true, min: 1 }),
		},
	});
}

/**
 * Each of a schema's failures as a line, `path: message`. Schema has no
 * adapter from its `Issues` to an issue's wording, so the test writes one.
 */
function issueLines(issues: Issues<SchemaIssue>): string[] {
	return entries(issues).map(({ path, error }) => {
		return `${path.map(String).join(".")}: ${formatIssue(error)}`;
	});
}

Deno.test("a schema's parse failure becomes an issue, recovered by a default after a failed repair", () => {
	// Given: a config schema that rejects an empty host and a non-integer port
	const { panics, reported } = recordingPanicRuntime();
	const schema = configSchema();

	// Given: a recovery that fails to read a backup, then falls back to a default
	const failures: string[] = [];
	const useDefault = fail(BACKUP_UNREADABLE)
		.inspectErr((error) => void failures.push(error))
		.or(succeed(DEFAULT_CONFIG));
	// {}

	// When: the bad config is parsed
	const parsed = schema
		.parse({ input: BAD_CONFIG, panics })
		.poll()
		.expectReady("a sync schema should settle its parse at once");
	// {}

	// When: its failures become an issue
	const issues = parsed.unwrap().unwrapErr();
	const invalid = issue({
		value: issues,
		code: CONFIG_INVALID,
		message: `The config is invalid: ${issueLines(issues).join("; ")}`,
	});

	// When: the recovery is run on the issue's value
	const ended = useDefault
		.run(invalid.value())
		.poll()
		.expectReady("sync recoveries should settle the run at once");
	// {}

	// Then: the backup repair failed, and the default recovered
	assertEquals(
		ended,
		Ok(result.Ok(DEFAULT_CONFIG)),
		"the default should recover once the backup repair fails",
	);

	assertEquals(
		failures,
		[BACKUP_UNREADABLE],
		"the backup repair should be tried, and fail, before the default",
	);

	assertStrictEquals(
		invalid.value(),
		issues,
		"the issue should hold the schema's failures as its value",
	);

	// Then: its rendering lists each schema failure on its path
	assertEquals(
		invalid.render(),
		`${CONFIG_INVALID}: The config is invalid: host: Too small: expected string to have >= 1 characters; port: Expected integer, received number`,
		"the rendering should list each schema failure on its path",
	);

	// Then: nothing panicked
	assertEquals(reported, [], "nothing should panic on the way");
});
