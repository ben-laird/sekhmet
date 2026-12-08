/**
 * A server's request lifecycle. Each request the app accepts is a child
 * `@sekhmet/lifetime` lifetime with a cause type of its own, mapped from the
 * app's with `fromParent`, and a `@sekhmet/machine` machine that tracks its
 * phases (Received → Parsed → Handled → Closed). Its body is parsed with
 * `@sekhmet/schema`, and its timeout is a `@sekhmet/dispatch` controller,
 * fired by the test in place of a timer, that ends it early through
 * `endWhen`. A request that times out closes its machine, so the handler's
 * late result is rejected; another request is served; and when the app
 * shuts down, the requests still in flight close newest first, with the
 * app's cause. Nothing is reported to the `@sekhmet/panic` hook on the way.
 *
 * @module
 */

import { DispatchController } from "@sekhmet/dispatch";
import { Enum, type Split } from "@sekhmet/enum/core";
import * as mini from "@sekhmet/enum/core/mini";
import { None } from "@sekhmet/enum/option";
import { Ready } from "@sekhmet/enum/poll";
import { Err, Ok } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import {
	type Machine,
	machineWithWriter,
	type Spec,
	Unhandled,
	type Writer,
} from "@sekhmet/machine";
import type { PanicBoundary } from "@sekhmet/panic";
import * as outcome from "@sekhmet/panic/outcome";
import { object } from "@sekhmet/schema/composites";
import { number, string } from "@sekhmet/schema/primitives";
import { assert, assertEquals } from "@std/assert";
import { recordingPanicRuntime } from "../support/mod.ts";

/** What the app's lifetime ends with. */
type AppCause = "shutdown";

/** Why a request ends: served, timed out, or ended along with the app. */
type RequestCause =
	| { readonly kind: "served" }
	| { readonly kind: "timed out"; readonly afterMs: number }
	| { readonly kind: "app ended"; readonly because: AppCause };
// {}

/** An order, as a request's body parses to it. */
interface Order {
	/** What is ordered */
	readonly item: string;
	/** How many, a positive integer */
	readonly quantity: number;
}

/** A request's phases, each holding what it knows by then. */
type RequestStateVariants = Split<{
	Received: [id: string];
	Parsed: [order: Order];
	Handled: [status: number];
	Closed: [cause: RequestCause];
}>;

/** What moves a request from one phase to the next. */
type RequestEventVariants = Split<{
	parsed: [order: Order];
	handled: [status: number];
	close: [cause: RequestCause];
}>;

/**
 * A request's phases: each phase moves on to the next or closes, and
 * `Closed` is terminal.
 */
type RequestPhases = Spec<
	RequestStateVariants,
	RequestEventVariants,
	{
		Received: "parsed" | "close";
		Parsed: "handled" | "close";
		Handled: "close";
		Closed: never;
	}
>;
// {}

/** A request the app has accepted and not yet finished with. */
interface AcceptedRequest {
	/** The request's lifetime, a child of the app's, holding its id */
	readonly lifetime: Lifetime<string, RequestCause>;
	/** The machine tracking its phases */
	readonly phases: Machine<RequestPhases>;
	/** The only way to move its phases */
	readonly writer: Writer<RequestPhases>;
	/** The request's timeout, which a timer would fire with its duration */
	readonly timeout: DispatchController<number>;
}

/**
 * A machine for a request's phases, starting at `Received` with its id.
 * The machine hands out mini snapshots and arrivals, so they are read with
 * the mini core's functions.
 */
function requestPhases({
	id,
	panics,
}: {
	readonly id: string;
	readonly panics: PanicBoundary;
}) {
	return machineWithWriter<RequestPhases>({
		initial: new Enum("Received", id),
		table: {
			Received: {
				parsed: ({ event }) => Ok(new Enum("Parsed", mini.union(event))),
				close: ({ event }) => Ok(new Enum("Closed", mini.union(event))),
			},
			Parsed: {
				handled: ({ event }) => Ok(new Enum("Handled", mini.union(event))),
				close: ({ event }) => Ok(new Enum("Closed", mini.union(event))),
			},
			Handled: {
				close: ({ event }) => Ok(new Enum("Closed", mini.union(event))),
			},
			Closed: {},
		},
		panics,
	});
}

