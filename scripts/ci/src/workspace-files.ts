// deno-coverage-ignore-file
import { join, relative, SEPARATOR } from "@std/path";

/** Directories never read anywhere, besides dot-directories. */
const SKIPPED_DIRS = new Set(["node_modules"]);
/**
 * Root directories never read: the report `deno test --coverage` writes, and
 * the gitignored scratch in `playground/`.
 */
const SKIPPED_ROOT_DIRS = new Set(["coverage", "playground"]);

/**
 * The one root dot-directory read: the checked-in agent docs, for their
 * markdown only, so the readiness checks see them (#351).
 */
const AGENT_DOCS_DIR = ".claude";

/**
 * The agent checkouts of the repo inside {@linkcode AGENT_DOCS_DIR}, never
 * read.
 */
const AGENT_WORKTREES_DIR = "worktrees";

/**
 * Which files a directory's walk reads: the workspace's (`.ts`, `.md` and
 * `deno.json`), or markdown alone.
 */
type Reading = "workspace" | "markdown";

/** Whether a walk of the given {@linkcode Reading} reads a file. */
function isRead({
	name,
	reading,
}: {
	name: string;
	reading: Reading;
}): boolean {
	if (name.endsWith(".md")) return true;
	if (reading === "markdown") return false;
	return name.endsWith(".ts") || name === "deno.json";
}

/**
 * Reads every `.ts` file, `.md` file and `deno.json` under a root, keyed by
 * repo-relative POSIX path: the input the pure readiness and coverage code
 * takes. Dot-directories (`.git`, `.scratch`), `node_modules` and the root
 * `coverage/` and `playground/` are skipped, except the root `.claude/`,
 * whose `.md` files are read, all but those in its `worktrees/`.
 *
 * @param root - Absolute path of the repo root
 * @returns The files' texts by path
 */
export async function readWorkspaceFiles(
	root: string,
): Promise<Map<string, string>> {
	const files = new Map<string, string>();
	const agentDocs = join(root, AGENT_DOCS_DIR);
	const visit = async ({
		dir,
		reading,
	}: {
		dir: string;
		reading: Reading;
	}): Promise<void> => {
		for await (const entry of Deno.readDir(dir)) {
			const path = join(dir, entry.name);
			if (entry.isDirectory) {
				if (path === agentDocs) {
					await visit({ dir: path, reading: "markdown" });
					continue;
				}
				const skipped =
					entry.name.startsWith(".") ||
					SKIPPED_DIRS.has(entry.name) ||
					(dir === root && SKIPPED_ROOT_DIRS.has(entry.name)) ||
					(dir === agentDocs && entry.name === AGENT_WORKTREES_DIR);
				if (!skipped) {
					await visit({ dir: path, reading });
				}
			} else if (entry.isFile && isRead({ name: entry.name, reading })) {
				const key = relative(root, path).split(SEPARATOR).join("/");
				files.set(key, await Deno.readTextFile(path));
			}
		}
	};
	await visit({ dir: root, reading: "workspace" });
	return files;
}
