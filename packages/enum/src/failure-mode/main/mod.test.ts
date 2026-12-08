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
	/** The status the policy fails closed with. */
	const STATUS = 503;

	const mode: FailureMode<string, number> = FailedClosed(STATUS);

	// When: it is mapped and converted by method
	const either = mode.mapFailedClosed((status) => status + 1).toEither();

	// Then: the result is a main Either holding the mapped details
	assertInstanceOf(
		either,
		Either,
		"converting a main failure mode should hand out a main Either",
	);

	assertEquals(
		either.rightOr(0),
		STATUS + 1,
		"the closed details should be mapped and land on the right",
	);
});

Deno.test("main guards narrow, and the …And form keeps its false branch", () => {
	// Given: a main failure mode that failed open
	/** The details the policy fails open with. */
	const DETAILS = "cache";

	/** Details the predicate looks for, which the policy does not hold. */
	const OTHER_DETAILS = "live";

	const mode = FailedOpen<string, number>(DETAILS);

	// When: it is narrowed, then tested with a predicate that fails
	assert(mode.isFailedOpen(), "a FailedOpen value should narrow as open");

	const live = mode.isFailedOpenAnd((details) => details === OTHER_DETAILS);

	// Then: the predicate's false branch keeps the narrowed value
	assert(!live, "a predicate that fails should make the …And guard false");

	assertEquals(
		mode.unwrapFailedOpen(),
		DETAILS,
		"the false branch should still read the open details",
	);

	assertInstanceOf(
		mode,
		FailureMode,
		"the false branch should keep a main FailureMode",
	);
});

Deno.test("main map maps either side and hands out a main FailureMode", () => {
	// Given: a main failure mode whose sides share a type
	/** The closed details, as text the mapping parses. */
	const STATUS_TEXT = "503";

	/** {@linkcode STATUS_TEXT}, parsed. */
	const STATUS = 503;

	const mode: FailureMode<string, string> = FailedClosed(STATUS_TEXT);

	// When: it is mapped by method
	const mapped = mode.map((details) => Number(details));

	// Then: the result is a main FailureMode, still FailedClosed
	assertInstanceOf(
		mapped,
		FailureMode,
		"mapping a main failure mode should hand out a main FailureMode",
	);

	assertEquals(
		mapped.failedClosedOr(0),
		STATUS,
		"mapping should keep the closed side and map its details",
	);
});

Deno.test("main failedOpen and failedClosed hand out a main Option", () => {
	// Given: a main failure mode that failed open
	/** The details the policy fails open with. */
	const DETAILS = "cache";

	const mode = FailedOpen<string, number>(DETAILS);

	// When: both sides are read by method
	const open = mode.failedOpen();
	const closed = mode.failedClosed();

	// Then: both are main Options, read with methods
	assertInstanceOf(open, Option, "failedOpen should hand out a main Option");

	assertInstanceOf(
		closed,
		Option,
		"failedClosed should hand out a main Option",
	);

	assertEquals(
		open.unwrapOr(""),
		DETAILS,
		"reading the open side of a FailedOpen should give its details",
	);

	assert(
		closed.isNone(),
		"reading the closed side of a FailedOpen should be None",
	);
});
