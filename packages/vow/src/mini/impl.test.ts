import { union } from "@sekhmet/enum/core/mini/exit";
import { isolate } from "@sekhmet/enum/core/mini/isolate";
import { code, value } from "@sekhmet/issue/issue/mini/accessors";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { Panic } from "@sekhmet/primordials/panic";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
	assertThrows,
	fail,
} from "@std/assert";
import type { Vow } from "@/src/mini/core.ts";
import {
	all,
	andThen,
	map,
	resolved,
	vowWithResolver,
	wait,
	zip,
	zipWith,
} from "@/src/mini/impl.ts";

/** Reads a vow's state synchronously as `["Resolved", v]` or `["Pending"]`. */
function peek<T>(vow: Vow<T>): ["Resolved", T] | ["Pending"] {
	if (isolate(vow, "Resolved")) {
		const value: T = union(vow);
		return ["Resolved", value];
	}
	return ["Pending"];
}

/**
 * The throws a `vow/DependentsThrew` panic holds, read by shape from its
 * issue cause; fails the test if `thrown` is not such a panic.
 */
function dependentsThrewOf(thrown: unknown): readonly unknown[] {
	assertInstanceOf(thrown, Panic, "the throw should be a Panic");

	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"vow/DependentsThrew",
		"the issue's code should be vow/DependentsThrew",
	);
	const facts = value(cause);
	if (typeof facts === "object" && facts !== null && "thrown" in facts) {
		const { thrown: list } = facts;
		if (Array.isArray(list)) return list;
	}

	return fail("the issue's value should hold a thrown list");
}

Deno.test("resolved() is already Resolved", () => {
	// Given: a value
	const value = { n: 1 };

	// When: lifting it into a vow
	const vow = resolved(value);

	// Then: the vow holds that value
	assertEquals(
		peek(vow),
		["Resolved", value],
		"resolved() should make a vow that already holds its value",
	);
});

Deno.test("vowWithResolver() defers resolution to the returned resolver", () => {
	// Given: a deferred vow
	/** The value the resolver is called with. */
	const DONE = "done";

	const { vow, resolve } = vowWithResolver<string>();
	const before = peek(vow);

	// When: resolving it externally
	resolve(DONE);

	// Then: it moves from Pending to Resolved
	assertEquals(
		before,
		["Pending"],
		"a vow from vowWithResolver() should be pending until resolved",
	);

	assertEquals(
		peek(vow),
		["Resolved", DONE],
		"calling the resolver should resolve the vow with its value",
	);
});

Deno.test("map() over a resolved vow resolves immediately", () => {
	// Given: a resolved vow
	/** The value the source vow holds. */
	const VALUE = 5;

	const vow = resolved(VALUE);

	// When: mapping it
	const mapped = map(vow, (n) => `Value is ${n}`);

	// Then: the result is resolved synchronously
	assertEquals(
		peek(mapped),
		["Resolved", `Value is ${VALUE}`],
		"mapping a resolved vow should resolve at once with the mapped value",
	);
});

Deno.test("map() over a pending vow resolves when the source does", () => {
	// Given: a pending vow and a mapping
	/** The value the source is resolved with, before doubling. */
	const SOURCE = 21;

	const { vow, resolve } = vowWithResolver<number>();
	const mapped = map(vow, (n) => n * 2);
	const before = peek(mapped);

	// When: resolving the source
	resolve(SOURCE);

	// Then: the mapped vow resolves with the transformed value
	assertEquals(
		before,
		["Pending"],
		"a vow mapped from a pending vow should be pending too",
	);

	assertEquals(
		peek(mapped),
		["Resolved", SOURCE * 2],
		"the mapped vow should resolve with the mapping of the source's value",
	);
});

