/**
 * A status dashboard fed by flaky health probes. Each service's probe is a
 * `channel<Result<Reading, ProbeError>>`: a reading, or why the probe
 * failed. Where the failures go is the dashboard's choice:
 *
 * - **Errors as values:** merge the raw probes first, and a failed probe is
 *   just another row on the board; nothing ends.
 * - **Stop:** fail each probe fast, then merge (`onErr: "stop"`, the
 *   default), and the first failure ends the whole board.
 * - **Drain:** fail each probe fast, then merge with `onErr: "drain"`, and
 *   a failed probe drops out while the others carry on; the board ends with
 *   the first failure once every probe has ended.
 *
 * Probes of services owned by different teams fail with different error
 * types, and a merge unions them, in its values and in its end.
 *
 * Exercises `@sekhmet/nun`'s `merge` (its array and options forms, and
 * `onErr`), `failFast` and `map`, with `@sekhmet/enum`'s `Result`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import {
	type Channel,
	channel,
	type Ending,
	type Receiver,
} from "@sekhmet/nun";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
import { assertEquals } from "@std/assert";

/** A service the board watches. */
type Service = "api" | "db" | "queue";

/** One probe reading: how long the service took to answer, in ms. */
interface Reading {
	readonly service: Service;
	readonly latencyMs: number;
}

/** Why a probe failed: expected, so typed. */
interface ProbeError {
	readonly service: Service;
	readonly reason: "timeout" | "refused";
}

/** Why the queue team's probe failed: its own error type. */
interface QueueError {
	readonly backlog: number;
}

/** The api's usual latency. */
const API_MS = 40;

/** The db's usual latency. */
const DB_MS = 12;

/** The probes of the api and the db, each a stream that can fail. */
function openProbes(panics: PanicRuntime): {
	readonly api: Channel<Result<Reading, ProbeError>>;
	readonly db: Channel<Result<Reading, ProbeError>>;
} {
	return {
		api: channel<Result<Reading, ProbeError>>({ panics }),
		db: channel<Result<Reading, ProbeError>>({ panics }),
	};
}

/** The board's row for one probe result. */
function row(result: Result<Reading, ProbeError>): string {
	return core.match(result)({
		Ok: ({ service, latencyMs }) => `${service} ${latencyMs}ms`,
		Err: ({ service, reason }) => `${service} ${reason}`,
	});
}

/** How the board words its end, when the probes fail fast. */
function boardEnd(outcome: Outcome<Result<Ending, ProbeError>>): string {
	if (outcome.isPanicked()) {
		return "board bug";
	}
	return core.match(outcome.unwrap())({
		Err: ({ service, reason }) => `board down: ${service} ${reason}`,
		Ok: (ending) => (ending.isDone() ? "all probes done" : "board closed"),
	});
}

/** Shows a fail-fast board: each reading as a row, then its end. */
function showBoard(
	board: Receiver<Reading, Result<Ending, ProbeError>>,
): string[] {
	const shown: string[] = [];
	board.subscribe((signal) => {
		shown.push(
			core.match(signal)({
				Next: (reading) => row(Ok(reading)),
				Ended: boardEnd,
			}),
		);
	});
	return shown;
}

Deno.test("merged before failing fast, a failed probe is one more row", () => {
	// Given: the raw probes merged into one board of Results
	const { api, db } = openProbes(definePanicRuntime());
	const shown: string[] = [];
	api.receiver.merge([db.receiver]).subscribe((signal) => {
		if (signal.isNext()) shown.push(row(signal.unwrap()));
	});

	// When: the api answers, the db times out, then the db answers again
	api.sender.send(Ok({ service: "api", latencyMs: API_MS }));
	db.sender.send(Err({ service: "db", reason: "timeout" }));
	db.sender.send(Ok({ service: "db", latencyMs: DB_MS }));

	// Then: every result is a row, the failure included, and the board
	// heard the db recover
	assertEquals(
		shown,
		[`api ${API_MS}ms`, "db timeout", `db ${DB_MS}ms`],
		"a failure should be a row like any other",
	);
});

Deno.test("each probe failing fast, then merged: the first failure ends the board", () => {
	// Given: each probe fails fast, and the board merges them with the
	// default policy
	const { api, db } = openProbes(definePanicRuntime());
	const shown = showBoard(
		api.receiver.failFast().merge([db.receiver.failFast()]),
	);

	// When: the db is refused, then the api answers
	db.sender.send(Err({ service: "db", reason: "refused" }));
	api.sender.send(Ok({ service: "api", latencyMs: API_MS }));

	// Then: the board ended at the refusal and showed nothing after it
	assertEquals(
		shown,
		["board down: db refused"],
		"the first failure should end a stopping merge",
	);
});

Deno.test("draining: a failed probe drops out, and the board ends with it last", () => {
	// Given: the same board, draining past a failed probe
	const { api, db } = openProbes(definePanicRuntime());
	const shown = showBoard(
		api.receiver
			.failFast()
			.merge({ inputs: [db.receiver.failFast()], onErr: "drain" }),
	);
	// {}

	// When: the db is refused, the api answers twice, then finishes
	db.sender.send(Err({ service: "db", reason: "refused" }));
	api.sender.send(Ok({ service: "api", latencyMs: API_MS }));
	api.sender.send(Ok({ service: "api", latencyMs: API_MS + 1 }));
	api.sender.done();

	// Then: the api's readings kept coming, and once both probes had ended
	// the board ended with the db's failure, not the api's Done
	assertEquals(
		shown,
		[`api ${API_MS}ms`, `api ${API_MS + 1}ms`, "board down: db refused"],
		"a draining merge should end with the retired arm's failure",
	);
});

Deno.test("draining keeps the first failure, whichever probe ends last", () => {
	// Given: a draining board over two probes
	const { api, db } = openProbes(definePanicRuntime());
	const shown = showBoard(
		api.receiver
			.failFast()
			.merge({ inputs: [db.receiver.failFast()], onErr: "drain" }),
	);
	// {}

	// When: the api times out, then the db is refused
	api.sender.send(Err({ service: "api", reason: "timeout" }));
	db.sender.send(Err({ service: "db", reason: "refused" }));

	// Then: the board ended once both had, with the first failure it retired
	assertEquals(
		shown,
		["board down: api timeout"],
		"the first failure should win, not the last",
	);
});

Deno.test("probes with different error types merge into one end, once widened", () => {
	/** The queue's backlog when its probe gives up. */
	const BACKLOG = 9000;

	// Given: the api's probe, and the queue team's, failing with its own
	// type; merge's end is a union of two Results, which match can't take,
	// so the board names the one Result it means
	const panics = definePanicRuntime();
	const { api } = openProbes(panics);
	const queue = channel<Result<Reading, QueueError>>({ panics });
	const board: Receiver<
		Reading,
		Result<Ending, ProbeError | QueueError>
	> = api.receiver.failFast().merge([queue.receiver.failFast()]);
	const ends: string[] = [];
	board.subscribe((signal) => {
		if (signal.isNext()) return;
		ends.push(
			core.match(signal.unwrapEnded().unwrap())({
				Err: (error) => {
					if ("backlog" in error) {
						return `queue backed up: ${error.backlog}`;
					}
					return `${error.service} ${error.reason}`;
				},
				Ok: () => "clean end",
			}),
		);
	});

	// When: the queue's probe fails with its backlog
	queue.sender.send(Err({ backlog: BACKLOG }));

	// Then: the board's end held the queue team's own error
	assertEquals(
		ends,
		[`queue backed up: ${BACKLOG}`],
		"the merged end should carry the queue's error type",
	);
});