/**
 * How the server accepts a request: a child of `app` holding `id`, whose
 * cause maps the app's into a request's, set to end when its timeout fires,
 * with a machine that its cleanup closes with the request's cause. The
 * cleanup logs `close <id>: <kind>` first.
 */
function acceptRequest({
	app,
	id,
	log,
	panics,
}: {
	readonly app: Lifetime<undefined, AppCause>;
	readonly id: string;
	readonly log: string[];
	readonly panics: PanicBoundary;
}): AcceptedRequest {
	const lifetime = app.child({
		value: id,
		fromParent: (because): RequestCause => ({ kind: "app ended", because }),
	});
	const timeout = new DispatchController<number>({ panics });
	lifetime.endWhen(
		timeout.signal.map((afterMs): RequestCause => {
			return { kind: "timed out", afterMs };
		}),
	);
	const { machine: phases, writer } = requestPhases({ id, panics });
	lifetime.defer((cause) => {
		log.push(`close ${id}: ${cause.kind}`);

		// Unwrapped, so a close the machine rejects fails the request's
		// teardown and reaches the hook instead of passing unseen.
		writer
			.send(new Enum("close", cause))
			.poll()
			.expectReady("a sync handler should settle the close at once")
			.unwrap()
			.unwrap();
		// {}
	});
	return { lifetime, phases, writer, timeout };
}

/** An order's schema: a non-empty item and a positive integer quantity. */
function orderSchema() {
	return object({
		shape: {
			item: string({ trim: true, minLength: 1 }),
			quantity: number({ int: true, min: 1 }),
		},
	});
}

/**
 * Parses a request's body with the order schema and moves its phases to
 * `Parsed`. The bodies here are valid, so a failed parse panics the test.
 */
function parseBody({
	request,
	body,
	panics,
}: {
	readonly request: AcceptedRequest;
	readonly body: unknown;
	readonly panics: PanicBoundary;
}): Order {
	const order = orderSchema()
		.parse({ input: body, panics })
		.poll()
		.expectReady("a sync schema should settle its parse at once")
		.unwrap()
		.unwrap();
	// {}

	request.writer.send(new Enum("parsed", order));
	return order;
}

/** The kind of phase a request's machine is in now. */
function phaseOf(request: AcceptedRequest): string {
	return mini.unionKinds(request.phases.state());
}

