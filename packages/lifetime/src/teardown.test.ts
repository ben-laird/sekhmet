import { definePanicRuntime, Panic } from "@sekhmet/panic";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { Lifetime } from "./lifetime.ts";
import {
	asPanic,
	installDisposers,
	suppressedError,
	throwingAs,
} from "./teardown.ts";

Deno.test("suppressedError uses the platform's SuppressedError where there is one", () => {
	// Given: a runtime with SuppressedError, or without it
	/** The error raised last, which the chain puts outermost. */
	const NEWER = "newer";

	/** The error raised first, which the chain suppresses. */
	const OLDER = "older";

	const native: unknown = Reflect.get(globalThis, "SuppressedError");

	// When: two errors are chained
	const chained = suppressedError({ error: NEWER, suppressed: OLDER });

	// Then: the native class when there is one; the same shape either way
	if (typeof native === "function") {
		assert(
			chained instanceof globalThis.SuppressedError,
			"a runtime with SuppressedError should chain with its own class",
		);
	}

	assertEquals(
		chained.name,
		"SuppressedError",
		"the chain should be named SuppressedError",
	);

	assertEquals(
		Reflect.get(chained, "error"),
		NEWER,
		"the chain's error should be the newer error",
	);

	assertEquals(
		Reflect.get(chained, "suppressed"),
		OLDER,
		"the chain should suppress the older error",
	);
});

Deno.test("suppressedError falls back to an Error of the same shape, without installing a global", () => {
	// Given: a runtime without SuppressedError
	/** The error raised last, which the chain puts outermost. */
	const NEWER = "newer";

	/** The error raised first, which the chain suppresses. */
	const OLDER = "older";

	const native = Object.getOwnPropertyDescriptor(globalThis, "SuppressedError");
	Reflect.deleteProperty(globalThis, "SuppressedError");
	try {
		// When: two errors are chained
		const chained = suppressedError({ error: NEWER, suppressed: OLDER });

		// Then: an Error named SuppressedError, holding both; no global appeared
		assert(
			chained instanceof Error,
			"without a native class the chain should still be an Error",
		);

		assertEquals(
			chained.name,
			"SuppressedError",
			"the fallback should be named SuppressedError",
		);

		assertEquals(
			Reflect.get(chained, "error"),
			NEWER,
			"the fallback's error should be the newer error",
		);

		assertEquals(
			Reflect.get(chained, "suppressed"),
			OLDER,
			"the fallback should suppress the older error",
		);

		assertEquals(
			Reflect.get(globalThis, "SuppressedError"),
			undefined,
			"the fallback should not install a global SuppressedError",
		);
	} finally {
		if (native !== undefined) {
			Object.defineProperty(globalThis, "SuppressedError", native);
		}
	}
});

Deno.test("asPanic keeps a Panic and wraps anything else, keeping it as the cause", () => {
	// Given: a Panic, an Error and a string
	/** The panic name a wrapped payload takes. */
	const NAME = "CleanupFailed";

	/** The wrapped Error's message. */
	const ERROR_MESSAGE = "boom";

	/** A bare string payload, which becomes the message as it is. */
	const BARE = "bare";

	const panic = new Panic({ message: "already", cause: null });
	const error = new Error(ERROR_MESSAGE);

	// When: each is made a panic
	const kept = asPanic({ payload: panic, name: NAME });
	const wrapped = asPanic({ payload: error, name: NAME });
	const text = asPanic({ payload: BARE, name: NAME });

	// Then: the Panic is unchanged; the others carry their message and payload
	assert(kept === panic, "a payload that is already a Panic should be kept");

	assertEquals(
		[wrapped.name, wrapped.message],
		[`Panic (${NAME})`, ERROR_MESSAGE],
		"a wrapped Error should take the given name and keep its message",
	);

	assert(
		wrapped.cause === error,
		"a wrapped Error should be the panic's cause",
	);

	assertEquals(
		text.message,
		BARE,
		"a wrapped string should become the panic's message",
	);
});

Deno.test("asPanic keeps an Error's stack, so a report shows where it was thrown", () => {
	// Given: an Error
	const error = new TypeError("boom");

	// When: it is made a panic
	const wrapped = asPanic({ payload: error, name: "CleanupFailed" });

	// Then: the panic's stack is the error's
	assertEquals(
		wrapped.stack,
		error.stack,
		"a wrapped Error's panic should keep the Error's stack",
	);
});

