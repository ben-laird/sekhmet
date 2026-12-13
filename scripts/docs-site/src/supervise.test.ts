/**
 * The supervision rule and its driver: a restart stops the server and starts
 * it again once it exits, and a stop always wins, finishing with the exit code
 * of the server that was running.
 */

import { assertEquals } from "@std/assert";
import {
	SERVING,
	type Server,
	type ServerEvent,
	type ServerState,
	stepServer,
	supervise,
} from "./supervise.ts";

/** The exit code VitePress gives when Ctrl-C stops it. */
const INTERRUPTED = 130;

/** Steps the rule through `events` from `state`, collecting each effect. */
function stepAll({
	state,
	events,
}: {
	readonly state: ServerState;
	readonly events: readonly ServerEvent[];
}): { state: ServerState; effects: string[] } {
	let current = state;
	const effects: string[] = [];
	for (const event of events) {
		const next = stepServer({ state: current, event });
		current = next.state;
		effects.push(next.effect.kind);
	}
	return { state: current, effects };
}

Deno.test("a restart stops the server and starts it once it exits", () => {
	// Given: a serving server

	// When: a restart is asked for, and the old server exits
	const { state, effects } = stepAll({
		state: SERVING,
		events: [{ kind: "RestartRequested" }, { kind: "Exited", code: 0 }],
	});

	// Then: it was killed, then started again, and is serving

	assertEquals(
		effects,
		["Kill", "Start"],
		"a restart should kill the server, then start it after its exit",
	);

	assertEquals(state, SERVING, "the restarted server should be serving");
});

Deno.test("a second restart during a restart changes nothing", () => {
	// Given: a server already restarting
	const state: ServerState = { kind: "Restarting" };

	// When: another restart is asked for
	const next = stepServer({ state, event: { kind: "RestartRequested" } });

	// Then: it keeps waiting for the one exit

	assertEquals(
		next,
		{ state, effect: { kind: "None" } },
		"a restart mid-restart should wait for the exit already asked for",
	);
});

Deno.test("a stop during a restart starts nothing and finishes with the exit code", () => {
	// Given: a server restarting

	// When: a stop arrives before the old server exits
	const { state, effects } = stepAll({
		state: { kind: "Restarting" },
		events: [{ kind: "StopRequested" }, { kind: "Exited", code: INTERRUPTED }],
	});

	// Then: no new server starts, and supervision ends with that exit code

	assertEquals(
		effects,
		["None", "Finish"],
		"a stop mid-restart should start nothing and finish on the exit",
	);

	assertEquals(
		state,
		{ kind: "Stopped", code: INTERRUPTED },
		"supervision should end with the exiting server's code",
	);
});

Deno.test("a stop while serving kills the server and finishes with its code", () => {
	// Given: a serving server

	// When: a stop arrives, then the server exits
	const { state, effects } = stepAll({
		state: SERVING,
		events: [{ kind: "StopRequested" }, { kind: "Exited", code: INTERRUPTED }],
	});

	// Then: it was killed and supervision ends with its code

	assertEquals(effects, ["Kill", "Finish"], "a stop should kill, then finish");

	assertEquals(
		state,
		{ kind: "Stopped", code: INTERRUPTED },
		"a stopped server should leave its exit code",
	);
});

Deno.test("a server that exits on its own finishes supervision", () => {
	// Given: a serving server

	// When: it exits without being asked, then a restart and stop arrive late
	const { state, effects } = stepAll({
		state: SERVING,
		events: [
			{ kind: "Exited", code: INTERRUPTED },
			{ kind: "RestartRequested" },
			{ kind: "StopRequested" },
		],
	});

	// Then: it finishes with that code, and the late requests do nothing

	assertEquals(
		effects,
		["Finish", "None", "None"],
		"an exit on its own should finish, and later requests should be ignored",
	);

	assertEquals(
		state,
		{ kind: "Stopped", code: INTERRUPTED },
		"supervision should end with the server's own exit code",
	);
});

/** A fake server process whose exit the test controls. */
interface FakeServer extends Server {
	readonly killed: () => number;
	readonly exit: (code: number) => Promise<void>;
}

/** Starts fake servers, recording each. */
function fakeServers(): {
	readonly started: FakeServer[];
	readonly start: () => Server;
} {
	const started: FakeServer[] = [];
	return {
		started,
		start: () => {
			const { promise, resolve } = Promise.withResolvers<number>();
			let kills = 0;
			const server: FakeServer = {
				kill: () => {
					kills += 1;
				},
				exited: promise,
				killed: () => {
					return kills;
				},
				exit: async (code) => {
					resolve(code);
					// Lets the supervisor see the exit.
					await promise;
					await Promise.resolve();
				},
			};
			started.push(server);
			return server;
		},
	};
}

Deno.test("supervise restarts the server and ends with the last one's exit code", async () => {
	// Given: a supervised fake server
	const servers = fakeServers();
	const supervisor = supervise(servers.start);

	// When: it restarts, the first server exits, then a stop arrives
	supervisor.restart();
	await servers.started[0]?.exit(0);
	supervisor.stop();
	await servers.started[1]?.exit(INTERRUPTED);

	// Then: a second server was started and killed, and its code ends supervision

	assertEquals(
		servers.started.length,
		2,
		"a restart should start a new server",
	);

	assertEquals(
		servers.started.map((server) => server.killed()),
		[1, 1],
		"each server should be asked to stop once",
	);

	assertEquals(
		await supervisor.finished,
		INTERRUPTED,
		"supervision should end with the last server's exit code",
	);
});

Deno.test("supervise starts nothing when a stop arrives mid-restart", async () => {
	// Given: a supervised fake server that is restarting
	const servers = fakeServers();
	const supervisor = supervise(servers.start);
	supervisor.restart();

	// When: a stop arrives before the server exits, then it exits
	supervisor.stop();
	await servers.started[0]?.exit(INTERRUPTED);

	// Then: no second server started, and its code ends supervision

	assertEquals(servers.started.length, 1, "a stop should cancel the restart");

	assertEquals(
		await supervisor.finished,
		INTERRUPTED,
		"supervision should end with the stopped server's exit code",
	);
});
