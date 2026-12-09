/**
 * Plans the docs site's content from the repository's markdown: the root
 * README becomes the home page, the root glossary (`docs/glossary.md`) a
 * top-level page, and each package's README and `docs/*.md` become that
 * package's section, with a sidebar per package that groups its pages by
 * their Diátaxis kind (see `doc-kind.ts`). The rest of the root `docs/`
 * folder, such as the decision logs, stays off the site. Test files become
 * literate Examples pages (see `example.ts` and `example-page.ts`): the root
 * `tests/e2e/` as Scenarios and `tests/integration/` as Compositions, under
 * a top-level Examples section, and each package's `tests/` in its own
 * section, with its mini scenarios from `tests/mini/` in an Examples (mini)
 * group of their own.
 *
 * Pure: the caller reads the sources and writes the pages.
 *
 * @module
 */

import { join } from "@std/path/posix/join";
import { findDeadLinks, SITE_URL } from "./dead-links.ts";
import {
	DOC_KIND_HEADINGS,
	DOC_KINDS,
	type DocKind,
	describeUnknownDocKind,
	parseDocKind,
	type UnknownDocKind,
} from "./doc-kind.ts";
import {
	describeExampleError,
	type Example,
	type ExampleError,
	parseExample,
} from "./example.ts";
import {
	exampleLabel,
	exampleSlug,
	exampleTitle,
	renderExample,
} from "./example-page.ts";
import {
	describeFrontmatterError,
	type FrontmatterError,
	splitFrontmatter,
} from "./frontmatter.ts";
import { err, ok, type Result } from "./result.ts";

/** One markdown file of a package's `docs/` folder. */
export interface DocFile {
	/** The file name, e.g. `getting-started.md`. */
	readonly name: string;
	/** The markdown text. */
	readonly text: string;
}

/** One `*.test.ts` file of a tests directory, read for an Examples page. */
export interface TestFile {
	/** The file name, e.g. `deploy-pipeline.test.ts`. */
	readonly name: string;
	/** The TypeScript source. */
	readonly text: string;
}

/** A package's markdown sources. */
export interface PackageSource {
	/** The package directory name under `packages/`, e.g. `enum`. */
	readonly dir: string;
	/** The package's `README.md`, if it has one. */
	readonly readme: string | undefined;
	/** The package's `docs/*.md` files. */
	readonly docs: readonly DocFile[];
	/** The `*.test.ts` files directly in the package's `tests/` directory. */
	readonly tests: readonly TestFile[];
	/**
	 * The `*.test.ts` files directly in the package's `tests/mini/` directory:
	 * its mini scenarios, shown in an Examples (mini) group of their own.
	 */
	readonly miniTests: readonly TestFile[];
	/**
	 * Whether the package is released to JSR: `false` when its `deno.json`
	 * sets `"publish": false` (a prototype), as dv and compat-smoke read it.
	 */
	readonly published: boolean;
}

/** A page of the site, by its path under the content directory. */
export interface Page {
	/** The path relative to the content directory, e.g. `enum/index.md`. */
	readonly path: string;
	/** The markdown text. */
	readonly text: string;
}

/** A sidebar link to a page, on the site or off it. */
export interface SidebarLink {
	/** The link text. */
	readonly text: string;
	/** The site path (`/enum/getting-started`) or an external URL. */
	readonly link: string;
}

/** A titled sidebar group of links and nested groups. */
export interface SidebarGroup {
	/** The group heading. */
	readonly text: string;
	/** The group's entries, in reading order. */
	readonly items: readonly SidebarEntry[];
}

/** One entry of a sidebar: a link or a nested group. */
export type SidebarEntry = SidebarLink | SidebarGroup;

/** The planned site: its pages and navigation. */
export interface Site {
	/** Every page to write. */
	readonly pages: readonly Page[];
	/** The sidebar per package section, keyed by its path prefix (`/enum/`). */
	readonly sidebar: Readonly<Record<string, readonly SidebarGroup[]>>;
	/** A top-nav entry per package. */
	readonly nav: readonly SidebarLink[];
	/** The top-nav entry for the root glossary page. */
	readonly glossary: SidebarLink;
	/** The top-nav entry for the Examples section; `undefined` when it has no pages. */
	readonly examples: SidebarLink | undefined;
}

