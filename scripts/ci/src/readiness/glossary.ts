/**
 * The `glossary` check: every package keeps its ubiquitous language in
 * `docs/glossary.md`.
 *
 * @module
 */

import type { Finding } from "./finding.ts";
import { type Member, memberPath, type WorkspaceFiles } from "./workspace.ts";

/** Where a package's glossary lives, relative to the package. */
export const GLOSSARY = "docs/glossary.md";

/**
 * A package has a {@linkcode GLOSSARY}: the terms of its ubiquitous
 * language, a `kind: reference` page of its docs.
 */
export function checkGlossary({
	member,
	files,
}: {
	member: Member;
	files: WorkspaceFiles;
}): Finding[] {
	const file = memberPath({ member, path: GLOSSARY });
	if (files.has(file)) return [];
	const name = member.manifest.name ?? member.dir;
	return [
		{
			check: "glossary",
			file,
			message: `package ${name} has no ${GLOSSARY}; add one (\`kind: reference\`) that defines the terms of its ubiquitous language`,
		},
	];
}
