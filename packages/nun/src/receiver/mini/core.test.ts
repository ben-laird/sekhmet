import { unionKinds } from "@sekhmet/enum/core/mini";
import { Err, isErr, type Result } from "@sekhmet/enum/result/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { isOkAnd, isPanicked, unwrap } from "@sekhmet/panic/outcome/mini";
import { sealed } from "@sekhmet/primordials/seal";
import { getStructParams } from "@sekhmet/primordials/struct";
import { isPending, wait } from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertRejects,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type { Closer, Ending } from "@/src/ending/mini/core.ts";
import { isClosed, isDone } from "@/src/ending/mini/predicates.ts";
import { unwrapClosed } from "@/src/ending/mini/unwrap.ts";
import { isEnded } from "@/src/signal/mini/predicates.ts";
import { inspect } from "@/src/signal/mini/transform.ts";
import { unwrapEnded } from "@/src/signal/mini/unwrap.ts";
import type { Subscription } from "@/src/subscription/mini/subscription.ts";
import { audience } from "./audience.ts";
import { channel } from "./channel.ts";
import {
	close,
	lifetime,
	Receiver,
	subscribe,
	type Values,
	values,
} from "./core.ts";
import { failFast } from "./fail-fast.ts";
import { map } from "./transform.ts";

function kindsOf<T>(receiver: Receiver<T>): string[] {
	const heard: string[] = [];
	subscribe(receiver, (signal) => void heard.push(unionKinds(signal)));
	return heard;
}

/** Subscribes to a receiver, recording the closer of each `Closed` end it hears. */
function closersOf<T>(receiver: Receiver<T>): Closer[] {
	const closers: Closer[] = [];
	subscribe(receiver, (signal) => {
		if (!isEnded(signal)) return;
		const end = unwrapEnded(signal);
		if (isOkAnd(end, isClosed)) {
			closers.push(unwrapClosed(unwrap(end)).by);
		}
	});
	return closers;
}

Deno.test("anyone may subscribe to a receiver, and every subscriber hears every signal", () => {
	// Given: a channel with two subscribers
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const first = kindsOf(receiver);
	const second = kindsOf(receiver);

	// When: a value and an end are sent
	sender.send("a");
	sender.done();

	// Then: both heard both
	assertEquals(
		first,
		["Next", "Ended"],
		"the first subscriber should hear every signal",
	);

	assertEquals(
		second,
		["Next", "Ended"],
		"the second subscriber should hear every signal",
	);
});

Deno.test("closing a receiver delivers Closed by receiver once, and refuses its sender", () => {
	// Given: a channel with a subscriber
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	const closings: unknown[] = [];
	subscribe(receiver, (signal) => {
		if (isEnded(signal)) closings.push(signal);
	});

	// When: the receiver is closed twice, and the sender sends
	close(receiver);
	close(receiver);
	const sent = sender.send("late");

	// Then: one end was heard, the send was refused, and the
	// sender's own lifetime is untouched
	assertEquals(
		closings.length,
		1,
		"the receiver's subscribers should hear the end once",
	);

	assertEquals(
		unionKinds(lifetime(receiver).phase()),
		"Ended",
		"closing should end the receiver's lifetime",
	);

	assertEquals(
		unionKinds(sent),
		"Err",
		"a send after the receiver closed should be refused",
	);

	assertEquals(
		unionKinds(sender.lifetime().phase()),
		"Alive",
		"closing the receiver should leave the sender alive",
	);
});

Deno.test("a receiver delivers its close before a cleanup deferred on its lifetime runs", () => {
	/** Who closed: the receiver, though its cleanup closes the sender. */
	const CLOSER: Closer = "receiver";

	// Given: a receiver whose lifetime defers closing its sender
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const closers = closersOf(receiver);
	lifetime(receiver).defer(() => void sender.close());

	// When: the receiver is closed
	close(receiver);

	// Then: its subscribers heard the receiver close, and the cleanup ran
	assertEquals(
		closers,
		[CLOSER],
		"subscribers should hear the closer who closed, not the cleanup's",
	);

	assertEquals(
		unionKinds(sender.lifetime().phase()),
		"Ended",
		"the deferred cleanup should still run, after the close",
	);
});