/** Why a docs page cannot go on the site. */
export type PageError =
	| {
			readonly kind: "frontmatter";
			/** The page's repository path, e.g. `packages/enum/docs/recipes.md`. */
			readonly file: string;
			/** What is wrong with its frontmatter. */
			readonly error: FrontmatterError;
	  }
	| {
			readonly kind: "unknown-kind";
			/** The page's repository path, e.g. `packages/enum/docs/recipes.md`. */
			readonly file: string;
			/** The `kind` value it declares. */
			readonly error: UnknownDocKind;
	  }
	| {
			readonly kind: "example";
			/** The test file's repository path, e.g. `tests/e2e/deploy-pipeline.test.ts`. */
			readonly file: string;
			/** Why it can't be read as an example. */
			readonly error: ExampleError;
	  }
	| {
			readonly kind: "dead-link";
			/** The linking page's path on the site, e.g. `enum/recipes.md`. */
			readonly page: string;
			/** The link target, as rewritten for the site. */
			readonly target: string;
	  };
// {}

/**
 * Describes a page error for a build log.
 *
 * @param error - The error
 * @returns The page's path and what is wrong with it
 */
export function describePageError(error: PageError): string {
	switch (error.kind) {
		case "frontmatter": {
			return `${error.file}: ${describeFrontmatterError(error.error)}`;
		}
		case "unknown-kind": {
			return `${error.file}: ${describeUnknownDocKind(error.error)}`;
		}
		case "example": {
			return `${error.file}: ${describeExampleError(error.error)}`;
		}
		case "dead-link": {
			return `${error.page}: dead link ${error.target}: the site has no such page; link another package's guide by its page under ${SITE_URL}, or an unpublished package's file by its URL on GitHub`;
		}
	}
}

/** The slug of the page that leads whichever group it lands in. */
export const LEADING_SLUG = "getting-started";

/**
 * The link to a package's API reference on JSR, which JSR generates from the
 * package's TSDoc.
 *
 * @param dir - The package directory name, e.g. `enum`
 * @returns The link to `https://jsr.io/@sekhmet/<dir>/doc`
 */
export function apiReferenceLink(dir: string): SidebarLink {
	return { text: "API on JSR", link: `https://jsr.io/@sekhmet/${dir}/doc` };
}

/**
 * The text of a markdown document's first level-one heading.
 *
 * @param options.text - The markdown, without frontmatter
 * @param options.fallback - The title when there is no heading
 * @returns The title
 */
export function titleOf({
	text,
	fallback,
}: {
	text: string;
	fallback: string;
}): string {
	return /^#\s+(.+?)\s*$/m.exec(text)?.[1] ?? fallback;
}

/** Rewrites every markdown link target in `text` through `rewrite`. */
function rewriteLinks(
	text: string,
	rewrite: (target: string) => string,
): string {
	return text.replace(
		/(\]\()([^)\s]+)(\))/g,
		(_link, open: string, target: string, close: string) =>
			`${open}${rewrite(target)}${close}`,
	);
}

/** Where repository files are browsed, for links to files the site has no page for. */
export const REPOSITORY_BLOB =
	"https://github.com/ben-laird/sekhmet/blob/main/";

