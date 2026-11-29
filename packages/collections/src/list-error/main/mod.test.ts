import { Option } from "@sekhmet/enum/option";
import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
import * as mini from "../mini/mod.ts";
import { Full, ListError, OutOfBounds } from "./mod.ts";

Deno.test("main constructors return main ListErrors whose methods chain", () => {
	// Given: one main error of each variant
	const outOfBounds = OutOfBounds({ index: 9, len: 3, value: "late" });
	const full = Full({ len: 2 ** 32 - 1, value: "more" });

	// When: reading them through methods
	const read = [
		outOfBounds.isOutOfBoundsAnd(({ index }) => index > 3),
		outOfBounds.rejectedValue(),
		full.isFull(),
		full
			.full()
			.map(({ value }) => value)
			.unwrapOr(""),
		// {}
	];

	// Then: each method ran, and accessors return main Options
	assertEquals(read, [true, "late", true, "more"]);
	assertInstanceOf(outOfBounds.full(), Option);
});

Deno.test("main ListErrors unwrap their payload through methods", () => {
	// Given: one main error of each variant
	const outOfBounds = OutOfBounds({ index: 9, len: 3, value: "late" });
	const full = Full({ len: 2 ** 32 - 1, value: "more" });

	// When: unwrapping each through methods
	const computed = full.unwrapOutOfBoundsOrElse(({ len }) => {
		return { index: len, len, value: "" };
	});
	const read = [
		outOfBounds.unwrapOutOfBounds().index,
		outOfBounds.expectOutOfBounds("a set failed").len,
		full.unwrapFull().value,
		outOfBounds.unwrapFullOr({ len: 0, value: "?" }).value,
		computed.index,
	];

	// Then: each method ran, panicking on the wrong variant
	assertEquals(read, [9, 3, "more", "?", 2 ** 32 - 1]);
	assertThrows(
		() => full.unwrapOutOfBounds(),
		Error,
		"unwrapOutOfBounds failed!",
	);
});

Deno.test("a main ListError is a mini ListError", () => {
	// Given: a main error
	const error = OutOfBounds({ index: 1, len: 0, value: 1 });

	// When: reading it with a mini function
	const value = mini.rejectedValue(error);

	// Then: mini functions accept it
	assertInstanceOf(error, ListError);
	assertInstanceOf(error, mini.ListError);
	assertEquals(value, 1);
});