Deno.test("map() runs the mapping exactly once", () => {
	// Given: a pending vow and a counting mapping
	const { vow, resolve } = vowWithResolver<number>();
	let calls = 0;
	map(vow, (n) => {
		calls++;
		return n;
	});

	// When: resolving the source twice
	resolve(1);
	resolve(2);

	// Then: the mapping ran once
	assertEquals(
		calls,
		1,
		"the mapping should run once, however often the source is resolved",
	);
});

Deno.test("map() propagates a throwing mapping to the resolver", () => {
	// Given: a pending vow mapped by a throwing function
	const { vow, resolve } = vowWithResolver<number>();
	const error = new Error("bad map");
	const mapped = map(vow, () => {
		throw error;
	});

	// When: resolving the source
	const thrown = assertThrows(
		() => resolve(1),
		"resolving the source should throw the mapping's error",
	);

	// Then: the error surfaces unchanged and the mapped vow stays pending
	assertStrictEquals(
		thrown,
		error,
		"the mapping's error should reach the resolver unchanged",
	);

	assertEquals(
		peek(mapped),
		["Pending"],
		"a vow whose mapping threw should stay pending",
	);
});

Deno.test("map() obeys the functor laws", async (t) => {
	/** The values each law is checked over. */
	const INPUTS = [0, 1, -7, 42, Number.MAX_SAFE_INTEGER];

	const f = (n: number) => n + 1;
	const g = (n: number) => `${n}`;

	await t.step("identity: map(v, x => x) ≡ v", () => {
		for (const input of INPUTS) {
			// Given: resolved and deferred vows of the input
			const eager = resolved(input);
			const { vow: lazy, resolve } = vowWithResolver<number>();

			// When: mapping each with identity
			const mappedEager = map(eager, (x) => x);
			const mappedLazy = map(lazy, (x) => x);
			resolve(input);

			// Then: both equal the original
			assertEquals(
				peek(mappedEager),
				peek(eager),
				`mapping a resolved vow of ${input} with identity should change nothing`,
			);

			assertEquals(
				peek(mappedLazy),
				peek(lazy),
				`mapping a deferred vow of ${input} with identity should change nothing`,
			);
		}
	});

	await t.step("composition: map(map(v, f), g) ≡ map(v, x => g(f(x)))", () => {
		for (const input of INPUTS) {
			// Given: a deferred vow of the input
			const { vow, resolve } = vowWithResolver<number>();

			// When: mapping in two steps versus once with the composition
			const twoSteps = map(map(vow, f), g);
			const oneStep = map(vow, (x) => g(f(x)));
			resolve(input);

			// Then: both resolve to the same value
			assertEquals(
				peek(twoSteps),
				peek(oneStep),
				`mapping ${input} in two steps should equal mapping it by the composition`,
			);

			assertEquals(
				peek(oneStep),
				["Resolved", `${input + 1}`],
				`the composition should resolve ${input} to its successor as a string`,
			);
		}
	});
});

