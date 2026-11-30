// deno-coverage-ignore-file
/**
 * The I/O edge of `staged-format.ts`: checks out the index into a temp
 * directory and runs the pinned Biome over the staged markdown there.
 *
 * The temp checkout holds what CI will check out: the staged copies and the
 * staged `biome.json`, and no untracked or ignored file. So the working tree
 * is neither read nor changed, and a `biome.json` in gitignored scratch, which
 * can make Biome refuse to run in the worktree, is not there.
 *
 * @module
 */
import { fromFileUrl } from "@std/path";
import { biomeCheckoutCommand } from "./biome.ts";
import { checkoutIndex, indexedPaths } from "./git.ts";
import type { Result } from "./green-run.ts";
import { type BiomeRun, formatRefusal, notChecked } from "./staged-format.ts";

/** This checkout's `deno.json`, which pins Biome. */
const DENO_CONFIG = fromFileUrl(new URL("../../../deno.json", import.meta.url));

/**
 * How long Biome may take: it needs milliseconds, or some seconds when the
 * npm package has to be fetched first.
 */
const BIOME_TIMEOUT_MS = 60_000;

/**
 * Checks the format of the staged markdown of a commit the gate exempts.
 *
 * @param options.paths - The staged paths, deleted ones included
 * @returns Why the commit is refused, or `undefined` when it goes ahead
 */
export async function stagedFormatRefusal({
	paths,
}: {
	paths: readonly string[];
}): Promise<string | undefined> {
	const indexed = await indexedPaths();
	if (!indexed.ok) return notChecked(indexed.error);
	const inIndex = new Set(indexed.value);
	const present = paths.filter((path) => inIndex.has(path));
	if (present.length === 0) return undefined;

	const run = await withTempDir((checkout) => {
		return runBiome({ checkout, paths: present });
	});
	if (!run.ok) return notChecked(run.error);
	return formatRefusal({ run: run.value, paths: present });
}

async function runBiome({
	checkout,
	paths,
}: {
	checkout: string;
	paths: readonly string[];
}): Promise<Result<BiomeRun>> {
	const checkedOut = await checkoutIndex({ dir: checkout });
	if (!checkedOut.ok) return checkedOut;
	const { program, args = [] } = biomeCheckoutCommand({
		checkout,
		denoConfig: DENO_CONFIG,
		paths,
	});
	const signal = AbortSignal.timeout(BIOME_TIMEOUT_MS);
	const { code, stdout, stderr } = await new Deno.Command(program, {
		args: [...args],
		cwd: checkout,
		stdin: "null",
		stdout: "piped",
		stderr: "piped",
		signal,
	}).output();
	if (signal.aborted) {
		return {
			ok: false,
			error: `Biome did not finish within ${BIOME_TIMEOUT_MS / 1000} s`,
		};
	}
	const decoder = new TextDecoder();
	return {
		ok: true,
		value: {
			code,
			output: `${decoder.decode(stdout)}${decoder.decode(stderr)}`,
		},
	};
}

/** Runs `use` with a temp directory, then removes it; I/O errors are values. */
async function withTempDir<T>(
	use: (dir: string) => Promise<Result<T>>,
): Promise<Result<T>> {
	try {
		const dir = await Deno.makeTempDir({ prefix: "sekhmet-staged-format-" });
		try {
			return await use(dir);
		} finally {
			await Deno.remove(dir, { recursive: true });
		}
	} catch (error) {
		return { ok: false, error: String(error) };
	}
}
