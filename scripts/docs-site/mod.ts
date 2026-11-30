/**
 * Assembles the Sekhmet docs site from the repository's markdown; see
 * `main.ts` for the CLI and `.vitepress/config.mts` for the site.
 *
 * @module
 */

export type {
	DocFile,
	PackageSource,
	Page,
	PageError,
	SidebarEntry,
	SidebarGroup,
	SidebarLink,
	Site,
} from "./src/assemble.ts";
export {
	apiReferenceLink,
	describePageError,
	docLinks,
	GLOSSARY_LINK,
	glossaryLinks,
	LEADING_SLUG,
	planSite,
	prototypeBanner,
	REPOSITORY_BLOB,
	ROOT_GLOSSARY,
	readmeLinks,
	rootLinks,
	titleOf,
} from "./src/assemble.ts";
export type { ContentChanges, ContentTree } from "./src/content-sync.ts";
export { diffContent, SITE_JSON, siteTree } from "./src/content-sync.ts";
export type { DocKind, UnknownDocKind } from "./src/doc-kind.ts";
export {
	DOC_KIND_HEADINGS,
	DOC_KINDS,
	describeUnknownDocKind,
	parseDocKind,
} from "./src/doc-kind.ts";
export type { Frontmatter, FrontmatterError } from "./src/frontmatter.ts";
export {
	describeFrontmatterError,
	splitFrontmatter,
} from "./src/frontmatter.ts";
export type { Result } from "./src/result.ts";
export { err, ok } from "./src/result.ts";
