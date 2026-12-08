import { assertEquals, assertStrictEquals } from "@std/assert";
import { block, define } from "@/scoping.ts";

Deno.test("block executes function and returns result", () => {
	// Given: a function that computes a value
	/** The first addend the function computes with. */
	const A = 1;

	/** The second addend the function computes with. */
	const B = 2;

	/** The sum the function returns, {@linkcode A} plus {@linkcode B}. */
	const SUM = 3;

	const compute = (): number => {
		return A + B;
	};

	// When: we call block with the function
	const result = block(compute);

	// Then: we get the computed result
	assertEquals(result, SUM, "block should return what its function returns");
});

Deno.test("block allows complex expressions as statements", () => {
	// Given: a need to compute an intermediate value inline
	/** The factor the block's statements scale each item by. */
	const MULTIPLIER = 2;

	const items = [1, 2, 3];

	// When: we use block to create an expression
	const doubled = block(() => {
		const multiplier = MULTIPLIER;
		return items.map((x) => x * multiplier);
	});

	// Then: we get the expected result
	assertEquals(
		doubled,
		[2, 4, 6],
		"a block's statements should run and its return should be the expression's value",
	);
});

Deno.test("define returns the same value unchanged", () => {
	// Given: a value
	const value = { name: "test", count: 42 };

	// When: we pass it through define
	const result = define(value);

	// Then: we get the exact same reference back
	assertEquals(
		result,
		value,
		"define should not change its argument's contents",
	);

	assertStrictEquals(
		result,
		value,
		"define should return its argument itself, not a copy",
	);
});

Deno.test("define preserves type inference", () => {
	// Given: an object literal
	/** The port the defined config carries. */
	const PORT = 3000;

	/** The host the defined config carries. */
	const HOST = "localhost";

	// When: we use define to create it
	const config = define({
		port: PORT,
		host: HOST,
	});

	// Then: the type is preserved and accessible
	assertEquals(
		config.port,
		PORT,
		"a defined literal's numeric property should be readable as given",
	);

	assertEquals(
		config.host,
		HOST,
		"a defined literal's string property should be readable as given",
	);
});
