import { match, union } from "@sekhmet/enum/core/mini/exit";
import { isolate } from "@sekhmet/enum/core/mini/isolate";
import { code, message, value } from "@sekhmet/issue/issue/mini/accessors";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { Panic } from "@sekhmet/primordials/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
	fail,
} from "@std/assert";
import {
	type DependentsThrewInfo,
	type Resolver,
	type Subscribe,
	Vow,
} from "@/src/mini/core.ts";

/** The pending vow's subscribe function; fails the test if the vow is resolved. */
function subscribeOf<T>(vow: Vow<T>): Subscribe<T> {
	return match(vow)({
		Pending: (subscribe) => subscribe,
		Resolved: () => {
			throw new Error("expected a pending vow");
		},
	});
}

/** The `thrown` list a `vow/DependentsThrew` issue's value holds; fails the test if it has none. */
function readThrown(facts: unknown): DependentsThrewInfo["thrown"] {
	if (typeof facts === "object" && facts !== null && "thrown" in facts) {
		const { thrown } = facts;
		if (Array.isArray(thrown)) return thrown;
	}

	return fail("the issue's value should hold a thrown list");
}

Deno.test("Vow resolved synchronously in its executor is Resolved", () => {
	// Given: an executor that resolves immediately
	/** The value the executor resolves with. */
	const VALUE = 42;

	const executor = (resolve: Resolver<number>) => resolve(VALUE);

	// When: constructing the Vow
	const vow = new Vow(executor);

	// Then: it is already Resolved with the value
	assert(
		isolate(vow, "Resolved"),
		"a vow its executor resolved at once should be Resolved",
	);

	assertEquals(
		union(vow),
		VALUE,
		"the vow should hold the value its executor resolved with",
	);
});

Deno.test("Vow whose executor does not resolve stays Pending", () => {
	// Given: an executor that never resolves
	const executor = () => {};

	// When: constructing the Vow
	const vow = new Vow<number>(executor);

	// Then: it is Pending
	assert(
		isolate(vow, "Pending"),
		"a vow whose executor never resolves should stay Pending",
	);
});

Deno.test("Vow resolved later notifies dependents in registration order", () => {
	// Given: a pending vow with two dependents
	/** The value the vow is resolved with. */
	const VALUE = "x";

	let resolve!: Resolver<string>;
	const vow = new Vow<string>((r) => {
		resolve = r;
	});
	const calls: string[] = [];
	const subscribe = subscribeOf(vow);
	subscribe((v) => calls.push(`first:${v}`));
	subscribe((v) => calls.push(`second:${v}`));

	// When: resolving it
	resolve(VALUE);

	// Then: it is Resolved and each dependent ran once, in order
	assert(isolate(vow, "Resolved"), "a resolved vow should be Resolved");

	assertEquals(
		calls,
		[`first:${VALUE}`, `second:${VALUE}`],
		"each dependent should run once with the value, in registration order",
	);
});

Deno.test("Vow resolves at most once", () => {
	// Given: a pending vow with a dependent
	/** The value the first resolve passes, which wins. */
	const FIRST = 1;

	/** The value a second resolve passes, which is ignored. */
	const SECOND = 2;

	let resolve!: Resolver<number>;
	const vow = new Vow<number>((r) => {
		resolve = r;
	});
	let calls = 0;
	subscribeOf(vow)(() => calls++);

	// When: resolving twice with different values
	resolve(FIRST);
	resolve(SECOND);

	// Then: the first value wins and dependents are not re-notified
	assertEquals(union(vow), FIRST, "the first resolve's value should win");

	assertEquals(calls, 1, "a second resolve should not re-notify dependents");
});

/** The code of the issue several throws in one `resolve` come out under. */
const DEPENDENTS_THREW = "vow/DependentsThrew";

/** That issue's stable message, with no runtime values. */
const DEPENDENTS_THREW_MESSAGE =
	"Several dependents threw while a vow resolved.";

Deno.test("Vow panics with every throw when several dependents throw", () => {
	// Given: a pending vow with two throwing dependents and one healthy one
	let resolve!: Resolver<number>;
	const vow = new Vow<number>((r) => {
		resolve = r;
	});
	const first = new Error("first");
	const second = new Error("second");
	let healthyRan = false;
	const subscribe = subscribeOf(vow);
	subscribe(() => {
		throw first;
	});
	subscribe(() => {
		healthyRan = true;
	});
	subscribe(() => {
		throw second;
	});

	// When: resolving it
	const thrown = assertThrows(
		() => resolve(1),
		Panic,
		undefined,
		"resolve should panic when several dependents throw",
	);

	// Then: one panic named for its issue, which holds both throws in order
	assertEquals(
		thrown.name,
		`Panic (${DEPENDENTS_THREW})`,
		"the panic should be named after its issue's code",
	);

	assertEquals(
		thrown.message,
		"2 dependents threw while a vow resolved.",
		"the panic's message should count the throws",
	);

	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		DEPENDENTS_THREW,
		"the issue's code should say that dependents threw",
	);

	assertEquals(
		message(cause),
		DEPENDENTS_THREW_MESSAGE,
		"the issue's message should be the stable wording",
	);

	const expected: DependentsThrewInfo = { thrown: [first, second] };

	assertEquals(
		value(cause),
		expected,
		"the issue should hold each throw, in the order the dependents ran",
	);

	assert(healthyRan, "a dependent after a throwing one should still run");

	assert(
		isolate(vow, "Resolved"),
		"the vow should resolve even though its dependents threw",
	);
});

