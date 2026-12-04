/**
 * How `is` turns a schema into a type guard: it answers whether the schema
 * accepts a value, narrowing it in an `if` and in `Array.prototype.filter`.
 * It also shows the guard's caveats: it checks a transforming schema's
 * output, not its input, and it panics on a schema that parses
 * asynchronously.
 */

import { union } from "@sekhmet/enum/core/mini/exit";
import { expectReady } from "@sekhmet/enum/poll/mini";
import { Err, Ok, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
import { unwrapPanicked } from "@sekhmet/panic/outcome/mini";
import { poll } from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertThrows,
	fail,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { number } from "@/src/primitives/mini/number.ts";
import { string } from "@/src/primitives/mini/string.ts";
import { is } from "./guard.ts";
import {
	type ErrorOf,
	filter,
	type Output,
	parse,
	parseSync,
	Schema,
} from "./schema.ts";

const panics = definePanicRuntime();

Deno.test("is narrows its input in an if", () => {
	// Given: an unknown value and a guard from string()
	const value: unknown = "ada";
	const isString = is(string(), { panics });

	// When: the guard tests the value
	if (isString(value)) {
		// Then: the value is narrowed to string inside the branch
		assertType<IsExact<typeof value, string>>(true);

		assertEquals(
			value.toUpperCase(),
			"ADA",
			"a narrowed value should be usable as a string",
		);
		return;
	}

	fail("a guard from string() should accept a string");
});

Deno.test("is answers whether the schema accepts the input", () => {
	// Given: a guard from string()
	const isString = is(string(), { panics });

	// When: it tests a value the schema accepts and one it rejects
	const accepted = isString("a");
	const rejected = isString(1);

	// Then: only the accepted value passes
	assertEquals(accepted, true, "a guard should accept what its schema parses");

	assertEquals(
		rejected,
		false,
		"a guard should reject what its schema fails to parse",
	);
});

Deno.test("is narrows the element type of Array.prototype.filter", () => {
	// Given: a mixed array
	const values: readonly (string | number)[] = ["a", 1, "b", 2];

	// When: it is filtered with a guard from number()
	const numbers = values.filter(is(number(), { panics }));

	// Then: the result is typed and filled as the schema's output
	assertType<IsExact<typeof numbers, number[]>>(true);

	assertEquals(
		numbers,
		[1, 2],
		"filtering with a number guard should keep only the numbers, in order",
	);
});

Deno.test("is keeps the input type the schema's input narrows", () => {
	/** The one role the schema accepts. */
	const ADMIN = "admin";

	// Given: a schema whose input is a string, accepting one literal
	const admin = new Schema({
		parse: (input: string) => {
			return input === ADMIN ? Ok<"admin", string>(input) : Err("not admin");
		},
	});

	// When: a guard from it filters strings
	const roles = ["user", ADMIN].filter(is(admin, { panics }));

	// Then: the result is the output intersected with the input
	assertType<IsExact<typeof roles, "admin"[]>>(true);

	assertEquals(
		roles,
		[ADMIN],
		"filtering with the guard should keep only the accepted literal",
	);
});

Deno.test("is works as filter's predicate", () => {
	/** The error the filter fails with on a non-string. */
	const NOT_TEXT = "not text";

	// Given: a schema accepting strings or numbers
	const scalar = new Schema({
		parse: (input: unknown) => {
			if (typeof input === "string" || typeof input === "number") {
				return Ok<string | number, string>(input);
			}

			return Err<string | number, string>("not a scalar");
		},
	});

	// Given: it filtered to strings by a guard
	const text = filter(scalar, {
		error: () => NOT_TEXT,
		predicate: is(string(), { panics }),
	});

	// When: it parses a string and a number
	const accepted = parseSync(text, { input: "a", panics });
	const rejected = parseSync(text, { input: 1, panics });

	// Then: the output is narrowed to string, and the number fails with the error
	assertType<IsExact<Output<typeof text>, string>>(true);
	assertType<IsExact<ErrorOf<typeof text>, string>>(true);

	assertEquals(
		unwrap(accepted),
		"a",
		"a string should pass the guard and be the output",
	);

	assertEquals(
		union(unwrapErr(rejected)),
		NOT_TEXT,
		"a number should fail the guard with the filter's error",
	);
});

Deno.test("is only checks a transforming schema's output, not the input", () => {
	// Given: guards from schemas that transform (trim, coercion)
	const isShort = is(string({ trim: true, maxLength: 1 }), { panics });
	const isNumber = is(number({ coerce: true }), { panics });

	// When: they test inputs that pass only after transforming
	const padded = isShort("  a  ");
	const numeric: unknown = "42";
	const coerced = isNumber(numeric);

	// Then: both guards accept, though neither input is the output (the documented caveat)
	assertEquals(
		padded,
		true,
		"a padded string should pass a trimming guard, though it is too long",
	);

	assertEquals(
		coerced,
		true,
		"a numeric string should pass a coercing number guard",
	);

	assertEquals(
		typeof numeric,
		"string",
		"the guard should leave its input a string, unconverted",
	);
});

Deno.test("is panics on a schema that parses asynchronously", () => {
	/** What the guard's panic message says went wrong. */
	const ASYNC_PANIC = "the schema parsed asynchronously";

	/** The code of the issue the guard's panic carries. */
	const ASYNC_GUARD = "schema/AsyncGuard";

	/** That issue's message, which names no runtime value. */
	const ASYNC_GUARD_MESSAGE = "A type guard's schema parsed asynchronously.";

	// Given: a guard from an async schema
	const later = new Schema({
		parse: (input: string) => Promise.resolve(Ok<string, string>(input)),
	});
	const isLater = is(later, { panics });

	// When: the guard tests a value

	// Then: it panics with a message naming the cause
	const thrown = assertThrows(
		() => isLater("a"),
		Panic,
		ASYNC_PANIC,
		"a guard from an async schema should panic, since it can't answer synchronously",
	);

	assertEquals(
		thrown.name,
		`Panic (${ASYNC_GUARD})`,
		"the panic's name should be the issue's code",
	);

	// Then: its cause is an issue holding the schema the guard was made from
	const cause = panicIssue.readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		{
			code: panicIssue.code(cause),
			message: panicIssue.message(cause),
			value: panicIssue.value(cause),
		},
		{
			code: ASYNC_GUARD,
			message: ASYNC_GUARD_MESSAGE,
			value: { schema: later },
		},
		"the issue should say the guard's schema parsed asynchronously, holding it",
	);
});

Deno.test("a guard's panic inside a parse settles it Panicked, reported once", () => {
	// Given: a runtime whose reports the test can read
	const recording = definePanicRuntime();
	const reported: unknown[] = [];
	recording.setHook(({ payload }) => reported.push(payload));

	// Given: a schema whose parser uses a guard from an async schema
	const later = new Schema({
		parse: (input: string) => Promise.resolve(Ok<string, string>(input)),
	});
	const isLater = is(later, { panics: recording });
	const schema = new Schema({ parse: (input: string) => Ok(isLater(input)) });

	// When: parsing
	const parsing = parse(schema, { input: "a", panics: recording });
	const outcome = expectReady(poll(parsing), "a sync parse settles at once");

	// Then: the payload is the guard's panic, not a wrapper of it
	const payload = unwrapPanicked(outcome);

	assertInstanceOf(payload, Panic, "the payload should be a Panic");

	assertEquals(
		payload.name,
		"Panic (schema/AsyncGuard)",
		"the payload should be the guard's panic, not a Panic (Foreign)",
	);

	// Then: it was reported once, from however many boundaries a parse has
	assertEquals(
		reported,
		[payload],
		"the guard's panic should be reported once",
	);
});
