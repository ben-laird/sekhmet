/**
 * A promise that settles when an `AbortSignal` aborts, for a job body or
 * other long-running work that serves until it is told to stop.
 *
 * @module
 */

/**
 * A promise that never resolves and rejects with `signal`'s reason once it
 * aborts, at once when it already has. A job body returns it to serve until
 * its run's signal aborts.
 *
 * Its rejection is what a caller waits for, so await it or hand it to code
 * that does (such as a job's run); a dropped one becomes an unhandled
 * rejection when the signal aborts.
 *
 * @param signal The signal to wait on
 * @returns A promise that rejects with the signal's abort reason
 *
 * @example
 * ```ts ignore
 * const serve = job({ name: "serve", run: (r) => untilAborted(r.signal) });
 * ```
 */
export function untilAborted(signal: AbortSignal): Promise<never> {
	return new Promise<never>((_resolve, reject) => {
		if (signal.aborted) {
			reject(signal.reason);
			return;
		}

		signal.addEventListener("abort", () => reject(signal.reason), {
			once: true,
		});
	});
}