Deno.test("Vow panics even when its dependents throw hostile values", () => {
	// Given: dependents that throw a Proxy whose traps throw, and an object
	// whose toString throws
	let resolve!: Resolver<number>;
	const vow = new Vow<number>((r) => {
		resolve = r;
	});
	const hostileProxy = new Proxy(
		{},
		{
			get: () => {
				throw new Error("get trap");
			},
			getPrototypeOf: () => {
				throw new Error("getPrototypeOf trap");
			},
		},
	);
	const hostileToString = {
		toString: () => {
			throw new Error("toString");
		},
	};
	subscribeOf(vow)(() => {
		throw hostileProxy;
	});
	subscribeOf(vow)(() => {
		throw hostileToString;
	});

	// When: resolving it
	const thrown = assertThrows(
		() => resolve(1),
		Panic,
		undefined,
		"resolve should panic even when the throws are hostile",
	);

	// Then: the issue holds both hostile values, untouched
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	const [heldProxy, heldToString] = readThrown(value(cause));

	assertStrictEquals(
		heldProxy,
		hostileProxy,
		"the issue should hold the very Proxy that was thrown",
	);

	assertStrictEquals(
		heldToString,
		hostileToString,
		"the issue should hold the very object whose toString throws",
	);
});

Deno.test("Vow runs a dependent at once when subscribed after resolving", () => {
	// Given: the subscribe function of a vow that has since resolved
	/** The value the vow resolved with. */
	const VALUE = 7;

	let resolve!: Resolver<number>;
	const vow = new Vow<number>((r) => {
		resolve = r;
	});
	const subscribe = subscribeOf(vow);
	resolve(VALUE);
	const seen: number[] = [];

	// When: subscribing through the stale function
	subscribe((v) => seen.push(v));

	// Then: the dependent ran at once with the value
	assertEquals(
		seen,
		[VALUE],
		"a dependent subscribed after resolution should run at once with the value",
	);
});

Deno.test("Vow queues a dependent subscribed during resolution after the waiting ones", () => {
	// Given: a pending vow whose first dependent subscribes a throwing third
	// through a kept subscribe function, while the second is still waiting
	let resolve!: Resolver<number>;
	const vow = new Vow<number>((r) => {
		resolve = r;
	});
	const subscribe = subscribeOf(vow);
	const order: string[] = [];
	const late = new Error("late");
	subscribe(() => {
		order.push("A");
		subscribe(() => {
			order.push("C");
			throw late;
		});
	});
	subscribe(() => order.push("B"));

	// When: resolving it
	const thrown = assertThrows(
		() => resolve(1),
		"resolve should throw when the late dependent throws",
	);

	// Then: the late dependent ran last, and its one throw came out unchanged
	assertEquals(
		order,
		["A", "B", "C"],
		"a dependent subscribed during resolution should run after the waiting ones",
	);

	assertStrictEquals(
		thrown,
		late,
		"the late dependent's single throw should come out unchanged",
	);
});

Deno.test("Vow is covariant in its value type", () => {
	// Given: vows of narrower value types
	const done = new Vow<undefined>((resolve) => resolve(undefined));
	const cause = new Vow<"a" | "b">((resolve) => resolve("a"));

	// When: assigning them to vows of wider value types
	const asVoid: Vow<void> = done;
	const asString: Vow<string> = cause;

	// Then: they type-check and are the same vows
	assertEquals(
		asVoid,
		done,
		"a Vow<undefined> should widen to a Vow<void> as the same vow",
	);

	assertEquals(
		asString,
		cause,
		'a Vow<"a" | "b"> should widen to a Vow<string> as the same vow',
	);
});

Deno.test("Vow is not contravariant in its value type", () => {
	// Given: a vow of a wider value type
	const wide = new Vow<string>((resolve) => resolve("c"));

	// When: assigning it to a vow of a narrower value type
	// @ts-expect-error: a Vow<string> is not a Vow<"a" | "b">
	const narrow: Vow<"a" | "b"> = wide;

	// Then: only the type checker objects; the value is the same vow
	assertEquals(
		narrow,
		wide,
		"a forced narrowing should still be the same vow at runtime",
	);
});

Deno.test("Vow rethrows a single dependent's throw unchanged", async (t) => {
	const payloads: readonly [kind: string, payload: unknown][] = [
		["an Error", new TypeError("bug")],
		["a user's AggregateError", new AggregateError([new Error("a")])],
		["a primitive", "boom"],
	];
	for (const [kind, payload] of payloads) {
		await t.step(kind, () => {
			// Given: a pending vow with one throwing dependent and a healthy one
			let resolve!: Resolver<number>;
			const vow = new Vow<number>((r) => {
				resolve = r;
			});
			let healthyRan = false;
			subscribeOf(vow)(() => {
				throw payload;
			});
			subscribeOf(vow)(() => {
				healthyRan = true;
			});

			// When: resolving it
			const thrown = assertThrows(
				() => resolve(1),
				"resolve should throw when a dependent throws",
			);

			// Then: the very value it threw comes out, after every dependent ran
			assertStrictEquals(
				thrown,
				payload,
				`a single throw of ${kind} should come out of resolve unchanged`,
			);

			assert(healthyRan, "a dependent after the throwing one should still run");

			assert(
				isolate(vow, "Resolved"),
				"the vow should resolve even though a dependent threw",
			);
		});
	}
});
