/**
 * What `readWorkspaceFiles` gathers for the readiness checks: the
 * workspace's `.ts`, `.md` and `deno.json` files, and from the dot-directories
 * only the agent docs' markdown in `.claude/`, never an agent's worktree.
 */

import { assertEquals } from "@std/assert";
import { dirname, join } from "@std/path";
import { readWorkspaceFiles } from "./workspace-files.ts";

/**
 * Writes each file under a fresh temporary root, by repo-relative POSIX
 * path, and returns the root.
 */
async function repoWith(paths: readonly string[]): Promise<string> {
	const root = await Deno.makeTempDir();
	for (const path of paths) {
		const file = join(root, ...path.split("/"));
		await Deno.mkdir(dirname(file), { recursive: true });
		await Deno.writeTextFile(file, path);
	}
	return root;
}

Deno.test("readWorkspaceFiles reads the .claude docs' markdown and nothing else in a dot-directory", async () => {
	// Given: a repo with workspace files, agent docs, an agent worktree and
	// other dot-directories
	const read = [
		"deno.json",
		"README.md",
		"packages/enum/mod.ts",
		".claude/CLAUDE.md",
		".claude/rules/lessons.md",
	];
	const unread = [
		".claude/settings.json",
		".claude/hooks/gate.ts",
		".claude/worktrees/agent/README.md",
		".claude/worktrees/agent/packages/enum/mod.ts",
		".scratch/notes.md",
		".git/info/notes.md",
		"packages/enum/.cache/notes.md",
	];
	const root = await repoWith([...read, ...unread]);

	try {
		// When: gathering the workspace files
		const files = await readWorkspaceFiles(root);

		// Then: exactly the workspace files and the .claude markdown are read
		assertEquals(
			[...files.keys()].sort(),
			[...read].sort(),
			"only workspace files and .claude markdown outside worktrees should be read",
		);
	} finally {
		await Deno.remove(root, { recursive: true });
	}
});
