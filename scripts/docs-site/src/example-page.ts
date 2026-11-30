/**
 * Renders an example (a test file read by `example.ts`) as a literate
 * docs page: its doc comment as the title and introduction, its top-level
 * code in a collapsed Setup block, and each test as a heading over its
 * Given/When/Then prose, each line followed by the code it describes.
 *
 * Pure: markdown in VitePress's dialect out.
 *
 * @module
 */

import type { Example, ExampleTest, Passage } from "./example.ts";

/** Where an issue mentioned as `#189` is browsed. */
export const ISSUES_URL = "https://github.com/ben-laird/sekhmet/issues/";

/** The suffix every test file name ends with. */
const TEST_SUFFIX = /\.test\.ts$/;

/**
 * The slug of a test file's page: its name without the `.test.ts` suffix.
 *
 * @param file - The file's path or name, e.g. `tests/e2e/deploy-pipeline.test.ts`
 * @returns The slug, e.g. `deploy-pipeline`
 */
export function exampleSlug(file: string): string {
	return (file.split("/").at(-1) ?? file).replace(TEST_SUFFIX, "");
}

/**
 * A test file's short label for a sidebar, from its file name.
 *
 * @param file - The file's path or name, e.g. `tests/e2e/deploy-pipeline.test.ts`
 * @returns The label, e.g. `Deploy pipeline`
 */
export function exampleLabel(file: string): string {
	const words = exampleSlug(file).replaceAll("-", " ");
	return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/**
 * Splits `text` at the first character in `stops` that sits outside a
 * backtick code span and is followed by whitespace or the end.
 */
function upTo({ text, stops }: { text: string; stops: string }): string {
	let inCode = false;
	for (let i = 0; i < text.length; i++) {
		const char = text.charAt(i);
		if (char === "`") inCode = !inCode;
		const next = text.charAt(i + 1);
		if (!inCode && stops.includes(char) && (next === "" || /\s/.test(next))) {
			return text.slice(0, i);
		}
	}
	return text;
}

/**
 * An example page's title: the first clause of its doc comment's first
 * sentence (up to a colon or semicolon), or, without a doc comment, its
 * {@linkcode exampleLabel}.
 *
 * @param example - The example
 * @returns The title
 */
export function exampleTitle(example: Example): string {
	return titleAndIntro(example).title;
}

/**
 * An example page's title and the introduction under it. The introduction
 * is the doc comment, less its first sentence when that is the whole title.
 */
function titleAndIntro(example: Example): {
	title: string;
	intro: string | undefined;
} {
	const { doc } = example;
	if (doc === undefined) {
		return { title: exampleLabel(example.file), intro: undefined };
	}
	const sentence = upTo({ text: doc.replaceAll("\n", " "), stops: "." });
	const title = upTo({ text: sentence, stops: ":;" }).trim();
	if (title !== sentence.trim()) return { title, intro: doc };
	const rest = doc.slice(sentence.length + 1).trim();
	return { title, intro: rest === "" ? undefined : rest };
}

/** A fence of backticks longer than any run of them in `code`, at least three. */
function fenceFor(code: string): string {
	const longest = Math.max(
		0,
		...[...code.matchAll(/`+/g)].map((run) => run[0].length),
	);
	return "`".repeat(Math.max(3, longest + 1));
}

/** A fenced TypeScript block of `code`. */
function codeBlock(code: string): string {
	const fence = fenceFor(code);
	return `${fence}ts\n${code}\n${fence}`;
}

/** A collapsed VitePress `details` block titled Setup, over `code`. */
function setupBlock(code: string): string {
	return `::: details Setup\n\n${codeBlock(code)}\n\n:::`;
}

/** Escapes `<` outside backtick code spans, so Vue doesn't read it as a tag. */
function escapeTags(text: string): string {
	return text
		.split(/(`[^`]*`)/)
		.map((part) => (part.startsWith("`") ? part : part.replaceAll("<", "&lt;")))
		.join("");
	// {}
}

/**
 * A test's heading text: its name, with a template literal's `${…}`
 * placeholders shown as code.
 */
function headingText(name: string): string {
	return escapeTags(name.replace(/\$\{([^}]*)\}/g, "`$1`"));
}

/** A markdown link to each issue, joined as a list in prose. */
function issueLinks(issues: readonly number[]): string {
	const links = issues.map((issue) => `[#${issue}](${ISSUES_URL}${issue})`);
	if (links.length <= 1) return links.join("");
	return `${links.slice(0, -1).join(", ")} and ${links.at(-1)}`;
}

/**
 * The callout over an ignored test: a VitePress `warning` that says it
 * doesn't run yet, linking the issues it mentions.
 *
 * @param issues - The issue numbers the test mentions
 * @returns The callout markdown
 */
export function knownBugCallout(issues: readonly number[]): string {
	if (issues.length === 0) {
		return "::: warning Known bug\nThis test is ignored: it shows behavior the code doesn't have yet, and doesn't run.\n:::";
	}
	return `::: warning Known bug\nThis test is ignored until ${issueLinks(issues)} lands: it shows the behavior the fix should bring, and doesn't run yet.\n:::`;
}

/** The markdown of a test's passages: leading code collapsed as Setup, then prose over code. */
function passagesMarkdown({
	passages,
	depth,
}: {
	passages: readonly Passage[];
	depth: number;
}): string[] {
	const blocks: string[] = [];
	let leading = true;
	for (const passage of passages) {
		switch (passage.kind) {
			case "prose": {
				leading = false;
				blocks.push(`**${passage.marker}** ${passage.text}`);
				break;
			}
			case "code": {
				blocks.push(
					leading ? setupBlock(passage.code) : codeBlock(passage.code),
				);
				break;
			}
			case "step": {
				leading = false;
				blocks.push(testMarkdown({ test: passage.test, depth: depth + 1 }));
				break;
			}
		}
	}
	return blocks;
}

/** A test's section: its heading, any callout, note and loop, then its passages. */
function testMarkdown({
	test,
	depth,
}: {
	test: ExampleTest;
	depth: number;
}): string {
	const level = "#".repeat(Math.min(6, depth + 2));
	const blocks = [`${level} ${headingText(test.name)}`];
	if (test.ignored) blocks.push(knownBugCallout(test.issues));
	if (test.note !== undefined) blocks.push(test.note);
	if (test.loop !== undefined) {
		blocks.push(`Runs once per case of \`${test.loop}\`.`);
	}
	blocks.push(...passagesMarkdown({ passages: test.passages, depth }));
	return blocks.join("\n\n");
}

/**
 * Renders an example as a literate page.
 *
 * @param options.example - The example
 * @param options.source - Where its test file is browsed, linked under the introduction
 * @returns The page markdown
 */
export function renderExample({
	example,
	source,
}: {
	example: Example;
	source: string;
}): string {
	const { title, intro } = titleAndIntro(example);
	const blocks = [`# ${escapeTags(title)}`];
	if (intro !== undefined) blocks.push(intro);
	blocks.push(`From [\`${example.file}\`](${source}).`);
	if (example.setup !== "") blocks.push(setupBlock(example.setup));
	for (const test of example.tests) {
		blocks.push(testMarkdown({ test, depth: 0 }));
	}
	return `${blocks.join("\n\n")}\n`;
}
