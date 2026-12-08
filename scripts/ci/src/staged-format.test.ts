/**
 * How the commit gate judges a finished Biome run over staged markdown: what
 * counts as checked, and what the hook prints when it refuses the commit.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { formatRefusal, formatVerdict } from "./staged-format.ts";

/** What Biome prints when every file is formatted. */
const FORMATTED = "Checked 2 files in 6ms. No fixes applied.\n";

/** What Biome prints for a badly formatted file. */
const UNFORMATTED =
	"a.md format\n  × File content differs from formatting output\nChecked 1 file in 1851µs. No fixes applied.\nFound 1 error.\n";

/** What Biome prints when it refuses its configuration. */
const BAD_CONFIG =
	"× Biome exited because the configuration resulted in errors. Please fix them.\n";

Deno.test("formatVerdict trusts a run only when Biome says what it checked", () => {
	// Given: runs that checked, and runs that never got that far
	const runs = [
		{ run: { code: 0, output: FORMATTED }, verdict: "formatted" },
		{
			run: { code: 0, output: FORMATTED.replace("2 files", "0 files") },
			verdict: "formatted",
		},
		{ run: { code: 1, output: UNFORMATTED }, verdict: "unformatted" },
		{ run: { code: 1, output: BAD_CONFIG }, verdict: "not-checked" },
		{ run: { code: 0, output: "" }, verdict: "not-checked" },
		{
			run: { code: 1, output: "  1 │ + Checked 1 file in 2ms\n" },
			verdict: "not-checked",
		},
	];

	for (const { run, verdict } of runs) {
		// When: judging each
		const judged = formatVerdict(run);

		// Then: only Biome's own closing line counts as a check
		assertEquals(
			judged,
			verdict,
			`exit ${run.code} with ${JSON.stringify(run.output)} should be ${verdict}`,
		);
	}
});

Deno.test("formatRefusal lets a formatted run through", () => {
	// Given: a run that found nothing wrong
	const run = { code: 0, output: FORMATTED };

	// When: asking for a refusal
	const refusal = formatRefusal({ run, paths: ["a.md", "b.md"] });

	// Then: there is none
	assertEquals(refusal, undefined, "a formatted run should not be refused");
});

Deno.test("formatRefusal hands back Biome's findings and a fix the shell can run", () => {
	// Given: a run that found a badly formatted file, and paths a shell would
	// split or read as a flag
	const run = { code: 1, output: UNFORMATTED };
	const paths = [".dv/records/a.md", "it's here.md", "-b.md"];

	// When: asking for a refusal
	const refusal = formatRefusal({ run, paths }) ?? "";

	// Then: it shows the findings, and quotes the paths that need it
	assertStringIncludes(
		refusal,
		"a.md format",
		"the refusal should show Biome's findings",
	);

	assertStringIncludes(
		refusal,
		"deno task fmt .dv/records/a.md 'it'\\''s here.md' ./-b.md",
		"the fix should be one shell command over the files",
	);
});

Deno.test("formatRefusal names the cause when Biome never checked", () => {
	// Given: a run with a refused configuration, and one that said nothing
	const badConfig = { code: 1, output: BAD_CONFIG };
	const silent = { code: 0, output: "" };

	// When: asking for a refusal of each
	const onBadConfig = formatRefusal({ run: badConfig, paths: ["a.md"] }) ?? "";
	const onSilent = formatRefusal({ run: silent, paths: ["a.md"] }) ?? "";

	// Then: both refuse with the cause, and neither blames the formatting
	assertStringIncludes(
		onBadConfig,
		"the configuration resulted in errors",
		"the refusal should show what Biome said",
	);

	assertStringIncludes(
		onSilent,
		"it printed nothing",
		"a silent run should be refused and said to be silent",
	);

	for (const refusal of [onBadConfig, onSilent]) {
		assert(
			!refusal.includes("deno task fmt"),
			"a run that never checked should not blame the formatting",
		);
	}
});