Deno.test("a request that times out ends early and rejects its handler's late result, another is served, and the app's end closes the rest newest first", () => {
	/** How long the server gives a request, in milliseconds. */
	const TIMEOUT_MS = 30_000;

	/** The status a handled order answers with. */
	const CREATED = 201;

	/** The cause the app shuts down with. */
	const SHUTDOWN: AppCause = "shutdown";

	/** The order body every parsed request carries. */
	const ORDER_BODY = { item: " widget ", quantity: 2 };

	/** The order {@linkcode ORDER_BODY} parses to. */
	const ORDER: Order = { item: "widget", quantity: 2 };

	/** The phase transitions of a served request: parsed, handled, closed. */
	const SERVED_GENERATION = 3;

	/** The request whose handler outlives its timeout. */
	const SLOW_ID = "req-1";

	/** The request served before the app shuts down. */
	const QUICK_ID = "req-2";

	/** The older of the requests still in flight at shutdown, parsed. */
	const OLDER_ID = "req-3";

	/** The newer of the requests still in flight at shutdown, just received. */
	const NEWER_ID = "req-4";

	/** How the server ends a request it has answered. */
	const SERVED: RequestCause = { kind: "served" };

	// Given: an app lifetime, and a log of each request's close
	const { panics, reported } = recordingPanicRuntime();
	const app = new Lifetime<undefined, AppCause>({ value: undefined, panics });
	const log: string[] = [];

	// Given: four requests accepted in order, the first three parsed
	const slow = acceptRequest({ app, id: SLOW_ID, log, panics });
	const quick = acceptRequest({ app, id: QUICK_ID, log, panics });
	const older = acceptRequest({ app, id: OLDER_ID, log, panics });
	const newer = acceptRequest({ app, id: NEWER_ID, log, panics });
	const parsed = [slow, quick, older].map((request) => {
		return parseBody({ request, body: ORDER_BODY, panics });
	});

	// When: the slow request's timeout fires before its handler finishes
	slow.timeout.dispatch(TIMEOUT_MS);

	// Then: its lifetime ended at once, cleanly, with the timeout's cause
	const timedOut: RequestCause = { kind: "timed out", afterMs: TIMEOUT_MS };

	assertEquals(
		slow.lifetime.ended.poll(),
		Ready(Ok(timedOut)),
		"the timed-out request should end at once, cleanly, with the timeout's cause",
	);

	assertEquals(
		slow.lifetime.value(),
		None(),
		"the timed-out request should drop its value",
	);

	// Then: its cleanup closed its machine with that cause
	const closed = slow.phases.state();

	assertEquals(
		mini.union(closed),
		timedOut,
		"the timed-out request's machine should be Closed with the timeout's cause",
	);

	assert(
		slow.phases.isTerminal(),
		"a closed request's machine should be terminal",
	);

	// When: its handler finishes late and reports the result
	const late = new Enum<RequestEventVariants>("handled", CREATED);
	const rejected = slow.writer
		.send(late)
		.poll()
		.expectReady("a send to a terminal machine should settle at once");
	// {}

	// Then: the closed machine rejects it as Unhandled, and stays closed
	assertEquals(
		rejected,
		outcome.Ok(Err(Unhandled<RequestPhases>({ state: closed, event: late }))),
		"a closed request's machine should reject the late result as Unhandled",
	);

	assertEquals(
		slow.phases.state(),
		closed,
		"a rejected event should leave the closed machine as it was",
	);

	// When: the quick request is handled and served
	quick.writer.send(new Enum("handled", CREATED));
	const served = quick.lifetime.end(SERVED);

	// Then: it ended cleanly as served, through every phase to Closed
	assertEquals(
		served.poll(),
		Ready(Ok(SERVED)),
		"the served request should end at once, cleanly, as served",
	);

	assertEquals(
		mini.union(quick.phases.state()),
		SERVED,
		"the served request's machine should be Closed as served",
	);

	assertEquals(
		quick.phases.generation(),
		SERVED_GENERATION,
		"the served request should have moved through parsed, handled and closed",
	);

	// When: its timeout fires after it was served
	quick.timeout.dispatch(TIMEOUT_MS);

	// Then: it keeps its own cause, since its end released the link
	assertEquals(
		quick.lifetime.ending.poll(),
		Ready(SERVED),
		"a timeout after the request was served should not change its cause",
	);

	// When: the app shuts down with two requests still in flight
	const appEnded = app.end(SHUTDOWN);

	// Then: the app's teardown succeeded at once
	assertEquals(
		appEnded.poll(),
		Ready(Ok(SHUTDOWN)),
		"the app should end at once, cleanly, with its cause",
	);

	// Then: the in-flight requests closed newest first, after the two that
	// had already ended by themselves and left the app's stack
	assertEquals(
		log,
		[
			`close ${SLOW_ID}: timed out`,
			`close ${QUICK_ID}: served`,
			`close ${NEWER_ID}: app ended`,
			`close ${OLDER_ID}: app ended`,
		],
		"the app's end should close only the requests in flight, newest first",
	);

	// Then: each ended with the app's cause, mapped into a request's, and
	// closed its machine from the phase it had reached
	const appCause: RequestCause = { kind: "app ended", because: SHUTDOWN };

	for (const request of [older, newer]) {
		assertEquals(
			request.lifetime.ending.poll(),
			Ready(appCause),
			"a request in flight should end with the app's cause, mapped",
		);

		assertEquals(
			mini.union(request.phases.state()),
			appCause,
			"a request in flight should close its machine with the mapped cause",
		);
	}

	// Then: every parse produced the order, every machine is closed, and
	// nothing was reported to the hook
	assertEquals(
		parsed,
		[ORDER, ORDER, ORDER],
		"every parsed body should be the trimmed order",
	);

	assertEquals(
		[slow, quick, older, newer].map(phaseOf),
		["Closed", "Closed", "Closed", "Closed"],
		"every request's machine should end Closed",
	);

	assertEquals(reported, [], "nothing should be reported to the panic hook");
});
