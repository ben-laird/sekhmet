/**
 * The VitePress settings that decide a page's URL, shared by
 * `.vitepress/config.mts` and the change reports (`src/change-report.ts`),
 * so a printed URL is the one VitePress serves.
 *
 * @module
 */

/** Where VitePress serves the site, locally and deployed. */
export const SITE_BASE: string = "/sekhmet/";

/** Whether VitePress serves a page without its `.html` extension. */
export const CLEAN_URLS: boolean = true;
