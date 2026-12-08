/**
 * One like button, built twice: once for an embeddable widget that ships
 * only the tree-shakable mini forms, and once for the app, which chains
 * main methods. Each form hands out its own values. Mini's `channel` gives
 * a sender whose `send` returns a mini `Result`, read with free functions,
 * and mini's `subscribe` a subscription whose status is mini, even on a
 * main receiver. Main hands out main values with methods all the way down.
 *
 * Where the forms meet takes care. A mini free function applied to a main
 * `Signal` of objects needs its type arguments spelled out. A mini receiver
 * keeps its mini ends when viewed as main, so a main `merge` with a mini
 * arm ends with either kind of `Ending`; an `operator` with `carry` turns
 * its ends main.
 *
 * Exercises `@sekhmet/nun`'s main and mini `channel`, `map`, `subscribe`,
 * `Sender`, `SubscriptionStatus` and `Ending`, `Receiver.fromMini`, and
 * `operator` with `carry`.
 */

import * as core from "@sekhmet/enum/core/mini";
import * as miniResult from "@sekhmet/enum/result/mini";
import { channel, Ending, operator, type Receiver } from "@sekhmet/nun";
import * as miniEnding from "@sekhmet/nun/ending/mini";
import * as miniReceiver from "@sekhmet/nun/receiver/mini";
import * as miniSignal from "@sekhmet/nun/signal/mini";
import * as miniStatus from "@sekhmet/nun/status/mini";
import type * as miniSubscription from "@sekhmet/nun/subscription/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import * as miniPanic from "@sekhmet/panic/mini";
import * as miniOutcome from "@sekhmet/panic/outcome/mini";
import { assert, assertEquals } from "@std/assert";

/** One click of the button. */
interface Like {
	readonly user: string;
}

/** The likes every scenario sends. */
const LIKES: readonly Like[] = [{ user: "ada" }, { user: "bob" }];

/**
 * The widget's counter, mini forms only: it shows the running count, then
 * a word for the end.
 */
function miniCounter(likes: miniReceiver.Receiver<Like>): {
	readonly shown: string[];
	readonly subscription: miniSubscription.Subscription;
} {
	let count = 0;
	const counts = miniReceiver.map(likes, () => {
		count += 1;
		return count;
	});
	const shown: string[] = [];
	const subscription = miniReceiver.subscribe(counts, (signal) => {
		shown.push(
			core.match(signal)({
				Next: (n) => `${n} likes`,
				Ended: (outcome) => {
					if (miniOutcome.isPanicked(outcome)) return "broken";
					if (miniEnding.isDone(miniOutcome.unwrap(outcome))) return "final";
					return "closed";
				},
			}),
		);
	});
	return { shown, subscription };
}

/** The app's counter, main methods: the same behavior as the widget's. */
function mainCounter(likes: Receiver<Like>): string[] {
	let count = 0;
	const shown: string[] = [];
	likes
		.map(() => {
			count += 1;
			return count;
		})
		.subscribe((signal) => {
			shown.push(
				core.match(signal)({
					Next: (n) => `${n} likes`,
					Ended: (outcome) => {
						if (outcome.isPanicked()) return "broken";
						return outcome.unwrap().isDone() ? "final" : "closed";
					},
				}),
			);
		});
	// {}
	return shown;
}

/** Views a mini receiver's ends as main `Ending`s, through `carry`. */
function withMainEnds<T>(source: miniReceiver.Receiver<T>): Receiver<T> {
	return operator({
		source,
		carry: (end) => Ending.fromMini(end),
		start: (sink) => {
			return {
				observer: (signal) => {
					core.match(signal)({
						Next: sink.send,
						Ended: (outcome) => {
							sink.end(outcome.map((end) => Ending.fromMini(end)));
						},
					});
				},
			};
		},
	});
}

