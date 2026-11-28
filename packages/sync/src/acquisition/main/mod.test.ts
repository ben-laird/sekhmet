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
import { Acquired, Acquisition, Cancelled } from "./mod.ts";

Deno.test("main Acquisition is a mini one, and fromMini views a mini one", () => {
	// Given: a mini acquisition, its main view, and a main acquisition
	const miniAcquisition = mini.Cancelled<string, string>("timed out");
	const view = Acquisition.fromMini(miniAcquisition);
	const main = Cancelled<string, string>("timed out");

	// When: each is checked against both classes
	// Then: both are main and mini, and a main acquisition views as itself
	assertInstanceOf(view, Acquisition);
	assertInstanceOf(main, mini.Acquisition);
	assertEquals(view, main);
	assertStrictEquals(Acquisition.fromMini(main), main);
});

Deno.test("main Acquisition's methods chain into main Options", () => {
	// Given: a main acquired permit
	const permit = new Lifetime<undefined, string>({
		value: undefined,
		panics: definePanicRuntime(),
	});
	const acquisition = Acquired<string, string>(permit);

	// When: it is read with its methods
	const held = acquisition.acquired();

	// Then: they hold, and the accessors hand out main Options
	assert(acquisition.isAcquired() && !acquisition.isCancelled());
	assertInstanceOf(held, Option);
	assertStrictEquals(held.unwrap(), permit);
	assert(acquisition.cancelled().isNone());
	assertStrictEquals(acquisition.expectAcquired("acquired"), permit);
});