Deno.test("andThen() chains a vow-returning step", async (t) => {
	await t.step("waits for self, then for the step's vow", () => {
		// Given: a pending source and a pending second step
		/** The value the source is resolved with. */
		const SOURCE_VALUE = 3;

		/** The value the step's vow is resolved with. */
		const STEP_VALUE = "three";

		const source = vowWithResolver<number>();
		const step = vowWithResolver<string>();
		const calls: number[] = [];

		// When: chaining them and resolving each in turn
		const chained = andThen(source.vow, (n) => {
			calls.push(n);
			return step.vow;
		});
		const beforeSource = peek(chained);
		source.resolve(SOURCE_VALUE);
		const beforeStep = peek(chained);
		step.resolve(STEP_VALUE);

		// Then: it resolves only after both, calling next once with the value
		assertEquals(
			beforeSource,
			["Pending"],
			"the chain should be pending while the source is",
		);

		assertEquals(
			beforeStep,
			["Pending"],
			"the chain should stay pending while the step's vow is",
		);

		assertEquals(
			peek(chained),
			["Resolved", STEP_VALUE],
			"the chain should resolve with the step's vow's value",
		);

		assertEquals(
			calls,
			[SOURCE_VALUE],
			"the step should run once, with the source's value",
		);
	});

	await t.step("is synchronous when every step is", () => {
		// Given: a resolved source and a step returning a resolved vow
		/** The value the source holds. */
		const START = 2;

		/** What the step multiplies by. */
		const FACTOR = 10;

		const source = resolved(START);

		// When: chaining them
		const chained = andThen(source, (n) => resolved(n * FACTOR));

		// Then: the result is already resolved
		assertEquals(
			peek(chained),
			["Resolved", START * FACTOR],
			"chaining resolved vows should resolve inside the call",
		);
	});

	await t.step("propagates a throwing step to the resolver", () => {
		// Given: a pending source whose step throws
		const { vow, resolve } = vowWithResolver<number>();
		const error = new Error("bad step");
		const chained = andThen(vow, (): Vow<number> => {
			throw error;
		});

		// When: resolving the source
		const thrown = assertThrows(
			() => resolve(1),
			"resolving the source should throw the step's error",
		);

		// Then: the error surfaces unchanged and the chained vow stays pending
		assertStrictEquals(
			thrown,
			error,
			"the step's error should reach the resolver unchanged",
		);

		assertEquals(
			peek(chained),
			["Pending"],
			"a chain whose step threw should stay pending",
		);
	});

	await t.step("throws a step's error out of andThen on a resolved vow", () => {
		// Given: a resolved vow and a step that throws
		const error = new Error("bad step");

		// When: chaining them
		const thrown = assertThrows(() => {
			return andThen(resolved(1), (): Vow<number> => {
				throw error;
			});
		}, "andThen on a resolved vow should throw its step's error");

		// Then: the error comes straight out of andThen, unwrapped, like map
		assertEquals(
			thrown,
			error,
			"the step's error should come straight out of andThen, unwrapped",
		);
	});

	await t.step(
		"surfaces a dependent's single throw unchanged when the inner vow resolves later",
		() => {
			// Given: a chain whose inner vow is pending, with a throwing dependent
			/** The value the inner vow is resolved with. */
			const INNER = 2;

			const inner = vowWithResolver<number>();
			const chained = andThen(resolved(1), () => inner.vow);
			const error = new Error("bad dependent");
			map(chained, () => {
				throw error;
			});

			// When: resolving the inner vow
			const thrown = assertThrows(
				() => inner.resolve(INNER),
				"resolving the inner vow should throw the dependent's error",
			);

			// Then: the one throw passes both vows unchanged
			assertStrictEquals(
				thrown,
				error,
				"the dependent's single throw should pass both vows unchanged",
			);

			assertEquals(
				peek(chained),
				["Resolved", INNER],
				"the chain should still resolve with the inner vow's value",
			);
		},
	);
});

