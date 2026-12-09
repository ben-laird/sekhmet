/**
 * Main's `Receiver.fromMini` hands out main ends: a mini receiver viewed as
 * main ends with a main `Ending`, or a main `Result` of one, while its
 * values, its audience and its lifetime stay the mini receiver's own.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Result } from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { channel } from "@/src/channel/channel.ts";
import { Done, Ending } from "@/src/ending/main/mod.ts";
import type * as miniEnding from "@/src/ending/mini/mod.ts";
import * as mini from "../mini/mod.ts";
import { Receiver } from "./mod.ts";

/** What the failing source sends: the error its `Err` holds. */
const OFFLINE = "offline";

/** A mini channel of numbers, on a fresh panic runtime. */
function miniNumbers(): mini.Channel<number> {
	return mini.channel<number>({ panics: definePanicRuntime() });
}

/**
 * A mini receiver that passes its source's values on and, when the source
 * ends, ends with `end`: a stream whose end type is your own.
 */
function endingWith<R>({
	source,
	end,
}: {
	readonly source: mini.Receiver<number>;
	readonly end: R;
}): mini.Receiver<number, R> {
	return mini.operator({
		source,
		carry: () => end,
		start: (sink) => ({
			observer: (signal) => {
				core.match(signal)({
					Next: (value) => sink.send(value),
					Ended: () => sink.end(end),
				});
			},
		}),
	});
}

/** Subscribes to a main receiver, recording each end it hears. */
function endsOf<T, R>(receiver: Receiver<T, R>): R[] {
	const ends: R[] = [];
	receiver.subscribe((signal) => {
		signal.ended().inspect((outcome) => void ends.push(outcome.unwrap()));
	});
	return ends;
}

Deno.test("fromMini hands out a mini channel's Done as a main Ending", () => {
	// Given: a mini channel's receiver, viewed as main
	const { sender, receiver } = miniNumbers();
	const ends = endsOf(Receiver.fromMini(receiver));

	// When: the stream finishes
	sender.done();

	// Then: the view heard a main Done
	assertInstanceOf(ends[0], Ending, "the end should be a main Ending");

	assert(ends[0].isDone(), "the end should be Done");
});

Deno.test("fromMini hands out the view's own close as a main Ending", () => {
	// Given: a mini channel's receiver, viewed as main
	const { receiver } = miniNumbers();
	const view = Receiver.fromMini(receiver);
	const ends = endsOf(view);

	// When: the view closes
	view.close();

	// Then: the view heard a main Closed by the receiver
	assertInstanceOf(ends[0], Ending, "the close should be a main Ending");

	assertEquals(
		ends[0].closed().unwrap().by,
		"receiver",
		"the close should be Closed({ by: 'receiver' })",
	);
});

Deno.test("fromMini hands out mini failFast's Result ends as main, its Ok's Ending too", async (t) => {
	await t.step("an Err", () => {
		// Given: a mini fail-fast receiver, viewed as main
		const { sender, receiver } = mini.channel<
			miniResult.Result<number, string>
		>({ panics: definePanicRuntime() });
		const ends = endsOf(Receiver.fromMini(mini.failFast(receiver)));

		// When: the source sends an Err
		sender.send(miniResult.Err(OFFLINE));

		// Then: the end is a main Err holding the error
		assertInstanceOf(ends[0], Result, "the end should be a main Result");

		assertEquals(
			ends[0].unwrapErr(),
			OFFLINE,
			"the end should be Err holding the error",
		);
	});

	await t.step("an Ok of the source's Ending", () => {
		// Given: a mini fail-fast receiver, viewed as main
		const { sender, receiver } = mini.channel<
			miniResult.Result<number, string>
		>({ panics: definePanicRuntime() });
		const ends = endsOf(Receiver.fromMini(mini.failFast(receiver)));

		// When: the source finishes
		sender.done();

		// Then: the end is a main Ok of a main Done
		assertInstanceOf(ends[0], Result, "the end should be a main Result");

		const ending = ends[0].unwrap();

		assertInstanceOf(ending, Ending, "the Ok should hold a main Ending");

		assert(ending.isDone(), "the Ok should hold Done");
	});
});

