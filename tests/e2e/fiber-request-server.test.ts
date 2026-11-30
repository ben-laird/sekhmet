/**
 * An API server that handles each request as a `@sekhmet/effect` fiber on
 * one shared `adaptive` scheduler. The server's dependencies, a customer
 * directory and a stock ledger, arrive as the runtime's input. A
 * `@sekhmet/schema` schema parses each body, and a body it rejects becomes
 * the effect's typed failure and then a 400. The handler `zip`s its two
 * lookups, so they run side by side. Each request is a child of the
 * server's `@sekhmet/lifetime` lifetime, and its cleanup cancels the
 * request's fiber; a `@sekhmet/dispatch` controller, fired by the test in
 * place of a timer, is the request's timeout. A timed-out request answers
 * 504 and aborts its lookups; shutting the server down cancels the
 * requests still in flight, which answer 503; and the recording
 * `@sekhmet/panic` hook stays quiet. Fiber results are read as
 * `@sekhmet/enum` main `Result`s, and time is `@std/testing`'s `FakeTime`.
 *
 * @module
 */

import { DispatchController } from "@sekhmet/dispatch";
import { Async, Ready } from "@sekhmet/effect/continuation";
import { Effect, Failure } from "@sekhmet/effect/effect";
import { Failed } from "@sekhmet/effect/effect-error";
import { fork } from "@sekhmet/effect/fiber";
import * as fiberError from "@sekhmet/effect/fiber-error";
import { Runtime } from "@sekhmet/effect/runtime";
import { adaptive, Scheduler } from "@sekhmet/effect/scheduler";
import { Err, Ok, Result } from "@sekhmet/enum/result";
import { Lifetime } from "@sekhmet/lifetime";
import type { PanicBoundary } from "@sekhmet/panic";
import { block } from "@sekhmet/primordials/scoping";
import { object } from "@sekhmet/schema/composites";
import { number, string } from "@sekhmet/schema/primitives";
import { assertEquals } from "@std/assert";
import { FakeTime } from "@std/testing/time";
import { recordingPanicRuntime } from "../support/mod.ts";

/** Why a request, or the whole server, stops. */
type Ending = "answered" | "timed out" | "shut down";

/** An order, as a request's body parses to it. */
interface Order {
	/** Who orders */
	readonly customerId: string;
	/** What is ordered */
	readonly sku: string;
	/** How many, a positive integer */
	readonly quantity: number;
}

/** A customer, as the directory knows them. */
interface Customer {
	/** The customer's id */
	readonly id: string;
	/** The name an order confirmation greets them by */
	readonly name: string;
}

/** What the server answers a request with. */
interface Response {
	/** The HTTP status */
	readonly status: number;
	/** The body, as text */
	readonly body: string;
}

/** A typed failure of the handler, which it answers with its status. */
interface Problem {
	/** The HTTP status to answer with */
	readonly status: number;
	/** What went wrong, for the body */
	readonly detail: string;
}

/** A remote lookup: a key, and the signal that aborts it. */
type Lookup<T> = (key: string, signal: AbortSignal) => Promise<T>;

/** The server's dependencies, which every handler reads from its input. */
interface Deps {
	/** Finds a customer by id */
	readonly findCustomer: Lookup<Customer>;
	/** Counts the units of a SKU in stock */
	readonly countStock: Lookup<number>;
}

/** How long the customer directory takes to answer, in milliseconds. */
const CUSTOMER_MS = 20;

/** How long the stock ledger takes to answer, in milliseconds. */
const STOCK_MS = 50;

/** A SKU the stock ledger hangs on counting, until the request gives up. */
const BACKORDER = "backorder";

/** The units of every other SKU in stock. */
const IN_STOCK = 10;

/** What the server answers a body the schema rejects with. */
const BAD_REQUEST: Problem = { status: 400, detail: "malformed order" };

/** What a request answers once a cancellation ends it, by why. */
const STATUS_FOR: Record<Exclude<Ending, "answered">, number> = {
	"timed out": 504,
	"shut down": 503,
};

/**
 * A lookup that answers `answer(key)` after `latencyMs(key)` on a timer,
 * or never when that is `"hangs"`. Aborting it clears the timer, logs
 * `<name> <key>` to `aborted`, and rejects with the signal's reason, as
 * `fetch` does.
 */
