import { Either } from "@sekhmet/enum/either";
import {
	FailedClosed,
	FailedOpen,
	FailureMode,
} from "@sekhmet/enum/failure-mode";
import { Option } from "@sekhmet/enum/option";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";

Deno.test("main FailureMode chains, and converts to a main Either", () => {
	// Given: a policy that fails closed
	const mode: FailureMode<string, number> = FailedClosed(503);

	// When: it is mapped and converted by method
	const either = mode.mapClosed((status) => status + 1).toEither();

	// Then: the result is a main Either holding the mapped details
	assertInstanceOf(either, Either);

	assertEquals(either.rightOr(0), 504);
});

Deno.test("main guards narrow, and the …And form keeps its false branch", () => {
	// Given: a main failure mode that failed open
	const mode = FailedOpen<string, number>("cache");

	// When: it is narrowed, then tested with a predicate that fails
	assert(mode.isFailedOpen());
	const live = mode.isFailedOpenAnd((details) => details === "live");

	// Then: the predicate's false branch keeps the narrowed value
	assert(!live);

	assertEquals(mode.unwrapOpen(), "cache");

	assertInstanceOf(mode, FailureMode);
});

Deno.test("main map maps either side and hands out a main FailureMode", () => {
	// Given: a main failure mode whose sides share a type
	const mode: FailureMode<string, string> = FailedClosed("503");

	// When: it is mapped by method
	const mapped = mode.map((details) => Number(details));

	// Then: the result is a main FailureMode, still FailedClosed
	assertInstanceOf(mapped, FailureMode);

	assertEquals(mapped.closedOr(0), 503);
});

Deno.test("main open and closed hand out a main Option", () => {
	// Given: a main failure mode that failed open
	const mode = FailedOpen<string, number>("cache");

	// When: both sides are read by method
	const open = mode.open();
	const closed = mode.closed();

	// Then: both are main Options, read with methods
	assertInstanceOf(open, Option);

	assertInstanceOf(closed, Option);

	assertEquals(open.unwrapOr(""), "cache");

	assert(closed.isNone());
});
