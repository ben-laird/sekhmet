/**
 * Supervising a server process that sometimes needs a restart: a restart
 * stops the running server and starts it again once it has exited, and a
 * stop always wins, so a stop during a restart starts nothing and ends with
 * the exit code of the server that was running. `stepServer` is the pure
 * rule; `supervise` drives it with the process start passed in.
 *
 * @module
 */

/** Where a supervised server is. */
export type ServerState =
	| { readonly kind: "Serving" }
	/** Stopped for a restart; it starts again once it exits. */
	| { readonly kind: "Restarting" }
	/** Stopped for good; the supervisor finishes once it exits. */
	| { readonly kind: "Stopping" }
	| { readonly kind: "Stopped"; readonly code: number };
// {}

/** What happens to a supervised server. */
export type ServerEvent =
	| { readonly kind: "RestartRequested" }
	| { readonly kind: "StopRequested" }
	| { readonly kind: "Exited"; readonly code: number };
// {}

/** What a step asks its driver to do. */
export type ServerEffect =
	| { readonly kind: "None" }
	/** Ask the running server to stop. */
	| { readonly kind: "Kill" }
	/** Start the server again. */
	| { readonly kind: "Start" }
	/** Finish with this exit code. */
	| { readonly kind: "Finish"; readonly code: number };
// {}

/** A server that is up. */
export const SERVING: ServerState = { kind: "Serving" };

const NONE: ServerEffect = { kind: "None" };

/**
 * The supervision rule: one step from `state` on `event`.
 *
 * - A restart while serving stops the server; once it exits, it starts again.
 * - A stop stops the server, and its exit finishes with its code; a stop
 *   during a restart waits for the exit already asked for and starts nothing.
 * - A server that exits on its own (Ctrl-C reaches it directly) finishes
 *   with its code.
 * - A stopped supervisor ignores everything.
 *
 * @param params.state - Where the server is
 * @param params.event - What happened
 * @returns The next state, and what the driver should do
 */
export function stepServer({
	state,
	event,
}: {
	readonly state: ServerState;
	readonly event: ServerEvent;
}): { readonly state: ServerState; readonly effect: ServerEffect } {
	if (state.kind === "Stopped") return { state, effect: NONE };
	switch (event.kind) {
		case "RestartRequested": {
			if (state.kind !== "Serving") return { state, effect: NONE };
			return { state: { kind: "Restarting" }, effect: { kind: "Kill" } };
		}
		case "StopRequested": {
			const stopping: ServerState = { kind: "Stopping" };
			// The restart's kill is already on its way; its exit finishes.
			if (state.kind === "Restarting") return { state: stopping, effect: NONE };
			// A second stop asks again, in case the server ignored the first.
			return { state: stopping, effect: { kind: "Kill" } };
		}
		case "Exited": {
			if (state.kind === "Restarting") {
				return { state: SERVING, effect: { kind: "Start" } };
			}
			return {
				state: { kind: "Stopped", code: event.code },
				effect: { kind: "Finish", code: event.code },
			};
		}
	}
}

/** A started server process. */
export interface Server {
	/** Asks it to stop; does nothing once it has exited. */
	kill(): void;
	/** Its exit code, once it exits. */
	readonly exited: Promise<number>;
}

/** A running supervisor. */
export interface Supervisor {
	/** Restarts the server, unless it is already restarting or stopping. */
	restart(): void;
	/** Stops the server for good. */
	stop(): void;
	/** The exit code of the server that was running when supervision ended. */
	readonly finished: Promise<number>;
}

/**
 * Starts a server and drives {@linkcode stepServer} over it.
 *
 * @param start - Starts the server; called again for each restart
 * @returns The supervisor
 */
export function supervise(start: () => Server): Supervisor {
	const { promise: finished, resolve } = Promise.withResolvers<number>();
	let state = SERVING;
	let server: Server;

	const dispatch = (event: ServerEvent): void => {
		const next = stepServer({ state, event });
		state = next.state;
		const effect = next.effect;
		if (effect.kind === "Kill") {
			server.kill();
		} else if (effect.kind === "Start") {
			launch();
		} else if (effect.kind === "Finish") {
			resolve(effect.code);
		}
	};
	const launch = (): void => {
		server = start();
		server.exited.then((code) => {
			dispatch({ kind: "Exited", code });
		});
	};

	launch();
	return {
		restart: () => {
			dispatch({ kind: "RestartRequested" });
		},
		stop: () => {
			dispatch({ kind: "StopRequested" });
		},
		finished,
	};
}