function fakeLookup<T>({
	name,
	latencyMs,
	answer,
	aborted,
}: {
	readonly name: string;
	readonly latencyMs: (key: string) => number | "hangs";
	readonly answer: (key: string) => T;
	readonly aborted: string[];
}): Lookup<T> {
	return (key, signal) => {
		return new Promise((resolve, reject) => {
			const latency = latencyMs(key);
			const timer = block(() => {
				if (latency === "hangs") return undefined;
				return setTimeout(() => resolve(answer(key)), latency);
			});
			signal.addEventListener("abort", () => {
				clearTimeout(timer);
				aborted.push(`${name} ${key}`);
				reject(signal.reason);
			});
		});
	};
}

/**
 * The server's dependencies: a directory that knows every customer, and a
 * ledger with {@link IN_STOCK} of everything, which hangs on
 * {@link BACKORDER}. Each logs the lookups aborted before they answered.
 */
function fakeDeps({ aborted }: { readonly aborted: string[] }): Deps {
	return {
		findCustomer: fakeLookup({
			name: "customer",
			latencyMs: () => CUSTOMER_MS,
			answer: (id) => ({ id, name: `Customer ${id}` }),
			aborted,
		}),
		countStock: fakeLookup({
			name: "stock",
			latencyMs: (sku) => {
				if (sku === BACKORDER) return "hangs";
				return STOCK_MS;
			},
			answer: () => IN_STOCK,
			aborted,
		}),
	};
}

/**
 * Runs every pending timer, flushing microtasks before each, until none is
 * left, so work that hops through promises and 0 ms timers settles.
 */
async function settle(time: FakeTime): Promise<void> {
	do {
		await time.runMicrotasks();
	} while (time.next());
}

/**
 * Moves fake time forward by `ms`, running each timer due by then with
 * microtasks flushed before it. Timers due later stay pending.
 */
async function advance({
	time,
	ms,
}: {
	readonly time: FakeTime;
	readonly ms: number;
}): Promise<void> {
	let reached = false;
	setTimeout(() => {
		reached = true;
	}, ms);
	while (!reached) await time.nextAsync();
	await time.runMicrotasks();
}

/**
 * An effect that runs one of the server's lookups, read from its input.
 * Cancelling its fiber aborts the lookup; a lookup that fails is a 502.
 */
function lookUp<T>({
	key,
	pick,
}: {
	readonly key: string;
	readonly pick: (deps: Deps) => Lookup<T>;
}): Effect<Deps, T, Problem> {
	return new Effect<Deps, T, Problem>((deps) => {
		return Async((resolve) => {
			const controller = new AbortController();
			pick(deps)(key, controller.signal).then(
				(value) => resolve(Ready(Ok(value))),
				(reason: unknown) => {
					const detail = `lookup failed: ${String(reason)}`;
					resolve(Ready(Err(Failed({ status: 502, detail }))));
				},
			);
			return () => controller.abort("request cancelled");
		});
	});
}

/** An order's schema: a customer, a non-empty SKU, a positive quantity. */
function orderSchema() {
	return object({
		shape: {
			customerId: string({ minLength: 1 }),
			sku: string({ trim: true, minLength: 1 }),
			quantity: number({ int: true, min: 1 }),
		},
	});
}

/**
 * An effect that parses `body` as an order. A body the schema rejects is
 * the effect's typed failure, {@link BAD_REQUEST}. It is built by hand,
 * since `Failure` can't take a handler's input (#220).
 */
function parseOrder({
	body,
	panics,
}: {
	readonly body: unknown;
	readonly panics: PanicBoundary;
}): Effect<Deps, Order, Problem> {
	return new Effect<Deps, Order, Problem>(() => {
		const parsed = orderSchema().parseSync({ input: body, panics });
		return Ready(parsed.mapErr(() => Failed(BAD_REQUEST)));
	});
}

/**
 * The order handler: parse the body, then look the customer up and count
 * the stock side by side, and confirm the order. A typed failure becomes a
 * response with its status, so the handler itself never fails.
 */
function handleOrder({
	body,
	panics,
}: {
	readonly body: unknown;
	readonly panics: PanicBoundary;
}): Effect<Deps, Response, never> {
	return parseOrder({ body, panics })
		.andThen((order) => {
			const customer = lookUp({
				key: order.customerId,
				pick: (deps) => deps.findCustomer,
			});
			const stock = lookUp({ key: order.sku, pick: (deps) => deps.countStock });
			return customer.zip(stock).map(([{ name }, inStock]) => {
				const body = `${name}: ${order.quantity} × ${order.sku} of ${inStock}`;
				return { status: 201, body };
			});
		})
		.mapOrElse({
			Ok: (response) => response,
			Err: ({ status, detail }) => ({ status, body: detail }),
		});
	// {}
}

