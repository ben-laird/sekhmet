// deno-coverage-ignore-file
/**
 * `deno task docs:dev`: assembles the site with unpublished packages
 * previewed, serves it with `vitepress dev`, and re-assembles whenever a
 * source changes (`src/sources.ts`), so VitePress hot-updates the changed
 * pages. Changes settle for {@linkcode SETTLE_DELAY} before a re-assembly, so
 * a branch switch or merge assembles once, and changes during one queue at
 * most one more (`src/rerun.ts`). A failed re-assembly, such as a dead link,
 * is logged and the server keeps running. VitePress reads the navigation
 * (`content/site.json`) only at startup, so a re-assembly that changes it
 * restarts VitePress with the same arguments (`src/supervise.ts`). When
 * VitePress exits (Ctrl-C), the watcher stops and VitePress's exit code is
 * this script's; a Ctrl-C during a restart starts nothing. Its arguments go
 * to `vitepress dev`, such as `--port 5174`.
 *
 * @module
 */

import { fromFileUrl, relative, SEPARATOR } from "@std/path";
import {
	assemble,
	main as assembleMain,
	CONTENT_DIR,
	describeWrites,
	INCLUDE_UNPUBLISHED,
	ROOT,
} from "./main.ts";
import {
	describeTriggers,
	isSource,
	rerunner,
	type Scheduler,
	type Server,
	supervise,
} from "./mod.ts";

/** How long sources must stop changing before a re-assembly, in milliseconds. */
export const SETTLE_DELAY = 300;

/** The VitePress the site is built with; `docs:build` pins the same one. */
const VITEPRESS = "npm:vitepress@1.6.4";

const SITE_DIR = fromFileUrl(new URL("./", import.meta.url));

/** The signals that stop the dev server, forwarded to VitePress. */
const STOP_SIGNALS: readonly Deno.Signal[] = ["SIGINT", "SIGTERM"];

const realScheduler: Scheduler = {
	schedule: ({ delay, task }) => {
		const id = setTimeout(task, delay);
		return () => {
			clearTimeout(id);
		};
	},
};

/**
 * Re-assembles, logging one line: what triggered it, and what it wrote or why
 * it failed; calls `navigationChanged` when the assembly rewrote the navigation.
 */
async function reassemble({
	triggers,
	navigationChanged,
}: {
	readonly triggers: readonly string[];
	readonly navigationChanged: () => void;
}): Promise<void> {
	const trigger = `${describeTriggers(triggers)} changed`;
	try {
		const assembled = await assemble({ includeUnpublished: true });
		if (assembled.ok) {
			console.log(
				`docs:dev: ${trigger}; re-assembled ${assembled.value.pages} pages (${describeWrites(assembled.value)})`,
			);
			if (assembled.value.navigationChanged) navigationChanged();
			return;
		}
		console.error(`docs:dev: ${trigger}; re-assembly failed:`);
		for (const error of assembled.error) console.error(`docs:dev:   ${error}`);
	} catch (error: unknown) {
		// A source read mid-write (half a deno.json) or removed mid-read; the next change retries.
		console.error(`docs:dev: ${trigger}; re-assembly failed:`, error);
	}
}

/** Starts `vitepress dev` with `args`, sharing this terminal. */
function startVitePress(args: readonly string[]): Server {
	const child = new Deno.Command(Deno.execPath(), {
		args: ["run", "--no-prompt", "-A", VITEPRESS, "dev", ...args],
		cwd: SITE_DIR,
		stdin: "inherit",
		stdout: "inherit",
		stderr: "inherit",
	}).spawn();
	return {
		kill: () => {
			try {
				child.kill("SIGTERM");
			} catch {
				// It has already exited.
			}
		},
		exited: child.status.then((status) => {
			return status.code;
		}),
	};
}

/** Feeds every change to a source under `root` to `changed`, until `watcher` closes. */
async function watchSources({
	watcher,
	root,
	changed,
}: {
	readonly watcher: Deno.FsWatcher;
	readonly root: string;
	readonly changed: (path: string) => void;
}): Promise<void> {
	for await (const event of watcher) {
		if (event.kind === "access") continue;
		for (const path of event.paths) {
			const source = relative(root, path).split(SEPARATOR).join("/");
			if (isSource(source)) changed(source);
		}
	}
}

/**
 * Serves the docs site and keeps it assembled.
 *
 * @param args - The arguments for `vitepress dev`
 * @returns The exit code of the VitePress running when it stopped, or the
 *   first assembly's when that fails
 */
export async function main(args: readonly string[]): Promise<number> {
	const first = await assembleMain([INCLUDE_UNPUBLISHED]);
	if (first !== 0) return first;

	const vitepress = supervise(() => {
		return startVitePress(args);
	});
	const stop = (): void => {
		vitepress.stop();
	};
	for (const signal of STOP_SIGNALS) Deno.addSignalListener(signal, stop);

	// FSEvents reports real paths, so a symlinked checkout is matched by its real root.
	const root = await Deno.realPath(ROOT);
	const watcher = Deno.watchFs(root, { recursive: true });
	const rerun = rerunner({
		delay: SETTLE_DELAY,
		scheduler: realScheduler,
		run: (triggers) => {
			return reassemble({
				triggers,
				navigationChanged: () => {
					console.log("docs:dev: navigation changed; restarting VitePress");
					vitepress.restart();
				},
			});
		},
	});
	const watching = watchSources({
		watcher,
		root,
		changed: (path) => {
			rerun.changed(path);
		},
	});
	console.log(`docs:dev: watching the sources of ${CONTENT_DIR}`);

	const code = await vitepress.finished;
	for (const signal of STOP_SIGNALS) Deno.removeSignalListener(signal, stop);
	watcher.close();
	await watching;
	await rerun.close();
	return code;
}

if (import.meta.main) {
	Deno.exit(await main(Deno.args));
}
