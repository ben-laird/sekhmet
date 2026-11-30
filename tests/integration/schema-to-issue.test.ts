import { Handled } from "@sekhmet/issue/attempt";
import { issue } from "@sekhmet/issue/issue";
import { fail, succeed } from "@sekhmet/issue/recovery";
import { object } from "@sekhmet/schema/composites";
import {
	entries,
	formatIssue,
	type Issues,
	type SchemaIssue,
} from "@sekhmet/schema/core";
import { number, string } from "@sekhmet/schema/primitives";
import { assertEquals } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

/** The app's config, as its schema parses it. */
interface Config {
	/** The host the app serves on */
	readonly host: string;
	/** The port the app listens on */
	readonly port: number;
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
	// Given: a config schema, a config that fails it on both fields, and a
	// recovery that fails to read a backup, then falls back to a default
	/** The issue's permanent code. */
	const CONFIG_INVALID = "config/Invalid";

	/** Why the backup repair fails. */
	const BACKUP_UNREADABLE = "`app.bak` can't be read.";

	/** The config the recovery falls back to. */
	const DEFAULT_CONFIG: Config = { host: "localhost", port: 8080 };

	/** A config whose host is empty and whose port is not an integer. */
	const BAD_CONFIG = { host: "", port: 80.5 };

	const { panics, reported } = recordingPanicRuntime();
	const configSchema = object({
		shape: {
			host: string({ minLength: 1 }),
			port: number({ int: true, min: 1 }),
		},
	});
	const failures: string[] = [];
	const useDefault = fail(BACKUP_UNREADABLE)
		.inspectErr((error) => void failures.push(error))
		.or(succeed(DEFAULT_CONFIG));
	// {}

	// When: the bad config is parsed, its failure becomes an issue, and the
	// issue is attempted with the recovery
	const parsed = configSchema
		.parse({ input: BAD_CONFIG, panics })
		.poll()
		.expectReady("a sync schema should settle its parse at once");
	// {}
	const issues = parsed.unwrapErr();
	const invalid = issue<Issues<SchemaIssue>, Config>({
		value: issues,
		code: CONFIG_INVALID,
		message: `The config is invalid: ${issueLines(issues).join("; ")}`,
	});
	const ended = invalid
		.attempt(useDefault)
		.poll()
		.expectReady("sync recoveries should settle the attempt at once");
	// {}

	// Then: the backup repair failed, the default handled the issue, its
	// rendering marks it handled with each schema failure on its path, and
	// nothing panicked
	assertEquals(
		ended,
		Handled(DEFAULT_CONFIG),
		"the default should handle the issue once the backup repair fails",
	);

	assertEquals(
		failures,
		[BACKUP_UNREADABLE],
		"the backup repair should be tried, and fail, before the default",
	);

	assertEquals(
		invalid.unwrapResidue(),
		DEFAULT_CONFIG,
		"the handled issue's residue should be the default config",
	);

	assertEquals(
		invalid.render(),
		`${CONFIG_INVALID} (handled): The config is invalid: host: Too small: expected string to have >= 1 characters; port: Expected integer, received number`,
		"the rendering should mark the issue handled and list each schema failure on its path",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});
