import { match, unionKinds } from "@sekhmet/enum/core/mini";
import { assertEquals } from "@std/assert";
import { Full, ListError, OutOfBounds } from "./core.ts";

Deno.test("OutOfBounds() and Full() build their variants", () => {
	// Given: the payload of each variant
	const outOfBounds = { index: 3, len: 1, value: "a" };
	const full = { len: 2 ** 32 - 1, value: "b" };

	// When: building each error
	const errors = [OutOfBounds(outOfBounds), Full(full)];

	// Then: each is a ListError of its kind, holding its payload
	assertEquals(errors.map(unionKinds), ["OutOfBounds", "Full"]);
	assertEquals(
		errors.map((error) => error instanceof ListError),
		[true, true],
	);
	assertEquals(
		match(errors[0] ?? Full(full))({
			OutOfBounds: (held) => held,
			Full: () => null,
		}),
		outOfBounds,
	);
});

Deno.test("a ListError is covariant in the value it hands back", () => {
	// Given: an error handing back a string
	const narrow: ListError<string> = OutOfBounds({
		index: 0,
		len: 0,
		value: "a",
	});

	// When: widening it, and narrowing a wider one
	const widened: ListError<string | number> = narrow;
	// @ts-expect-error: a wider error may hand back a number
	const narrowed: ListError<string> = widened;

	// Then: widening compiles and keeps the same value
	assertEquals(widened, narrowed);
});
