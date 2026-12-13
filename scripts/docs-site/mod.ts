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
	TestFile,
} from "./src/assemble.ts";
export {
	apiReferenceLink,
	describePageError,
	docLinks,
	EXAMPLES_LINK,
	examplePrototypeBanner,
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
export type { ChangedFiles, SiteAddress } from "./src/change-report.ts";
export {
	CHANGE_LIST_LIMIT,
	describeChanges,
	pageUrl,
	parseServedRoot,
} from "./src/change-report.ts";
export type { ContentChanges, ContentTree } from "./src/content-sync.ts";
export {
	changesNavigation,
	diffContent,
	SITE_JSON,
	siteTree,
} from "./src/content-sync.ts";
export type { DeadLink } from "./src/dead-links.ts";
export { findDeadLinks, SITE_URL } from "./src/dead-links.ts";
export type { DocKind, UnknownDocKind } from "./src/doc-kind.ts";
export {
	DOC_KIND_HEADINGS,
	DOC_KINDS,
	describeUnknownDocKind,
	parseDocKind,
} from "./src/doc-kind.ts";
export type {
	Example,
	ExampleError,
	ExampleSource,
	ExampleTest,
	Marker,
	Passage,
} from "./src/example.ts";
export {
	dedent,
	describeExampleError,
	parseExample,
} from "./src/example.ts";
export {
	exampleLabel,
	exampleSlug,
	exampleTitle,
	ISSUES_URL,
	knownBugCallout,
	renderExample,
} from "./src/example-page.ts";
export type { Frontmatter, FrontmatterError } from "./src/frontmatter.ts";
export {
	describeFrontmatterError,
	splitFrontmatter,
} from "./src/frontmatter.ts";
export type {
	RerunEffect,
	RerunEvent,
	Rerunner,
	RerunState,
	Scheduler,
} from "./src/rerun.ts";
export { IDLE, rerunner, stepRerun } from "./src/rerun.ts";
export type { Result } from "./src/result.ts";
export { err, ok } from "./src/result.ts";
export { CLEAN_URLS, SITE_BASE } from "./src/site-config.ts";
export {
	COMPOSITIONS_DIR,
	DOC_SUFFIX,
	describeTriggers,
	isSource,
	PACKAGE_DOCS,
	PACKAGE_MANIFEST,
	PACKAGE_README,
	PACKAGE_TESTS,
	PACKAGES_DIR,
	ROOT_README,
	SCENARIOS_DIR,
	TEST_SUFFIX,
} from "./src/sources.ts";
export type {
	Server,
	ServerEffect,
	ServerEvent,
	ServerState,
	Supervisor,
} from "./src/supervise.ts";
export { SERVING, stepServer, supervise } from "./src/supervise.ts";
