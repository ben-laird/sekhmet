import { assert, assertEquals } from "@std/assert";
import {
	apiReferenceLink,
	describePageError,
	docLinks,
	EXAMPLES_LINK,
	examplePrototypeBanner,
	GLOSSARY_LINK,
	glossaryLinks,
	MINI_EXAMPLES_HEADING,
	type PackageSource,
	type Page,
	planSite,
	prototypeBanner,
	REPOSITORY_BLOB,
	readmeLinks,
	rootLinks,
	type TestFile,
	titleOf,
} from "./assemble.ts";

Deno.test("titleOf reads the first level-one heading", () => {
	// Given: markdown with a level-two heading before the level-one heading
	const text = "## Aside\n\n# Getting started\n\nBody";

	// When: reading its title
	const title = titleOf({ text, fallback: "page" });

	// Then: the level-one heading wins
	assertEquals(title, "Getting started");
});

Deno.test("titleOf falls back when there is no heading", () => {
	// Given: markdown without a level-one heading
	const text = "Just text";

	// When: reading its title
	const title = titleOf({ text, fallback: "page" });

	// Then: the fallback is used
	assertEquals(title, "page");
});

Deno.test("readmeLinks points docs/ links at sibling pages", () => {
	// Given: a README linking into docs/ both ways, plus an external link
	const text =
		"[a](docs/concepts.md) [b](./docs/recipes.md#x) [c](https://jsr.io/@sekhmet/enum)";

	// When: rewriting it for the site
	const rewritten = readmeLinks({ text, dir: "enum" });

	// Then: docs links become siblings and the external link is untouched
	assertEquals(
		rewritten,
		"[a](./concepts.md) [b](./recipes.md#x) [c](https://jsr.io/@sekhmet/enum)",
	);
});

Deno.test("readmeLinks points source links at the repository", () => {
	// Given: a README linking source files the site has no page for, and an anchor
	const text = "[m](./mod.ts) [o](src/end/main/mod.ts#L3) [a](#example)";

	// When: rewriting it for the site
	const rewritten = readmeLinks({ text, dir: "job" });

	// Then: each source link points at the package's file in the repository
	assertEquals(
		rewritten,
		"[m](https://github.com/ben-laird/sekhmet/blob/main/packages/job/mod.ts) [o](https://github.com/ben-laird/sekhmet/blob/main/packages/job/src/end/main/mod.ts#L3) [a](#example)",
	);
});

Deno.test("docLinks points the README link at the overview page", () => {
	// Given: a doc page linking back to its README and to a sibling
	const text = "[home](../README.md) [next](./recipes.md)";

	// When: rewriting it for the site
	const rewritten = docLinks({ text, dir: "enum" });

	// Then: the README becomes the overview page
	assertEquals(rewritten, "[home](./index.md) [next](./recipes.md)");
});

Deno.test("docLinks points source links at the repository", () => {
	// Given: a doc page linking its package's entry point
	const text = "starting at [`mod.ts`](../mod.ts)";

	// When: rewriting it for the site
	const rewritten = docLinks({ text, dir: "job" });

	// Then: the link resolves from docs/ to the package's file in the repository
	assertEquals(
		rewritten,
		"starting at [`mod.ts`](https://github.com/ben-laird/sekhmet/blob/main/packages/job/mod.ts)",
	);
});

Deno.test("rootLinks points package links at package sections", () => {
	// Given: the root README linking to a package, its README and a guide
	const text =
		"[a](packages/enum) [b](./packages/effect/README.md) [c](packages/enum/docs/concepts.md)";

	// When: rewriting it for the site
	const rewritten = rootLinks({ text, offSite: new Set() });

	// Then: each link points into the package's section
	assertEquals(rewritten, "[a](/enum/) [b](/effect/) [c](/enum/concepts)");
});

