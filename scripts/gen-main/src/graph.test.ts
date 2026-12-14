/**
 * Module identity for generated imports: decoding `deno info --json` into
 * each module's resolved imports, and resolving a specifier as its file
 * writes it.
 *
 * @module
 */

import { assert, assertEquals } from "@std/assert";
import { decodeModuleGraph, moduleResolver } from "./graph.ts";

/** The file whose imports are resolved. */
const REFERRER = "file:///repo/pkg/src/receiver/main/presence.ts";

/** The module both of the referrer's specifiers below name. */
const ENDING_URL = "file:///repo/pkg/src/ending/main/mod.ts";

/** A `deno info --json` run rooted at `REFERRER`. */
const INFO = {
	version: 1,
	roots: [REFERRER],
	modules: [
		{
			kind: "esm",
			specifier: REFERRER,
			dependencies: [
				{
					specifier: "@/src/ending/main/mod.ts",
					type: { specifier: ENDING_URL },
				},
				{
					specifier: "./forms.ts",
					code: { specifier: "file:///repo/forms.ts" },
				},
				{ specifier: "npm:missing", error: "not found" },
			],
		},
		{ kind: "esm", specifier: ENDING_URL },
	],
};

Deno.test("decodeModuleGraph reads each module's resolved imports", () => {
	// Given: a run whose root imports one module by type, one by value, and
	// one that didn't resolve
	const json: unknown = INFO;

	// When: decoding it
	const graph = decodeModuleGraph(json);

	// Then: the roots and the resolved imports are kept, the unresolved one dropped
	assert(graph.ok, "a well-formed run should decode");

	assertEquals(graph.value.roots, [REFERRER], "the roots should be kept");

	assertEquals(
		[...(graph.value.imports.get(REFERRER) ?? [])],
		[
			["@/src/ending/main/mod.ts", ENDING_URL],
			["./forms.ts", "file:///repo/forms.ts"],
		],
		"a type-only and a value import should both resolve, and a failed one be left out",
	);

	assertEquals(
		graph.value.imports.get(ENDING_URL)?.size,
		0,
		"a module with no dependencies should import nothing",
	);
});

Deno.test("decodeModuleGraph rejects output of another shape", () => {
	// Given: a run whose modules aren't a list
	const json: unknown = { roots: [REFERRER], modules: {} };

	// When: decoding it
	const graph = decodeModuleGraph(json);

	// Then: it fails at the modules
	assert(!graph.ok, "malformed output should not decode");

	assertEquals(
		graph.error.path,
		"modules",
		"the error should point at modules",
	);
});

Deno.test("moduleResolver resolves as the referrer imports, then through the workspace", () => {
	// Given: the graph above, and the workspace's resolution of the package
	// specifier the config names
	const graph = decodeModuleGraph(INFO);

	assert(graph.ok, "the fixture should decode");
	const resolve = moduleResolver({
		graphs: [graph.value],
		workspace: new Map([["@sekhmet/nun/ending", ENDING_URL]]),
	});

	// When: resolving the referrer's own import, the configured specifier,
	// and one neither knows
	const local = resolve({
		specifier: "@/src/ending/main/mod.ts",
		referrer: REFERRER,
	});
	const configured = resolve({
		specifier: "@sekhmet/nun/ending",
		referrer: "file:///repo/pkg/src/receiver/main/receiver.ts",
	});
	const unknown = resolve({ specifier: "@other/pkg", referrer: REFERRER });

	// Then: both specifiers of the module name it, and the unknown one nothing
	assertEquals(local, ENDING_URL, "the referrer's import should resolve");

	assertEquals(
		configured,
		ENDING_URL,
		"a bare specifier the referrer doesn't import should resolve through the workspace",
	);

	assertEquals(unknown, undefined, "an unknown specifier should not resolve");
});
