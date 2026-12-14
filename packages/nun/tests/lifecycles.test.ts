/**
 * Lifecycles in a chat room: who can end what, and how everyone finds out.
 * A room's sender, its receiver and each member's subscription are three
 * independent lifetimes. Closing the sender ends the stream for everyone
 * with `Closed({ by: "sender" })`; closing the receiver ends it with
 * `Closed({ by: "receiver" })` and refuses the sender from then on, with
 * that same `Ending`; closing a subscription only stops that one member
 * hearing. Each subscription's status can be read at any time and matched,
 * and every view closes at the end of a `using` scope: bind the receiver
 * first and the sender second, so the sender closes first.
 *
 * Exercises `@sekhmet/nun`'s `Sender`, `Receiver` and `Subscription`
 * lifetimes, `SubscriptionStatus`, `Ending`, and `using`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { channel, type Receiver, type Subscription } from "@sekhmet/nun";
import { Closed } from "@sekhmet/nun/ending";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** A message posted to the room. */
interface Message {
	readonly from: string;
	readonly text: string;
}

/** The message every scenario posts. */
const HELLO: Message = { from: "ada", text: "hello" };

/** Describes where a member's subscription is, as a status line would. */
function presence(subscription: Subscription): string {
	return core.match(subscription.status())({
		Active: () => "listening",
		Ended: (outcome) => {
			if (outcome.isPanicked()) {
				return "member crashed";
			}
			return core.match(outcome.unwrap())({
				Done: () => "room finished",
				Closed: ({ by }) => `room closed by ${by}`,
			});
		},
		Unsubscribed: () => "left",
	});
}

/** Subscribes a member who records the text of every message it hears. */
function join(room: Receiver<Message>): {
	readonly heard: string[];
	readonly subscription: Subscription;
} {
	const heard: string[] = [];
	const subscription = room.subscribe((signal) => {
		if (signal.isNext()) {
			heard.push(signal.unwrap().text);
		}
	});
	return { heard, subscription };
}

Deno.test("the host closing the room ends every member's subscription", () => {
	// Given: a room with two members
	const room = channel<Message>({ panics: definePanicRuntime() });
	const ada = join(room.receiver);
	const bob = join(room.receiver);

	// When: the host posts once, closes the room, then tries to post again
	room.sender.send(HELLO);
	room.sender.close();
	const late = room.sender.send(HELLO);

	// Then: both members heard the message, then the close; the late post
	// was refused, saying the sender closed the room
	assertEquals(ada.heard, ["hello"], "a member should hear the message once");

	assertEquals(
		[presence(ada.subscription), presence(bob.subscription)],
		["room closed by sender", "room closed by sender"],
		"every member should end with the sender's close",
	);

	assertEquals(
		late.isErrAnd((ending) => ending.isClosedAnd(({ by }) => by === "sender")),
		true,
		"a post after the close should be refused as closed by the sender",
	);
});

Deno.test("the room's reader closing it refuses the host's next post", () => {
	// Given: a room with one member
	const room = channel<Message>({ panics: definePanicRuntime() });
	const ada = join(room.receiver);

	// When: the receiving side closes the room, and the host posts
	room.receiver.close();
	const refused = room.sender.send(HELLO);

	// Then: the member ended with the receiver's close, and the host's
	// refusal is that same end
	assertEquals(
		presence(ada.subscription),
		"room closed by receiver",
		"the member should end with the receiver's close",
	);

	assertEquals(
		refused.unwrapErr(),
		Closed({ by: "receiver" }),
		"the refusal should say the receiver closed the room",
	);
});

Deno.test("a member leaving stops only that member hearing", () => {
	// Given: a room with two members
	const room = channel<Message>({ panics: definePanicRuntime() });
	const ada = join(room.receiver);
	const bob = join(room.receiver);

	// When: bob leaves, then the host posts
	bob.subscription.close();
	room.sender.send(HELLO);

	// Then: bob left and heard nothing; ada is still listening, and heard it
	assertEquals(
		[presence(ada.subscription), presence(bob.subscription)],
		["listening", "left"],
		"only the member who left should stop listening",
	);

	assertEquals(bob.heard, [], "the member who left should hear nothing");

	assertEquals(ada.heard, ["hello"], "the other member should still hear");
});

Deno.test("a using scope closes a subscription when the block ends", () => {
	// Given: a room, and a member who joins only inside a block
	const room = channel<Message>({ panics: definePanicRuntime() });
	const heard: string[] = [];

	// When: one message is posted inside the block, one after it
	{
		using _visit = room.receiver.subscribe((signal) => {
			if (signal.isNext()) {
				heard.push(signal.unwrap().text);
			}
		});
		room.sender.send(HELLO);
	}
	room.sender.send({ from: "bob", text: "anyone here?" });

	// Then: the member heard only what was posted while the block was open
	assertEquals(heard, ["hello"], "the scope should end the subscription");
});

Deno.test("a room opened with using closes the sender first, so members hear the sender's close", () => {
	// Given: a member outside a block that opens a room and binds both views
	// with using, the receiver first and the sender second (a channel itself
	// isn't disposable, so each view is bound)
	let ada: ReturnType<typeof join> | undefined;

	// When: the block posts once, then ends
	{
		const room = channel<Message>({ panics: definePanicRuntime() });
		using receiver = room.receiver;
		using sender = room.sender;
		ada = join(receiver);
		sender.send(HELLO);
	}

	// Then: bindings dispose in reverse, so the sender closed first: the
	// member ended with the sender's close, the way the producer meant it
	assertEquals(ada.heard, ["hello"], "the member should hear the message");

	assertEquals(
		presence(ada.subscription),
		"room closed by sender",
		"the last binding, the sender, should close first",
	);
});
