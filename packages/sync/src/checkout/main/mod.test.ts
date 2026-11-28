import { Option } from "@sekhmet/enum/option";
import { Lifetime } from "@sekhmet/lifetime";
import { definePanicRuntime } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import * as mini from "../mini/mod.ts";
import { CheckedOut, Checkout, Panicked, Refused } from "./mod.ts";

Deno.test("main Checkout is a mini one, and fromMini views a mini one", () => {
	// Given: a mini checkout, its main view, and a main checkout
	const miniCheckout = mini.Refused<string, string, never>("shutdown");
	const view = Checkout.fromMini(miniCheckout);
	const main = Refused<string, string, never>("shutdown");

	// When: each is checked against both classes
	// Then: both are main and mini, and a main checkout views as itself
	assertInstanceOf(view, Checkout);
	assertInstanceOf(main, mini.Checkout);
	assertEquals(view, main);
	assertStrictEquals(Checkout.fromMini(main), main);
});

Deno.test("main Checkout's methods chain into main Options", () => {
	// Given: a main checked-out guard and a main Panicked checkout
	const guard = new Lifetime<string, string>({
		value: "conn",
		panics: definePanicRuntime(),
	});
	const checkout = CheckedOut<string, string, never>(guard);
	const panicked = Panicked<string, string, never>("boom");

	// When: they are read with their methods
	const held = checkout.checkedOut();

	// Then: they hold, and the accessors hand out main Options
	assert(checkout.isCheckedOut() && !checkout.isRefused());
	assertInstanceOf(held, Option);
	assertStrictEquals(held.unwrap(), guard);
	assertStrictEquals(checkout.unwrapCheckedOut(), guard);
	assert(panicked.isPanicked() && !panicked.isCancelled());
	assertEquals(panicked.panicked().unwrap(), "boom");
	assert(panicked.cancelled().isNone());
});
