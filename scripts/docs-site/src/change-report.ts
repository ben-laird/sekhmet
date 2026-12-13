/**
 * What an assembly changed, as the URLs to open: each content file's route
 * as VitePress serves it, and the lines `docs:assemble` and `docs:dev` print
 * under their summary. `docs:dev` reads the address VitePress serves from
 * its own `Local:` line, so the URLs carry the port it picked.
 *
 * Pure: it reads paths and text.
 *
 * @module
 */

import { stripAnsiCode } from "@std/fmt/colors";

/**
 * Where the site is served, as far as a report knows: the base alone
 * (`/sekhmet/`) or a full URL ending in it (`http://localhost:5173/sekhmet/`),
 * and whether VitePress drops `.html` from page URLs.
 */
export interface SiteAddress {
	/** The URL the site's home page is served at, ending in `/`. */
	readonly root: string;
	/** Whether page URLs drop `.html` (VitePress's `cleanUrls`). */
	readonly cleanUrls: boolean;
}

/** The content files an assembly wrote and removed, by path under the content directory. */
export interface ChangedFiles {
	/** Files written, new or changed. */
	readonly written: readonly string[];
	/** Stale files removed. */
	readonly removed: readonly string[];
}

/** How many changed pages a report lists before it says how many more there are. */
export const CHANGE_LIST_LIMIT = 20;

const PAGE_SUFFIX = ".md";
const INDEX_PAGE = "index.md";

/**
 * The URL a content file is served at, as VitePress routes it: `index.md` is
 * its folder's URL, and any other page drops `.md` (and gains `.html` unless
 * the site has clean URLs).
 *
 * @param params.path - The file's `/`-separated path under the content
 *   directory, e.g. `enum/index.md`
 * @param params.site - Where the site is served
 * @returns The page's URL, or `undefined` for a file that isn't a page, such
 *   as `site.json`
 */
export function pageUrl({
	path,
	site,
}: {
	readonly path: string;
	readonly site: SiteAddress;
}): string | undefined {
	if (!path.endsWith(PAGE_SUFFIX)) return undefined;
	return `${site.root}${encodeURI(pageRoute({ path, cleanUrls: site.cleanUrls }))}`;
}

/** A page's route relative to the site root: `index.md` is its folder's. */
function pageRoute({
	path,
	cleanUrls,
}: {
	path: string;
	cleanUrls: boolean;
}): string {
	if (path === INDEX_PAGE || path.endsWith(`/${INDEX_PAGE}`)) {
		return path.slice(0, -INDEX_PAGE.length);
	}
	const slug = path.slice(0, -PAGE_SUFFIX.length);
	return cleanUrls ? slug : `${slug}.html`;
}

/**
 * The address a line of `vitepress dev` output says it serves the site at:
 * the URL on its `Local:` line, colors stripped.
 *
 * @param line - One line VitePress printed
 * @returns The served URL, such as `http://localhost:5173/sekhmet/`, or
 *   `undefined` when the line is not a `Local:` line
 */
export function parseServedRoot(line: string): string | undefined {
	const match = /\bLocal:\s+(https?:\/\/\S+)/.exec(stripAnsiCode(line));
	const url = match?.[1];
	if (url === undefined) return undefined;
	return url.endsWith("/") ? url : `${url}/`;
}

/** One listed change: a verb padded to line up, then the page's URL. */
function changeLine({ verb, url }: { verb: string; url: string }): string {
	return `  ${verb.padEnd("removed".length)}  ${url}`;
}

/**
 * The lines that list what an assembly changed: each page written, then
 * each page removed, with its URL, up to `limit` lines and then how many
 * more; then, in one line, the files that aren't pages.
 *
 * @param params.changes - The files written and removed
 * @param params.site - Where the site is served
 * @param params.limit - How many pages to list, {@linkcode CHANGE_LIST_LIMIT}
 *   unless given
 * @returns The lines, none when nothing changed
 */
export function describeChanges({
	changes,
	site,
	limit = CHANGE_LIST_LIMIT,
}: {
	readonly changes: ChangedFiles;
	readonly site: SiteAddress;
	readonly limit?: number;
}): string[] {
	const pages: string[] = [];
	const others: string[] = [];
	const sort = ({
		verb,
		paths,
	}: {
		verb: string;
		paths: readonly string[];
	}) => {
		for (const path of paths) {
			const url = pageUrl({ path, site });
			if (url === undefined) {
				others.push(`${verb} ${path}`);
			} else {
				pages.push(changeLine({ verb, url }));
			}
		}
	};
	sort({ verb: "wrote", paths: changes.written });
	sort({ verb: "removed", paths: changes.removed });

	const listed = pages.slice(0, limit);
	const more = pages.length - listed.length;
	return [
		...listed,
		...(more > 0 ? [`  and ${more} more`] : []),
		...(others.length > 0 ? [`  not pages: ${others.join(", ")}`] : []),
	];
}
