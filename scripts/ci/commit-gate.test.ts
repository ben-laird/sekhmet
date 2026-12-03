import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { dirname, fromFileUrl, join } from "@std/path";
import { installHooks } from "./hooks.ts";
import {
	git,
	greenMarkerPath,
	hooksPath,
	readGateHooks,
	sharedHooksDir,
	stagedTree,
} from "./src/git.ts";
import type { Result } from "./src/green-run.ts";
import { shimScript } from "./src/hooks.ts";

const COMMIT_GATE = fromFileUrl(new URL("./commit-gate.ts", import.meta.url));

function unwrap<T>(result: Result<T>): T {
	if (!result.ok) throw new Error(result.error);
	return result.value;
}

async function run(cwd: string, ...args: string[]): Promise<string> {
	return unwrap(await git({ args, cwd }));
}

/** A path in this checkout, relative to its top level. */
function checkoutPath(path: string): string {
	return fromFileUrl(new URL(`../../${path}`, import.meta.url));
}

/** This checkout's `.githooks/pre-commit`, pointed at its `commit-gate.ts`. */
async function preCommitHook(): Promise<string> {
	const hook = await Deno.readTextFile(checkoutPath(".githooks/pre-commit"));
	return hook.replace(
		"$(git rev-parse --show-toplevel)/scripts/ci/commit-gate.ts",
		COMMIT_GATE,
	);
}

/**
 * A repository with one commit that carries this checkout's `biome.json` and
 * its `.githooks/`, not turned on yet. The repository is `repo/` in a temp dir
 * whose other entries are free for linked worktrees.
 *
 * Automatic maintenance is off: `git commit` and `git merge` otherwise leave a
 * detached `git maintenance run --auto` behind, whose repack can write into
 * the repository while the cleanup removes it (#132).
 */
async function withRepo(test: (dir: string) => Promise<void>): Promise<void> {
	const parent = await Deno.realPath(
		await Deno.makeTempDir({ prefix: "ci-commit-gate-test-" }),
	);
	const dir = join(parent, "repo");
	try {
		await Deno.mkdir(dir);
		await run(dir, "init", "--quiet", "--initial-branch=main");
		await run(dir, "config", "user.name", "Test");
		await run(dir, "config", "user.email", "test@example.com");
		await run(dir, "config", "commit.gpgsign", "false");
		await run(dir, "config", "maintenance.auto", "false");
		await Deno.writeTextFile(join(dir, "a.ts"), "export const a = 1;\n");
		await Deno.writeTextFile(join(dir, ".gitignore"), "/playground/\n");
		await Deno.copyFile(checkoutPath("biome.json"), join(dir, "biome.json"));
		const hooks = join(dir, ".githooks");
		await Deno.mkdir(hooks);
		await Deno.writeTextFile(join(hooks, "pre-commit"), await preCommitHook(), {
			mode: 0o755,
		});
		await Deno.copyFile(
			checkoutPath(".githooks/pre-merge-commit"),
			join(hooks, "pre-merge-commit"),
		);
		await Deno.chmod(join(hooks, "pre-merge-commit"), 0o755);
		await run(dir, "add", ".");
		await run(dir, "commit", "--quiet", "--no-verify", "-m", "init");
		await test(dir);
	} finally {
		await Deno.remove(parent, { recursive: true });
	}
}

/**
 * {@linkcode withRepo}'s repository with the commit gate turned on by
 * {@linkcode installHooks}, as `deno task hooks` does.
 */
async function withGatedRepo(
	test: (dir: string) => Promise<void>,
): Promise<void> {
	await withRepo(async (dir) => {
		unwrap(await installHooks({ cwd: dir }));
		await test(dir);
	});
}

/** Adds a linked worktree beside the repository, on a new branch. */
async function addWorktree({
	dir,
	name,
	from,
}: {
	dir: string;
	name: string;
	from: string;
}): Promise<string> {
	const worktree = join(dir, "..", name);
	await run(dir, "worktree", "add", "--quiet", "-b", name, worktree, from);
	return worktree;
}

