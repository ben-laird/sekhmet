/**
 * The `test-forms` check: a test imports the forms its location hands out.
 * A package test outside a `mini/` directory is a main test and imports no
 * mini form; one inside is a mini test and imports no main form of a split
 * feature. A test in the workspace's root `tests/` is a main test of the
 * packages' public exports. No test renames a sekhmet import to dodge a
 * clash.
 *
 * Today's failures are ratcheted per file (`ratcheted.ts`); after fixing
 * some, lower the record with `deno task readiness:ratchet`.
 *
 * @module
 */

import { dirname, join, normalize } from "@std/path/posix";
import type { Finding } from "./finding.ts";
import { importDeclarations } from "./imports.ts";
import { lineAt, type SourceViews } from "./source.ts";
import { parseSekhmetSpecifier } from "./specifiers.ts";
import { type Member, memberPath } from "./workspace.ts";

/**
 * Where a test lives, which decides the forms it may import:
 *
 * - `package`: in a package (`owner`), its `tests/` included; a test inside
 *   a `mini/` directory is a mini test, any other a main test
 * - `workspace`: in the root `tests/` member, whose cross-package tests are
 *   main tests that import only `@sekhmet/*` exports
 */
export type TestSuite =
	| { kind: "package"; owner: Member }
	| { kind: "workspace" };
// {}

const SEKHMET_SPECIFIER = /^(?:jsr:)?@sekhmet\//;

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
 * export, a package's `@/` path, a relative path, or a `@~/` repo path.
 * Any other specifier (`@std/*`, `npm:`), or a path outside every package,
 * is not a sekhmet import.
 */
export function resolveImport({
	specifier,
	from,
	suite,
	packages,
}: {
	specifier: string;
	from: string;
	suite: TestSuite;
	packages: readonly Member[];
}): ImportTarget | undefined {
	if (SEKHMET_SPECIFIER.test(specifier)) {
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
	const repoPath = localRepoPath({ specifier, from, suite });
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
 * A test imports the forms its {@linkcode TestSuite} hands out: a main test
 * no mini form, a mini test no main form of a split feature, a workspace
 * test nothing but `@sekhmet/*` exports, and none a renamed sekhmet import
 * (`Ok as MiniOk`).
 *
 * A test of the main/mini boundary (`fromMini`, say) reaches the other form
 * through a namespace-only import, under any name: `import * as mini` in a
 * main test, `import * as main` in a mini one. A named import of the other
 * form is reported. Test tooling gets no exemption: a mini test imports
 * `@sekhmet/matrix/mini` and the mini panic runtime, not their main roots.
 */
export function checkTestForms({
	path,
	text,
	views,
	suite,
	packages,
}: {
	path: string;
	text: string;
	views: SourceViews;
	suite: TestSuite;
	packages: readonly Member[];
}): Finding[] {
	const isMiniTest =
		suite.kind === "package" &&
		hasSegment({
			path: packagePath({ member: suite.owner, repoPath: path }),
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
		const target = resolveImport({ specifier, from: path, suite, packages });
		if (target === undefined) continue;
		const namespaceOnly =
			declaration.namespace !== undefined && declaration.names.length === 0;

		if (!isMiniTest && isMiniForm(target) && !namespaceOnly) {
			report({
				index: declaration.index,
				message: `a main test imports the mini form "${specifier}"; import the main form, or, to test the main/mini boundary, the mini module as a namespace (\`import * as mini\`)`,
			});
		}
		if (suite.kind === "workspace" && !SEKHMET_SPECIFIER.test(specifier)) {
			const name = target.member.manifest.name ?? target.member.dir;
			report({
				index: declaration.index,
				message: `a workspace test imports "${specifier}" from inside ${name}; import one of its @sekhmet/* exports`,
			});
		}
		if (isMiniTest && isSplitMainForm(target) && !namespaceOnly) {
			report({
				index: declaration.index,
				message: `a mini test imports the main form "${specifier}"; import the mini form, or, to test the main/mini boundary, the main module as a namespace (\`import * as main\`)`,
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
 * The repo path a local specifier names: `@/` from a package test's
 * package, `@~/` from the repo root, or relative to the importing file.
 */
function localRepoPath({
	specifier,
	from,
	suite,
}: {
	specifier: string;
	from: string;
	suite: TestSuite;
}): string | undefined {
	if (specifier.startsWith("@/")) {
		if (suite.kind !== "package") return undefined;
		return join(suite.owner.dir, specifier.slice(2));
	}
	if (specifier.startsWith("@~/")) return specifier.slice(3);
	if (specifier.startsWith("./") || specifier.startsWith("../")) {
		return join(dirname(from), specifier);
	}
	return undefined;
}
