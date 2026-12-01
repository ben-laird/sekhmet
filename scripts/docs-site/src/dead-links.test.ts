/**
 * Dead links of a planned site: which links count as naming a site page, and
 * which of those have no page.
 */

import { assertEquals } from "@std/assert";
import { findDeadLinks, SITE_URL } from "./dead-links.ts";

Deno.test("findDeadLinks reports a relative link that leaves the planned pages", () => {
	/** A repository path, which means nothing on the site. */
	const REPOSITORY_LINK = "../../panic/docs/concepts.md#wrapped";

	// Given: a page linking another package's guide by its repository path
	const pages = [
		{
			path: "primordials/concepts.md",
			text: `See [panic](${REPOSITORY_LINK}).`,
		},
		{ path: "panic/concepts.md", text: "# Concepts" },
	];

	// When: finding the site's dead links
	const dead = findDeadLinks(pages);

	// Then: the link is reported as the page has it
	assertEquals(
		dead,
		[{ page: "primordials/concepts.md", target: REPOSITORY_LINK }],
		"the link to the repository path should be dead",
	);
});

Deno.test("findDeadLinks accepts every spelling of a link to a planned page", () => {
	// Given: pages linking each other by relative, rooted and deployed links
	const pages = [
		{
			path: "enum/index.md",
			text: `[a](./concepts.md#x) [b](concepts) [c](/enum/) [d](/) [e](${SITE_URL}enum/concepts#x) [f](${SITE_URL}) [g](#here)`,
		},
		{ path: "enum/concepts.md", text: "[up](./index.md)\n\n[ref]: ./index.md" },
		{ path: "index.md", text: "[enum](/enum/concepts.html)" },
	];

	// When: finding the site's dead links
	const dead = findDeadLinks(pages);

	// Then: none is dead
	assertEquals(dead, [], "links to planned pages should not be dead");
});

Deno.test("findDeadLinks reports a missing page in every spelling", () => {
	// Given: a page whose links, the second with a title and the last a
	// reference definition, all name missing pages
	const inline = "./gone.md";
	const titled = "gone";
	const rooted = "/job/";
	const deployed = `${SITE_URL}panic/gone#x`;
	const reference = "./reference.md";
	const text = `[a](${inline}) [b](${titled} "title") [c](${rooted}) [d](${deployed})\n\n[ref]: ${reference}\n`;

	// When: finding the site's dead links
	const dead = findDeadLinks([{ path: "enum/index.md", text }]);

	// Then: each is reported, in order
	assertEquals(
		dead.map(({ target }) => target),
		[inline, titled, rooted, deployed, reference],
		"every missing page should be reported",
	);
});

Deno.test("findDeadLinks leaves other sites, files and code alone", () => {
	// Given: a page whose links leave the site, name a file, or sit in code
	const text = [
		"[jsr](https://jsr.io/@sekhmet/enum) [mail](mailto:a@b.c) [logo](/logo.png)",
		"",
		"Write `[x](./gone.md)` or ``[y](`./gone.md`)``, or:",
		"",
		"```md",
		"[z](./gone.md)",
		"```",
		"",
		"   ```ts",
		"   handlers[kind](/gone)",
		"   ```",
	].join("\n");

	// When: finding the site's dead links
	const dead = findDeadLinks([{ path: "enum/index.md", text }]);

	// Then: none is reported
	assertEquals(dead, [], "links off the site and in code should be ignored");
});

Deno.test("findDeadLinks still reads prose around code", () => {
	/** A link to a page that is not planned. */
	const GONE = "./gone.md";

	// Given: dead links after a fenced block and around a code span's backticks
	const text = `\`\`\`ts\nconst x = 1;\n\`\`\`\n\nSee [\`Gone\`](${GONE}) and [gone](${GONE}).`;

	// When: finding the site's dead links
	const dead = findDeadLinks([{ path: "enum/index.md", text }]);

	// Then: both are reported
	assertEquals(
		dead.map(({ target }) => target),
		[GONE, GONE],
		"code should not hide the links after it",
	);
});