Deno.test("A single throw anywhere in a derived chain surfaces unchanged", async (t) => {
	const chains: readonly [
		kind: string,
		derive: (source: Vow<number>) => Vow<unknown>,
	][] = [
		[
			"map of map",
			(source) =>
				map(
					map(source, (n) => n + 1),
					(n) => n * 2,
				),
		],
		["zip", (source) => zip(source, resolved("x"))],
		["zipWith", (source) => zipWith(source, resolved(2), (a, b) => a * b)],
		["all", (source) => all([source, resolved(0)])],
		[
			"andThen of zip of map",
			(source) => andThen(zip(map(source, String), resolved(1)), resolved),
		],
	];
	for (const [kind, deriveFrom] of chains) {
		await t.step(kind, () => {
			// Given: one throwing dependent at the end of a derived chain
			const { vow, resolve } = vowWithResolver<number>();
			const bug = new TypeError("bug");
			map(deriveFrom(vow), () => {
				throw bug;
			});

			// When: resolving the source
			const thrown = assertThrows(
				() => resolve(1),
				`resolving the source of a ${kind} chain should throw`,
			);

			// Then: the very throw comes out of the source's resolve
			assertStrictEquals(
				thrown,
				bug,
				`the one throw at the end of a ${kind} chain should come out unchanged`,
			);
		});
	}

	await t.step("several throws at one level are one panic", () => {
		// Given: two throwing dependents of a mapped vow
		const { vow, resolve } = vowWithResolver<number>();
		const derived = map(vow, (n) => n);
		const [first, second] = [new Error("first"), new Error("second")];
		map(derived, () => {
			throw first;
		});
		map(derived, () => {
			throw second;
		});

		// When: resolving the source
		const thrown = assertThrows(
			() => resolve(1),
			Panic,
			undefined,
			"two throws at one level should come out as a panic",
		);

		// Then: the derived vow's panic comes out unchanged, as the one throw
		assertEquals(
			dependentsThrewOf(thrown),
			[first, second],
			"the panic's issue should hold both throws, in order",
		);
	});

	await t.step("several throws at two levels nest", () => {
		// Given: two throwing dependents of a mapped vow, and one of the source
		const { vow, resolve } = vowWithResolver<number>();
		const derived = map(vow, (n) => n);
		const [a, b, c] = [new Error("a"), new Error("b"), new Error("c")];
		map(derived, () => {
			throw a;
		});
		map(derived, () => {
			throw b;
		});
		map(vow, () => {
			throw c;
		});

		// When: resolving the source
		const thrown = assertThrows(
			() => resolve(1),
			Panic,
			undefined,
			"throws at two levels should come out as a panic",
		);

		// Then: a panic of [a panic of [a, b], c]
		const [inner, last] = dependentsThrewOf(thrown);

		assertEquals(
			dependentsThrewOf(inner),
			[a, b],
			"the derived vow's two throws should nest as a panic of their own",
		);

		assertStrictEquals(
			last,
			c,
			"the source's own dependent's throw should follow the nested one",
		);
	});
});

Deno.test("andThen() obeys the monad laws", async (t) => {
	/** The values each law is checked over. */
	const INPUTS = [0, 1, -7, 42];

	const f = (n: number): Vow<number> => resolved(n + 1);
	const g = (n: number): Vow<string> => {
		const { vow, resolve } = vowWithResolver<string>();
		resolve(`${n}`);
		return vow;
	};

	await t.step("left identity: andThen(resolved(a), f) ≡ f(a)", () => {
		for (const input of INPUTS) {
			// Given: an input and a vow-returning step
			const lifted = resolved(input);

			// When: chaining the lifted input versus applying the step
			const chained = andThen(lifted, g);
			const applied = g(input);

			// Then: both hold the same value
			assertEquals(
				peek(chained),
				peek(applied),
				`chaining a resolved ${input} should equal applying the step to it`,
			);
		}
	});

	await t.step("right identity: andThen(v, resolved) ≡ v", () => {
		for (const input of INPUTS) {
			// Given: a resolved and a deferred vow of the input
			const eager = resolved(input);
			const { vow: lazy, resolve } = vowWithResolver<number>();

			// When: chaining each with resolved
			const chainedEager = andThen(eager, resolved);
			const chainedLazy = andThen(lazy, resolved);
			const lazyBefore = peek(chainedLazy);
			resolve(input);

			// Then: each matches the original, pending and resolved alike
			assertEquals(
				peek(chainedEager),
				peek(eager),
				`chaining a resolved vow of ${input} with resolved should change nothing`,
			);

			assertEquals(
				lazyBefore,
				["Pending"],
				"chaining a pending vow with resolved should stay pending",
			);

			assertEquals(
				peek(chainedLazy),
				peek(lazy),
				`chaining a deferred vow of ${input} with resolved should change nothing`,
			);
		}
	});

	await t.step(
		"associativity: andThen(andThen(v, f), g) ≡ andThen(v, x => andThen(f(x), g))",
		() => {
			for (const input of INPUTS) {
				// Given: a deferred vow of the input
				const { vow, resolve } = vowWithResolver<number>();

				// When: nesting the chain to the left versus to the right
				const left = andThen(andThen(vow, f), g);
				const right = andThen(vow, (x) => andThen(f(x), g));
				resolve(input);

				// Then: both resolve to the same value
				assertEquals(
					peek(left),
					peek(right),
					`nesting the chain of ${input} either way should resolve the same`,
				);

				assertEquals(
					peek(right),
					["Resolved", `${input + 1}`],
					`the chain should resolve ${input} to its successor as a string`,
				);
			}
		},
	);
});