/** Commits a branch off main that drops `.githooks/`: an ungated branch. */
async function ungatedBranch(dir: string): Promise<void> {
	await run(dir, "switch", "--quiet", "-c", "ungated");
	await run(dir, "rm", "--quiet", "-r", ".githooks");
	await run(dir, "commit", "--quiet", "--no-verify", "-m", "drop hooks");
	await run(dir, "switch", "--quiet", "main");
}

/** Stages a code change to `a.ts` in a worktree. */
async function stageCodeChange(worktree: string): Promise<void> {
	await Deno.writeTextFile(join(worktree, "a.ts"), "export const a = 9;\n");
	await run(worktree, "add", "a.ts");
}

/** Records a green run for the staged tree, as a passing gate would. */
async function markGreen(dir: string): Promise<void> {
	const path = unwrap(await greenMarkerPath({ cwd: dir }));
	const tree = unwrap(await stagedTree({ cwd: dir }));
	await Deno.writeTextFile(path, `${tree}\n`);
}

async function head(dir: string): Promise<string> {
	return (await run(dir, "rev-parse", "HEAD")).trim();
}

Deno.test("the pre-commit hook refuses a code commit with no green run, and lets it through once the staged tree is green", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a staged code change, with a green run for an older tree
		await markGreen(dir);
		await Deno.writeTextFile(join(dir, "a.ts"), "export const a = 2;\n");
		await run(dir, "add", "a.ts");
		const before = await head(dir);

		// When: committing it, then committing again after a green run
		const refused = await git({ args: ["commit", "-m", "x"], cwd: dir });
		const afterRefusal = await head(dir);
		await markGreen(dir);
		const accepted = await git({ args: ["commit", "-m", "x"], cwd: dir });

		// Then: the first is refused, naming the staged tree; the second lands
		assertEquals(refused.ok, false);

		assert(
			!refused.ok && refused.error.includes("has no green `deno task ci` run"),
		);

		assertEquals(afterRefusal, before);

		assertEquals(accepted.ok, true);

		assert((await head(dir)) !== before);
	});
});

Deno.test("the pre-commit hook lets a markdown-only commit through without a green run", async () => {
	await withGatedRepo(async (dir) => {
		// Given: only a markdown file staged, and no green run
		await Deno.writeTextFile(join(dir, "README.md"), "# Notes\n");
		await run(dir, "add", "README.md");

		// When: committing it
		const committed = await git({ args: ["commit", "-m", "docs"], cwd: dir });

		// Then: it lands
		assertEquals(committed.ok, true);
	});
});

/** A dv Record whose frontmatter names a package in the given quotes. */
function dvRecord(quote: "'" | '"'): string {
	return `---\ntype: feat\npackages:\n  - ${quote}@sekhmet/job${quote}\n---\n\nStructure JobEvent like Option\n`;
}

/** A dv Record as CI's Biome check refuses it (#207). */
const BAD_RECORD = dvRecord("'");

/** The same Record as Biome formats it. */
const GOOD_RECORD = dvRecord('"');

/** A register whose last row is not padded, as CI refuses it (#238). */
const BAD_TABLE =
	"| Retired     | Use instead |\n| ----------- | ----------- |\n| `constrained` | `joint` |\n";

/** The same register as Biome formats it. */
const GOOD_TABLE =
	"| Retired       | Use instead |\n| ------------- | ----------- |\n| `constrained` | `joint`     |\n";

/** Writes a file, creating its directories. */
async function write({
	dir,
	path,
	text,
}: {
	dir: string;
	path: string;
	text: string;
}): Promise<void> {
	const file = join(dir, path);
	await Deno.mkdir(dirname(file), { recursive: true });
	await Deno.writeTextFile(file, text);
}

/** Writes a file and stages it. */
async function stage({
	dir,
	path,
	text,
}: {
	dir: string;
	path: string;
	text: string;
}): Promise<void> {
	await write({ dir, path, text });
	await run(dir, "add", "--", path);
}

