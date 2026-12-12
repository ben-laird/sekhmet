/**
 * A socket that reconnects, simulated on a `VirtualScheduler`. Each
 * connection is a stream of `Result`s, an `Err` when the connection drops.
 * The feed the app reads outlives the connections: on a drop it waits
 * (doubling the wait each time), dials again, and keeps sending; after too
 * many drops in a row it gives up with a typed `GaveUp`, which `failFast`
 * makes the feed's end.
 *
 * The feed hears a changing set of sources, so it is a stream of streams
 * (R21): each dial announces the new connection on a channel of receivers,
 * and `switchLatest` follows the newest. Each connection is watched by an
 * `operator` that passes its frames on, schedules the next dial when it
 * drops, and finishes the feed when the server does. The feed ties its
 * retry timer to its receiver's lifetime, so closing the feed in the
 * middle of a wait stops it dialing again. The flatten relays a
 * connection's end with `sink.forward`, so a bug inside a connection
 * reaches the app as a panic, not a close.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `switchLatest`, `operator`,
 * `failFast`, `subscribe` and `lifetime`, with `@sekhmet/lifetime`'s
 * `defer`, on a `VirtualScheduler`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import {
	type Cancel,
	channel,
	type Ending,
	operator,
	type Receiver,
	type Scheduler,
	type Signal,
	VirtualScheduler,
} from "@sekhmet/nun";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** One message from the server. */
interface Frame {
	readonly text: string;
}

/** Why a connection dropped. */
interface Drop {
	readonly code: number;
}

/** Why the feed stopped reconnecting. */
interface GaveUp {
	readonly attempts: number;
	readonly lastCode: number;
}

/** What the server does on one connection, at a time after it opens. */
type ServerEvent =
	| { readonly at: number; readonly kind: "frame"; readonly text: string }
	| { readonly at: number; readonly kind: "drop"; readonly code: number }
	| { readonly at: number; readonly kind: "finish" };
// {}

/** The first wait before dialing again, in ms; each drop doubles it. */
const BACKOFF_MS = 100;

/** How many connections may drop in a row before the feed gives up. */
const MAX_ATTEMPTS = 3;

/** The close code of a connection the server's load balancer cut. */
const GOING_AWAY = 1001;

/**
 * A fake server: each dial opens the next scripted connection on the
 * scheduler, and counts the dials.
 */
function fakeServer({
	scripts,
	scheduler,
	panics,
}: {
	readonly scripts: readonly (readonly ServerEvent[])[];
	readonly scheduler: Scheduler;
	readonly panics: PanicRuntime;
}): {
	readonly dial: () => Receiver<Result<Frame, Drop>>;
	readonly dials: () => number;
} {
	let dials = 0;
	return {
		dial: () => {
			const script = scripts[dials] ?? [];
			dials += 1;
			const connection = channel<Result<Frame, Drop>>({ panics });
			for (const event of script) {
				scheduler.schedule({
					work: () => {
						if (event.kind === "frame") {
							connection.sender.send(Ok({ text: event.text }));
						} else if (event.kind === "drop") {
							connection.sender.send(Err({ code: event.code }));
						} else {
							connection.sender.done();
						}
					},
					delay: event.at,
				});
			}
			return connection.receiver;
		},
		dials: () => dials,
	};
}

/**
 * A feed that dials, forwards every frame, and dials again after each
 * drop, waiting twice as long each time, until `MAX_ATTEMPTS` drops in a
 * row; then it ends with `GaveUp`.
 */
function reconnecting({
	dial,
	scheduler,
	panics,
}: {
	readonly dial: () => Receiver<Result<Frame, Drop>>;
	readonly scheduler: Scheduler;
	readonly panics: PanicRuntime;
}): Receiver<Frame, Result<Ending, GaveUp>> {
	const connections = channel<Receiver<Result<Frame, GaveUp>>>({ panics });
	const frames = connections.receiver.switchLatest().failFast();
	let cancelRetry: Cancel | undefined;
	// The app's close is heard before this runs (R11), so it can end the
	// channel of connections too.
	frames.lifetime().defer(() => {
		cancelRetry?.();
		connections.sender.close();
	});
	const watch = ({
		connection,
		attempt,
	}: {
		readonly connection: Receiver<Result<Frame, Drop>>;
		readonly attempt: number;
	}): Receiver<Result<Frame, GaveUp>> => {
		return operator({
			source: connection,
			start: (sink) => {
				return {
					observer: (signal) => {
						core.match(signal)({
							Next: (result) => {
								core.match(result)({
									Ok: (frame) => sink.send(Ok(frame)),
									Err: ({ code }) => {
										if (attempt >= MAX_ATTEMPTS) {
											sink.send(Err({ attempts: attempt, lastCode: code }));
											return;
										}
										cancelRetry = scheduler.schedule({
											work: () => connect(attempt + 1),
											delay: BACKOFF_MS * 2 ** (attempt - 1),
										});
									},
								});
							},
							Ended: (outcome) => {
								sink.forward(outcome);
								if (outcome.isOkAnd((ending) => ending.isDone())) {
									connections.sender.done();
								}
							},
						});
					},
				};
			},
		});
	};
	const connect = (attempt: number): void => {
		connections.sender.send(watch({ connection: dial(), attempt }));
	};
	connect(1);
	return frames;
}

