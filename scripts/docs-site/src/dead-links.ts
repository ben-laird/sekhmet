/**
 * Finds the dead links of a planned site: links to a site page that no
 * planned page provides. It resolves them as VitePress does when it builds
 * the site, so a dead link fails the plan, long before a build.
 *
 * It reads markdown links only, and never an anchor, which VitePress does
 * not check either. A link in raw HTML is left for the build itself.
 *
 * Pure: it reads the planned pages.
 *
 * @module
 */

import { dirname } from "@std/path/posix/dirname";
import { join } from "@std/path/posix/join";

/** Where the site is deployed, for links to its pages from outside it. */
export const SITE_URL: string = "https://ben-laird.github.io/sekhmet/";

/** A link to a page the site does not have. */
export interface DeadLink {
	/** The linking page's path under the content directory, e.g. `enum/index.md`. */
	readonly page: string;
	/** The link target as the page has it, e.g. `../../panic/docs/concepts.md`. */
	readonly target: string;
}

/** The markdown without its fenced code blocks and code spans. */
function withoutCode(text: string): string {
	return text
		.replace(/^[ \t]*(`{3,}|~{3,}).*\n(?:.*\n)*?[ \t]*\1[`~]*[ \t]*$/gm, "")
		.replace(/(?<!`)(`+)(?!`)(?:(?!\n\n).)*?(?<!`)\1(?!`)/gs, "");
	// {}
}

/** Every link target in the markdown: inline links, then reference definitions. */
function linkTargets(text: string): string[] {
	const prose = withoutCode(text);
	const inline = prose.matchAll(/\]\(\s*<?([^)\s>]+)/g);
	const references = prose.matchAll(/^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)/gm);
	return [...inline, ...references].flatMap(([, target]) => {
		return target === undefined ? [] : [target];
	});
}

/**
 * The page path, without `.md`, that `target` names when followed from
 * `page`; `undefined` when it names no site page (another site, an anchor,
 * or a file such as an image).
 */
function linkedPage({
	page,
	target,
}: {
	page: string;
	target: string;
}): string | undefined {
	const local = target.startsWith(SITE_URL)
		? `/${target.slice(SITE_URL.length)}`
		: target;
	if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(local)) return undefined;

	const path = local.replace(/[?#].*$/, "");
	const extension = /\.(\w+)$/.exec(path)?.[1];
	if (extension !== undefined && !["md", "html"].includes(extension)) {
		return undefined;
	}
	const slug = path.replace(/\.(?:md|html)$/, "").replace(/\/$/, "/index");
	return slug.startsWith("/") ? slug.slice(1) : join(dirname(page), slug);
}

/**
 * The dead links of a site, in page order.
 *
 * @param pages - Every planned page, with its links rewritten for the site
 * @returns Each link to a page that is not among them
 */
export function findDeadLinks(
	pages: readonly { readonly path: string; readonly text: string }[],
): DeadLink[] {
	const slugs = new Set(pages.map((page) => page.path.replace(/\.md$/, "")));
	return pages.flatMap(({ path, text }) => {
		return linkTargets(text)
			.filter((target) => {
				const linked = linkedPage({ page: path, target });
				return linked !== undefined && !slugs.has(linked);
			})
			.map((target) => ({ page: path, target }));
		// {}
	});
}