Deno.test("a view built by map delivers its close before a cleanup deferred on its lifetime runs", () => {
	/** Who closed: the mapped view, though its cleanup closes the sender. */
	const CLOSER: Closer = "receiver";

	// Given: a mapped view whose lifetime defers closing the channel's sender
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const doubled = map(receiver, (n) => n * 2);
	const closers = closersOf(doubled);
	lifetime(doubled).defer(() => void sender.close());

	// When: the mapped view is closed
	close(doubled);

	// Then: its subscribers heard the view close, not the sender
	assertEquals(
		closers,
		[CLOSER],
		"the view's subscribers should hear the view's own close",
	);
});

Deno.test("a stream ending leaves the receiver itself alive, and a late subscriber hears the end", () => {
	// Given: a channel whose sender closed
	const { sender, receiver } = channel<string>({
		panics: definePanicRuntime(),
	});
	sender.close();

	// When: someone subscribes afterwards
	const late = kindsOf(receiver);

	// Then: they heard the end at once, and the receiver is still alive
	assertEquals(
		late,
		["Ended"],
		"a late subscriber should hear the end at once",
	);

	assertEquals(
		unionKinds(lifetime(receiver).phase()),
		"Alive",
		"the source receiver should stay alive",
	);
});

Deno.test("an observer handed its own subscription can close it, hearing one message", () => {
	/** The one message the closing observer hears. */
	const FIRST = 1;

	/** A message sent after it closed. */
	const SECOND = 2;

	// Given: one observer that closes its own subscription at its first
	// value, and another that hears everything
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const heardOnce: number[] = [];
	const handed: Subscription[] = [];
	const once = subscribe(receiver, (signal, subscription) => {
		handed.push(subscription);
		inspect(signal, (value) => {
			heardOnce.push(value);
			subscription.close();
		});
	});
	const other = kindsOf(receiver);

	// When: two values and an end are sent
	sender.send(FIRST);
	sender.send(SECOND);
	sender.done();

	// Then: the closing observer heard one value and is Unsubscribed; the
	// other heard every signal
	assertEquals(
		heardOnce,
		[FIRST],
		"an observer that closed its subscription should hear nothing more",
	);

	assertStrictEquals(
		handed[0],
		once,
		"the observer should be handed the subscription subscribe returns",
	);

	assertEquals(
		unionKinds(once.status()),
		"Unsubscribed",
		"a subscription its observer closed should be Unsubscribed",
	);

	assertEquals(
		other,
		["Next", "Next", "Ended"],
		"the other observers should still hear every signal",
	);
});

Deno.test("an observer on an already-ended receiver reads its subscription without a throw", () => {
	// Given: a channel whose stream already ended
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	sender.done();

	// When: an observer that reads its own subscription subscribes
	const statuses: string[] = [];
	const handed: Subscription[] = [];
	const late = subscribe(receiver, (_signal, subscription) => {
		handed.push(subscription);
		statuses.push(unionKinds(subscription.status()));
	});

	// Then: it read Ended during subscribe, from the subscription subscribe
	// returns, which has ended and detached
	assertEquals(
		statuses,
		["Ended"],
		"the observer should read its subscription's Ended status, not throw",
	);

	assertStrictEquals(
		handed[0],
		late,
		"the observer should be handed the subscription subscribe returns",
	);

	assertEquals(
		unionKinds(late.lifetime().phase()),
		"Ended",
		"the end heard during subscribe should end the subscription's lifetime",
	);
});

Deno.test("using closes a receiver at the end of its scope", () => {
	// Given: a subscriber on a receiver bound with using
	const { receiver } = channel<string>({ panics: definePanicRuntime() });
	const heard = kindsOf(receiver);

	// When: the scope ends
	{
		using _scoped = receiver;
	}

	// Then: the subscriber heard the end
	assertEquals(heard, ["Ended"], "the subscriber should hear the end");
});

Deno.test("a Receiver is covariant in its value type", () => {
	// Given: a receiver of "a"
	const { receiver } = channel<"a">({ panics: definePanicRuntime() });

	// When: it is widened, and a wide one narrowed (never run)
	const wide: Receiver<string> = receiver;
	const misuse = (): void => {
		// @ts-expect-error: narrowing a receiver's value type is rejected
		const _narrow: Receiver<"a"> = wide;
	};

	// Then: the widened receiver still is one
	assertEquals(
		wide instanceof Receiver,
		true,
		"the widened receiver should still be a Receiver",
	);

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});