/** The running server: its lifetime, its runtime and its panic boundary. */
interface Server {
	/** The server's lifetime, the parent of every request's */
	readonly app: Lifetime<undefined, Ending>;
	/** The runtime every request's fiber forks on: the deps, one scheduler */
	readonly runtime: Runtime<Deps>;
	/** The boundary the server's lifetimes and controllers run under */
	readonly panics: PanicBoundary;
}

/** A request the server has accepted. */
interface InFlight {
	/** The response, once the request's fiber completes */
	readonly response: Promise<Response>;
	/** The request's timeout, which a timer would fire */
	readonly timeout: DispatchController<undefined>;
}

/**
 * How the server serves a request: a child of the server's lifetime that
 * ends when its timeout fires, and a fiber running the handler, which the
 * child's cleanup cancels. A completed fiber ends the child as answered.
 */
function serve({
	server,
	body,
}: {
	readonly server: Server;
	readonly body: unknown;
}): InFlight {
	const request = server.app.child({ value: body });
	const timeout = new DispatchController<undefined>({ panics: server.panics });
	request.endWhen(timeout.signal.map((): Ending => "timed out"));

	const fiber = fork(
		server.runtime,
		handleOrder({ body, panics: server.panics }),
	);
	let cancelledBy: Ending = "answered";
	request.defer((cause) => {
		cancelledBy = cause;
		fiber.cancel();
	});

	const response = new Promise<Response>((resolve) => {
		fiber.join((result) => {
			resolve(
				respond({
					result: Result.fromMini(result).mapErr(
						fiberError.FiberError.fromMini,
					),
					cancelledBy,
				}),
			);
			request.end("answered");
		});
	});
	return { response, timeout };
}

/**
 * The response for a fiber's result: its own, or, for a fiber cancelled
 * by its request's end, the status for why the request ended. A panicked
 * fiber is a 500.
 */
function respond({
	result,
	cancelledBy,
}: {
	readonly result: Result<Response, fiberError.FiberError<never>>;
	readonly cancelledBy: Ending;
}): Response {
	if (result.isOk()) return result.unwrap();
	const error = result.unwrapErr();
	if (error.isCancelled() && cancelledBy !== "answered") {
		return { status: STATUS_FOR[cancelledBy], body: cancelledBy };
	}
	return { status: 500, body: "internal error" };
}

/** Starts a server on `deps`, its requests sharing an adaptive scheduler. */
function startServer({
	deps,
	panics,
}: {
	readonly deps: Deps;
	readonly panics: PanicBoundary;
}): Server {
	const app = new Lifetime<undefined, Ending>({ value: undefined, panics });
	const runtime = new Runtime<Deps>({
		input: deps,
		config: { scheduler: new Scheduler({ schedule: adaptive() }) },
	});
	return { app, runtime, panics };
}

/** When a promise settled, in fake milliseconds since `start`. */
function settledAt({
	promise,
	start,
}: {
	readonly promise: Promise<unknown>;
	readonly start: number;
}): Promise<number> {
	return promise.then(() => Date.now() - start);
}