/** Commits what is staged, through the hooks. */
async function commit(dir: string): Promise<Result<string>> {
	return await git({ args: ["commit", "-m", "docs"], cwd: dir });
}

/** Commits files past the hooks: the history a test starts from. */
async function committed({
	dir,
	path,
	text,
}: {
	dir: string;
	path: string;
	text: string;
}): Promise<void> {
	await stage({ dir, path, text });
	await run(dir, "commit", "--quiet", "--no-verify", "-m", "setup");
}

/** Panics unless the hook refused the commit; returns what it printed. */
function refusal(result: Result<string>): string {
	if (result.ok) throw new Error("the commit should have been refused");
	return result.error;
}

Deno.test("the pre-commit hook refuses an exempt commit whose staged markdown is badly formatted, and lets it through once formatted", async (t) => {
	const cases = [
		{
			name: "a dv Record's single-quoted frontmatter (#207)",
			path: ".dv/records/smart-scorpions-freeze.md",
			bad: BAD_RECORD,
			good: GOOD_RECORD,
		},
		{
			name: "an unpadded table row in a dot directory (#238)",
			path: ".claude/rules/legacy.md",
			bad: BAD_TABLE,
			good: GOOD_TABLE,
		},
		{
			name: "a path the shell would split",
			path: "docs/it's a guide.md",
			bad: BAD_TABLE,
			good: GOOD_TABLE,
		},
	];
	for (const { name, path, bad, good } of cases) {
		await t.step(name, async () => {
			await withGatedRepo(async (dir) => {
				// Given: only the badly formatted file staged, and no green run
				await stage({ dir, path, text: bad });
				const before = await head(dir);

				// When: committing it, then committing its formatted version
				const refused = await commit(dir);
				const afterRefusal = await head(dir);
				await stage({ dir, path, text: good });
				const accepted = await commit(dir);

				// Then: the first is refused, naming the file and the fix; the
				// second lands without a gate run
				const message = refusal(refused);

				assertStringIncludes(
					message,
					`${path} format`,
					"the refusal should show Biome's finding for the file",
				);

				assertStringIncludes(
					message,
					"run `deno task fmt ",
					"the refusal should name the command that fixes it",
				);

				assert(
					!message.includes("has no green"),
					"the refusal should not ask for a green run",
				);

				assertEquals(afterRefusal, before, "nothing should be committed");

				assert(accepted.ok, "the formatted version should commit");
			});
		});
	}
});

Deno.test("the format check reads what is staged, not the working copy, and leaves both alone", async (t) => {
	/** A file whose staged and working copies differ. */
	const PATH = "guide.md";

	await t.step("a bad staged copy under a good working copy", async () => {
		await withGatedRepo(async (dir) => {
			// Given: the bad version staged, then the file formatted but not staged
			await stage({ dir, path: PATH, text: BAD_TABLE });
			await write({ dir, path: PATH, text: GOOD_TABLE });

			// When: committing
			const result = await commit(dir);

			// Then: it is refused, and both copies are as they were
			assert(!result.ok, "the staged copy should be refused");

			assertEquals(
				await run(dir, "show", `:${PATH}`),
				BAD_TABLE,
				"the staged copy should be untouched",
			);

			assertEquals(
				await Deno.readTextFile(join(dir, PATH)),
				GOOD_TABLE,
				"the working copy should be untouched",
			);
		});
	});

	await t.step("a good staged copy under a bad working copy", async () => {
		await withGatedRepo(async (dir) => {
			// Given: the good version staged, then a badly formatted edit on top
			await stage({ dir, path: PATH, text: GOOD_TABLE });
			await write({ dir, path: PATH, text: BAD_TABLE });

			// When: committing
			const result = await commit(dir);

			// Then: the staged copy lands, and the edit is still there
			assert(result.ok, "the staged copy should commit");

			assertEquals(
				await Deno.readTextFile(join(dir, PATH)),
				BAD_TABLE,
				"the working copy should be untouched",
			);
		});
	});

	await t.step("`git commit <path>`, which commits its own index", async () => {
		await withGatedRepo(async (dir) => {
			// Given: a committed file edited badly but not staged
			await committed({ dir, path: PATH, text: GOOD_TABLE });
			await write({ dir, path: PATH, text: BAD_TABLE });

			// When: committing the path directly
			const result = await git({
				args: ["commit", "-m", "docs", "--", PATH],
				cwd: dir,
			});

			// Then: the copy git is about to commit is what is judged
			assert(!result.ok, "the copy git would commit should be refused");
		});
	});
});

