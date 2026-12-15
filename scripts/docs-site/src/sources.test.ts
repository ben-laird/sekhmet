/**
 * Which changed paths are the site's sources, so `docs:dev` re-assembles on
 * exactly those, and how a re-assembly names what triggered it.
 */

import { assert, assertEquals } from "@std/assert";
import { describeTriggers, isSource } from "./sources.ts";

Deno.test("isSource accepts every file the assembler reads", () => {
	// Given: one path of each kind the assembler reads
	const sources = [
		"README.md",
		"docs/glossary.md",
		"packages/nun/README.md",
		"packages/nun/deno.json",
		"packages/nun/docs/getting-started.md",
		"packages/nun/tests/merge.test.ts",
		"tests/e2e/checkout.test.ts",
		"tests/integration/lifetime-nun.test.ts",
	];

	// When: checking each
	const rejected = sources.filter((path) => {
		return !isSource(path);
	});

	// Then: every one is a source

	assertEquals(
		rejected,
		[],
		"every file the assembler reads should be a source",
	);
});

Deno.test("isSource accepts the directories that hold sources", () => {
	// Given: directories whose removal or renaming drops sources at once
	const dirs = [
		"packages",
		"packages/nun",
		"packages/nun/docs",
		"packages/nun/tests",
		"tests",
		"tests/e2e",
		"tests/integration",
		"docs",
	];

	// When: checking each
	const rejected = dirs.filter((path) => {
		return !isSource(path);
	});

	// Then: every one is a source

	assertEquals(rejected, [], "every directory holding sources should count");
});

Deno.test("isSource rejects what the assembler never reads", () => {
	// Given: generated content, tooling directories, and near misses
	const others = [
		"scripts/docs-site/content/nun/index.md",
		".git/index",
		"scripts/docs-site/node_modules/vitepress/package.json",
		".claude/worktrees/agent-1/packages/nun/README.md",
		"playground/packages/nun/README.md",
		"docs/decisions/D0001-nun-stays-purely-the-events-layer.md",
		"docs/design/nun.md",
		"packages/nun/mod.ts",
		"packages/nun/src/channel.test.ts",
		"packages/nun/docs/images/diagram.md",
		"packages/nun/tests/support/helpers.test.ts",
		"packages/nun/tests/helpers.ts",
		"tests/e2e/support/app.test.ts",
		"tests/support/app.test.ts",
		"CONTRIBUTING.md",
	];

	// When: checking each
	const accepted = others.filter(isSource);

	// Then: none is a source

	assertEquals(accepted, [], "nothing the assembler skips should be a source");
});

Deno.test("describeTriggers names a lone change", () => {
	// Given: one changed path
	const triggers = ["README.md"];

	// When: describing it
	const description = describeTriggers(triggers);

	// Then: it is the path

	assertEquals(description, "README.md", "a lone change should be named");
});

Deno.test("describeTriggers names the first change and counts the rest", () => {
	// Given: three changed paths
	const triggers = ["README.md", "docs/glossary.md", "packages/nun/README.md"];

	// When: describing them
	const description = describeTriggers(triggers);

	// Then: it names the first and counts the others

	assert(
		description === "README.md and 2 more",
		"several changes should name the first and count the rest",
	);
});