Deno.test("each request is a fiber: lookups run side by side, a bad body is a 400, a timeout cancels its request, and shutdown cancels the rest", async () => {
	// Given: fake time, a recording panic hook, and a server on fake deps
	/** A well-formed order's body. */
	const ORDER = { customerId: "c-1", sku: " widget ", quantity: 2 };

	/** A body whose quantity isn't a number. */
	const MALFORMED = { customerId: "c-2", sku: "widget", quantity: "two" };

	/** An order for the SKU the ledger hangs on. */
	const SLOW_ORDER = { customerId: "c-3", sku: BACKORDER, quantity: 1 };

	/** The order confirmation for {@link ORDER}. */
	const CONFIRMED: Response = {
		status: 201,
		body: `Customer c-1: 2 × widget of ${IN_STOCK}`,
	};

	/** The customer of the older order in flight at shutdown. */
	const OLDER_ID = "c-4";

	/** The customer of the newer order in flight at shutdown. */
	const NEWER_ID = "c-5";

	using time = new FakeTime();
	const start = Date.now();
	const { panics, reported } = recordingPanicRuntime();
	const aborted: string[] = [];
	const server = startServer({ deps: fakeDeps({ aborted }), panics });

	// When: an order, a malformed body and a slow order arrive together, and
	// the server runs until only the slow order is left waiting
	const order = serve({ server, body: ORDER });
	const malformed = serve({ server, body: MALFORMED });
	const slow = serve({ server, body: SLOW_ORDER });
	const orderAnsweredAt = settledAt({ promise: order.response, start });
	await settle(time);

	// Then: the order was confirmed once the slower lookup answered, since
	// the two ran side by side
	assertEquals(
		await order.response,
		CONFIRMED,
		"a well-formed order should be confirmed with its customer and stock",
	);

	assertEquals(
		await orderAnsweredAt,
		STOCK_MS,
		"the zipped lookups should take as long as the slower, not their sum",
	);

	// Then: the malformed body answered 400, from its typed failure
	assertEquals(
		await malformed.response,
		{ status: BAD_REQUEST.status, body: BAD_REQUEST.detail },
		"a body the schema rejects should answer 400",
	);

	// When: the slow order's timeout fires
	slow.timeout.dispatch(undefined);

	// Then: it answered 504, and its hung stock lookup was aborted
	assertEquals(
		await slow.response,
		{ status: STATUS_FOR["timed out"], body: "timed out" },
		"a request whose timeout fires should answer 504",
	);

	assertEquals(
		aborted,
		[`stock ${BACKORDER}`],
		"the timeout should abort only the slow order's pending stock lookup",
	);

	// When: two more orders arrive, and the server shuts down before either
	// one's lookups answer
	const older = serve({ server, body: { ...ORDER, customerId: OLDER_ID } });
	const newer = serve({ server, body: { ...ORDER, customerId: NEWER_ID } });
	await advance({ time, ms: CUSTOMER_MS / 2 });
	const ended = server.app.end("shut down");

	// Then: both answered 503
	const shutDown: Response = {
		status: STATUS_FOR["shut down"],
		body: "shut down",
	};

	assertEquals(
		[await older.response, await newer.response],
		[shutDown, shutDown],
		"requests in flight at shutdown should answer 503",
	);

	// Then: their lookups were aborted, newest request first
	assertEquals(
		aborted.slice(1),
		[
			`customer ${NEWER_ID}`,
			"stock widget",
			`customer ${OLDER_ID}`,
			"stock widget",
		],
		"shutdown should abort every pending lookup, newest request first",
	);

	// Then: the server ended cleanly, and nothing reached the panic hook
	assertEquals(
		await ended.wait(),
		Ok("shut down"),
		"the server's teardown should succeed with its cause",
	);

	assertEquals(reported, [], "nothing should be reported to the panic hook");
});

Deno.test({
	name: "a handler step on deps can fail with Failure (ignored until #220)",
	ignore: true,
	fn: async () => {
		// Given: fake time, a server, and a rule that fails an order for more
		// than it allows with Failure
		/** The most units one order may ask for. */
		const LIMIT = 5;

		/** What the rule fails an order over {@link LIMIT} with. */
		const TOO_MANY: Problem = { status: 422, detail: `at most ${LIMIT}` };

		using time = new FakeTime();
		const { panics } = recordingPanicRuntime();
		const server = startServer({ deps: fakeDeps({ aborted: [] }), panics });
		const body = { customerId: "c-1", sku: "widget", quantity: LIMIT + 1 };

		// When: a step of a handler on deps fails with Failure
		const checked: Effect<Deps, Order, Problem> = parseOrder({
			body,
			panics,
		}).andThen(
			// Remove this directive, and `ignore`, once #220 lands.
			// @ts-expect-error: Failure is an Effect<void, …>, not one on deps
			() => Failure(TOO_MANY),
		);
		const result = new Promise<fiberError.FiberResult<Order, Problem>>(
			(resolve) => {
				fork(server.runtime, checked).join(resolve);
			},
		);
		await settle(time);

		// Then: the fiber failed with the rule's problem
		assertEquals(
			Result.fromMini(await result).mapErr(fiberError.FiberError.fromMini),
			Err(fiberError.Failed(TOO_MANY)),
			"Failure should fail a step of an effect whose input is the deps",
		);
	},
});
