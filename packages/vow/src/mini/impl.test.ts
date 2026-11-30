import { union } from "@sekhmet/enum/core/mini/exit";
import { isolate } from "@sekhmet/enum/core/mini/isolate";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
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

Deno.test("resolved() is already Resolved", () => {
	// Given: a value
	const value = { n: 1 };

	// When: lifting it into a vow
	const vow = resolved(value);

	// Then: the vow holds that value
	assertEquals(peek(vow), ["Resolved", value]);
});

Deno.test("vowWithResolver() defers resolution to the returned resolver", () => {
	// Given: a deferred vow
	const { vow, resolve } = vowWithResolver<string>();
	const before = peek(vow);

	// When: resolving it externally
	resolve("done");

	// Then: it moves from Pending to Resolved
	assertEquals(before, ["Pending"]);

	assertEquals(peek(vow), ["Resolved", "done"]);
});

Deno.test("map() over a resolved vow resolves immediately", () => {
	// Given: a resolved vow
	const vow = resolved(5);

	// When: mapping it
	const mapped = map(vow, (n) => `Value is ${n}`);

	// Then: the result is resolved synchronously
	assertEquals(peek(mapped), ["Resolved", "Value is 5"]);
});

Deno.test("map() over a pending vow resolves when the source does", () => {
	// Given: a pending vow and a mapping
	const { vow, resolve } = vowWithResolver<number>();
	const mapped = map(vow, (n) => n * 2);
	const before = peek(mapped);

	// When: resolving the source
	resolve(21);

	// Then: the mapped vow resolves with the transformed value
	assertEquals(before, ["Pending"]);

	assertEquals(peek(mapped), ["Resolved", 42]);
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
	assertEquals(calls, 1);
});

Deno.test("map() propagates a throwing mapping to the resolver", () => {
	// Given: a pending vow mapped by a throwing function
	const { vow, resolve } = vowWithResolver<number>();
	const error = new Error("bad map");
	const mapped = map(vow, () => {
		throw error;
	});

	// When: resolving the source
	const thrown = assertThrows(() => resolve(1));

	// Then: the error surfaces unchanged and the mapped vow stays pending
	assertStrictEquals(thrown, error);

	assertEquals(peek(mapped), ["Pending"]);
});

Deno.test("map() obeys the functor laws", async (t) => {
	const inputs = [0, 1, -7, 42, Number.MAX_SAFE_INTEGER];
	const f = (n: number) => n + 1;
	const g = (n: number) => `${n}`;

	await t.step("identity: map(v, x => x) ≡ v", () => {
		for (const input of inputs) {
			// Given: resolved and deferred vows of the input
			const eager = resolved(input);
			const { vow: lazy, resolve } = vowWithResolver<number>();

			// When: mapping each with identity
			const mappedEager = map(eager, (x) => x);
			const mappedLazy = map(lazy, (x) => x);
			resolve(input);

			// Then: both equal the original
			assertEquals(peek(mappedEager), peek(eager));

			assertEquals(peek(mappedLazy), peek(lazy));
		}
	});

	await t.step("composition: map(map(v, f), g) ≡ map(v, x => g(f(x)))", () => {
		for (const input of inputs) {
			// Given: a deferred vow of the input
			const { vow, resolve } = vowWithResolver<number>();

			// When: mapping in two steps versus once with the composition
			const twoSteps = map(map(vow, f), g);
			const oneStep = map(vow, (x) => g(f(x)));
			resolve(input);

			// Then: both resolve to the same value
			assertEquals(peek(twoSteps), peek(oneStep));

			assertEquals(peek(oneStep), ["Resolved", `${input + 1}`]);
		}
	});
});