Deno.test("rootLinks points other relative links at the repository", () => {
	// Given: root-file links, an absolute URL and an in-page anchor
	const text =
		"[l](LICENSE.md) [c](./CONTRIBUTING.md) [j](https://jsr.io/@sekhmet) [a](#packages)";

	// When: rewriting it for the site
	const rewritten = rootLinks({ text, offSite: new Set() });

	// Then: only the relative file links change, to the repository's files
	assertEquals(
		rewritten,
		"[l](https://github.com/ben-laird/sekhmet/blob/main/LICENSE.md) [c](https://github.com/ben-laird/sekhmet/blob/main/CONTRIBUTING.md) [j](https://jsr.io/@sekhmet) [a](#packages)",
	);
});

Deno.test("apiReferenceLink points at the package's API docs on JSR", () => {
	// Given: a package directory
	const dir = "enum";

	// When: linking its API reference
	const link = apiReferenceLink(dir);

	// Then: it is JSR's docs page, generated from the package's TSDoc
	assertEquals(link, {
		text: "API on JSR",
		link: "https://jsr.io/@sekhmet/enum/doc",
	});
});

Deno.test("planSite groups a package's pages by Diátaxis kind", () => {
	// Given: tagged pages of every kind but reference, out of order, and a package with nothing
	const packages = [
		{
			dir: "enum",
			readme: "# Enum\n\nSee [concepts](docs/concepts.md).",
			docs: [
				{ name: "recipes.md", text: "---\nkind: how-to\n---\n# Recipes" },
				{
					name: "concepts.md",
					text: "---\nkind: explanation\n---\n# Concepts",
				},
				{ name: "migrate.md", text: "---\nkind: how-to\n---\n# Migrating" },
				{
					name: "getting-started.md",
					text: "---\nkind: tutorial\n---\n# Getting started",
				},
			],
			published: true,
			tests: [],
			miniTests: [],
		},
		{
			dir: "empty",
			readme: undefined,
			docs: [],
			tests: [],
			miniTests: [],
			published: true,
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok);
	const site = planned.value;

	// Then: every page is written, frontmatter kept for VitePress, and the empty package is left out
	assertEquals(
		site.pages.map((page) => page.path),
		[
			"index.md",
			"enum/index.md",
			"enum/concepts.md",
			"enum/getting-started.md",
			"enum/migrate.md",
			"enum/recipes.md",
			"glossary.md",
		],
	);

	assertEquals(site.pages[1]?.text, "# Enum\n\nSee [concepts](./concepts.md).");

	assertEquals(site.pages[2]?.text, "---\nkind: explanation\n---\n# Concepts");

	// Then: the overview leads, then a sub-group per kind in Diátaxis order, titled by each page's heading
	assertEquals(site.sidebar, {
		"/enum/": [
			{
				text: "@sekhmet/enum",
				items: [
					{ text: "Overview", link: "/enum/" },
					{
						text: "Tutorials",
						items: [{ text: "Getting started", link: "/enum/getting-started" }],
					},
					{
						text: "How-to guides",
						items: [
							{ text: "Migrating", link: "/enum/migrate" },
							{ text: "Recipes", link: "/enum/recipes" },
						],
					},
					{
						text: "Explanation",
						items: [{ text: "Concepts", link: "/enum/concepts" }],
					},
					{ text: "Reference", items: [apiReferenceLink("enum")] },
				],
			},
		],
	});

	assertEquals(site.nav, [{ text: "enum", link: "/enum/" }]);
});

Deno.test("planSite leads each group with getting-started, then sorts by title", () => {
	// Given: three how-to pages, getting-started's title sorting last
	const packages = [
		{
			dir: "vow",
			readme: "# Vow",
			docs: [
				{ name: "b.md", text: "---\nkind: how-to\n---\n# Alpha" },
				{
					name: "getting-started.md",
					text: "---\nkind: how-to\n---\n# Zebra start",
				},
				{ name: "a.md", text: "---\nkind: how-to\n---\n# Beta" },
			],
			published: true,
			tests: [],
			miniTests: [],
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok);
	const site = planned.value;

	// Then: getting-started leads, then the rest by title, not file name
	assertEquals(site.sidebar["/vow/"]?.[0]?.items[1], {
		text: "How-to guides",
		items: [
			{ text: "Zebra start", link: "/vow/getting-started" },
			{ text: "Alpha", link: "/vow/b" },
			{ text: "Beta", link: "/vow/a" },
		],
	});
});

Deno.test("planSite lists untagged pages after the overview, before the kind groups", () => {
	// Given: an untagged page, a local reference page and a tutorial
	const packages = [
		{
			dir: "schema",
			readme: "# Schema",
			docs: [
				{ name: "design.md", text: "# Schema design" },
				{ name: "issues.md", text: "---\nkind: reference\n---\n# Issues" },
				{
					name: "getting-started.md",
					text: "---\nkind: tutorial\n---\n# Getting started",
				},
			],
			published: true,
			tests: [],
			miniTests: [],
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok);
	const site = planned.value;

	// Then: the untagged page stays listed, and Reference leads with the JSR API
	assertEquals(site.sidebar["/schema/"]?.[0]?.items, [
		{ text: "Overview", link: "/schema/" },
		{ text: "Schema design", link: "/schema/design" },
		{
			text: "Tutorials",
			items: [{ text: "Getting started", link: "/schema/getting-started" }],
		},
		{
			text: "Reference",
			items: [
				apiReferenceLink("schema"),
				{ text: "Issues", link: "/schema/issues" },
			],
		},
	]);
});

Deno.test("planSite rejects every page with an invalid kind, naming its file", () => {
	// Given: one page with an unknown kind and one with an unclosed block
	const packages = [
		{
			dir: "enum",
			readme: "# Enum",
			docs: [
				{ name: "recipes.md", text: "---\nkind: recipe\n---\n# Recipes" },
				{ name: "concepts.md", text: "---\nkind: explanation\n# Concepts" },
			],
			published: true,
			tests: [],
			miniTests: [],
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(!planned.ok);
	const errors = planned.error;

	// Then: both pages are reported with their repository paths
	assertEquals(errors.map(describePageError), [
		"packages/enum/docs/concepts.md: frontmatter has no closing `---` line",
		'packages/enum/docs/recipes.md: unknown kind "recipe"; expected one of tutorial, how-to, explanation, reference',
	]);
});

Deno.test("planSite rejects a link to a page the site doesn't have, naming the page", () => {
	// Given: a guide that links another package's guide by its repository path
	const concepts = (text: string) => [{ name: "concepts.md", text }];
	const packages = [
		{
			dir: "panic",
			readme: "# Panic",
			docs: concepts("# Concepts"),
			published: true,
			tests: [],
			miniTests: [],
		},
		{
			dir: "primordials",
			readme: "# Primordials",
			docs: concepts("[panic](../../panic/docs/concepts.md)"),
			published: true,
			tests: [],
			miniTests: [],
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	// Then: the plan fails, naming the page, the link and how to write it
	assert(!planned.ok, "a dead link should fail the plan");

	assertEquals(
		planned.error.map(describePageError),
		[
			"primordials/concepts.md: dead link ../../panic/docs/concepts.md: the site has no such page; link another package's guide by its page under https://ben-laird.github.io/sekhmet/, or an unpublished package's file by its URL on GitHub",
		],
		"the error should name the page and the link",
	);
});

Deno.test("planSite gives a docs-only package a placeholder overview", () => {
	// Given: a package with guides but no README
	const packages = [
		{
			dir: "panic",
			readme: undefined,
			docs: [{ name: "concepts.md", text: "# Concepts" }],
			published: true,
			tests: [],
			miniTests: [],
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok);
	const site = planned.value;

	// Then: the overview page exists so the section has a landing page
	assertEquals(
		site.pages.find((page) => page.path === "panic/index.md")?.text,
		"# @sekhmet/panic\n\nThis package has no README yet.\n",
	);
});

Deno.test("planSite leaves out unpublished packages unless previewing them", () => {
	// Given: a published package and a prototype marked "publish": false
	const packages = [
		{
			dir: "enum",
			readme: "# Enum",
			docs: [],
			tests: [],
			miniTests: [],
			published: true,
		},
		{
			dir: "job",
			readme: "# Job",
			docs: [{ name: "guide.md", text: "---\nkind: how-to\n---\n# Guide" }],
			published: false,
			tests: [],
			miniTests: [],
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok);

	// Then: the prototype has no pages, no nav entry and no dead JSR link
	assertEquals(
		planned.value.pages.map((page) => page.path),
		["index.md", "enum/index.md", "glossary.md"],
	);

	assertEquals(
		planned.value.nav.map((link) => link.text),
		["enum"],
	);

	assertEquals(Object.keys(planned.value.sidebar), ["/enum/"]);
});

Deno.test("rootLinks points links into unpublished packages at the repository", () => {
	// Given: the root README linking a published package and an unpublished one
	const text =
		"[e](packages/enum/README.md) [j](packages/job/README.md) [g](./packages/job/docs/guide.md)";

	// When: rewriting it with job off the site
	const rewritten = rootLinks({ text, offSite: new Set(["job"]) });

	// Then: the published package gets its section; job's links go to GitHub
	assertEquals(
		rewritten,
		"[e](/enum/) [j](https://github.com/ben-laird/sekhmet/blob/main/packages/job/README.md) [g](https://github.com/ben-laird/sekhmet/blob/main/packages/job/docs/guide.md)",
	);
});

Deno.test("planSite's home page links an unpublished package to the repository", () => {
	// Given: a root README that links the unpublished job package
	const packages = [
		{
			dir: "enum",
			readme: "# Enum",
			docs: [],
			tests: [],
			miniTests: [],
			published: true,
		},
		{
			dir: "job",
			readme: "# Job",
			docs: [],
			tests: [],
			miniTests: [],
			published: false,
		},
	];
	const rootReadme =
		"See [job](packages/job/README.md) and [enum](packages/enum/README.md).";

	// When: planning the site
	const planned = planSite({
		rootReadme,
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok);

	// Then: the home page has no route to the missing /job/ section
	const home = planned.value.pages.find((page) => page.path === "index.md");

	assertEquals(
		home?.text,
		"See [job](https://github.com/ben-laird/sekhmet/blob/main/packages/job/README.md) and [enum](/enum/).",
	);
});

Deno.test("planSite previews unpublished packages under a prototype banner", () => {
	// Given: a published package and a prototype with a README and tagged guides
	const packages = [
		{
			dir: "enum",
			readme: "# Enum",
			docs: [],
			tests: [],
			miniTests: [],
			published: true,
		},
		{
			dir: "job",
			readme: "# Job\n\nStart at [`mod.ts`](./mod.ts).",
			docs: [
				{ name: "recipes.md", text: "---\nkind: how-to\n---\n# Recipes" },
				{
					name: "concepts.md",
					text: "---\nkind: explanation\n---\n# Concepts\n\nSee [`mod.ts`](../mod.ts).",
				},
			],
			published: false,
			tests: [],
			miniTests: [],
		},
	];

	// When: planning the site with unpublished packages included
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: true,
	});

	assert(planned.ok);
	const site = planned.value;

	// Then: the prototype gets its pages and nav entry beside the published package
	assertEquals(
		site.pages.map((page) => page.path),
		[
			"index.md",
			"enum/index.md",
			"job/index.md",
			"job/concepts.md",
			"job/recipes.md",
			"glossary.md",
		],
	);

	assertEquals(
		site.nav.map((link) => link.text),
		["enum", "job"],
	);

	// Then: each prototype page opens with the banner, after any frontmatter, and the published page has none
	const banner = prototypeBanner("job");
	const textOf = (path: string): string | undefined => {
		return site.pages.find((page) => page.path === path)?.text;
	};

	assertEquals(
		textOf("job/index.md"),
		`${banner}\n# Job\n\nStart at [\`mod.ts\`](https://github.com/ben-laird/sekhmet/blob/main/packages/job/mod.ts).`,
	);

	assertEquals(
		textOf("job/concepts.md"),
		`---\nkind: explanation\n---\n${banner}\n# Concepts\n\nSee [\`mod.ts\`](https://github.com/ben-laird/sekhmet/blob/main/packages/job/mod.ts).`,
	);

	assertEquals(textOf("enum/index.md"), "# Enum");

	// Then: the prototype's sidebar groups by kind like any package, but links no JSR API
	assertEquals(site.sidebar["/job/"], [
		{
			text: "@sekhmet/job",
			items: [
				{ text: "Overview", link: "/job/" },
				{
					text: "How-to guides",
					items: [{ text: "Recipes", link: "/job/recipes" }],
				},
				{
					text: "Explanation",
					items: [{ text: "Concepts", link: "/job/concepts" }],
				},
			],
		},
	]);

	assertEquals(site.sidebar["/enum/"]?.[0]?.items.at(-1), {
		text: "Reference",
		items: [apiReferenceLink("enum")],
	});
});

Deno.test("planSite's preview links the home page into an unpublished package's pages", () => {
	// Given: a root README that links the unpublished job package and one of its guides
	const packages = [
		{
			dir: "enum",
			readme: "# Enum",
			docs: [],
			tests: [],
			miniTests: [],
			published: true,
		},
		{
			dir: "job",
			readme: "# Job",
			docs: [{ name: "recipes.md", text: "---\nkind: how-to\n---\n# Recipes" }],
			published: false,
			tests: [],
			miniTests: [],
		},
	];
	const rootReadme =
		"See [job](packages/job/README.md), [recipes](packages/job/docs/recipes.md) and [enum](packages/enum/README.md).";

	// When: planning the site with unpublished packages included
	const planned = planSite({
		rootReadme,
		rootGlossary: "# Glossary",
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: true,
	});

	assert(planned.ok);

	// Then: the job links point at its site pages, not GitHub
	const home = planned.value.pages.find((page) => page.path === "index.md");

	assertEquals(
		home?.text,
		"See [job](/job/), [recipes](/job/recipes) and [enum](/enum/).",
	);
});

Deno.test("prototypeBanner is a VitePress warning naming the package", () => {
	// Given: an unpublished package directory
	const dir = "job";

	// When: building its banner
	const banner = prototypeBanner(dir);

	// Then: it is a closed warning container saying the package is a local-only prototype
	assert(banner.startsWith("::: warning Prototype\n"));

	assert(banner.endsWith("\n:::\n"));

	assert(banner.includes("`@sekhmet/job` is an unpublished prototype"));

	assert(banner.includes("isn't on JSR"));

	assert(banner.includes("`deno task docs:dev`"));
});

Deno.test("planSite publishes the root glossary as a top-level page", () => {
	// Given: a root glossary tagged as reference, with a title
	/** The root glossary's title, which names its nav entry. */
	const TITLE = "Glossary";

	/** The root glossary, as `docs/glossary.md` holds it. */
	const GLOSSARY = `---\nkind: reference\n---\n\n# ${TITLE}\n\nShared terms.\n`;

	const packages = [
		{
			dir: "enum",
			readme: "# Enum",
			docs: [],
			tests: [],
			miniTests: [],
			published: true,
		},
	];

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: GLOSSARY,
		packages,
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok, "a reference glossary should plan");

	const site = planned.value;

	// Then: it is a page at the content root, frontmatter kept, with a nav entry of its own
	assertEquals(
		site.pages.find((page) => page.path === "glossary.md")?.text,
		GLOSSARY,
		"the glossary page should hold the glossary's markdown",
	);

	assertEquals(
		site.glossary,
		{ text: TITLE, link: GLOSSARY_LINK },
		"the glossary's nav entry should carry its title and link its page",
	);

	assertEquals(
		Object.keys(site.sidebar),
		["/enum/"],
		"the glossary should not join a package's sidebar",
	);
});

Deno.test("planSite rejects a root glossary with an unknown kind, naming its file", () => {
	// Given: a root glossary whose kind is not a Diátaxis kind
	const glossary = "---\nkind: glossary\n---\n# Glossary";

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: glossary,
		packages: [],
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	// Then: planning fails, naming docs/glossary.md
	assert(!planned.ok, "an unknown kind should fail the plan");

	assertEquals(
		planned.error.map(describePageError),
		[
			'docs/glossary.md: unknown kind "glossary"; expected one of tutorial, how-to, explanation, reference',
		],
		"the error should name the root glossary's file",
	);
});

Deno.test("docLinks points a link to the root glossary at its page", () => {
	// Given: a package guide linking the root glossary, once at a term
	const text =
		"[terms](../../../docs/glossary.md) [vow](../../../docs/glossary.md#vow)";

	// When: rewriting it for the site
	const rewritten = docLinks({ text, dir: "enum" });

	// Then: both point at the glossary page, the anchor kept
	assertEquals(
		rewritten,
		"[terms](/glossary) [vow](/glossary#vow)",
		"a guide's glossary links should point at the glossary page",
	);
});

Deno.test("readmeLinks points a link to the root glossary at its page", () => {
	// Given: a package README linking the root glossary
	const text = "[terms](../../docs/glossary.md)";

	// When: rewriting it for the site
	const rewritten = readmeLinks({ text, dir: "enum" });

	// Then: it points at the glossary page
	assertEquals(
		rewritten,
		"[terms](/glossary)",
		"a README's glossary link should point at the glossary page",
	);
});

Deno.test("rootLinks points the glossary at its page and a decision log at the repository", () => {
	// Given: the root README linking the glossary and a decision log
	const text = "[g](docs/glossary.md) [d](docs/decisions/vow.md)";

	// When: rewriting it for the site
	const rewritten = rootLinks({ text, offSite: new Set() });

	// Then: the glossary is a site page, and the decision log stays off the site
	assertEquals(
		rewritten,
		`[g](/glossary) [d](${REPOSITORY_BLOB}docs/decisions/vow.md)`,
		"only the glossary should become a site page",
	);
});

Deno.test("glossaryLinks resolves the root glossary's links from docs/", () => {
	// Given: the root glossary linking the README, a package, a decision log, an anchor and a URL
	const text =
		"[home](../README.md) [enum](../packages/enum/README.md) [d](decisions/vow.md) [t](#vow) [jsr](https://jsr.io/@sekhmet)";

	// When: rewriting it for the site
	const rewritten = glossaryLinks({ text, offSite: new Set() });

	// Then: the README is home, the package its section, the log in the repository, and the rest untouched
	assertEquals(
		rewritten,
		`[home](/) [enum](/enum/) [d](${REPOSITORY_BLOB}docs/decisions/vow.md) [t](#vow) [jsr](https://jsr.io/@sekhmet)`,
		"each glossary link should resolve from docs/ to its site page or file",
	);
});

/**
 * A test file that imports each of `packages` and runs one test.
 *
 * @param options.name - The file name, e.g. `deploy-pipeline.test.ts`
 * @param options.packages - The package directories it imports
 * @returns The test file
 */
function testFile({
	name,
	packages,
}: {
	name: string;
	packages: readonly string[];
}): TestFile {
	const imports = packages.map((dir) => `import "@sekhmet/${dir}";`);
	const test = 'Deno.test("runs", () => {\n\t// Given: nothing\n});';
	return {
		name,
		text: `/** An example. */\n${[...imports, test].join("\n")}\n`,
	};
}

/** A published package with a README, the tests given, and the mini tests given (none by default). */
function publishedPackage({
	dir,
	tests,
	miniTests = [],
}: {
	dir: string;
	tests: readonly TestFile[];
	miniTests?: readonly TestFile[];
}): PackageSource {
	return {
		dir,
		readme: `# ${dir}`,
		docs: [],
		tests,
		miniTests,
		published: true,
	};
}

Deno.test("planSite publishes e2e tests as Scenarios and integration tests as Compositions under Examples", () => {
	// Given: one scenario, one composition, and a helper file with no tests
	const scenario = testFile({
		name: "deploy-pipeline.test.ts",
		packages: ["job"],
	});
	const composition = testFile({
		name: "job-on-lifetime.test.ts",
		packages: ["job"],
	});
	const helper = { name: "helpers.test.ts", text: "export const X = 1;\n" };

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages: [publishedPackage({ dir: "job", tests: [] })],
		scenarios: [scenario, helper],
		compositions: [composition],
		includeUnpublished: false,
	});

	assert(planned.ok, "test files that read as examples should plan");

	// Then: each test file has a page, the helper none, and Examples is in the nav and sidebar
	const paths = planned.value.pages.map((page) => page.path);

	assertEquals(
		paths.filter((path) => path.startsWith("examples/")),
		[
			"examples/scenarios/deploy-pipeline.md",
			"examples/compositions/job-on-lifetime.md",
			"examples/index.md",
		],
		"each test file should have an Examples page, plus the index",
	);

	assertEquals(
		planned.value.examples,
		{ text: "Examples", link: EXAMPLES_LINK },
		"the nav should link the Examples index",
	);

	assertEquals(
		planned.value.sidebar[EXAMPLES_LINK],
		[
			{
				text: "Scenarios",
				items: [
					{
						text: "Deploy pipeline",
						link: "/examples/scenarios/deploy-pipeline",
					},
				],
			},
			{
				text: "Compositions",
				items: [
					{
						text: "Job on lifetime",
						link: "/examples/compositions/job-on-lifetime",
					},
				],
			},
		],
		"the Examples sidebar should group Scenarios and Compositions",
	);
});

Deno.test("planSite links a package's own examples and the root examples that import it from its sidebar", () => {
	// Given: a package with a test of its own, and root examples importing it and not
	const own = testFile({
		name: "resource-in-tree.test.ts",
		packages: ["lifetime"],
	});
	const importing = testFile({
		name: "job-on-lifetime.test.ts",
		packages: ["job", "lifetime"],
	});
	const elsewhere = testFile({
		name: "schema-to-issue.test.ts",
		packages: ["schema"],
	});

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages: [publishedPackage({ dir: "lifetime", tests: [own] })],
		scenarios: [],
		compositions: [importing, elsewhere],
		includeUnpublished: false,
	});

	assert(planned.ok, "the examples should plan");

	// Then: the package's sidebar ends with its own example, then the one importing it
	const [group] = planned.value.sidebar["/lifetime/"] ?? [];

	assertEquals(
		group?.items.at(-1),
		{
			text: "Examples",
			items: [
				{
					text: "Resource in tree",
					link: "/lifetime/examples/resource-in-tree",
				},
				{
					text: "Job on lifetime",
					link: "/examples/compositions/job-on-lifetime",
				},
			],
		},
		"the package's Examples should list its own tests, then the root examples importing it",
	);

	assert(
		planned.value.pages.some((page) => {
			return page.path === "lifetime/examples/resource-in-tree.md";
		}),
		"the package's own test should have a page in its section",
	);
});

/** The file name a package's main and mini scenario share, so their pages must not collide. */
const SHARED_NAME = "like-button.test.ts";

Deno.test("planSite renders a package's tests/mini/ as an Examples (mini) group after its Examples", () => {
	// Given: a package with a main scenario, and a mini one of the same name beside a helper with no tests
	const main = testFile({ name: SHARED_NAME, packages: ["nun"] });
	const mini = testFile({ name: SHARED_NAME, packages: ["nun"] });
	const helper = { name: "support.test.ts", text: "export const X = 1;\n" };

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages: [
			publishedPackage({
				dir: "nun",
				tests: [main],
				miniTests: [mini, helper],
			}),
		],
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok, "a package's mini scenarios should plan");

	// Then: the sidebar ends with Examples, then Examples (mini), each at its own path
	const [group] = planned.value.sidebar["/nun/"] ?? [];

	assertEquals(
		group?.items.slice(-2),
		[
			{
				text: "Examples",
				items: [{ text: "Like button", link: "/nun/examples/like-button" }],
			},
			{
				text: MINI_EXAMPLES_HEADING,
				items: [
					{ text: "Like button", link: "/nun/examples/mini/like-button" },
				],
			},
		],
		"the package's sidebar should end with Examples, then Examples (mini)",
	);

	// Then: each has its own page, and the helper has none
	const examplePaths = planned.value.pages
		.map((page) => page.path)
		.filter((path) => path.startsWith("nun/examples/"));
	// {}

	assertEquals(
		examplePaths,
		["nun/examples/like-button.md", "nun/examples/mini/like-button.md"],
		"the main and mini scenarios should have a page each, and the helper none",
	);
});

Deno.test("planSite gives a package without tests/mini/ no Examples (mini) group", () => {
	// Given: a package with a scenario of its own and no mini scenarios
	const own = testFile({ name: SHARED_NAME, packages: ["nun"] });

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages: [publishedPackage({ dir: "nun", tests: [own] })],
		scenarios: [],
		compositions: [],
		includeUnpublished: false,
	});

	assert(planned.ok, "a package without mini scenarios should plan");

	// Then: its sidebar ends with Examples, as before, and no page sits under examples/mini/
	const [group] = planned.value.sidebar["/nun/"] ?? [];

	assertEquals(
		group?.items.at(-1),
		{
			text: "Examples",
			items: [{ text: "Like button", link: "/nun/examples/like-button" }],
		},
		"the package's sidebar should end with its Examples group",
	);

	assert(
		!planned.value.pages.some((page) => {
			return page.path.startsWith("nun/examples/mini/");
		}),
		"a package without mini scenarios should have no mini pages",
	);
});