Deno.test("fromMini hands out a Result end of your own as main too", () => {
	/** The value your own end holds. */
	const ANSWER = 42;

	// Given: a mini receiver ending with your own mini Ok, viewed as main
	const { sender, receiver } = miniNumbers();
	const own = endingWith({ source: receiver, end: miniResult.Ok(ANSWER) });
	const ends = endsOf(Receiver.fromMini(own));

	// When: the stream finishes
	sender.done();

	// Then: the end is a main Ok, its value as it was
	assertInstanceOf(ends[0], Result, "a mini Result end should come out main");

	assertEquals(ends[0].unwrap(), ANSWER, "the Ok's value should be untouched");
});

Deno.test("fromMini passes any other end, and an end already main, through as it is", async (t) => {
	await t.step("an end of your own type", () => {
		/** An end that is neither an Ending nor a Result. */
		const TOKEN = { reason: "drained" };

		// Given: a mini receiver ending with your own value, viewed as main
		const { sender, receiver } = miniNumbers();
		const ends = endsOf(
			Receiver.fromMini(endingWith({ source: receiver, end: TOKEN })),
		);

		// When: the stream finishes
		sender.done();

		// Then: the end is that very value
		assertStrictEquals(ends[0], TOKEN, "your own end should pass through");
	});

	await t.step("a main Ending", () => {
		/** A main end, built before the stream. */
		const FINISHED = Done();

		// Given: a mini receiver ending with a main Ending, viewed as main
		const { sender, receiver } = miniNumbers();
		const ends = endsOf(
			Receiver.fromMini(endingWith({ source: receiver, end: FINISHED })),
		);

		// When: the stream finishes
		sender.done();

		// Then: the end is that very Ending, not a copy
		assertStrictEquals(ends[0], FINISHED, "a main end should pass through");
	});
});

Deno.test("fromMini leaves the values as they are", () => {
	/** A value whose identity the view should keep. */
	const PAYLOAD = { id: 1 };

	// Given: a mini channel of objects, viewed as main
	const { sender, receiver } = mini.channel<{ readonly id: number }>({
		panics: definePanicRuntime(),
	});
	const heard: { readonly id: number }[] = [];
	Receiver.fromMini(receiver).subscribe((signal) => {
		signal.inspect((value) => void heard.push(value));
	});

	// When: a value is sent
	sender.send(PAYLOAD);

	// Then: the view heard that very value
	assertStrictEquals(heard[0], PAYLOAD, "a value should pass through");
});

Deno.test("a view's subscriptions count on the mini receiver's audience", () => {
	// Given: a mini channel's receiver, viewed as main
	const { receiver } = miniNumbers();
	const view = Receiver.fromMini(receiver);

	// When: the view is subscribed, then the subscription closes
	const subscription = view.subscribe(() => {});
	const whileSubscribed = mini.audience(receiver).observers();
	const viewCounts = view.meta.audience().observers();
	subscription.close();

	// Then: the mini receiver counted it, as the view did, then let it go
	assertEquals(whileSubscribed, 1, "the mini receiver should count it");

	assertEquals(viewCounts, 1, "the view should count it too");

	assertEquals(
		mini.audience(receiver).observers(),
		0,
		"closing the subscription should drop the count",
	);
});

Deno.test("a view shares the mini receiver's lifetime", async (t) => {
	await t.step("closing the view closes the mini receiver", () => {
		// Given: a mini channel's receiver, viewed as main
		const { receiver } = miniNumbers();
		const view = Receiver.fromMini(receiver);

		// When: the view closes
		view.close();

		// Then: the mini receiver's lifetime ended with it
		assertEquals(
			core.unionKinds(mini.lifetime(receiver).phase()),
			"Ended",
			"the mini receiver should be closed",
		);
	});

	await t.step(
		"a view that closes when unobserved closes with its last subscription",
		() => {
			// Given: a mini channel's receiver, viewed as main, closing when unobserved
			const { receiver } = miniNumbers();
			const shared = Receiver.fromMini(receiver).closeWhenUnobserved();
			const subscription = shared.subscribe(() => {});

			// When: its last subscription leaves
			subscription.close();

			// Then: it closed, as a mini one does, and the mini receiver didn't
			assertEquals(
				core.unionKinds(shared.lifetime().phase()),
				"Ended",
				"the view should close when nobody is listening",
			);

			assertEquals(
				core.unionKinds(mini.lifetime(receiver).phase()),
				"Alive",
				"the mini receiver should stay open",
			);
		},
	);
});

