import { relative } from "@std/path/posix";
import type { Finding } from "./finding.ts";
import { ROOT_MANIFEST } from "./readiness.ts";
import { lineOfKey, type Member, memberPath } from "./workspace.ts";

const DIAGNOSTIC = /^error\[([\w-]+)\]: (.+)$/;
const LOCATION = /^\s*-->\s+(.+):(\d+):\d+$/;
const SUMMARY = /^error: Found \d+ documentation lint errors?\.$/;
const FILE_URL = /file:\/\/\/[^\s"'`]+/;

/**
 * The `deno doc --lint` arguments that lint every given member over its
 * export set, which is what JSR documents, in one run from the repo root.
 *
 * One run sees the whole workspace, so a type a package borrows from a
 * sibling (`Enum` in `@sekhmet/vow`) resolves to that sibling's export, as
 * it does on JSR, and only a type no entrypoint exports is a
 * `private-type-ref`.
 */
export function docLintArgs(members: readonly Member[]): string[] {
	const entrypoints = members.flatMap((member) => {
		return Object.values(member.manifest.exports).map((path) => {
			return memberPath({ member, path });
		});
	});
	return ["doc", "--lint", ...new Set(entrypoints)];
}

/**
 * Turns the output of one `deno doc --lint` run over the workspace (run with
 * `NO_COLOR` from the repo root) into findings at repo-relative paths. Each
 * diagnostic becomes a `doc-lint` finding at its source line, which places
 * it in its package, and its message carries the lint code, e.g.
 * `private-type-ref: public type 'Enum' references private type 'Struct'`.
 *
 * Any other error (a missing module, a crash) becomes a finding on the
 * manifest of the member whose file it names, or on the root `deno.json`
 * when it names none, so a failed run never passes silently.
 */
export function parseDocLint({
	members,
	output,
	success,
	repoRoot,
}: {
	members: readonly Member[];
	output: string;
	success: boolean;
	repoRoot: string;
}): Finding[] {
	const findings: Finding[] = [];
	const lines = output.split("\n");

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const diagnostic = DIAGNOSTIC.exec(line);
		if (diagnostic) {
			const [, code, message] = diagnostic;
			findings.push(
				diagnosticFinding({
					message: `${code}: ${message}`,
					location: lines[i + 1] ?? "",
					repoRoot,
				}),
			);
		} else if (line.startsWith("error:") && !SUMMARY.test(line)) {
			const owner = ownerNamedIn({ members, line, repoRoot });
			findings.push({
				...atManifest(owner),
				message: `deno doc --lint failed${owner === undefined ? "" : ` for ${memberName(owner)}`}: ${line.slice("error:".length).trim()}`,
			});
		}
	}

	if (!success && findings.length === 0) {
		findings.push({
			...atManifest(undefined),
			message: `deno doc --lint failed without a diagnostic: ${output.trim().slice(0, 500)}`,
		});
	}
	return findings;
}

/**
 * The finding for one diagnostic: at the file and line its `-->` location
 * names, or on the root manifest when it has none.
 */
function diagnosticFinding({
	message,
	location,
	repoRoot,
}: {
	message: string;
	location: string;
	repoRoot: string;
}): Finding {
	const [, path, lineNumber] = LOCATION.exec(location) ?? [];
	if (path === undefined || lineNumber === undefined) {
		return { ...atManifest(undefined), message };
	}
	return {
		check: "doc-lint",
		file: repoPath({ repoRoot, path }),
		line: Number(lineNumber),
		message,
	};
}

/**
 * Where a finding with no source line goes: the `exports` line of a
 * member's manifest, or the root `deno.json`.
 */
function atManifest(
	member: Member | undefined,
): Pick<Finding, "check" | "file" | "line"> {
	if (member === undefined) return { check: "doc-lint", file: ROOT_MANIFEST };
	const line = lineOfKey({ text: member.manifestText, key: "exports" });
	return {
		check: "doc-lint",
		file: member.manifestPath,
		...(line === undefined ? {} : { line }),
	};
}

/**
 * The member whose directory holds the first `file:` URL a line names (the
 * deepest, should members nest), if any.
 */
function ownerNamedIn({
	members,
	line,
	repoRoot,
}: {
	members: readonly Member[];
	line: string;
	repoRoot: string;
}): Member | undefined {
	const named = FILE_URL.exec(line)?.[0];
	if (named === undefined) return undefined;
	const file = repoPath({ repoRoot, path: named });
	let owner: Member | undefined;
	for (const member of members) {
		const holds = file.startsWith(`${member.dir}/`);
		if (holds && member.dir.length > (owner?.dir.length ?? -1)) owner = member;
	}
	return owner;
}

function memberName(member: Member): string {
	return member.manifest.name ?? member.dir;
}

/** A path or `file:` URL from `deno doc`, relative to the repo root. */
function repoPath({
	repoRoot,
	path,
}: {
	repoRoot: string;
	path: string;
}): string {
	const absolute = path.startsWith("file://")
		? decodeURIComponent(new URL(path).pathname)
		: path;
	return relative(repoRoot, absolute);
}