Deno.test("zip() pairs two vows", async (t) => {
	await t.step("both already resolved", () => {
		// Given: two resolved vows
		/** The first vow's value. */
		const NAME = "Alice";

		/** The second vow's value. */
		const AGE = 30;

		const a = resolved(NAME);
		const b = resolved(AGE);

		// When: zipping them
		const zipped = zip(a, b);

		// Then: the pair is resolved immediately
		assertEquals(
			peek(zipped),
			["Resolved", [NAME, AGE]],
			"zipping two resolved vows should resolve at once with the pair",
		);
	});

	for (const order of ["first-then-second", "second-then-first"] as const) {
		await t.step(`both pending, resolved ${order}`, () => {
			// Given: two pending vows
			/** The first vow's value. */
			const FIRST = "x";

			/** The second vow's value. */
			const SECOND = 1;

			const a = vowWithResolver<string>();
			const b = vowWithResolver<number>();
			const zipped = zip(a.vow, b.vow);

			// When: resolving them one at a time
			if (order === "first-then-second") a.resolve(FIRST);
			else b.resolve(SECOND);
			const halfway = peek(zipped);
			if (order === "first-then-second") b.resolve(SECOND);
			else a.resolve(FIRST);

			// Then: the pair resolves only once both are resolved
			assertEquals(
				halfway,
				["Pending"],
				"the pair should be pending while one side is",
			);

			assertEquals(
				peek(zipped),
				["Resolved", [FIRST, SECOND]],
				"the pair should resolve in argument order once both sides have",
			);
		});
	}

	await t.step("one resolved, one pending", () => {
		// Given: one resolved and one pending vow
		/** The pending vow's value, resolved later. */
		const LATER = "later";

		const a = resolved(true);
		const b = vowWithResolver<string>();
		const zipped = zip(a, b.vow);
		const halfway = peek(zipped);

		// When: resolving the pending one
		b.resolve(LATER);

		// Then: the pair resolves
		assertEquals(
			halfway,
			["Pending"],
			"the pair should be pending while the second side is",
		);

		assertEquals(
			peek(zipped),
			["Resolved", [true, LATER]],
			"the pair should resolve once the pending side does",
		);
	});
});

Deno.test("zip() never resolves while one side stays pending", () => {
	// Given: one resolved and one forever-pending vow
	const zipped = zip(resolved(1), vowWithResolver<number>().vow);

	// When: inspecting the zipped vow
	const subject = peek(zipped);

	// Then: it is pending
	assertEquals(
		subject,
		["Pending"],
		"a pair with a side that never resolves should stay pending",
	);
});