Deno.test("the format check covers only the markdown the commit leaves behind", async (t) => {
	await t.step("a deletion has nothing to check", async () => {
		await withGatedRepo(async (dir) => {
			// Given: a badly formatted file, staged for deletion
			await committed({ dir, path: "old.md", text: BAD_TABLE });
			await run(dir, "rm", "--quiet", "old.md");

			// When: committing the deletion
			const result = await commit(dir);

			// Then: it lands
			assert(result.ok, "a deletion should commit");
		});
	});

	await t.step("a rename is checked at its new path", async () => {
		await withGatedRepo(async (dir) => {
			// Given: a badly formatted file, renamed
			await committed({ dir, path: "old.md", text: BAD_TABLE });
			await run(dir, "mv", "old.md", "new.md");

			// When: committing the rename
			const result = await commit(dir);

			// Then: it is refused over the new path alone
			const message = refusal(result);

			assertStringIncludes(
				message,
				"`deno task fmt new.md`",
				"the fix should name the new path only",
			);
		});
	});

	await t.step("badly formatted markdown already committed", async () => {
		await withGatedRepo(async (dir) => {
			// Given: an untouched bad file in HEAD, and a good one staged
			await committed({ dir, path: "old.md", text: BAD_TABLE });
			await stage({ dir, path: "new.md", text: GOOD_TABLE });

			// When: committing the good one
			const result = await commit(dir);

			// Then: it lands
			assert(result.ok, "an untouched file should not block the commit");
		});
	});

	await t.step("a file biome.json ignores", async () => {
		await withGatedRepo(async (dir) => {
			// Given: only a badly formatted file under the ignored coverage/
			await stage({ dir, path: "coverage/report.md", text: BAD_TABLE });

			// When: committing it
			const result = await commit(dir);

			// Then: it lands, as CI's Biome check would pass
			assert(result.ok, "an ignored file should commit");
		});
	});
});

Deno.test("the format check never passes because Biome could not run", async (t) => {
	await t.step("a broken staged biome.json refuses the commit", async () => {
		await withGatedRepo(async (dir) => {
			// Given: HEAD's biome.json is one Biome refuses, and markdown staged
			await committed({ dir, path: "biome.json", text: '{ "bogus": 1 }\n' });
			await stage({ dir, path: "README.md", text: GOOD_TABLE });

			// When: committing it
			const result = await commit(dir);

			// Then: it is refused, naming the cause and not the formatter
			const message = refusal(result);

			assertStringIncludes(
				message,
				"cannot check the staged markdown's format",
				"the refusal should say the check did not happen",
			);

			assertStringIncludes(
				message,
				"the configuration resulted in errors",
				"the refusal should show what Biome said",
			);

			assert(
				!message.includes("deno task fmt"),
				"the refusal should not blame the formatting",
			);
		});
	});

	await t.step(
		"a gitignored biome.json in scratch is out of reach",
		async () => {
			await withGatedRepo(async (dir) => {
				// Given: a nested root configuration in the gitignored playground/,
				// and good markdown staged
				await write({ dir, path: "playground/x/biome.json", text: "{}\n" });
				await stage({ dir, path: "README.md", text: GOOD_TABLE });

				// When: committing it
				const result = await commit(dir);

				// Then: it lands
				assert(result.ok, "scratch should not stop the check");
			});
		},
	);
});

