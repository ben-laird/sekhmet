/**
 * Where the site's sources live in the repository, and which paths are
 * sources: `main.ts` reads its files from this layout, and `dev.ts`
 * re-assembles when a path in it changes.
 *
 * @module
 */

import { dirname } from "@std/path/posix";
import { ROOT_GLOSSARY } from "./assemble.ts";

/** The root README, the site's home page. */
export const ROOT_README = "README.md";

/** The directory holding one directory per package. */
export const PACKAGES_DIR = "packages";

/** A package's README, its section's index page. */
export const PACKAGE_README = "README.md";

/** A package's manifest, read for whether it publishes. */
export const PACKAGE_MANIFEST = "deno.json";

/** A package's guides, each `*.md` directly inside a page. */
export const PACKAGE_DOCS = "docs";

/** A package's integration tests, each `*.test.ts` directly inside an Examples page. */
export const PACKAGE_TESTS = "tests";

/** The root end-to-end tests, the Scenarios. */
export const SCENARIOS_DIR = "tests/e2e";

/** The root cross-package integration tests, the Compositions. */
export const COMPOSITIONS_DIR = "tests/integration";

/** The suffix of a guide page. */
export const DOC_SUFFIX = ".md";

/** The suffix of a test file that can become an Examples page. */
export const TEST_SUFFIX = ".test.ts";

/**
 * Directories whose creation, removal or renaming can add or drop sources
 * without an event for each file inside, such as `mv docs old-docs`.
 */
const SOURCE_DIRS: ReadonlySet<string> = new Set([
	PACKAGES_DIR,
	"tests",
	SCENARIOS_DIR,
	COMPOSITIONS_DIR,
	dirname(ROOT_GLOSSARY),
]);

/** Whether `name` is a file directly in a source directory that becomes a page. */
function isPageFile({
	name,
	suffix,
}: {
	readonly name: string;
	readonly suffix: string;
}): boolean {
	return name.endsWith(suffix) && name.length > suffix.length;
}

/** Whether a path inside one package (its segments after `packages/<pkg>/`) is a source. */
function isPackageSource(rest: readonly string[]): boolean {
	const [first, second, ...deeper] = rest;
	if (first === undefined) return true;
	if (deeper.length > 0) return false;
	if (second === undefined) {
		return (
			first === PACKAGE_README ||
			first === PACKAGE_MANIFEST ||
			first === PACKAGE_DOCS ||
			first === PACKAGE_TESTS
		);
	}
	if (first === PACKAGE_DOCS)
		return isPageFile({ name: second, suffix: DOC_SUFFIX });
	if (first === PACKAGE_TESTS) {
		return isPageFile({ name: second, suffix: TEST_SUFFIX });
	}
	return false;
}

/** Whether `path` is a file directly in `dir` with the given suffix. */
function isFileIn({
	path,
	dir,
	suffix,
}: {
	readonly path: string;
	readonly dir: string;
	readonly suffix: string;
}): boolean {
	if (!path.startsWith(`${dir}/`)) return false;
	const name = path.slice(dir.length + 1);
	return !name.includes("/") && isPageFile({ name, suffix });
}

/**
 * Whether a change at `path` can change the assembled site: a file the
 * assembler reads, or a directory holding them. Everything else, such as the
 * generated content, `.git`, `node_modules`, `.claude/worktrees/` and
 * `playground/`, is not.
 *
 * @param path - The changed path, relative to the repository root, with `/`
 *   separators
 * @returns Whether to re-assemble
 */
export function isSource(path: string): boolean {
	if (path === ROOT_README || path === ROOT_GLOSSARY) return true;
	if (SOURCE_DIRS.has(path)) return true;
	if (
		isFileIn({ path, dir: SCENARIOS_DIR, suffix: TEST_SUFFIX }) ||
		isFileIn({ path, dir: COMPOSITIONS_DIR, suffix: TEST_SUFFIX })
	) {
		return true;
	}
	const [top, pkg, ...rest] = path.split("/");
	if (top !== PACKAGES_DIR || pkg === undefined || pkg === "") return false;
	return isPackageSource(rest);
}

/**
 * Says what triggered a re-assembly in a few words: the first changed path,
 * and how many more.
 *
 * @param triggers - The changed paths, at least one, in the order they came
 * @returns The description, such as `README.md and 2 more`
 */
export function describeTriggers(triggers: readonly string[]): string {
	const [first] = triggers;
	if (first === undefined) return "nothing";
	const more = triggers.length - 1;
	return more === 0 ? first : `${first} and ${more} more`;
}