Deno.test("andThen() chains a vow-returning step", async (t) => {
	await t.step("waits for self, then for the step's vow", () => {
		// Given: a pending source and a pending second step
		const source = vowWithResolver<number>();
		const step = vowWithResolver<string>();
		const calls: number[] = [];

		// When: chaining them and resolving each in turn
		const chained = andThen(source.vow, (n) => {
			calls.push(n);
			return step.vow;
		});
		const beforeSource = peek(chained);
		source.resolve(3);
		const beforeStep = peek(chained);
		step.resolve("three");

		// Then: it resolves only after both, calling next once with the value
		assertEquals(beforeSource, ["Pending"]);

		assertEquals(beforeStep, ["Pending"]);

		assertEquals(peek(chained), ["Resolved", "three"]);

		assertEquals(calls, [3]);
	});

	await t.step("is synchronous when every step is", () => {
		// Given: a resolved source and a step returning a resolved vow
		const source = resolved(2);

		// When: chaining them
		const chained = andThen(source, (n) => resolved(n * 10));

		// Then: the result is already resolved
		assertEquals(peek(chained), ["Resolved", 20]);
	});

	await t.step("propagates a throwing step to the resolver", () => {
		// Given: a pending source whose step throws
		const { vow, resolve } = vowWithResolver<number>();
		const error = new Error("bad step");
		const chained = andThen(vow, (): Vow<number> => {
			throw error;
		});

		// When: resolving the source
		const thrown = assertThrows(() => resolve(1));

		// Then: the error surfaces unchanged and the chained vow stays pending
		assertStrictEquals(thrown, error);

		assertEquals(peek(chained), ["Pending"]);
	});

	await t.step("throws a step's error out of andThen on a resolved vow", () => {
		// Given: a resolved vow and a step that throws
		const error = new Error("bad step");

		// When: chaining them
		const thrown = assertThrows(() => {
			return andThen(resolved(1), (): Vow<number> => {
				throw error;
			});
		});

		// Then: the error comes straight out of andThen, unwrapped, like map
		assertEquals(thrown, error);
	});

	await t.step(
		"surfaces a dependent's single throw unchanged when the inner vow resolves later",
		() => {
			// Given: a chain whose inner vow is pending, with a throwing dependent
			const inner = vowWithResolver<number>();
			const chained = andThen(resolved(1), () => inner.vow);
			const error = new Error("bad dependent");
			map(chained, () => {
				throw error;
			});

			// When: resolving the inner vow
			const thrown = assertThrows(() => inner.resolve(2));

			// Then: the one throw passes both vows unchanged
			assertStrictEquals(thrown, error);

			assertEquals(peek(chained), ["Resolved", 2]);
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
			const thrown = assertThrows(() => resolve(1));

			// Then: the very throw comes out of the source's resolve
			assertStrictEquals(thrown, bug);
		});
	}

	await t.step("several throws at one level are one AggregateError", () => {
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
		const thrown = assertThrows(() => resolve(1), AggregateError);

		// Then: the derived vow's plain AggregateError comes out unchanged, as the one throw
		assertStrictEquals(Object.getPrototypeOf(thrown), AggregateError.prototype);

		assertEquals(thrown.errors, [first, second]);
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
		const thrown = assertThrows(() => resolve(1), AggregateError);

		// Then: AggregateError([AggregateError([a, b]), c]), both plain
		assertStrictEquals(Object.getPrototypeOf(thrown), AggregateError.prototype);
		const [inner, last] = thrown.errors;

		assertStrictEquals(Object.getPrototypeOf(inner), AggregateError.prototype);

		assertEquals(inner.errors, [a, b]);

		assertStrictEquals(last, c);
	});
});

Deno.test("andThen() obeys the monad laws", async (t) => {
	const inputs = [0, 1, -7, 42];
	const f = (n: number): Vow<number> => resolved(n + 1);
	const g = (n: number): Vow<string> => {
		const { vow, resolve } = vowWithResolver<string>();
		resolve(`${n}`);
		return vow;
	};

	await t.step("left identity: andThen(resolved(a), f) ≡ f(a)", () => {
		for (const input of inputs) {
			// Given: an input and a vow-returning step
			const lifted = resolved(input);

			// When: chaining the lifted input versus applying the step
			const chained = andThen(lifted, g);
			const applied = g(input);

			// Then: both hold the same value
			assertEquals(peek(chained), peek(applied));
		}
	});

	await t.step("right identity: andThen(v, resolved) ≡ v", () => {
		for (const input of inputs) {
			// Given: a resolved and a deferred vow of the input
			const eager = resolved(input);
			const { vow: lazy, resolve } = vowWithResolver<number>();

			// When: chaining each with resolved
			const chainedEager = andThen(eager, resolved);
			const chainedLazy = andThen(lazy, resolved);
			const lazyBefore = peek(chainedLazy);
			resolve(input);

			// Then: each matches the original, pending and resolved alike
			assertEquals(peek(chainedEager), peek(eager));

			assertEquals(lazyBefore, ["Pending"]);

			assertEquals(peek(chainedLazy), peek(lazy));
		}
	});

	await t.step(
		"associativity: andThen(andThen(v, f), g) ≡ andThen(v, x => andThen(f(x), g))",
		() => {
			for (const input of inputs) {
				// Given: a deferred vow of the input
				const { vow, resolve } = vowWithResolver<number>();

				// When: nesting the chain to the left versus to the right
				const left = andThen(andThen(vow, f), g);
				const right = andThen(vow, (x) => andThen(f(x), g));
				resolve(input);

				// Then: both resolve to the same value
				assertEquals(peek(left), peek(right));

				assertEquals(peek(right), ["Resolved", `${input + 1}`]);
			}
		},
	);
});

