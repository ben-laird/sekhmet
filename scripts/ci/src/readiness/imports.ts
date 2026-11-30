import type { Finding } from "./finding.ts";
import { lineAt, type SourceViews } from "./source.ts";

/**
 * A module specifier in a source text, with the index of its opening quote.
 */
export interface ImportSpecifier {
	/** The specifier, e.g. `@std/assert` */
	specifier: string;
	/** Index of the specifier's opening quote in the source */
	index: number;
}

const IMPORT_PATTERNS: readonly RegExp[] = [
	// import … from "x" / export … from "x"
	/\b(?:import|export)\b[^;"'`]*?\bfrom\s*(["'])([^"'\n]+)\1/g,
	// import "x" (side effect)
	/\bimport\s*(["'])([^"'\n]+)\1/g,
	// import("x") (dynamic)
	/\bimport\s*\(\s*(["'])([^"'\n]+)\1/g,
];

/**
 * Every static, side-effect and dynamic import specifier in code, ignoring
 * comments (the `specifiers` check reads JSDoc examples).
 */
export function importSpecifiers(views: SourceViews): ImportSpecifier[] {
	const found = new Map<number, string>();
	for (const pattern of IMPORT_PATTERNS) {
		for (const match of views.code.matchAll(pattern)) {
			const [whole, quote, specifier] = match;
			if (quote === undefined || specifier === undefined) continue;
			found.set(match.index + whole.lastIndexOf(quote + specifier), specifier);
		}
	}
	return [...found]
		.sort(([a], [b]) => a - b)
		.map(([index, specifier]) => ({ specifier, index }));
}

/** A name an import declaration binds: `Ok`, or `Ok as MiniOk`. */
export interface ImportedName {
	/** The exported name, e.g. `Ok` in `Ok as MiniOk` */
	imported: string;
	/** The local name it is bound to, e.g. `MiniOk` */
	local: string;
	/** Whether only its type is imported (`import type`, or `type Ok`) */
	typeOnly: boolean;
	/** Index of the name in the source */
	index: number;
}

/**
 * A static `import … from "x"` declaration: its specifier and the names it
 * binds. A default import binds nothing here.
 */
export interface ImportDeclaration {
	/** The specifier, e.g. `@std/assert` */
	specifier: string;
	/** Index of the `import` keyword */
	index: number;
	/** The names in its `{ … }` clause, in order */
	names: ImportedName[];
	/** The local name of a `* as name` namespace import */
	namespace?: string;
}

const IMPORT_DECLARATION =
	/\bimport\s+(type\s+)?([^;"'`]*?)\bfrom\s*(["'])([^"'\n]+)\3/g;
const NAMED_CLAUSE = /\{([^}]*)\}/;
const NAMESPACE_CLAUSE = /\*\s*as\s+([A-Za-z_$][\w$]*)/;
const NAMED_IMPORT =
	/^(\s*)(type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*$/;

/**
 * Every static import declaration in code and the names it binds, ignoring
 * comments. Re-exports (`export … from`) bind nothing, so they are left out.
 */
export function importDeclarations(views: SourceViews): ImportDeclaration[] {
	return [...views.code.matchAll(IMPORT_DECLARATION)].map((match) => {
		const [, typeKeyword, clause = "", , specifier = ""] = match;
		const clauseIndex = match.index + match[0].indexOf(clause);
		const named = NAMED_CLAUSE.exec(clause);
		const namespace = NAMESPACE_CLAUSE.exec(clause)?.[1];
		const names: ImportedName[] = [];
		if (named !== null) {
			let offset = clauseIndex + named.index + 1;
			for (const item of (named[1] ?? "").split(",")) {
				const parts = NAMED_IMPORT.exec(item);
				if (parts !== null) {
					const [, space = "", typeModifier, imported = ""] = parts;
					names.push({
						imported,
						local: parts[4] ?? imported,
						typeOnly: typeKeyword !== undefined || typeModifier !== undefined,
						index: offset + space.length + (typeModifier?.length ?? 0),
					});
				}
				offset += item.length + 1;
			}
		}
		return {
			specifier,
			index: match.index,
			names,
			...(namespace === undefined ? {} : { namespace }),
		};
	});
}

/**
 * Whether published package source may import a specifier: a relative path,
 * the package-local `@/` alias, a `@sekhmet/*` workspace package, or the
 * Deno standard library (`@std/*`, `jsr:@std/*`).
 */
export function isAllowedImport(specifier: string): boolean {
	return (
		specifier.startsWith("./") ||
		specifier.startsWith("../") ||
		specifier.startsWith("@/") ||
		specifier.startsWith("@sekhmet/") ||
		specifier.startsWith("@std/") ||
		specifier.startsWith("jsr:@std/")
	);
}

/**
 * Package source (not tests) imports only {@linkcode isAllowedImport}
 * specifiers, so a published package has no external dependencies.
 */
export function checkImports({
	path,
	text,
	views,
}: {
	path: string;
	text: string;
	views: SourceViews;
}): Finding[] {
	return importSpecifiers(views)
		.filter(({ specifier }) => !isAllowedImport(specifier))
		.map(({ specifier, index }) => ({
			check: "imports",
			file: path,
			line: lineAt({ text, index }),
			message: `package source imports "${specifier}"; only relative paths, "@/", "@sekhmet/*" and "@std/*" are allowed (no npm:, non-std jsr:, URLs or the repo-root "@~/" alias)`,
		}));
}