Deno.test("a receiver can't send: it has no send, done or deliver", () => {
	// Given: a receiver
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: its members are read

	// Then: none of them sends
	for (const name of ["send", "done", "deliver"]) {
		assertEquals(
			name in receiver,
			false,
			"the receiver should hold no sending method",
		);
	}
});

Deno.test("a receiver's params name neither its node nor its closer", () => {
	// Given: a channel's receiver, and its params
	const { receiver } = channel<number>({ panics: definePanicRuntime() });
	const params = getStructParams(receiver);

	// When: userland tries to read observe, closed or the lifetime from them (never run)
	const misuse = (): void => {
		// @ts-expect-error: a receiver's way to observe has no public key
		const _observe = params.observe;
		// @ts-expect-error: nor does the closer its views inherit
		const _closed = params.closed;
		// @ts-expect-error: the lifetime is read through lifetime(receiver)
		const _lifetime = params.lifetime;
	};

	// Then: the params hold one key, the sealed box, and the misuse never compiled
	assertEquals(
		Reflect.ownKeys(params),
		[sealed],
		"the params should hold only the receiver's sealed box",
	);

	assertEquals(typeof misuse, "function", "the misuse should only type-check");
});

Deno.test("values yields each value, then finishes, with the end in ended", async () => {
	// Given: values sent before the loop starts reading, so after values() subscribed
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = values(receiver);
	sender.send(1);
	sender.send(2);
	sender.done();

	// When: the loop reads them
	const heard: number[] = [];
	for await (const n of numbers) {
		heard.push(n);
	}
	const ended = await wait(numbers.ended);

	// Then: it read each value, and ended holds the stream's Done
	assertEquals(heard, [1, 2], "the loop should read every value in order");

	assert(
		isOkAnd(ended, (end) => isDone(end)),
		"ended should hold the stream's Done",
	);
	assertType<IsExact<typeof numbers, Values<number, Ending>>>(true);
});

Deno.test("for await over a receiver waits for values sent later", async () => {
	// Given: a loop already waiting on a receiver
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const reading = (async () => {
		const heard: number[] = [];
		for await (const n of receiver) {
			heard.push(n);
		}
		return heard;
	})();

	// When: a value and the end arrive after a turn of the event loop
	await Promise.resolve();
	sender.send(1);
	await Promise.resolve();
	sender.done();

	// Then: the loop read the value and finished
	assertEquals(
		await reading,
		[1],
		"the loop should read each value, then finish",
	);
});

Deno.test("breaking out of the loop closes its subscription", async () => {
	// Given: a loop that breaks on the first value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = values(receiver);
	sender.send(1);

	// When: it breaks, then the stream goes on and ends
	for await (const _n of numbers) {
		break;
	}
	sender.send(2);
	sender.done();
	const after = await numbers.next();

	// Then: the iterator is finished, and ended never heard the end
	assertEquals(after.done, true, "the iterator should be done after a break");

	assert(
		isPending(numbers.ended),
		"ended should stay pending once the subscription closed",
	);
});

Deno.test("with preventCancel, a break keeps the subscription, so ended settles", async () => {
	// Given: a loop that breaks on the first value, keeping its subscription
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = values(receiver, { preventCancel: true });
	sender.send(1);

	// When: it breaks, then the stream ends
	for await (const _n of numbers) {
		break;
	}
	sender.done();

	// Then: ended holds the stream's Done
	assert(
		isOkAnd(await wait(numbers.ended), (end) => isDone(end)),
		"ended should settle with the end heard after the break",
	);
});

/** Reads an iterator with `for await` until it finishes. */
async function readAll<T>(iterator: AsyncIterable<T>): Promise<T[]> {
	const heard: T[] = [];
	for await (const value of iterator) {
		heard.push(value);
	}
	return heard;
}

/** Reads an iterator's first value with `for await`, then breaks. */
async function readFirst<T>(
	iterator: AsyncIterable<T>,
): Promise<T | undefined> {
	for await (const value of iterator) {
		return value;
	}
	return undefined;
}

