/**
 * Sekhmet's Deno lint plugin, registered in the root `deno.json`'s
 * `lint.plugins`, so `deno lint` (and `deno task ci`'s Deno Lint step, and
 * the editor) runs its rules as `sekhmet/<rule>`:
 *
 * - `sekhmet/room-to-breathe`: a blank line before each assertion,
 *   doc-commented constant and Given/When/Then comment in a test file (its
 *   Given/When/Then case is off until the test files are migrated, #150)
 *
 * @module
 */

import { roomToBreatheWithoutMarkers } from "./room-to-breathe.ts";

/** The `sekhmet` plugin and its rules. */
const plugin: Deno.lint.Plugin = {
	name: "sekhmet",
	rules: {
		"room-to-breathe": roomToBreatheWithoutMarkers,
	},
};

// Deno loads a lint plugin from its module's default export.
export default plugin;