Deno.test("asPanic wraps a value it can't read", () => {
	// Given: a Proxy whose every read throws
	const hostile = new Proxy(new Error("x"), {
		get: () => {
			throw new Error("trap");
		},
	});

	// When: it is made a panic
	const wrapped = asPanic({ payload: hostile, name: "CleanupFailed" });

	// Then: the panic holds it as its cause
	assertStrictEquals(
		wrapped.cause,
		hostile,
		"an unreadable payload should still be the panic's cause",
	);
});

Deno.test("a cleanup's thenable is waited for, even when its then returns nothing", async () => {
	/** What the thenable rejects with. */
	const REASON = "disk full";

	// Given: a thenable that rejects later and whose `then` returns nothing
	const bare = {
		// biome-ignore lint/suspicious/noThenProperty: a thenable is the subject under test
		then: (_onFulfilled: unknown, onRejected: (reason: unknown) => void) => {
			queueMicrotask(() => onRejected(REASON));
		},
	};

	// Given: a runtime whose hook records what it reports
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));

	// When: a boundary runs a cleanup that returns it
	const caught = await panics
		.catchUnwind(
			throwingAs<unknown>({ work: () => bare, name: "CleanupFailed" }),
		)
		.wait();
	// {}

	// Then: it settled the named panic the hook saw
	const payload = caught.unwrapPanicked();

	assert(
		payload instanceof Panic && payload.name === "Panic (CleanupFailed)",
		"the rejection should settle as a panic of the given name",
	);

	assertStrictEquals(
		payload.cause,
		REASON,
		"the panic's cause should be the rejection's reason",
	);

	assertEquals(reported, [payload], "the panic should be reported once");
});

Deno.test("a throwing cleanup's end report holds the panic the hook saw", () => {
	// Given: a lifetime whose cleanup throws, under a recording hook
	const panics = definePanicRuntime();
	const reported: unknown[] = [];
	panics.setHook(({ payload }) => void reported.push(payload));
	const app = new Lifetime<undefined, "done">({ value: undefined, panics });
	app.defer(() => {
		throw new TypeError("socket closed");
	});

	// When: it ends
	const report = app.end("done").poll().expectReady("a sync teardown");

	// Then: the report's panic is the one the hook saw
	assertStrictEquals(
		report.unwrapErr().panics[0],
		reported[0],
		"the end report should hold the very panic the hook saw",
	);
});

Deno.test("installDisposers installs each disposer only under a symbol the runtime defines", () => {
	// Given: symbol tables with both, one, or neither of the well-known symbols
	const dispose = Symbol("dispose");
	const asyncDispose = Symbol("asyncDispose");
	const tables = [
		{ dispose, asyncDispose },
		{ dispose },
		{ asyncDispose: undefined },
	];
	const disposer = (): void => {};
	const asyncDisposer = (): Promise<void> => Promise.resolve();

	// When: each table installs on a fresh target
	const targets = tables.map((symbols) => {
		const target = {};
		installDisposers({
			target,
			symbols,
			dispose: disposer,
			asyncDispose: asyncDisposer,
		});
		return target;
	});

	// Then: only defined symbols got a disposer, and no string key appeared
	const [both, syncOnly, neither] = targets;

	assert(
		Reflect.get(both ?? {}, dispose) === disposer,
		"a runtime with both symbols should get the sync disposer",
	);

	assert(
		Reflect.get(both ?? {}, asyncDispose) === asyncDisposer,
		"a runtime with both symbols should get the async disposer",
	);

	assert(
		Reflect.get(syncOnly ?? {}, dispose) === disposer,
		"a runtime with only Symbol.dispose should get the sync disposer",
	);

	assertEquals(
		Reflect.ownKeys(syncOnly ?? {}).length,
		1,
		"a runtime with only Symbol.dispose should get nothing else",
	);

	assertEquals(
		Reflect.ownKeys(neither ?? {}),
		[],
		"a runtime with neither symbol should get no disposer, and no string key",
	);
});

Deno.test("Lifetime's disposers are installed under the runtime's own symbols", () => {
	// Given: the runtime's well-known symbols
	const symbols = [
		Reflect.get(Symbol, "dispose"),
		Reflect.get(Symbol, "asyncDispose"),
	];

	// When: Lifetime's prototype is inspected
	const keys = Reflect.ownKeys(Lifetime.prototype);

	// Then: each defined symbol has a disposer; no "undefined" key exists
	for (const symbol of symbols) {
		if (typeof symbol === "symbol") {
			assert(
				keys.includes(symbol),
				"each well-known dispose symbol the runtime defines should have a disposer",
			);
		}
	}

	assert(
		!keys.includes("undefined"),
		'a missing symbol should not install a disposer under the key "undefined"',
	);
});