Deno.test("a linked worktree checks its own staged markdown", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a linked worktree with badly formatted markdown staged
		const worktree = await addWorktree({ dir, name: "feat", from: "main" });
		await stage({ dir: worktree, path: "guide.md", text: BAD_TABLE });

		// When: committing it, then its formatted version
		const refused = await commit(worktree);
		await stage({ dir: worktree, path: "guide.md", text: GOOD_TABLE });
		const accepted = await commit(worktree);

		// Then: only the second lands
		assertStringIncludes(
			refusal(refused),
			"guide.md format",
			"the worktree's staged copy should be refused",
		);

		assert(accepted.ok, "the formatted version should commit");
	});
});

Deno.test("the pre-merge-commit hook checks the markdown of an exempt merge", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a side branch that brings badly formatted markdown
		await run(dir, "switch", "--quiet", "-c", "side");
		await committed({ dir, path: "guide.md", text: BAD_TABLE });
		await run(dir, "switch", "--quiet", "main");

		// When: merging it with a merge commit
		const merged = await git({
			args: ["merge", "--no-ff", "-m", "merge side", "side"],
			cwd: dir,
		});

		// Then: the merge commit is refused
		assertStringIncludes(
			refusal(merged),
			"guide.md format",
			"the merged markdown should be refused",
		);
	});
});

Deno.test("the pre-commit hook refuses a markdown-only commit that edits a runnable code block, and lets prose edits around it through", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a committed doc with prose and a ts block
		const fence = "```";
		const doc = (prose: string, code: string) =>
			`# Guide\n\n${prose}\n\n${fence}ts\n${code}\n${fence}\n`;
		const path = join(dir, "guide.md");
		await Deno.writeTextFile(path, doc("Old prose.", "const a = 1;"));
		await run(dir, "add", "guide.md");
		await run(dir, "commit", "--quiet", "--no-verify", "-m", "guide");

		// When: committing a prose edit, then an edit inside the ts block
		await Deno.writeTextFile(path, doc("New prose.", "const a = 1;"));
		await run(dir, "add", "guide.md");
		const prose = await git({ args: ["commit", "-m", "prose"], cwd: dir });
		await Deno.writeTextFile(path, doc("New prose.", "const a = 2;"));
		await run(dir, "add", "guide.md");
		const code = await git({ args: ["commit", "-m", "code"], cwd: dir });

		// Then: the prose edit lands; the code edit is refused, saying why
		assertEquals(prose.ok, true);

		assertEquals(code.ok, false);

		assert(
			!code.ok &&
				code.error.includes(
					"the change to guide.md touches code blocks that `deno test --doc` runs",
				),
		);
	});
});

Deno.test("the hook judges the index git commits, so `git commit -a` needs a green run for the tree it stages", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a green run for the staged tree, then an unstaged edit
		await markGreen(dir);
		await Deno.writeTextFile(join(dir, "a.ts"), "export const a = 3;\n");

		// When: committing everything with -a
		const committed = await git({ args: ["commit", "-am", "x"], cwd: dir });

		// Then: it is refused: the tree -a commits never had a green run
		assertEquals(committed.ok, false);
	});
});

Deno.test("the pre-merge-commit hook refuses an ungated merge, leaving it staged to gate and commit", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a side branch with a code change, merged with --no-ff
		await run(dir, "switch", "--quiet", "-c", "side");
		await Deno.writeTextFile(join(dir, "b.ts"), "export const b = 1;\n");
		await run(dir, "add", "b.ts");
		await run(dir, "commit", "--quiet", "--no-verify", "-m", "side");
		await run(dir, "switch", "--quiet", "main");
		const before = await head(dir);

		// When: merging with no green run, then gating the staged merge and
		// committing it
		const merged = await git({
			args: ["merge", "--no-ff", "-m", "merge side", "side"],
			cwd: dir,
		});
		const afterRefusal = await head(dir);
		await markGreen(dir);
		const committed = await git({ args: ["commit", "--no-edit"], cwd: dir });

		// Then: the merge commit is refused with merge guidance; once the
		// staged merge is green, `git commit` makes the merge commit
		assertEquals(merged.ok, false);

		assert(!merged.ok && merged.error.includes("the merge is staged"));

		assertEquals(afterRefusal, before);

		assertEquals(committed.ok, true);
		const parents = (await run(dir, "rev-list", "--parents", "-n1", "HEAD"))
			.trim()
			.split(" ");

		assertEquals(parents.length, 3);
	});
});