Deno.test("with preventCancel, a break pauses the iterator, and the next loop resumes with nothing dropped", async () => {
	/** The value sent while the iterator is paused. */
	const WHILE_PAUSED = 3;

	// Given: a preventCancel iterator holding two values
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = values(receiver, { preventCancel: true });
	sender.send(1);
	sender.send(2);

	// When: a loop reads the first and breaks, a value arrives while it is
	// paused, then the stream ends and another loop reads on
	const first = await readFirst(numbers);
	sender.send(WHILE_PAUSED);
	const pausedObservers = audience(receiver).observers();
	sender.done();
	const rest = await readAll(numbers);

	// Then: the second loop read on where the first stopped, the paused
	// iterator stayed one observer, and ended holds the Done
	assertEquals(first, 1, "the first loop should read the first value");

	assertEquals(
		rest,
		[2, WHILE_PAUSED],
		"the next loop should read the buffered value and the one sent while paused",
	);

	assertEquals(
		pausedObservers,
		1,
		"a paused iterator should stay one observer",
	);

	assertEquals(
		audience(receiver).observers(),
		0,
		"the end should leave no observer",
	);

	assert(
		isOkAnd(await wait(numbers.ended), (end) => isDone(end)),
		"ended should hold the stream's Done",
	);
});

Deno.test("with preventCancel, an end that arrives while paused settles ended, and the next loop reads the buffer, then finishes", async () => {
	/** The value left buffered when the loop breaks. */
	const BUFFERED = 2;

	// Given: a preventCancel iterator paused after its first value
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = values(receiver, { preventCancel: true });
	sender.send(1);
	sender.send(BUFFERED);
	await readFirst(numbers);

	// When: the stream ends while it is paused, then a loop resumes, and a
	// third loop starts after that
	sender.done();
	const settledWhilePaused = !isPending(numbers.ended);
	const resumed = await readAll(numbers);
	const afterwards = await readAll(numbers);

	// Then: ended settled at once; the resumed loop read the buffer and
	// finished, and the iterator is done for good
	assert(settledWhilePaused, "the end should settle ended while paused");

	assertEquals(resumed, [BUFFERED], "the resumed loop should read the buffer");

	assertEquals(afterwards, [], "a finished iterator should read nothing more");
});

Deno.test("with preventCancel, a panic while paused rejects the next loop once, after the buffered values", async () => {
	/** The value the mapping throws on. */
	const BAD = 3;

	/** The value sent while paused, before the panic. */
	const WHILE_PAUSED = 2;

	// Given: a quiet runtime, a mapping that throws on BAD, and a
	// preventCancel iterator paused after its first value
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const numbers = values(
		map(receiver, (n) => {
			if (n === BAD) throw "bad mapping";
			return n;
		}),
		{ preventCancel: true },
	);
	sender.send(1);
	await readFirst(numbers);

	// When: a value, then the panic, arrive while it is paused, and a loop
	// resumes
	sender.send(WHILE_PAUSED);
	sender.send(BAD);
	const heard: number[] = [];
	const resuming = (async () => {
		for await (const n of numbers) {
			heard.push(n);
		}
	})();

	// Then: the resumed loop read the value before the panic, then rejected
	// with it; a later loop finishes quietly, and ended holds the Panicked
	const rejection = await assertRejects(
		() => resuming,
		Panic,
		undefined,
		"the resumed loop should reject with the panic",
	);

	assertEquals(
		rejection.cause,
		"bad mapping",
		"the panic should be caused by the mapping's throw",
	);

	assertEquals(
		heard,
		[WHILE_PAUSED],
		"the resumed loop should read the value before the panic",
	);

	assertEquals(
		await readAll(numbers),
		[],
		"a later loop should finish without rejecting again",
	);

	assert(
		isPanicked(await wait(numbers.ended)),
		"ended should hold the Panicked",
	);
});

Deno.test("closing the receiver gives up a paused iterator: its subscription ends, and ended says the receiver closed", async () => {
	// Given: a preventCancel iterator over a view of its own, paused
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const view = map(receiver, (n) => n);
	const numbers = values(view, { preventCancel: true });
	sender.send(1);
	await readFirst(numbers);

	// When: the reader gives it up by closing the view
	close(view);

	// Then: nothing observes the view or the channel any more, the end says
	// the receiver closed, and the channel itself is still open
	assertEquals(
		audience(view).observers(),
		0,
		"the view should have no observer left",
	);

	assertEquals(
		audience(receiver).observers(),
		0,
		"the closed view should stop observing the channel",
	);

	assert(
		isOkAnd(
			await wait(numbers.ended),
			(end) => isClosed(end) && unwrapClosed(end).by === "receiver",
		),
		"ended should say the receiver closed",
	);

	assert(
		!isErr(sender.send(1)),
		"the channel should still take sends: only the view closed",
	);
});

