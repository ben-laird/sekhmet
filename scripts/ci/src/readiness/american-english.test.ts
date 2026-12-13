/**
 * The `american-english` check: which British spellings it flags, how it
 * reads identifiers, the American words it leaves alone, and which files it
 * reads. This file names British words on purpose, so the check skips it.
 */

import { assert, assertEquals } from "@std/assert";
import {
	BRITISH_SPELLINGS,
	checkAmericanEnglish,
	findBritishSpellings,
	isAmericanEnglishCheckedPath,
} from "./american-english.ts";

/** What a finding says, without its index. */
function spellings(text: string): string[] {
	return findBritishSpellings(text).map(({ found, american }) => {
		return `${found} -> ${american}`;
	});
}

Deno.test("findBritishSpellings flags listed words in any case, with the American form in the same case", () => {
	// Given: British words written lower, Capitalized and UPPER
	const text = "The Colour of a GREY catalogue, whilst labelled.";

	// When: finding British spellings
	const found = spellings(text);

	// Then: each is flagged, in order, with its American form
	assertEquals(
		found,
		[
			"Colour -> Color",
			"GREY -> GRAY",
			"catalogue -> catalog",
			"whilst -> while",
			"labelled -> labeled",
		],
		"every listed word should be flagged with its American form",
	);
});

Deno.test("findBritishSpellings reads each word of an identifier", () => {
	// Given: a camelCase, a PascalCase and a SCREAMING_SNAKE_CASE identifier
	const text = "isLabelledBy CancelledEvent MUTABLE_INITIALISER";

	// When: finding British spellings
	const found = spellings(text);

	// Then: the British word inside each identifier is flagged
	assertEquals(
		found,
		[
			"Labelled -> Labeled",
			"Cancelled -> Canceled",
			"INITIALISER -> INITIALIZER",
		],
		"a British word inside an identifier should be flagged",
	);
});

Deno.test("findBritishSpellings leaves American words that share a stem alone", () => {
	// Given: American words that start like listed ones, or are both
	const text =
		"cancellation realistic rise precise promise exercise analyses totally equally Marshall toward towards round trip";

	// When: finding British spellings
	const found = spellings(text);

	// Then: none is flagged
	assertEquals(found, [], "an American word should never be flagged");
});

Deno.test("findBritishSpellings flags a listed word behind a prefix", () => {
	// Given: listed words with a prefix
	const text = "unrecognised and relabelled";

	// When: finding British spellings
	const found = spellings(text);

	// Then: each is flagged with the prefix kept
	assertEquals(
		found,
		["unrecognised -> unrecognized", "relabelled -> relabeled"],
		"a prefixed British word should be flagged with its prefix",
	);
});

Deno.test("findBritishSpellings flags the other way round, even across a line break", () => {
	// Given: the idiom wrapped onto two lines
	const text = "It reads the other way\nround.";

	// When: finding British spellings
	const found = spellings(text);

	// Then: the phrase is flagged with its American form
	assertEquals(
		found,
		["way\nround -> way around"],
		"the British idiom should be flagged across a line break",
	);
});

Deno.test("findBritishSpellings lets an external name through only as quoted", () => {
	// Given: GitHub Actions' status check, and the same word on its own
	const text = "GitHub's `if: cancelled()` matches when a run is cancelled";

	// When: finding British spellings
	const found = spellings(text);

	// Then: only the word outside the external name is flagged
	assertEquals(
		found,
		["cancelled -> canceled"],
		"an external name should pass, and the same word elsewhere should not",
	);
});

Deno.test("no American form in the word list is itself flagged", () => {
	// Given: every British spelling the check knows, and its American form
	const pairs = [...BRITISH_SPELLINGS];

	// When: checking each American form
	const flagged = pairs.filter(([, american]) => {
		return findBritishSpellings(american).length > 0;
	});

	// Then: none is British
	assertEquals(
		flagged,
		[],
		"every suggested American form should pass the check",
	);
});

Deno.test("checkAmericanEnglish reports each spelling at its line", () => {
	// Given: a file with a British word on its second line
	const text = "# Guide\n\nThe default behaviour.\n";

	// When: checking the file
	const findings = checkAmericanEnglish({ path: "packages/a/README.md", text });

	// Then: the word is reported at its line, with what to write instead
	assertEquals(
		findings,
		[
			{
				check: "american-english",
				file: "packages/a/README.md",
				line: 3,
				message:
					'British spelling "behaviour"; write "behavior" (Sekhmet uses American English)',
			},
		],
		"the British word should be reported at its line",
	);
});

Deno.test("isAmericanEnglishCheckedPath reads TypeScript and markdown in the repo", () => {
	// Given: source, tests and docs across packages, scripts and the root
	const paths = [
		"README.md",
		"docs/glossary.md",
		"packages/enum/src/option/mini/core.ts",
		"scripts/ci/src/readiness/glossary.test.ts",
		"tests/e2e/shutdown-mid-flight.test.ts",
	];

	// When: deciding which to check
	const unchecked = paths.filter((path) => !isAmericanEnglishCheckedPath(path));

	// Then: every one is checked
	assertEquals(unchecked, [], "repo source and docs should be checked");
});

Deno.test("isAmericanEnglishCheckedPath skips history, scratch, generated pages, the word list and pending packages", () => {
	// Given: files the check must not read
	const paths = [
		"packages/enum/CHANGELOG.md",
		"deno.lock",
		"deno.json",
		".scratch/notes.md",
		".claude/worktrees/agent/packages/enum/mod.ts",
		"playground/try.ts",
		"scripts/docs-site/content/enum/index.md",
		"scripts/ci/src/readiness/american-english.ts",
		"scripts/ci/src/readiness/american-english.test.ts",
		"packages/nun/src/receiver.ts",
		"packages/atum/README.md",
		"packages/seshat/mod.ts",
	];

	// When: deciding which to check
	const checked = paths.filter(isAmericanEnglishCheckedPath);

	// Then: none is checked
	assertEquals(checked, [], "skipped files should never be checked");
});

Deno.test("isAmericanEnglishCheckedPath reads the .claude docs but not the agent worktrees under them", () => {
	// Given: an agent doc, an agent rule and a file in an agent's worktree
	const claudeDocs = [".claude/CLAUDE.md", ".claude/rules/lessons.md"];
	const worktreeFile = ".claude/worktrees/agent/CONTRIBUTING.md";

	// When: deciding which to check
	const unchecked = claudeDocs.filter(
		(path) => !isAmericanEnglishCheckedPath(path),
	);
	const worktreeChecked = isAmericanEnglishCheckedPath(worktreeFile);

	// Then: the docs are checked and the worktree file is not
	assertEquals(unchecked, [], "the .claude docs should be checked");

	assert(!worktreeChecked, "a file in an agent worktree should not be checked");
});

Deno.test("isAmericanEnglishCheckedPath skips only the pending packages themselves", () => {
	// Given: a package whose name starts like a pending one
	const path = "packages/nunjucks/mod.ts";

	// When: deciding whether to check it
	const checked = isAmericanEnglishCheckedPath(path);

	// Then: it is checked
	assert(checked, "a package that only shares a prefix should be checked");
});
