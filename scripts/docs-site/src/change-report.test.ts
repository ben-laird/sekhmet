/**
 * How an assembly's changes become URLs to open: each content file's route
 * as VitePress serves it, the address `docs:dev` reads from VitePress, and
 * the capped list both commands print.
 */

import { assertEquals } from "@std/assert";
import {
	describeChanges,
	pageUrl,
	parseServedRoot,
	type SiteAddress,
} from "./change-report.ts";

/** The site base, which `docs:assemble` prints paths under. */
const BASE = "/sekhmet/";

/** The address a `docs:dev` on port 5197 serves. */
const SERVED = "http://localhost:5197/sekhmet/";

/** The site as `docs:assemble` knows it: the base, with clean URLs. */
const BASE_SITE: SiteAddress = { root: BASE, cleanUrls: true };

/** The site as `docs:dev` knows it once VitePress is up. */
const SERVED_SITE: SiteAddress = { root: SERVED, cleanUrls: true };

Deno.test("pageUrl serves an index page at its folder's URL", () => {
	// Given: the home page and a package's index page
	const paths = ["index.md", "enum/index.md"];

	// When: mapping each to its URL
	const urls = paths.map((path) => {
		return pageUrl({ path, site: BASE_SITE });
	});

	// Then: each is its folder's URL, ending in a slash

	assertEquals(
		urls,
		[BASE, `${BASE}enum/`],
		"an index page should be served at its folder's URL",
	);
});

Deno.test("pageUrl drops .md from a nested page under clean URLs", () => {
	// Given: a guide and an example page nested two folders deep
	const paths = ["atum/transactions.md", "examples/scenarios/checkout.md"];

	// When: mapping each to its URL on the served site
	const urls = paths.map((path) => {
		return pageUrl({ path, site: SERVED_SITE });
	});

	// Then: each is the full URL without an extension

	assertEquals(
		urls,
		[`${SERVED}atum/transactions`, `${SERVED}examples/scenarios/checkout`],
		"a nested page should be served without .md under clean URLs",
	);
});

Deno.test("pageUrl adds .html when the site has no clean URLs", () => {
	// Given: a site served with .html page URLs
	const site: SiteAddress = { root: BASE, cleanUrls: false };

	// When: mapping a page and an index page
	const page = pageUrl({ path: "vow/recipes.md", site });
	const index = pageUrl({ path: "vow/index.md", site });

	// Then: the page gains .html and the index page stays its folder's URL

	assertEquals(
		[page, index],
		[`${BASE}vow/recipes.html`, `${BASE}vow/`],
		"a page should gain .html without clean URLs, an index page should not",
	);
});

Deno.test("pageUrl has no URL for a file that isn't a page", () => {
	// Given: the navigation file
	const path = "site.json";

	// When: mapping it
	const url = pageUrl({ path, site: BASE_SITE });

	// Then: it has no URL

	assertEquals(url, undefined, "site.json should have no page URL");
});

Deno.test("parseServedRoot reads the URL on VitePress's colored Local line", () => {
	// Given: the Local line VitePress prints, its label and port in bold
	const line =
		"  \x1b[32m➜\x1b[39m  \x1b[1mLocal\x1b[22m:   \x1b[36mhttp://localhost:\x1b[1m5197\x1b[22m/sekhmet/\x1b[39m";

	// When: parsing it
	const root = parseServedRoot(line);

	// Then: it is the served URL, colors stripped

	assertEquals(root, SERVED, "the Local line should give the served URL");
});

Deno.test("parseServedRoot ignores every other line", () => {
	// Given: lines VitePress prints besides the Local one
	const lines = [
		"  vitepress v1.6.4",
		"  ➜  Network: use --host to expose",
		"  ➜  press h to show help",
	];

	// When: parsing each
	const roots = lines.map(parseServedRoot);

	// Then: none gives a URL

	assertEquals(
		roots,
		[undefined, undefined, undefined],
		"a line other than Local should give no URL",
	);
});

Deno.test("describeChanges lists written pages, then removed pages, each marked", () => {
	// Given: one page written and one removed
	const changes = {
		written: ["atum/transactions.md"],
		removed: ["job/old.md"],
	};

	// When: describing them on the served site
	const lines = describeChanges({ changes, site: SERVED_SITE });

	// Then: each page has a line with its verb and full URL, lined up

	assertEquals(
		lines,
		[`  wrote    ${SERVED}atum/transactions`, `  removed  ${SERVED}job/old`],
		"each changed page should be listed with its verb and URL",
	);
});

Deno.test("describeChanges sums up the files that aren't pages in one line", () => {
	// Given: a page and the navigation written
	const changes = { written: ["enum/index.md", "site.json"], removed: [] };

	// When: describing them under the base
	const lines = describeChanges({ changes, site: BASE_SITE });

	// Then: the page is listed by path, and site.json on its own line

	assertEquals(
		lines,
		[`  wrote    ${BASE}enum/`, "  not pages: wrote site.json"],
		"a file that isn't a page should be listed apart from the pages",
	);
});

Deno.test("describeChanges lists nothing when nothing changed", () => {
	// Given: no changes
	const changes = { written: [], removed: [] };

	// When: describing them
	const lines = describeChanges({ changes, site: BASE_SITE });

	// Then: there are no lines

	assertEquals(lines, [], "no change should give no lines");
});

/** How many pages the capped report below lists. */
const LIMIT = 2;

/** How many pages the capped report below changes. */
const CHANGED = 5;

Deno.test("describeChanges caps a long list and says how many more", () => {
	// Given: more pages written than the limit
	const written = Array.from({ length: CHANGED }, (_, i) => `page-${i}.md`);

	// When: describing them with a limit
	const lines = describeChanges({
		changes: { written, removed: [] },
		site: BASE_SITE,
		limit: LIMIT,
	});

	// Then: the first pages are listed, then how many more there are

	assertEquals(
		lines,
		[
			`  wrote    ${BASE}page-0`,
			`  wrote    ${BASE}page-1`,
			`  and ${CHANGED - LIMIT} more`,
		],
		"a list past the limit should end with how many more pages changed",
	);
});
