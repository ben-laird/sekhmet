/**
 * A reconnecting feed and a log collector, each built from a stream of
 * streams. The feed's socket announces each new connection on a channel of
 * receivers, and `switchLatest` follows only the newest, so a reconnect
 * drops the old connection with no hand-wired sender, and a connection's
 * panic reaches the app as a panic. The collector announces each client's
 * log stream, and `mergeAll` hears every one at once.
 *
 * Exercises `@sekhmet/nun`'s `channel`, `switchLatest`, `mergeAll`,
 * `closeWhenUnobserved` and `subscribe`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { type Channel, channel, type Receiver } from "@sekhmet/nun";
import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** What a corrupt frame makes the decoder throw. */
const CORRUPT_FRAME = "corrupt frame";

/** A socket that announces each connection it opens as a receiver of messages. */
interface Socket {
	/** The connections, newest last. */
	readonly connections: Channel<Receiver<string>>;
	/** Opens a connection and announces it, returning its write end and the view announced. */
	readonly connect: () => Channel<string>;
}

/** A socket on a fresh panic runtime, with no connection yet. */
function openSocket(): Socket {
	const panics = definePanicRuntime();
	const connections = channel<Receiver<string>>({ panics });
	return {
		connections,
		connect: () => {
			const { sender, receiver } = channel<string>({ panics });
			// Nobody else reads a connection: once the feed drops it, it closes
			const announced = receiver.closeWhenUnobserved();
			connections.sender.send(announced);
			return { sender, receiver: announced };
		},
	};
}

/** Subscribes the app to the feed, recording each message, and how it ended. */
function showFeed(feed: Receiver<string>): string[] {
	const shown: string[] = [];
	feed.subscribe((signal) => {
		core.match(signal)({
			Next: (message) => void shown.push(message),
			Ended: (outcome) => {
				shown.push(
					core.match(outcome)({
						Ok: () => "feed ended",
						Panicked: (payload) => {
							const cause = payload instanceof Panic ? payload.cause : payload;
							return `feed panicked: ${String(cause)}`;
						},
					}),
				);
			},
		});
	});
	return shown;
}

Deno.test("a reconnect drops the old connection, and the feed goes on with the new one", () => {
	// Given: a feed following the socket's newest connection
	const socket = openSocket();
	const shown = showFeed(socket.connections.receiver.switchLatest());
	const first = socket.connect();
	first.sender.send("hello");

	// When: the socket reconnects, and the old connection still sends
	const second = socket.connect();
	first.sender.send("from the old connection");
	second.sender.send("welcome back");

	// Then: the app saw only the live connection's messages, and the old
	// connection closed once the feed let go of it
	assertEquals(
		shown,
		["hello", "welcome back"],
		"the feed should show only the newest connection's messages",
	);

	assertEquals(
		first.receiver.lifetime().phase().isEnded(),
		true,
		"the dropped connection's view should close once the feed let go of it",
	);
});

Deno.test("a connection's panic reaches the app as a panic, not a close", () => {
	// Given: a feed following a connection that decodes each frame as it arrives
	const socket = openSocket();
	const shown = showFeed(socket.connections.receiver.switchLatest());
	const connection = channel<string>({ panics: definePanicRuntime() });
	const decoded = connection.receiver.map((frame) => {
		if (frame === CORRUPT_FRAME) throw CORRUPT_FRAME;
		return frame;
	});
	socket.connections.sender.send(decoded);

	// When: the connection delivers a frame the decoder can't read
	connection.sender.send(CORRUPT_FRAME);

	// Then: the connection's panic came through the feed as a panic
	assertEquals(
		shown,
		[`feed panicked: ${CORRUPT_FRAME}`],
		"the app should see the decoder's panic, not a close",
	);
});

Deno.test("a log collector hears every client at once, and ends when they all have", () => {
	// Given: a collector merging every client's log stream as it connects
	const panics = definePanicRuntime();
	const clients = channel<Receiver<string>>({ panics });
	const shown = showFeed(clients.receiver.mergeAll());
	const alice = channel<string>({ panics });
	const bob = channel<string>({ panics });
	clients.sender.send(alice.receiver);
	clients.sender.send(bob.receiver);

	// When: both log, the collector stops taking clients, and both leave
	alice.sender.send("alice: started");
	bob.sender.send("bob: started");
	clients.sender.done();
	alice.sender.done();
	bob.sender.send("bob: still here");
	bob.sender.done();

	// Then: every line came through in order, and the feed ended with the last client
	assertEquals(
		shown,
		["alice: started", "bob: started", "bob: still here", "feed ended"],
		"the collector should interleave every client and end with the last one",
	);
});
