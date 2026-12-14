/**
 * A status board merging two fail-fast feeds whose failures differ: the
 * probe's and the queue's. Each arm ends with a `Result` of its own error
 * type, so the merge ends with either, and the board matches that end with
 * enum's `match` as it is, with no annotation: the `Err` arm gets both
 * errors.
 *
 * Exercises `@sekhmet/nun`'s `failFast` and `merge` ends with
 * `@sekhmet/enum`'s `match` over a union of one enum family.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, type Result } from "@sekhmet/enum/result";
import { channel, type Ending } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";

/** Why the health probe failed. */
interface ProbeError {
	readonly kind: "probe";
	readonly status: number;
}

/** Why the job queue failed. */
interface QueueError {
	readonly kind: "queue";
	readonly depth: number;
}

/** The status the probe fails with when the service is down. */
const SERVICE_UNAVAILABLE = 503;

Deno.test("a board merging two fail-fast feeds matches the merged end with both errors in Err", () => {
	// Given: a probe feed and a queue feed, each fail-fast, merged into a board
	const panics = definePanicRuntime();
	const probe = channel<Result<number, ProbeError>>({ panics });
	const queue = channel<Result<number, QueueError>>({ panics });
	const board = probe.receiver.failFast().merge([queue.receiver.failFast()]);
	const shown: string[] = [];
	board.subscribe((signal) => {
		if (!signal.isEnded()) return;
		const end = signal.unwrapEnded().unwrap();
		shown.push(
			core.match(end)({
				Ok: (ending) => {
					assertType<IsExact<typeof ending, Ending>>(true);
					return "board closed";
				},
				Err: (error) => {
					assertType<IsExact<typeof error, ProbeError | QueueError>>(true);
					if (error.kind === "probe") {
						return `probe failed with ${error.status}`;
					}
					return `queue stuck at ${error.depth}`;
				},
			}),
		);
	});

	// When: the probe fails
	probe.sender.send(Err({ kind: "probe", status: SERVICE_UNAVAILABLE }));

	// Then: the board ended with the probe's error, matched in the Err arm
	assertEquals(
		shown,
		[`probe failed with ${SERVICE_UNAVAILABLE}`],
		"the merged end should match the probe's error in the Err arm",
	);
});