Deno.test("all() joins vows in order", async (t) => {
	await t.step("no vows", () => {
		// Given: nothing to join
		const vows: Vow<number>[] = [];

		// When: joining them
		const joined = all(vows);

		// Then: the join is resolved immediately, empty
		assertEquals(
			peek(joined),
			["Resolved", []],
			"joining no vows should resolve at once with an empty array",
		);
	});

	await t.step("every vow already resolved", () => {
		// Given: resolved vows
		/** The values of the resolved vows, in input order. */
		const VALUES = ["a", "b", "c"];

		const vows = VALUES.map((value) => resolved(value));

		// When: joining them
		const joined = all(vows);

		// Then: the join resolves inside the call, in input order
		assertEquals(
			peek(joined),
			["Resolved", VALUES],
			"joining resolved vows should resolve inside the call, in input order",
		);
	});

	await t.step("pending vows resolved out of order", () => {
		// Given: two pending vows around a resolved one
		/** The first vow's value, resolved last. */
		const FIRST = 1;

		/** The middle vow's value, already resolved. */
		const MIDDLE = 2;

		/** The last vow's value, resolved first. */
		const LAST = 3;

		const first = vowWithResolver<number>();
		const last = vowWithResolver<number>();
		const joined = all([first.vow, resolved(MIDDLE), last.vow]);

		// When: resolving the last before the first
		last.resolve(LAST);
		const halfway = peek(joined);
		first.resolve(FIRST);

		// Then: it resolves once all have, still in input order
		assertEquals(
			halfway,
			["Pending"],
			"the join should be pending while any vow is",
		);

		assertEquals(
			peek(joined),
			["Resolved", [FIRST, MIDDLE, LAST]],
			"the join should keep input order, not resolution order",
		);
	});
});

Deno.test("all([a, b]) ≡ zip(a, b) as an array", () => {
	// Given: two deferred vows
	/** The first vow's value. */
	const A = 1;

	/** The second vow's value. */
	const B = 2;

	const a = vowWithResolver<number>();
	const b = vowWithResolver<number>();

	// When: joining with all and with zip
	const viaAll = all([a.vow, b.vow]);
	const viaZip = map(zip(a.vow, b.vow), ([x, y]) => [x, y]);
	b.resolve(B);
	a.resolve(A);

	// Then: both resolve to the same values
	assertEquals(
		peek(viaAll),
		["Resolved", [A, B]],
		"all should resolve with both values in input order",
	);

	assertEquals(
		peek(viaAll),
		peek(viaZip),
		"all of two vows should equal their zip as an array",
	);
});

Deno.test("zipWith() ≡ map(zip(a, b), ([x, y]) => f(x, y))", () => {
	// Given: two deferred vows and a combining function
	/** The first vow's value. */
	const PRICE = 100;

	/** The second vow's value. */
	const QUANTITY = 3;

	const a = vowWithResolver<number>();
	const b = vowWithResolver<number>();
	const f = (price: number, qty: number) => price * qty;

	// When: combining with zipWith and with zip + map
	const viaZipWith = zipWith(a.vow, b.vow, f);
	const viaZipMap = map(zip(a.vow, b.vow), ([x, y]) => f(x, y));
	a.resolve(PRICE);
	b.resolve(QUANTITY);

	// Then: both resolve to the same value
	assertEquals(
		peek(viaZipWith),
		["Resolved", PRICE * QUANTITY],
		"zipWith should resolve with the function of both values",
	);

	assertEquals(
		peek(viaZipWith),
		peek(viaZipMap),
		"zipWith should equal mapping the zip with the same function",
	);
});

Deno.test("wait() bridges a vow to a promise", async (t) => {
	await t.step("already resolved", async () => {
		// Given: a resolved vow
		/** The value the vow holds. */
		const VALUE = 42;

		const vow = resolved(VALUE);

		// When: awaiting it
		const value = await wait(vow);

		// Then: the promise yields the value
		assertEquals(
			value,
			VALUE,
			"waiting on a resolved vow should yield its value",
		);
	});

	await t.step("resolved later", async () => {
		// Given: a deferred vow being awaited
		/** The value the vow is resolved with. */
		const HELLO = "hello";

		const { vow, resolve } = vowWithResolver<string>();
		const pending = wait(vow);

		// When: resolving it
		resolve(HELLO);

		// Then: the promise yields the value
		assertEquals(
			await pending,
			HELLO,
			"waiting on a vow should yield the value it is later resolved with",
		);
	});
});