Deno.test("zip() pairs two vows", async (t) => {
	await t.step("both already resolved", () => {
		// Given: two resolved vows
		const a = resolved("Alice");
		const b = resolved(30);

		// When: zipping them
		const zipped = zip(a, b);

		// Then: the pair is resolved immediately
		assertEquals(peek(zipped), ["Resolved", ["Alice", 30]]);
	});

	for (const order of ["first-then-second", "second-then-first"] as const) {
		await t.step(`both pending, resolved ${order}`, () => {
			// Given: two pending vows
			const a = vowWithResolver<string>();
			const b = vowWithResolver<number>();
			const zipped = zip(a.vow, b.vow);

			// When: resolving them one at a time
			if (order === "first-then-second") a.resolve("x");
			else b.resolve(1);
			const halfway = peek(zipped);
			if (order === "first-then-second") b.resolve(1);
			else a.resolve("x");

			// Then: the pair resolves only once both are resolved
			assertEquals(halfway, ["Pending"]);

			assertEquals(peek(zipped), ["Resolved", ["x", 1]]);
		});
	}

	await t.step("one resolved, one pending", () => {
		// Given: one resolved and one pending vow
		const a = resolved(true);
		const b = vowWithResolver<string>();
		const zipped = zip(a, b.vow);
		const halfway = peek(zipped);

		// When: resolving the pending one
		b.resolve("later");

		// Then: the pair resolves
		assertEquals(halfway, ["Pending"]);

		assertEquals(peek(zipped), ["Resolved", [true, "later"]]);
	});
});

Deno.test("zip() never resolves while one side stays pending", () => {
	// Given: one resolved and one forever-pending vow
	const zipped = zip(resolved(1), vowWithResolver<number>().vow);

	// When: inspecting the zipped vow
	const subject = peek(zipped);

	// Then: it is pending
	assertEquals(subject, ["Pending"]);
});

Deno.test("all() joins vows in order", async (t) => {
	await t.step("no vows", () => {
		// Given: nothing to join
		const vows: Vow<number>[] = [];

		// When: joining them
		const joined = all(vows);

		// Then: the join is resolved immediately, empty
		assertEquals(peek(joined), ["Resolved", []]);
	});

	await t.step("every vow already resolved", () => {
		// Given: resolved vows
		const vows = [resolved("a"), resolved("b"), resolved("c")];

		// When: joining them
		const joined = all(vows);

		// Then: the join resolves inside the call, in input order
		assertEquals(peek(joined), ["Resolved", ["a", "b", "c"]]);
	});

	await t.step("pending vows resolved out of order", () => {
		// Given: two pending vows around a resolved one
		const first = vowWithResolver<number>();
		const last = vowWithResolver<number>();
		const joined = all([first.vow, resolved(2), last.vow]);

		// When: resolving the last before the first
		last.resolve(3);
		const halfway = peek(joined);
		first.resolve(1);

		// Then: it resolves once all have, still in input order
		assertEquals(halfway, ["Pending"]);

		assertEquals(peek(joined), ["Resolved", [1, 2, 3]]);
	});
});

Deno.test("all([a, b]) ≡ zip(a, b) as an array", () => {
	// Given: two deferred vows
	const a = vowWithResolver<number>();
	const b = vowWithResolver<number>();

	// When: joining with all and with zip
	const viaAll = all([a.vow, b.vow]);
	const viaZip = map(zip(a.vow, b.vow), ([x, y]) => [x, y]);
	b.resolve(2);
	a.resolve(1);

	// Then: both resolve to the same values
	assertEquals(peek(viaAll), ["Resolved", [1, 2]]);

	assertEquals(peek(viaAll), peek(viaZip));
});

Deno.test("zipWith() ≡ map(zip(a, b), ([x, y]) => f(x, y))", () => {
	// Given: two deferred vows and a combining function
	const a = vowWithResolver<number>();
	const b = vowWithResolver<number>();
	const f = (price: number, qty: number) => price * qty;

	// When: combining with zipWith and with zip + map
	const viaZipWith = zipWith(a.vow, b.vow, f);
	const viaZipMap = map(zip(a.vow, b.vow), ([x, y]) => f(x, y));
	a.resolve(100);
	b.resolve(3);

	// Then: both resolve to the same value
	assertEquals(peek(viaZipWith), ["Resolved", 300]);

	assertEquals(peek(viaZipWith), peek(viaZipMap));
});

Deno.test("wait() bridges a vow to a promise", async (t) => {
	await t.step("already resolved", async () => {
		// Given: a resolved vow
		const vow = resolved(42);

		// When: awaiting it
		const value = await wait(vow);

		// Then: the promise yields the value
		assertEquals(value, 42);
	});

	await t.step("resolved later", async () => {
		// Given: a deferred vow being awaited
		const { vow, resolve } = vowWithResolver<string>();
		const pending = wait(vow);

		// When: resolving it
		resolve("hello");

		// Then: the promise yields the value
		assertEquals(await pending, "hello");
	});
});