Deno.test("fromMini's overloads type a mini receiver's ends as main", () => {
	// Given: mini receivers ending with an Ending, failFast's Result, and a string
	const { receiver } = miniNumbers();
	const failing = mini.failFast(
		mini.channel<miniResult.Result<number, string>>({
			panics: definePanicRuntime(),
		}).receiver,
	);
	const own = endingWith({ source: receiver, end: OFFLINE });

	// When: each is viewed as main
	const ending = Receiver.fromMini(receiver);
	const result = Receiver.fromMini(failing);
	const other = Receiver.fromMini(own);

	// Then: an Ending end is main, failFast's Result is a main Result of a
	// main Ending, and any other end keeps its type
	assertType<IsExact<typeof ending, Receiver<number, Ending>>>(true);
	assertType<IsExact<typeof result, Receiver<number, Result<Ending, string>>>>(
		true,
	);
	assertType<IsExact<typeof other, Receiver<number, string>>>(true);
});

Deno.test("fromMini keeps a main receiver's type, and a Result end of your own", () => {
	// Given: a main fail-fast receiver, and a mini one ending with your own Result
	const app = channel<Result<number, string>>({
		panics: definePanicRuntime(),
	});
	const { receiver } = miniNumbers();
	const own = endingWith({ source: receiver, end: miniResult.Ok(OFFLINE) });

	// When: each is viewed as main
	const failing = Receiver.fromMini(app.receiver.failFast());
	const viewed = Receiver.fromMini(own);

	// Then: the main receiver keeps its type, and your own Result end keeps
	// its own types, not failFast's
	assertType<IsExact<typeof failing, Receiver<number, Result<Ending, string>>>>(
		true,
	);
	assertType<
		IsExact<typeof viewed, Receiver<number, miniResult.Result<string, never>>>
	>(true);
});

Deno.test("main merge of a mini receiver ends with a main Ending", () => {
	// Given: a main channel, and a mini one from a widget built with mini
	const app = channel<number>({ panics: definePanicRuntime() });
	const widget = miniNumbers();

	// When: the app merges the widget's receiver, and both finish
	const merged = app.receiver.merge([widget.receiver]);
	const ends = endsOf(merged);
	app.sender.done();
	widget.sender.done();

	// Then: the merge ended with a main Ending
	assertInstanceOf(ends[0], Ending, "the merge's end should be main");
});

Deno.test("main merge of a mini receiver viewed as main is typed with a main Ending", () => {
	// Given: a main channel, and a mini one from a widget built with mini
	const app = channel<number>({ panics: definePanicRuntime() });
	const widget = miniNumbers();

	// When: the app merges the widget's receiver, viewed as main
	const merged = app.receiver.merge([Receiver.fromMini(widget.receiver)]);

	// Then: the merge's end type is the main Ending alone
	assertType<IsExact<typeof merged, Receiver<number, Ending>>>(true);
});

Deno.test("main switchLatest of mini inner receivers ends with a main Ending, typed with a mini one too", () => {
	// Given: a main stream of mini receivers, from a widget built with mini
	const panics = definePanicRuntime();
	const connections = channel<mini.Receiver<number>>({ panics });
	const widget = mini.channel<number>({ panics });
	const latest = connections.receiver.switchLatest();
	const ends = endsOf(latest);

	// When: the outer is done, then the mini inner it follows
	connections.sender.send(widget.receiver);
	connections.sender.done();
	widget.sender.done();

	// Then: the end is main at runtime, while the type keeps the inner's
	// mini Ending, as merge's does (#337)
	assertInstanceOf(ends[0], Ending, "the flatten's end should be main");

	assertType<
		IsExact<typeof latest, Receiver<number, Ending | miniEnding.Ending>>
	>(true);
});
