/**
 * The Biome invocations of the gate and the commit gate.
 *
 * @module
 */
import type { StepCommand } from "./types.ts";

/**
 * The Biome CI check, over the whole project or the given paths.
 *
 * The npm launcher needs `--allow-env` (reads `BIOME_BINARY`) and
 * `--allow-run` (spawns the native binary). Without `--allow-run` it prints
 * nothing and exits 0, so the check silently passes.
 *
 * @param options.paths - Files or directories to check (default: the project)
 * @returns The command to run
 */
export function biomeCiCommand({
	paths = [],
}: {
	paths?: string[];
} = {}): StepCommand {
	return {
		program: "deno",
		args: [
			"run",
			"--no-prompt",
			"--allow-env",
			"--allow-run",
			"@biomejs/biome",
			"ci",
			...paths,
		],
	};
}

/**
 * The Biome CI check of files in a checkout outside the workspace: it reads
 * the checkout's `biome.json`, but `denoConfig` says which Biome runs.
 * `--frozen` keeps the run from writing that config's `deno.lock`. Paths the
 * checkout's `biome.json` ignores are skipped, even when it ignores them all.
 *
 * @param options.checkout - The directory to run in
 * @param options.denoConfig - The `deno.json` that pins Biome
 * @param options.paths - The files to check, relative to the checkout
 * @returns The command to run
 */
export function biomeCheckoutCommand({
	checkout,
	denoConfig,
	paths,
}: {
	checkout: string;
	denoConfig: string;
	paths: readonly string[];
}): StepCommand {
	return {
		program: "deno",
		args: [
			"run",
			"--quiet",
			"--frozen",
			"--no-prompt",
			`--config=${denoConfig}`,
			"--allow-env",
			"--allow-run",
			"@biomejs/biome",
			"ci",
			"--colors=off",
			"--no-errors-on-unmatched",
			"--",
			...paths,
		],
		cwd: checkout,
	};
}
