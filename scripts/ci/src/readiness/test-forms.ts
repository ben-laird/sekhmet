/**
 * The `test-forms` check: a package test imports the forms its location
 * hands out. A test outside a `mini/` directory is a main test and imports
 * no mini form; a test in one is a mini test and imports no main form of a
 * split feature; and no test renames a sekhmet import to dodge a clash.
 *
 * @module
 */

import { dirname, join, normalize } from "@std/path/posix";
import type { Finding } from "./finding.ts";
import { importDeclarations } from "./imports.ts";
import { lineAt, type SourceViews } from "./source.ts";
import { parseSekhmetSpecifier } from "./specifiers.ts";
import { type Member, memberPath } from "./workspace.ts";

/** What a sekhmet import specifier resolves to. */
export interface ImportTarget {
	/** The package it is in */
	member: Member;
	/** Its export subpath (`.`, `./option/mini`), when it is an export */
	exportKey?: string;
	/** Its path within the package, when known (`src/option/mini/mod.ts`) */
	path?: string;
}

/**
 * Resolves a specifier to a workspace package's module: a `@sekhmet/*`
 * export, a package-local `@/` path, a relative path, or a `@~/` repo path.
 * Any other specifier (`@std/*`, `npm:`) is not a sekhmet import.
 */
export function resolveImport({
	specifier,
	from,
	owner,
	packages,
}: {
	specifier: string;
	from: string;
	owner: Member;
	packages: readonly Member[];
}): ImportTarget | undefined {
	if (/^(?:jsr:)?@sekhmet\//.test(specifier)) {
		const { packageName, exportKey } = parseSekhmetSpecifier(
			specifier.replace(/^jsr:/, ""),
		);
		const member = packages.find((m) => m.manifest.name === packageName);
		if (member === undefined) return undefined;
		const target = member.manifest.exports[exportKey];
		if (target === undefined) return { member, exportKey };
		const repoPath = memberPath({ member, path: target });
		return { member, exportKey, path: packagePath({ member, repoPath }) };
	}
	const repoPath = localRepoPath({ specifier, from, owner });
	if (repoPath === undefined) return undefined;
	const normalized = normalize(repoPath);
	const member = packages.find((m) => normalized.startsWith(`${m.dir}/`));
	if (member === undefined) return undefined;
	const exportKey = Object.entries(member.manifest.exports).find(
		([, target]) => memberPath({ member, path: target }) === normalized,
	)?.[0];
	return {
		member,
		...(exportKey === undefined ? {} : { exportKey }),
		path: packagePath({ member, repoPath: normalized }),
	};
}

/**
 * Whether a target is a mini form: its export subpath or its path has a
 * `mini` segment (`@sekhmet/enum/option/mini`, `src/option/mini/core.ts`).
 */
export function isMiniForm(target: ImportTarget): boolean {
	return (
		hasSegment({ path: target.exportKey, segment: "mini" }) ||
		hasSegment({ path: target.path, segment: "mini" })
	);
}

/**
 * Whether a target is the main form of a split feature: an export with a
 * `/mini` sibling (`@sekhmet/enum/option`, `@sekhmet/vow`), or a module
 * under a `main/` directory.
 */
export function isSplitMainForm(target: ImportTarget): boolean {
	const { exportKey, member } = target;
	if (exportKey !== undefined && !isMiniForm(target)) {
		const mini = exportKey === "." ? "./mini" : `${exportKey}/mini`;
		if (mini in member.manifest.exports) return true;
	}
	return hasSegment({ path: target.path, segment: "main" });
}

/**
 * A package test imports the forms its location hands out: outside a
 * `mini/` directory, no mini form (a namespace import, `* as mini`, is
 * allowed, for a test of the main/mini boundary such as `fromMini`); in
 * one, no main form of a split feature; and nowhere a renamed sekhmet
 * import (`Ok as MiniOk`).
 */
export function checkTestForms({
	path,
	text,
	views,
	owner,
	packages,
}: {
	path: string;
	text: string;
	views: SourceViews;
	owner: Member;
	packages: readonly Member[];
}): Finding[] {
	const isMiniTest = hasSegment({
		path: packagePath({ member: owner, repoPath: path }),
		segment: "mini",
	});
	const findings: Finding[] = [];
	const report = ({
		index,
		message,
	}: {
		index: number;
		message: string;
	}): void => {
		findings.push({
			check: "test-forms",
			file: path,
			line: lineAt({ text, index }),
			message,
		});
	};

	for (const declaration of importDeclarations(views)) {
		const { specifier } = declaration;
		const target = resolveImport({ specifier, from: path, owner, packages });
		if (target === undefined) continue;
		const namespaceOnly =
			declaration.namespace !== undefined && declaration.names.length === 0;

		if (!isMiniTest && isMiniForm(target) && !namespaceOnly) {
			report({
				index: declaration.index,
				message: `a main test imports the mini form "${specifier}"; import the main form, or, to test the main/mini boundary, the mini module as a namespace (\`import * as mini\`)`,
			});
		}
		if (isMiniTest && isSplitMainForm(target)) {
			report({
				index: declaration.index,
				message: `a mini test imports the main form "${specifier}"; import the mini form`,
			});
		}
		for (const name of declaration.names) {
			if (name.local === name.imported) continue;
			report({
				index: name.index,
				message: `imports ${name.imported} as ${name.local} from "${specifier}"; import it under its own name, and reach a clashing form through a namespace import`,
			});
		}
	}
	return findings;
}

/** A repo-relative path, relative to its package's directory. */
function packagePath({
	member,
	repoPath,
}: {
	member: Member;
	repoPath: string;
}): string {
	return repoPath.slice(member.dir.length + 1);
}

function hasSegment({
	path,
	segment,
}: {
	path: string | undefined;
	segment: string;
}): boolean {
	return path?.split("/").includes(segment) ?? false;
}

/**
 * The repo path a package-local specifier names: `@/` from the package,
 * `@~/` from the repo root, or relative to the importing file.
 */
function localRepoPath({
	specifier,
	from,
	owner,
}: {
	specifier: string;
	from: string;
	owner: Member;
}): string | undefined {
	if (specifier.startsWith("@/")) return join(owner.dir, specifier.slice(2));
	if (specifier.startsWith("@~/")) return specifier.slice(3);
	if (specifier.startsWith("./") || specifier.startsWith("../")) {
		return join(dirname(from), specifier);
	}
	return undefined;
}
