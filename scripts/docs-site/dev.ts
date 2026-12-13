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
 * Each re-assembly lists the pages it wrote or removed with the URL to open
 * (`src/change-report.ts`), on the address VitePress's own `Local:` line
 * says it serves, so the port it picked and `--port` are both honored; until
 * VitePress prints that line, the list gives paths under the base.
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
	reportAssembly,
	SITE_PATHS,
} from "./main.ts";
import {
	describeTriggers,
	isSource,
	parseServedRoot,
	rerunner,
	type Scheduler,
	type Server,
	type SiteAddress,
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
 * Re-assembles, logging one line, what triggered it and what it wrote or why
 * it failed, then each page it changed with its URL on `site`; calls
 * `navigationChanged` when the assembly rewrote the navigation.
 */
async function reassemble({
	triggers,
	site,
	navigationChanged,
}: {
	readonly triggers: readonly string[];
	readonly site: SiteAddress;
	readonly navigationChanged: () => void;
}): Promise<void> {
	const trigger = `${describeTriggers(triggers)} changed`;
	try {
		const assembled = await assemble({ includeUnpublished: true });
		if (assembled.ok) {
			reportAssembly({
				summary: `docs:dev: ${trigger}; re-assembled ${assembled.value.pages} pages (${describeWrites(assembled.value)})`,
				assembly: assembled.value,
				site,
			});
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

/**
 * Copies `output` to this process's stdout as it arrives, and hands each
 * complete line to `line`.
 */
async function relayLines({
	output,
	line,
}: {
	readonly output: ReadableStream<Uint8Array>;
	readonly line: (text: string) => void;
}): Promise<void> {
	const decoder = new TextDecoder();
	let pending = "";
	for await (const chunk of output) {
		await Deno.stdout.write(chunk);
		const lines = (pending + decoder.decode(chunk, { stream: true })).split(
			"\n",
		);
		pending = lines.pop() ?? "";
		for (const text of lines) line(text);
	}
	if (pending !== "") line(pending);
}

/**
 * Starts `vitepress dev` with `args`, sharing this terminal; its output
 * passes through, and each line goes to `line` too.
 */
function startVitePress({
	args,
	line,
}: {
	readonly args: readonly string[];
	readonly line: (text: string) => void;
}): Server {
	const child = new Deno.Command(Deno.execPath(), {
		args: ["run", "--no-prompt", "-A", VITEPRESS, "dev", ...args],
		cwd: SITE_DIR,
		// Piped output is no terminal, so keep VitePress's colors when ours is one.
		env: Deno.stdout.isTerminal() ? { FORCE_COLOR: "1" } : {},
		stdin: "inherit",
		stdout: "piped",
		stderr: "inherit",
	}).spawn();
	const relayed = relayLines({ output: child.stdout, line });
	return {
		kill: () => {
			try {
				child.kill("SIGTERM");
			} catch {
				// It has already exited.
			}
		},
		exited: Promise.all([child.status, relayed]).then(([status]) => {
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

	// Paths under the base until VitePress says where it serves the site.
	let site = SITE_PATHS;
	const vitepress = supervise(() => {
		return startVitePress({
			args,
			line: (text) => {
				const root = parseServedRoot(text);
				if (root !== undefined) site = { ...site, root };
			},
		});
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
				site,
				navigationChanged: () => {
					console.log("docs:dev: navigation changed; restarting VitePress");
					// The restarted VitePress may serve on another port; wait for its Local line.
					site = SITE_PATHS;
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