Deno.test("planSite leaves out an example of only unpublished packages unless previewing, then banners it", () => {
	// Given: a prototype package, and examples using only it, and it with a published one
	const packages = [
		publishedPackage({ dir: "lifetime", tests: [] }),
		{ ...publishedPackage({ dir: "machine", tests: [] }), published: false },
	];
	const prototypeOnly = testFile({
		name: "machine-alone.test.ts",
		packages: ["machine"],
	});
	const mixed = testFile({
		name: "machine-in-lifetime.test.ts",
		packages: ["lifetime", "machine"],
	});
	const plan = (includeUnpublished: boolean): ReturnType<typeof planSite> => {
		return planSite({
			rootReadme: "# Sekhmet",
			rootGlossary: "# Glossary",
			packages,
			scenarios: [],
			compositions: [prototypeOnly, mixed],
			includeUnpublished,
		});
	};

	// When: planning the deployed site and a preview
	const deployed = plan(false);
	const preview = plan(true);

	assert(deployed.ok && preview.ok, "both plans should succeed");

	// Then: the deployed site keeps only the mixed example
	const compositionsIn = (pages: readonly Page[]): string[] => {
		return pages
			.map((page) => page.path)
			.filter((path) => path.startsWith("examples/compositions/"));
		// {}
	};

	assertEquals(
		compositionsIn(deployed.value.pages),
		["examples/compositions/machine-in-lifetime.md"],
		"an example of only unpublished packages should be left out of the deployed site",
	);

	// Then: the preview shows both, the prototype-only one under a banner
	const alone = preview.value.pages.find((page) => {
		return page.path === "examples/compositions/machine-alone.md";
	});

	assert(
		alone?.text.startsWith(examplePrototypeBanner(["machine"])),
		"the preview should open the prototype-only example with its banner",
	);
});

Deno.test("planSite rejects a test file that registers a test it can't show, naming the file", () => {
	// Given: a composition that registers a test inside a helper
	const hidden = {
		name: "hidden.test.ts",
		text: 'function register(): void {\n\tDeno.test("x", () => {});\n}\n',
	};

	// When: planning the site
	const planned = planSite({
		rootReadme: "# Sekhmet",
		rootGlossary: "# Glossary",
		packages: [],
		scenarios: [],
		compositions: [hidden],
		includeUnpublished: false,
	});

	// Then: the plan fails, naming the file and line
	assert(!planned.ok, "an unreadable test file should fail the plan");

	assertEquals(
		planned.error.map(describePageError),
		[
			"tests/integration/hidden.test.ts: line 1: a test is registered where an example can't show it; register it with a top-level Deno.test, a loop of them, or an awaited t.step in a test's body",
		],
		"the error should name the file and the line",
	);
});
