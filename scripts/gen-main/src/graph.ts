/**
 * Module identity for generated imports: which module an import specifier
 * names, read from `deno info --json`. Two specifiers name one module when
 * Deno resolves them to the same URL (`@sekhmet/nun/ending` and
 * `@/src/ending/main/mod.ts` from inside nun), so a generated main imports
 * each name from it once.
 *
 * @module
 */

import type { Decoded } from "./doc.ts";
import { all, err, ok } from "./result.ts";

/** What a {@linkcode ModuleResolver} is asked: a specifier, as a file writes it. */
export interface ModuleRequest {
	/** The specifier as written (`@sekhmet/nun/ending`, `@/src/…`). */
	readonly specifier: string;
	/** The URL of the file that writes it. */
	readonly referrer: string;
}

/**
 * Resolves a bare specifier to the URL of the module it names, or
 * `undefined` when it doesn't know it. Relative specifiers never reach it:
 * the generator joins them to their referrer itself.
 */
export type ModuleResolver = (request: ModuleRequest) => string | undefined;

/** The part of one `deno info --json` run that resolution reads. */
export interface ModuleGraph {
	/** The URLs of the run's roots, in the order given. */
	readonly roots: readonly string[];
	/** Each module's imports: referrer URL → (specifier → resolved URL). */
	readonly imports: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

function fail(path: string, message: string): Decoded<never> {
	return err({ kind: "decode", path, message });
}

function field(value: unknown, key: string): unknown {
	if (typeof value !== "object" || value === null) return undefined;

	return Reflect.get(value, key);
}

function strings(value: unknown, path: string): Decoded<string[]> {
	if (!Array.isArray(value)) return fail(path, "expected an array");

	return all(
		value.map((item: unknown, i) => {
			if (typeof item === "string") return ok(item);

			return fail(`${path}[${i}]`, "expected a string");
		}),
	);
}

/** A dependency's resolved URL: its code's, or else its types'. */
function resolvedUrl(dependency: unknown): string | undefined {
	for (const key of ["code", "type"]) {
		const url = field(field(dependency, key), "specifier");
		if (typeof url === "string") return url;
	}

	return undefined;
}

/**
 * Decodes the output of `deno info --json` into its roots and each module's
 * resolved imports. A dependency that didn't resolve is left out.
 *
 * @param json - The parsed output of `deno info --json`
 * @returns The graph, or where the output didn't have the expected shape
 */
export function decodeModuleGraph(json: unknown): Decoded<ModuleGraph> {
	const roots = strings(field(json, "roots"), "roots");
	if (!roots.ok) return roots;
	const modules = field(json, "modules");
	if (!Array.isArray(modules)) return fail("modules", "expected an array");

	const imports = new Map<string, ReadonlyMap<string, string>>();
	for (const [i, module] of modules.entries()) {
		const referrer = field(module, "specifier");
		if (typeof referrer !== "string") {
			return fail(`modules[${i}].specifier`, "expected a string");
		}
		const dependencies = field(module, "dependencies") ?? [];
		if (!Array.isArray(dependencies)) {
			return fail(`modules[${i}].dependencies`, "expected an array");
		}

		const resolved = new Map<string, string>();
		for (const dependency of dependencies) {
			const specifier = field(dependency, "specifier");
			const url = resolvedUrl(dependency);
			if (typeof specifier === "string" && url !== undefined) {
				resolved.set(specifier, url);
			}
		}
		imports.set(referrer, resolved);
	}

	return ok({ roots: roots.value, imports });
}

/**
 * A resolver over module graphs: a specifier resolves as its referrer
 * imports it in any graph, and otherwise through `workspace`, the
 * workspace-wide resolution of bare specifiers a referrer doesn't import yet
 * (a generated main's configured imports, before it exists).
 *
 * @param options.graphs - Decoded `deno info --json` runs
 * @param options.workspace - Bare specifier → URL, as the workspace root resolves it
 * @returns The resolver; `undefined` for a specifier none of them knows
 */
export function moduleResolver({
	graphs,
	workspace,
}: {
	graphs: readonly ModuleGraph[];
	workspace: ReadonlyMap<string, string>;
}): ModuleResolver {
	const imports = new Map<string, Map<string, string>>();
	for (const graph of graphs) {
		for (const [referrer, resolved] of graph.imports) {
			const merged = imports.get(referrer) ?? new Map<string, string>();
			for (const [specifier, url] of resolved) merged.set(specifier, url);
			imports.set(referrer, merged);
		}
	}

	return ({ specifier, referrer }) => {
		return imports.get(referrer)?.get(specifier) ?? workspace.get(specifier);
	};
}
