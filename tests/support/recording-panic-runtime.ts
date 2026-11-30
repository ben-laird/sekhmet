/**
 * A panic runtime whose hook records what it reports, for tests that check a
 * panic is reported, once, or never.
 *
 * @module
 */

import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";

/**
 * A fresh main panic runtime and the payloads its hook has reported so far.
 */
export interface RecordingPanicRuntime {
	/** The runtime, to pass wherever an API takes `panics` */
	readonly panics: PanicRuntime;
	/** Every payload the hook reported, in order; it grows as the test runs */
	readonly reported: readonly unknown[];
}

/**
 * Builds a main panic runtime whose hook pushes each reported payload onto
 * {@linkcode RecordingPanicRuntime.reported} instead of writing to the
 * console. Build one per test, so no report leaks between tests.
 *
 * @returns The runtime, and the payloads it reports
 *
 * @example
 * ```ts ignore
 * const { panics, reported } = recordingPanicRuntime();
 * const boom = new Panic({ message: "boom", cause: null });
 *
 * panics.catchUnwind(() => {
 * 	throw boom;
 * });
 *
 * assertEquals(reported, [boom], "the throw should be reported once");
 * ```
 */
export function recordingPanicRuntime(): RecordingPanicRuntime {
	const reported: unknown[] = [];
	const panics = definePanicRuntime();
	panics.setHook(({ payload }) => void reported.push(payload));
	return { panics, reported };
}
