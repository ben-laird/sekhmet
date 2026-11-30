import { assertEquals } from "@std/assert";
import { dirname, join } from "@std/path";
import { discoverTestFiles } from "./bundle.ts";

/** Repo-relative files in the fake checkout, test files and not. */
const CHECKOUT_FILES: readonly string[] = [
	"packages/enum/mod.test.ts",
	"packages/enum/mod.ts",
	"packages/lifetime/src/lifetime.test.ts",
	"packages/lifetime/tests/resource-in-tree.test.ts",
	"scripts/ci/main.test.ts",
	"tests/deno.json",
	"tests/job-on-lifetime.test.ts",
];

Deno.test("discoverTestFiles() finds unit, package tests/ and root tests/ files, and no script tests", async () => {
	// Given: a checkout with co-located unit tests, a package tests/ file, a
	// root tests/ file and a script test
	const root = await Deno.makeTempDir({ prefix: "sekhmet-compat-discover-" });
	try {
		for (const file of CHECKOUT_FILES) {
			await Deno.mkdir(join(root, dirname(file)), { recursive: true });
			await Deno.writeTextFile(join(root, file), "");
		}

		// When: the suite's test files are discovered
		const files = await discoverTestFiles(root);

		// Then: every package and root integration test is found, sorted by path
		assertEquals(
			files,
			[
				{ package: "enum", path: "packages/enum/mod.test.ts" },
				{ package: "lifetime", path: "packages/lifetime/src/lifetime.test.ts" },
				{
					package: "lifetime",
					path: "packages/lifetime/tests/resource-in-tree.test.ts",
				},
				{ package: "tests", path: "tests/job-on-lifetime.test.ts" },
			],
			"discovery should cover packages/ and the root tests/ member, and nothing else",
		);
	} finally {
		await Deno.remove(root, { recursive: true });
	}
});