Deno.test("the widget, mini only: free functions read every value it is handed", () => {
	// Given: a mini channel of likes and the widget's counter
	const likes = miniReceiver.channel<Like>({
		panics: miniPanic.definePanicRuntime(),
	});
	const widget = miniCounter(likes.receiver);

	// When: two likes arrive, then the stream finishes, and a third is sent
	for (const like of LIKES) likes.sender.send(like);
	likes.sender.done();
	const late = likes.sender.send({ user: "cyd" });

	// Then: the counter counted to two, then ended; the late send's mini
	// Result and the mini status are read with free functions
	assertEquals(
		widget.shown,
		["1 likes", "2 likes", "final"],
		"the widget should count each like, then end",
	);

	assert(miniResult.isErr(late), "a send after done should be refused");

	assert(
		miniStatus.isEnded(widget.subscription.status()),
		"the widget's status should read as ended",
	);
});

Deno.test("the app, main only: the same counter with methods", () => {
	// Given: a main channel of likes and the app's counter
	const likes = channel<Like>({ panics: definePanicRuntime() });
	const shown = mainCounter(likes.receiver);

	// When: two likes arrive, then the stream finishes, and a third is sent
	for (const like of LIKES) likes.sender.send(like);
	likes.sender.done();
	const late = likes.sender.send({ user: "cyd" });

	// Then: the same count, and the refusal is a main Result with methods,
	// whose Closing names the sender, though it finished the stream rather
	// than closing it
	assertEquals(
		shown,
		["1 likes", "2 likes", "final"],
		"the app should count as the widget does",
	);

	assert(
		late.isErrAnd(({ by }) => by === "sender"),
		"a send after done should be refused, by the sender",
	);
});

Deno.test("mini's subscribe on a main receiver hands out a mini subscription", () => {
	// Given: the app's main channel, and the widget's mini counter on it
	const likes = channel<Like>({ panics: definePanicRuntime() });
	const widget = miniCounter(likes.receiver);

	// When: a like arrives, then the app closes the likes
	likes.sender.send({ user: "ada" });
	likes.sender.close();

	// Then: the widget heard mini signals and holds a mini status, read
	// with free functions down to the closer
	assertEquals(widget.shown, ["1 likes", "closed"], "the widget should count");

	const end = miniOutcome.unwrap(
		miniStatus.unwrapEnded(widget.subscription.status()),
	);

	assertEquals(
		miniEnding.unwrapClosed(end).by,
		"sender",
		"the mini status should hold the sender's close",
	);
});

Deno.test("a mini free function on a main Signal of objects takes its type arguments", () => {
	// Given: the app's likes, and a listener using mini's inspect on the main
	// signals the main subscribe hands out
	const likes = channel<Like>({ panics: definePanicRuntime() });
	const users: string[] = [];
	likes.receiver.subscribe((signal) => {
		// Without <Like, Ending>, TypeScript reads the Like as the Outcome.
		miniSignal.inspect<Like, Ending>(signal, ({ user }) => {
			users.push(user);
		});
	});

	// When: two likes arrive
	for (const like of LIKES) likes.sender.send(like);

	// Then: inspect saw both
	assertEquals(users, ["ada", "bob"], "inspect should see every like");
});

Deno.test("a mini arm keeps its mini ends in a main merge, until carried to main", () => {
	// Given: the app's likes and the widget's, merged in main, the widget's
	// arm carried to main ends first
	const app = channel<Like>({ panics: definePanicRuntime() });
	const widget = miniReceiver.channel<Like>({
		panics: miniPanic.definePanicRuntime(),
	});
	const all: Receiver<Like> = app.receiver.merge([
		withMainEnds(widget.receiver),
	]);
	const ends: string[] = [];
	all.subscribe((signal) => {
		if (signal.isEnded()) {
			ends.push(signal.unwrapEnded().unwrap().isDone() ? "done" : "closed");
		}
	});

	// When: the app finishes, then the widget
	app.sender.done();
	widget.sender.done();

	// Then: the merge ended with the widget's end, a main Ending with methods
	assertEquals(ends, ["done"], "the merged end should be main");
});
