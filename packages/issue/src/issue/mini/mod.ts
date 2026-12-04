/**
 * Tree-shakable `Issue`: one occurrence of something going wrong, described
 * by a code, a message, an optional hint and docs link, and its value, the
 * typed facts about the problem. An issue never changes. Every operation is a
 * free function taking the issue first; for method chaining, import
 * `@sekhmet/issue/issue` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { issue, render, value, wrap } from "@sekhmet/issue/issue/mini";
 *
 * const notFound = issue({
 * 	value: { path: "app.json" },
 * 	code: "config/NotFound",
 * 	message: "No config file at `app.json`.",
 * 	hint: "Create one, or run with the default config.",
 * });
 * const loadFailed = wrap(notFound, { code: "config/LoadFailed", message: "Couldn't load the config." });
 *
 * assertEquals(value(value(loadFailed).cause).path, "app.json");
 * assertEquals(
 * 	render(loadFailed),
 * 	[
 * 		"config/LoadFailed: Couldn't load the config.",
 * 		"caused by config/NotFound: No config file at `app.json`.",
 * 		"  hint: Create one, or run with the default config.",
 * 	].join("\n"),
 * );
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./predicates.ts";
export * from "./raise.ts";
export * from "./read.ts";
export * from "./render.ts";
export * from "./transform.ts";