/** Whether a link target is relative to its page: not a URL, a site path or an anchor. */
function isRelative(target: string): boolean {
	return !/^(?:[a-z]+:|\/|#)/i.test(target);
}

/** Whether a link target names a markdown file, which the site may have a page for. */
function isMarkdown(target: string): boolean {
	return /\.md(?:[#?]|$)/.test(target);
}

/** The root glossary's repository path, which the site publishes at {@linkcode GLOSSARY_LINK}. */
export const ROOT_GLOSSARY: string = "docs/glossary.md";

/** The site path of the root glossary page. */
export const GLOSSARY_LINK: string = "/glossary";

/**
 * The site link for `target` when it names the root glossary, resolved from
 * the repository directory `from`, keeping any `#anchor`; otherwise
 * `undefined`.
 */
function glossaryLink({
	from,
	target,
}: {
	from: string;
	target: string;
}): string | undefined {
	const [path = "", anchor] = target.split(/(?=#)/, 2);
	if (join(from, path) !== ROOT_GLOSSARY) return undefined;
	return `${GLOSSARY_LINK}${anchor ?? ""}`;
}

/** The repository URL of `target`, relative to the repository directory `from`. */
function repositoryLink({
	from,
	target,
}: {
	from: string;
	target: string;
}): string {
	return `${REPOSITORY_BLOB}${join(from, target)}`;
}

/**
 * Rewrites a package README's links for the site: `docs/x.md` (a sibling
 * page there) becomes `./x.md`, a link to the root glossary
 * (`../../docs/glossary.md`) becomes its page, and a relative link to a file
 * the site has no page for, such as `./mod.ts`, points at the file in the
 * repository.
 *
 * @param options.text - The README markdown
 * @param options.dir - The package directory name, e.g. `enum`
 * @returns The page markdown
 */
export function readmeLinks({
	text,
	dir,
}: {
	text: string;
	dir: string;
}): string {
	const from = `packages/${dir}`;
	return rewriteLinks(text, (target) => {
		if (!isRelative(target)) return target;
		const glossary = glossaryLink({ from, target });
		if (glossary !== undefined) return glossary;
		if (isMarkdown(target)) {
			return target.replace(/^(?:\.\/)?docs\//, "./");
		}
		return repositoryLink({ from, target });
	});
}

/**
 * Rewrites a `docs/*.md` page's links for the site: `../README.md` (the
 * package overview) becomes `./index.md`, a link to the root glossary
 * (`../../../docs/glossary.md`) becomes its page, and a relative link to a
 * file the site has no page for, such as `../mod.ts`, points at the file in
 * the repository.
 *
 * @param options.text - The page markdown
 * @param options.dir - The package directory name, e.g. `enum`
 * @returns The page markdown
 */
export function docLinks({ text, dir }: { text: string; dir: string }): string {
	const from = `packages/${dir}/docs`;
	return rewriteLinks(text, (target) => {
		if (!isRelative(target)) return target;
		const glossary = glossaryLink({ from, target });
		if (glossary !== undefined) return glossary;
		if (isMarkdown(target)) {
			return target.replace(/^\.\.\/README\.md/, "./index.md");
		}
		return repositoryLink({ from, target });
	});
}

/** A link target relative to the repository root, rewritten for the site. */
function rootTarget({
	target,
	offSite,
}: {
	target: string;
	offSite: ReadonlySet<string>;
}): string {
	const dir = /^(?:\.\/)?packages\/([\w-]+)(?:\/|$)/.exec(target)?.[1];
	if (dir !== undefined && offSite.has(dir)) {
		return `${REPOSITORY_BLOB}${target.replace(/^\.\//, "")}`;
	}
	const packagePage = target
		.replace(/^(?:\.\/)?packages\/([\w-]+)\/README\.md/, "/$1/")
		.replace(/^(?:\.\/)?packages\/([\w-]+)\/docs\/([\w-]+)\.md/, "/$1/$2")
		.replace(/^(?:\.\/)?packages\/([\w-]+)\/?$/, "/$1/");
	if (packagePage !== target) return packagePage;

	if (!isRelative(target)) return target;
	const glossary = glossaryLink({ from: "", target });
	if (glossary !== undefined) return glossary;
	return `${REPOSITORY_BLOB}${target.replace(/^\.\//, "")}`;
}

/**
 * Rewrites the root README's links for the site: links into
 * `packages/<dir>/README.md` or `packages/<dir>/docs/<page>.md` become that
 * package's site pages, a link to `docs/glossary.md` becomes the glossary
 * page, and other relative links (such as `LICENSE.md`) point at the file
 * in the repository. So do links into a package the site leaves out, such
 * as an unpublished one outside a preview.
 *
 * @param options.text - The root README markdown
 * @param options.offSite - The directory names of packages the site leaves out
 * @returns The home page markdown
 */
export function rootLinks({
	text,
	offSite,
}: {
	text: string;
	offSite: ReadonlySet<string>;
}): string {
	return rewriteLinks(text, (target) => rootTarget({ target, offSite }));
}

/**
 * Rewrites the root glossary's links for the site. They are relative to
 * `docs/`, so each resolves from there, then is rewritten as the root
 * README's are ({@linkcode rootLinks}); `../README.md` becomes the home page.
 *
 * @param options.text - The root glossary markdown
 * @param options.offSite - The directory names of packages the site leaves out
 * @returns The glossary page markdown
 */
export function glossaryLinks({
	text,
	offSite,
}: {
	text: string;
	offSite: ReadonlySet<string>;
}): string {
	return rewriteLinks(text, (target) => {
		if (!isRelative(target)) return target;
		const resolved = join("docs", target);
		if (/^README\.md(?:#|$)/.test(resolved)) {
			return resolved.replace(/^README\.md/, "/");
		}
		return rootTarget({ target: resolved, offSite });
	});
}

/** A docs page read for the sidebar: where it lives, what it is called, and its kind. */
interface DocPage {
	readonly slug: string;
	readonly title: string;
	readonly kind: DocKind | undefined;
}

/** Reads a doc file's slug, title and kind, or why its frontmatter is invalid. */
function readDocPage({
	dir,
	doc,
}: {
	dir: string;
	doc: DocFile;
}): Result<DocPage, PageError> {
	const file = `packages/${dir}/docs/${doc.name}`;
	const slug = doc.name.replace(/\.md$/, "");

	const frontmatter = splitFrontmatter(doc.text);
	if (!frontmatter.ok) {
		return err({ kind: "frontmatter", file, error: frontmatter.error });
	}
	const { fields, body } = frontmatter.value;

	const kind = parseDocKind(fields.kind);
	if (!kind.ok) {
		return err({ kind: "unknown-kind", file, error: kind.error });
	}

	return ok({
		slug,
		title: titleOf({ text: body, fallback: slug }),
		kind: kind.value,
	});
}

/** Reads the root glossary's title, or why its frontmatter is invalid. */
function readRootGlossary(text: string): Result<string, PageError> {
	const frontmatter = splitFrontmatter(text);
	if (!frontmatter.ok) {
		return err({
			kind: "frontmatter",
			file: ROOT_GLOSSARY,
			error: frontmatter.error,
		});
	}
	const { fields, body } = frontmatter.value;

	const kind = parseDocKind(fields.kind);
	if (!kind.ok) {
		return err({
			kind: "unknown-kind",
			file: ROOT_GLOSSARY,
			error: kind.error,
		});
	}

	return ok(titleOf({ text: body, fallback: "Glossary" }));
}

/** Reading order within a group: {@linkcode LEADING_SLUG} first, then by title. */
function byReadingOrder(a: DocPage, b: DocPage): number {
	const leads = (page: DocPage): number => {
		return page.slug === LEADING_SLUG ? 0 : 1;
	};
	return leads(a) - leads(b) || a.title.localeCompare(b.title);
}

/**
 * Plans one package's sidebar group: its overview, then its untagged pages,
 * then a sub-group per Diátaxis kind that has pages. A published package's
 * Reference always has pages, since it leads with the package's API on JSR;
 * an unpublished one has no JSR page, so its Reference lists only its own.
 * Last comes an Examples group, when the package has examples or is
 * imported by one: its own `tests/` pages first, then the Scenarios and
 * Compositions that import it. After it comes an Examples (mini) group,
 * when the package has mini scenarios in `tests/mini/`.
 */
function packageSidebar({
	dir,
	pages,
	published,
	examples,
	miniExamples,
}: {
	dir: string;
	pages: readonly DocPage[];
	published: boolean;
	examples: readonly SidebarLink[];
	miniExamples: readonly SidebarLink[];
}): SidebarGroup {
	const base = `/${dir}/`;
	const linksTo = (kind: DocKind | undefined): SidebarLink[] => {
		return pages
			.filter((page) => page.kind === kind)
			.toSorted(byReadingOrder)
			.map((page) => ({ text: page.title, link: `${base}${page.slug}` }));
		// {}
	};

	const groups: SidebarGroup[] = [];
	for (const kind of DOC_KINDS) {
		const items = linksTo(kind);
		if (kind === "reference" && published) items.unshift(apiReferenceLink(dir));
		if (items.length > 0) groups.push({ text: DOC_KIND_HEADINGS[kind], items });
	}
	if (examples.length > 0) groups.push({ text: "Examples", items: examples });
	if (miniExamples.length > 0) {
		groups.push({ text: MINI_EXAMPLES_HEADING, items: miniExamples });
	}

	return {
		text: `@sekhmet/${dir}`,
		items: [{ text: "Overview", link: base }, ...linksTo(undefined), ...groups],
	};
}

/** A package's overview page: its README, or a placeholder without one. */
function overviewOf(pkg: PackageSource): string {
	if (pkg.readme === undefined) {
		return `# @sekhmet/${pkg.dir}\n\nThis package has no README yet.\n`;
	}
	return readmeLinks({ text: pkg.readme, dir: pkg.dir });
}

/**
 * The callout that heads every page of an unpublished package in a preview:
 * a VitePress `warning` container saying the package is a prototype.
 *
 * @param dir - The package directory name, e.g. `job`
 * @returns The callout markdown, ending in a newline
 */
export function prototypeBanner(dir: string): string {
	return [
		"::: warning Prototype",
		`\`@sekhmet/${dir}\` is an unpublished prototype: it isn't on JSR, and its`,
		"API may change without notice. This page is a local preview from",
		"`deno task docs:dev`; the published site leaves the package out.",
		":::",
		"",
	].join("\n");
}

/** Puts `banner` at the top of a page's markdown, after its frontmatter. */
function withBanner({
	text,
	banner,
}: {
	text: string;
	banner: string;
}): string {
	const frontmatter =
		/^---[ \t]*\r?\n(?:.*\r?\n)*?---[ \t]*(?:\r?\n|$)/.exec(text)?.[0] ?? "";
	return `${frontmatter}${banner}\n${text.slice(frontmatter.length)}`;
}

/** The heading of a package's sidebar group for its mini scenarios, from `tests/mini/`. */
export const MINI_EXAMPLES_HEADING: string = "Examples (mini)";

/** The site path of the Examples section's index page. */
export const EXAMPLES_LINK: string = "/examples/";

/** The two root example groups: which tests directory each reads, and where its pages go. */
const EXAMPLE_GROUPS = {
	scenarios: { text: "Scenarios", dir: "tests/e2e" },
	compositions: { text: "Compositions", dir: "tests/integration" },
} as const;

/** A test file read as an example, with its page's site path. */
interface ExamplePage {
	readonly example: Example;
	/** The page's site path, e.g. `/examples/scenarios/deploy-pipeline`. */
	readonly link: string;
	/** Its sidebar label, from the file name. */
	readonly label: string;
}

/**
 * Reads each test file in `files` as an example whose page sits under
 * `base`. A file with no tests (a helper) has no page; a file that can't be
 * read is an error in `errors`.
 */
function readExamples({
	files,
	dir,
	base,
	errors,
}: {
	files: readonly TestFile[];
	dir: string;
	base: string;
	errors: PageError[];
}): ExamplePage[] {
	return files
		.toSorted((a, b) => a.name.localeCompare(b.name))
		.flatMap((test) => {
			const file = `${dir}/${test.name}`;
			const parsed = parseExample({ file, text: test.text });
			if (!parsed.ok) {
				errors.push({ kind: "example", file, error: parsed.error });
				return [];
			}
			if (parsed.value.tests.length === 0) return [];
			return [
				{
					example: parsed.value,
					link: `${base}${exampleSlug(test.name)}`,
					label: exampleLabel(test.name),
				},
			];
		});
	// {}
}

/** An example's page, at its link's path under the content directory. */
function examplePage(page: ExamplePage): Page {
	return {
		path: `${page.link.slice(1)}.md`,
		text: renderExample({
			example: page.example,
			source: `${REPOSITORY_BLOB}${page.example.file}`,
		}),
	};
}

/**
 * The callout that heads an example, in a preview, whose packages are all
 * unpublished: a VitePress `warning` naming them, like
 * {@linkcode prototypeBanner}.
 *
 * @param dirs - The directory names of the packages it imports, e.g. `["machine"]`
 * @returns The callout markdown, ending in a newline
 */
export function examplePrototypeBanner(dirs: readonly string[]): string {
	const names = dirs.map((dir) => `\`@sekhmet/${dir}\``).join(", ");
	return [
		"::: warning Prototype",
		`This example uses only unpublished prototypes (${names}): they aren't on`,
		"JSR, and their API may change without notice. This page is a local",
		"preview from `deno task docs:dev`; the published site leaves it out.",
		":::",
		"",
	].join("\n");
}

/** The Examples index page: each root group's pages, by title. */
function examplesIndex(
	groups: readonly {
		text: string;
		dir: string;
		pages: readonly ExamplePage[];
	}[],
): string {
	const sections = groups
		.filter((group) => group.pages.length > 0)
		.map((group) => {
			const items = group.pages.map((page) => {
				return `- [${exampleTitle(page.example)}](${page.link})`;
			});
			return `## ${group.text}\n\nFrom \`${group.dir}/\`.\n\n${items.join("\n")}`;
		});
	// {}
	return [
		"# Examples",
		"Every example here is a test that `deno task ci` runs. Its prose is the test file's doc comment and its Given/When/Then comments, and its code is the test's own source. Scenarios are realistic uses across many packages; Compositions show two or three packages working together. Each package's own examples, from its `tests/` directory, are in its sidebar, and its mini scenarios, from `tests/mini/`, follow them in an Examples (mini) group.",
		...sections,
	]
		.join("\n\n")
		.concat("\n");
}

/**
 * Plans the site from the root README, the root glossary, every package's
 * markdown, and the test files that become Examples pages.
 * Packages with neither a README nor docs are left out, and so are
 * unpublished packages unless `includeUnpublished` is set; then each of
 * their pages opens with the {@linkcode prototypeBanner}. The same rule
 * holds for a root example that imports only unpublished packages: left out
 * unless previewing, then under {@linkcode examplePrototypeBanner}.
 *
 * @param options.rootReadme - The repository README, the home page
 * @param options.rootGlossary - The root glossary ({@linkcode ROOT_GLOSSARY}),
 *   a top-level page at {@linkcode GLOSSARY_LINK}
 * @param options.packages - Every package's markdown sources and tests
 * @param options.scenarios - The `*.test.ts` files directly in `tests/e2e/`
 * @param options.compositions - The `*.test.ts` files directly in
 *   `tests/integration/`
 * @param options.includeUnpublished - Whether to preview unpublished
 *   packages: set by `deno task docs:dev`, never by the deployed build
 * @returns The pages to write and the navigation, or every page whose
 *   frontmatter is invalid or names an unknown kind, and every test file
 *   that can't be read as an example; with none of those, every link to a
 *   page the site doesn't have
 */
export function planSite({
	rootReadme,
	rootGlossary,
	packages,
	scenarios,
	compositions,
	includeUnpublished,
}: {
	rootReadme: string;
	rootGlossary: string;
	packages: readonly PackageSource[];
	scenarios: readonly TestFile[];
	compositions: readonly TestFile[];
	includeUnpublished: boolean;
}): Result<Site, readonly PageError[]> {
	const onSite = (pkg: PackageSource): boolean => {
		return pkg.published || includeUnpublished;
	};
	const offSite = new Set(
		packages.filter((pkg) => !onSite(pkg)).map((pkg) => pkg.dir),
	);
	const unpublished = new Set(
		packages.filter((pkg) => !pkg.published).map((pkg) => pkg.dir),
	);
	const pages: Page[] = [
		{ path: "index.md", text: rootLinks({ text: rootReadme, offSite }) },
	];
	const sidebar: Record<string, readonly SidebarGroup[]> = {};
	const nav: SidebarLink[] = [];
	const errors: PageError[] = [];

	const glossaryPage = readRootGlossary(rootGlossary);
	if (!glossaryPage.ok) errors.push(glossaryPage.error);
	const glossary: SidebarLink = {
		text: glossaryPage.ok ? glossaryPage.value : "Glossary",
		link: GLOSSARY_LINK,
	};

	const onlyUnpublished = (page: ExamplePage): boolean => {
		const used = page.example.packages;
		return used.length > 0 && used.every((dir) => unpublished.has(dir));
	};
	const exampleGroups = [
		{ ...EXAMPLE_GROUPS.scenarios, files: scenarios },
		{ ...EXAMPLE_GROUPS.compositions, files: compositions },
	].map((group) => {
		const read = readExamples({
			files: group.files,
			dir: group.dir,
			base: `${EXAMPLES_LINK}${group.text.toLowerCase()}/`,
			errors,
		});
		return {
			text: group.text,
			dir: group.dir,
			pages: read.filter((page) => {
				return includeUnpublished || !onlyUnpublished(page);
			}),
		};
	});
	// {}
	const rootExamples = exampleGroups.flatMap((group) => group.pages);
	for (const example of rootExamples) {
		const page = examplePage(example);
		if (!onlyUnpublished(example)) {
			pages.push(page);
			continue;
		}
		const banner = examplePrototypeBanner(example.example.packages);
		pages.push({
			path: page.path,
			text: withBanner({ text: page.text, banner }),
		});
	}

	const present = packages
		.filter((pkg) => {
			return onSite(pkg) && (pkg.readme !== undefined || pkg.docs.length > 0);
		})
		.toSorted((a, b) => a.dir.localeCompare(b.dir));
	// {}

	for (const pkg of present) {
		const base = `/${pkg.dir}/`;
		const docs = pkg.docs.toSorted((a, b) => a.name.localeCompare(b.name));
		const docPages: DocPage[] = [];
		const page = ({ path, text }: Page): Page => {
			if (pkg.published) return { path, text };
			return {
				path,
				text: withBanner({ text, banner: prototypeBanner(pkg.dir) }),
			};
		};

		pages.push(page({ path: `${pkg.dir}/index.md`, text: overviewOf(pkg) }));

		for (const doc of docs) {
			const docPage = readDocPage({ dir: pkg.dir, doc });
			if (!docPage.ok) {
				errors.push(docPage.error);
				continue;
			}
			docPages.push(docPage.value);
			pages.push(
				page({
					path: `${pkg.dir}/${doc.name}`,
					text: docLinks({ text: doc.text, dir: pkg.dir }),
				}),
			);
		}

		const ownExamples = readExamples({
			files: pkg.tests,
			dir: `packages/${pkg.dir}/tests`,
			base: `${base}examples/`,
			errors,
		});
		const miniExamples = readExamples({
			files: pkg.miniTests,
			dir: `packages/${pkg.dir}/tests/mini`,
			base: `${base}examples/mini/`,
			errors,
		});
		for (const example of [...ownExamples, ...miniExamples]) {
			pages.push(page(examplePage(example)));
		}
		const exercising = rootExamples.filter((example) => {
			return example.example.packages.includes(pkg.dir);
		});
		const examples = [...ownExamples, ...exercising].map((example) => {
			return { text: example.label, link: example.link };
		});

		sidebar[base] = [
			packageSidebar({
				dir: pkg.dir,
				pages: docPages,
				published: pkg.published,
				examples,
				miniExamples: miniExamples.map((example) => {
					return { text: example.label, link: example.link };
				}),
			}),
		];
		nav.push({ text: pkg.dir, link: base });
	}

	let examples: SidebarLink | undefined;
	if (rootExamples.length > 0) {
		pages.push({
			path: `${EXAMPLES_LINK.slice(1)}index.md`,
			text: examplesIndex(exampleGroups),
		});
		sidebar[EXAMPLES_LINK] = exampleGroups
			.filter((group) => group.pages.length > 0)
			.map((group) => {
				const items = group.pages.map((page) => {
					return { text: page.label, link: page.link };
				});
				return { text: group.text, items };
			});
		// {}
		examples = { text: "Examples", link: EXAMPLES_LINK };
	}

	pages.push({
		path: `${GLOSSARY_LINK.slice(1)}.md`,
		text: glossaryLinks({ text: rootGlossary, offSite }),
	});

	if (errors.length > 0) return err(errors);
	const deadLinks = findDeadLinks(pages);
	if (deadLinks.length > 0) {
		return err(
			deadLinks.map((deadLink) => {
				return { kind: "dead-link", ...deadLink };
			}),
		);
	}
	return ok({ pages, sidebar, nav, glossary, examples });
}