Deno.test("a linked worktree on a branch with .githooks/ runs its own gate", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a linked worktree on a gated branch, with a code change staged
		const worktree = await addWorktree({ dir, name: "feat", from: "main" });
		await stageCodeChange(worktree);

		// When: committing it with no green run, then after one
		const refused = await git({ args: ["commit", "-m", "x"], cwd: worktree });
		await markGreen(worktree);
		const accepted = await git({ args: ["commit", "-m", "x"], cwd: worktree });

		// Then: the gate refuses, then lets it through
		assertEquals(refused.ok, false);

		assert(
			!refused.ok && refused.error.includes("has no green `deno task ci` run"),
		);

		assertEquals(accepted.ok, true);
	});
});

Deno.test("a linked worktree on a branch without .githooks/ is not gated", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a linked worktree on a branch that has no .githooks/
		await ungatedBranch(dir);
		const worktree = await addWorktree({ dir, name: "wt", from: "ungated" });
		await stageCodeChange(worktree);

		// When: committing a code change with no green run
		const committed = await git({
			args: ["commit", "-m", "x"],
			cwd: worktree,
		});

		// Then: it lands
		assertEquals(committed.ok, true);
	});
});

Deno.test("deno task hooks unsets an absolutized core.hooksPath, so a worktree runs its own gate whatever the main checkout has out", async () => {
	await withRepo(async (dir) => {
		// Given: the absolutized old setting, the main checkout on an ungated
		// branch (whose hooks that setup ran everywhere), and a worktree on a
		// gated branch
		await run(dir, "config", "core.hooksPath", join(dir, ".githooks"));
		await ungatedBranch(dir);
		await run(dir, "switch", "--quiet", "ungated");
		const worktree = await addWorktree({ dir, name: "feat", from: "main" });
		await stageCodeChange(worktree);

		// When: turning the gate on, and committing in the worktree with no
		// green run
		unwrap(await installHooks({ cwd: dir }));
		const refused = await git({ args: ["commit", "-m", "x"], cwd: worktree });

		// Then: core.hooksPath is gone and the worktree's gate refuses
		assertEquals(await hooksPath({ cwd: dir }), undefined);

		assertEquals(refused.ok, false);
	});
});

Deno.test("deno task hooks is idempotent, and refuses to replace a hook it did not install or a foreign core.hooksPath", async () => {
	await withGatedRepo(async (dir) => {
		// Given: a gated repository whose shims are installed
		const hooksDir = unwrap(await sharedHooksDir({ cwd: dir }));

		// When: rerunning, then with a foreign pre-merge-commit, then with a
		// foreign core.hooksPath
		const again = await installHooks({ cwd: dir });
		await Deno.writeTextFile(
			join(hooksDir, "pre-merge-commit"),
			"#!/bin/sh\nmine\n",
		);
		const foreignHook = await installHooks({ cwd: dir });
		const foreignHookText = await Deno.readTextFile(
			join(hooksDir, "pre-merge-commit"),
		);
		await Deno.writeTextFile(
			join(hooksDir, "pre-merge-commit"),
			shimScript("pre-merge-commit"),
		);
		await run(dir, "config", "core.hooksPath", ".husky");
		const foreignPath = await installHooks({ cwd: dir });

		// Then: the rerun changes nothing; each refusal names its cause and
		// leaves the owner's hook and setting alone
		assertEquals(again.ok, true);

		assert(again.ok && again.value.every((line) => line.endsWith("current")));

		assert(!foreignHook.ok && foreignHook.error.includes("pre-merge-commit"));

		assertEquals(foreignHookText, "#!/bin/sh\nmine\n");

		assert(!foreignPath.ok && foreignPath.error.includes(".husky"));

		assertEquals(await hooksPath({ cwd: dir }), ".husky");
		const hooks = unwrap(await readGateHooks(hooksDir));

		assertEquals(hooks["pre-commit"], shimScript("pre-commit"));
	});
});
