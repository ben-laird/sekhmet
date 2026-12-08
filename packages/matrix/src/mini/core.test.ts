import { assertEquals } from "@std/assert";
import { matrix } from "@/src/mini/core.ts";

Deno.test("matrix() of a single key yields one case per value", () => {
	// Given: a matrix with one dimension
	/** The first value of the only dimension. */
	const CHROME = "chrome";

	/** The second value of the only dimension. */
	const FIREFOX = "firefox";

	const definition = { browser: [CHROME, FIREFOX] };

	// When: expanding it
	const cases = matrix(definition);

	// Then: each value becomes its own case
	assertEquals(
		cases,
		[{ browser: CHROME }, { browser: FIREFOX }],
		"a single dimension should yield one case per value, in order",
	);
});

Deno.test("matrix() yields the Cartesian product in key-major order", () => {
	// Given: two dimensions
	/** The first value of the earlier key, `a`. */
	const A1 = 1;

	/** The second value of the earlier key, `a`. */
	const A2 = 2;

	/** The first value of the later key, `b`. */
	const BX = "x";

	/** The second value of the later key, `b`. */
	const BY = "y";

	const definition = { a: [A1, A2], b: [BX, BY] };

	// When: expanding it
	const cases = matrix(definition);

	// Then: earlier keys vary slowest
	assertEquals(
		cases,
		[
			{ a: A1, b: BX },
			{ a: A1, b: BY },
			{ a: A2, b: BX },
			{ a: A2, b: BY },
		],
		"the product should hold every pair, with the earlier key varying slowest",
	);
});

Deno.test("matrix() of no keys yields the single empty case", () => {
	// Given: an empty definition (the identity of the product)
	const definition = {};

	// When: expanding it
	const cases = matrix(definition);

	// Then: exactly one case with no keys
	assertEquals(
		cases.length,
		1,
		"the product of no dimensions should be exactly one case",
	);

	assertEquals(
		Object.keys(cases[0] ?? { missing: true }),
		[],
		"the one case of an empty product should have no keys",
	);
});

Deno.test("matrix() with an empty dimension yields no cases", () => {
	// Given: a definition where one dimension has no values
	const definition: { a: number[]; b: string[] } = { a: [1, 2], b: [] };

	// When: expanding it
	const cases = matrix(definition);

	// Then: the product is empty
	assertEquals(
		cases,
		[],
		"a dimension with no values should leave the product empty",
	);
});

Deno.test("matrix() case count is the product of dimension sizes", async (t) => {
	/**
	 * Dimension sizes to expand, one definition per row: a small generated
	 * table standing in for a property test.
	 */
	const SIZE_TABLE: number[][] = [
		[1],
		[3],
		[2, 3],
		[3, 2],
		[1, 1, 1],
		[2, 2, 2],
		[4, 1, 3],
		[0, 5],
	];

	for (const sizes of SIZE_TABLE) {
		await t.step(`sizes ${JSON.stringify(sizes)}`, () => {
			// Given: a definition with dimensions of the listed sizes
			const definition: Record<string, number[]> = Object.fromEntries(
				sizes.map((n, i) => [`k${i}`, Array.from({ length: n }, (_, j) => j)]),
			);

			// When: expanding it
			const cases = matrix(definition);

			// Then: the count is the product, and every case is distinct
			const product = sizes.reduce((acc, n) => acc * n, 1);

			assertEquals(
				cases.length,
				product,
				"the case count should be the product of the dimension sizes",
			);

			assertEquals(
				new Set(cases.map((c) => JSON.stringify(c))).size,
				product,
				"every case should be a distinct combination",
			);
		});
	}
});

Deno.test("matrix() covers every value of every dimension", () => {
	// Given: a three-dimensional definition
	const definition = {
		browser: ["chrome", "firefox", "safari"],
		viewport: ["mobile", "desktop"],
		theme: ["light", "dark"],
	};

	// When: expanding it
	const cases = matrix(definition);

	// Then: projecting any key recovers exactly its values
	assertEquals(
		[...new Set(cases.map((c) => c.browser))],
		definition.browser,
		"projecting the browser key should recover exactly its values, in order",
	);

	assertEquals(
		[...new Set(cases.map((c) => c.viewport))],
		definition.viewport,
		"projecting the viewport key should recover exactly its values, in order",
	);

	assertEquals(
		[...new Set(cases.map((c) => c.theme))],
		definition.theme,
		"projecting the theme key should recover exactly its values, in order",
	);
});

Deno.test("matrix() cases are independent objects", () => {
	// Given: an expanded matrix
	/** The value of the second case, which mutating the first must not touch. */
	const SECOND = 2;

	/** The value written into the first case. */
	const MUTATED = 99;

	const cases = matrix({ a: [1, SECOND] });

	// When: mutating one case
	const [first, second] = cases;
	if (first) first.a = MUTATED;

	// Then: the other case is unaffected
	assertEquals(
		second,
		{ a: SECOND },
		"mutating one case should leave the other case unchanged",
	);
});