/** How the app shows one signal of the feed, with the time it arrived. */
function show({
	signal,
	scheduler,
}: {
	readonly signal: Signal<Frame, Result<Ending, GaveUp>>;
	readonly scheduler: Scheduler;
}): string {
	const at = `@${scheduler.now()}`;
	return core.match(signal)({
		Next: ({ text }) => `${text} ${at}`,
		Ended: (outcome) => {
			if (outcome.isPanicked()) return `bug ${at}`;
			return core.match(outcome.unwrap())({
				Err: ({ attempts, lastCode }) => {
					return `gave up after ${attempts} (${lastCode}) ${at}`;
				},
				Ok: (ending) => {
					return core.match(ending)({
						Done: () => `server finished ${at}`,
						Closed: ({ by }) => `closed by ${by} ${at}`,
					});
				},
			});
		},
	});
}

/** Opens the feed on a fake server and records what the app shows. */
function openFeed(scripts: readonly (readonly ServerEvent[])[]): {
	readonly scheduler: VirtualScheduler;
	readonly feed: Receiver<Frame, Result<Ending, GaveUp>>;
	readonly shown: string[];
	readonly dials: () => number;
} {
	const panics = definePanicRuntime();
	const scheduler = new VirtualScheduler();
	const server = fakeServer({ scripts, scheduler, panics });
	const feed = reconnecting({ dial: server.dial, scheduler, panics });
	const shown: string[] = [];
	feed.subscribe((signal) => void shown.push(show({ signal, scheduler })));
	return { scheduler, feed, shown, dials: server.dials };
}

Deno.test("the feed reconnects after each drop, waiting longer each time", () => {
	// Given: a server that drops the first two connections, and finishes on
	// the third
	const { scheduler, shown, dials } = openFeed([
		[
			{ at: 10, kind: "frame", text: "a" },
			{ at: 20, kind: "drop", code: GOING_AWAY },
		],
		[{ at: 10, kind: "drop", code: GOING_AWAY }],
		[
			{ at: 10, kind: "frame", text: "b" },
			{ at: 20, kind: "finish" },
		],
	]);

	// When: the timeline plays
	scheduler.run();

	// Then: the frames came through across connections; the second dial
	// waited 100ms after the first drop, the third 200ms after the second
	assertEquals(
		shown,
		["a @10", "b @340", "server finished @350"],
		"the feed should carry on across drops, backing off",
	);

	assertEquals(dials(), 3, "the feed should dial three times");
});

Deno.test("after too many drops in a row, the feed ends with GaveUp", () => {
	// Given: a server that drops every connection
	const drop: readonly ServerEvent[] = [
		{ at: 5, kind: "drop", code: GOING_AWAY },
	];
	const { scheduler, shown, dials } = openFeed([drop, drop, drop, drop]);

	// When: the timeline plays
	scheduler.run();

	// Then: the feed gave up after the third drop, with the typed reason, and
	// never dialed a fourth time
	assertEquals(
		shown,
		[`gave up after ${MAX_ATTEMPTS} (${GOING_AWAY}) @315`],
		"the feed should end with GaveUp",
	);

	assertEquals(dials(), MAX_ATTEMPTS, "the feed should stop dialing");
});

Deno.test("closing the feed while it waits to redial cancels the redial", () => {
	// Given: a server that drops the first connection
	const { scheduler, feed, shown, dials } = openFeed([
		[{ at: 10, kind: "drop", code: GOING_AWAY }],
		[{ at: 10, kind: "frame", text: "never" }],
	]);

	// When: the app closes the feed during the wait after the drop
	scheduler.schedule({ work: () => feed.close(), delay: 50 });
	scheduler.run();

	// Then: the app heard its own close, and the feed never dialed again
	assertEquals(
		shown,
		["closed by receiver @50"],
		"the app should hear its close",
	);

	assertEquals(dials(), 1, "the wait's redial should be cancelled");
});

Deno.test("a bug inside a connection reaches the app as a panic, not a close", () => {
	// Given: a quiet runtime, and a connection whose frames are decoded by a
	// map that throws
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const scheduler = new VirtualScheduler();
	const server = fakeServer({
		scripts: [[{ at: 10, kind: "frame", text: "garbled" }]],
		scheduler,
		panics,
	});
	const feed = reconnecting({
		dial: () => {
			return server.dial().map((result) => {
				return result.map((frame): Frame => {
					throw new SyntaxError(`can't decode ${frame.text}`);
				});
			});
		},
		scheduler,
		panics,
	});
	const shown: string[] = [];
	feed.subscribe((signal) => void shown.push(show({ signal, scheduler })));

	// When: the garbled frame arrives
	scheduler.run();

	// Then: the connection ended with Panicked, and the switch relayed it
	// as it was: the app reads the bug, not a close
	assertEquals(
		shown,
		["bug @10"],
		"the feed should pass a connection's panic on as a panic",
	);
});