Deno.test("without preventCancel, an end that arrived before the break has already settled ended", async () => {
	// Given: an iterator whose stream sent a value and ended before any read
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = values(receiver);
	sender.send(1);
	sender.done();

	// When: a loop breaks at the first value
	await readFirst(numbers);

	// Then: ended had heard the end before the break, and the iterator is done
	assert(
		isOkAnd(await wait(numbers.ended), (end) => isDone(end)),
		"ended should hold the Done that came before the break",
	);

	assertEquals(
		(await numbers.next()).done,
		true,
		"the break should still finish the iterator",
	);
});

Deno.test("two loops at once over one preventCancel iterator share its values, and one's break leaves the other reading", async () => {
	/** The value sent after the first loop broke. */
	const LATER = 2;

	// Given: two loops reading one preventCancel iterator, both waiting
	const { sender, receiver } = channel<number>({
		panics: definePanicRuntime(),
	});
	const numbers = values(receiver, { preventCancel: true });
	const breaking = readFirst(numbers);
	const reading = readAll(numbers);

	// When: a value arrives, the first loop takes it and breaks, then another
	// value and the end arrive
	sender.send(1);
	const taken = await breaking;
	sender.send(LATER);
	sender.done();

	// Then: each value went to one loop, the first waiter first, and the
	// other loop read on to the end
	assertEquals(taken, 1, "the first waiting loop should take the first value");

	assertEquals(
		await reading,
		[LATER],
		"the other loop should read on after the break",
	);
});

Deno.test("a panic rejects the loop with its payload, after the values before it", async () => {
	// Given: a quiet runtime, and a mapping that throws on 2
	const panics = definePanicRuntime();
	panics.setHook(() => {});
	const { sender, receiver } = channel<number>({ panics });
	const numbers = values(
		map(receiver, (n) => {
			if (n === 2) throw "bad mapping";
			return n;
		}),
	);
	sender.send(1);
	sender.send(2);

	// When: the loop reads
	const heard: number[] = [];
	const reading = (async () => {
		for await (const n of numbers) {
			heard.push(n);
		}
	})();

	// Then: it read 1, then rejected with the panic, which ended holds too
	const rejection = await assertRejects(
		() => reading,
		Panic,
		undefined,
		"the loop should reject with the panic",
	);

	assertEquals(
		rejection.cause,
		"bad mapping",
		"the panic should be caused by the mapping's throw",
	);

	assertEquals(heard, [1], "the loop should read the value before the panic");

	assert(
		isPanicked(await wait(numbers.ended)),
		"ended should hold the Panicked",
	);
});

Deno.test("an Err end finishes the loop, or rejects it with rejectErr", async () => {
	/** The error each source sends. */
	const LOST = "connection lost";

	// Given: two loops over failFast streams that send an Err
	const panics = definePanicRuntime();
	const quiet = channel<Result<number, string>>({ panics });
	const strict = channel<Result<number, string>>({ panics });
	const lenient = values(failFast(quiet.receiver));
	const rejecting = values(failFast(strict.receiver), { rejectErr: true });

	// When: each source sends an Err
	quiet.sender.send(Err(LOST));
	strict.sender.send(Err(LOST));

	// Then: the default loop finishes with the Err in ended; rejectErr rejects
	const heard: number[] = [];
	for await (const n of lenient) {
		heard.push(n);
	}

	assertEquals(heard, [], "the default loop should finish quietly");

	assert(
		isOkAnd(await wait(lenient.ended), (end) => isErr(end)),
		"ended should hold the Err",
	);

	const rejection = await assertRejects(async () => {
		for await (const _n of rejecting) {
			// The source sent no Ok value.
		}
	}, "a rejectErr loop should reject");

	assertEquals(rejection, LOST, "it should reject with the error itself");
});

Deno.test("a Receiver is covariant in its end type", () => {
	// Given: a receiver that ends with an Ending
	const { receiver } = channel<number>({ panics: definePanicRuntime() });

	// When: it is widened to a wider end type, and a wide one narrowed (never run)
	const widened: Receiver<number, Ending | string> = receiver;
	const misuse = (): void => {
		// @ts-expect-error: narrowing a receiver's end type is rejected
		const _narrowed: Receiver<number, Ending> = widened;
	};

	// Then: the widening holds, and the misuse never compiled
	assertEquals(
		widened instanceof Receiver,
		true,
		"the widened receiver should still be a Receiver",
	);

	assertEquals(typeof misuse, "function", "the misuse should only be compiled");
});
