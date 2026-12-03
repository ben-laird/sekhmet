/**
 * How `satisfies` checks a value against a predicate: it returns what the
 * predicate accepts, panics with what it rejects, calls the predicate as a
 * method of its options, and narrows to a type guard's type.
 */

import { Issue } from "@sekhmet/issue/issue";
import { Panic } from "@sekhmet/panic";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { isInvariantPanic } from "@/src/invariant/invariant.ts";
import { satisfies } from "@/src/invariant/satisfies.ts";

/** The expected behavior most checks in this file state. */
const EXPECTED = "a quantity should be a positive integer";

/** The expected behavior of the checks that a shape is a circle. */
const A_CIRCLE = "a wheel should be a circle";

/** Shapes, some of which are circles. */
type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number };

/** The circles among {@linkcode Shape}s. */
type Circle = Extract<Shape, { kind: "circle" }>;

/** A type guard: whether a shape is a circle. */
const isCircle = (shape: Shape): shape is Circle => shape.kind === "circle";

/** A plain predicate, no guard: whether a number is a positive integer. */
const isPositive = (n: number): boolean => Number.isInteger(n) && n > 0;

/** Widens a value to its declared type, so a test sees no narrowing. */
const widen = <T>(value: T): T => value;

Deno.test("satisfies returns a value its predicate accepts", () => {
	/** A positive quantity. */
	const QUANTITY = 3;

	// Given: a positive quantity

	// When: satisfies checks it
	const checked = satisfies(QUANTITY, {
		predicate: isPositive,
		expectedBehavior: EXPECTED,
	});

	// Then: it comes back as itself
	assertEquals(
		checked,
		QUANTITY,
		"an accepted value should come back as itself",
	);
});

Deno.test("satisfies panics with the value its predicate rejects", () => {
	/** Where a user who hits the panic should file an issue. */
	const ISSUE_URL = new URL("https://example.com/issues");

	/** A quantity the predicate rejects. */
	const NEGATIVE = -1;

	// Given: a negative quantity and an issue URL

	// When: satisfies checks it
	const thrown = assertThrows(
		() => {
			satisfies(NEGATIVE, {
				predicate: isPositive,
				expectedBehavior: EXPECTED,
				issueUrl: ISSUE_URL,
			});
		},
		Panic,
		undefined,
		"satisfies should panic on a value its predicate rejects",
	);

	// Then: the message shows the rejected value; the cause keeps everything
	assertEquals(
		thrown.name,
		"Panic (workflow/Invariant)",
		"satisfies' panic should be named Invariant",
	);

	assertEquals(
		thrown.message,
		[
			"an invariant was violated",
			`Expected behavior: ${EXPECTED}`,
			`Rejected value: ${NEGATIVE}`,
			`Please file an issue at ${ISSUE_URL}`,
		].join("\n"),
		"the message should state the expected behavior, the rejected value, then where to file an issue",
	);

	assert(isInvariantPanic(thrown), "satisfies should panic as an invariant");

	assertEquals(
		Issue.fromMini(thrown.cause).value(),
		{
			check: { kind: "satisfies", value: NEGATIVE },
			expectedBehavior: EXPECTED,
			issueUrl: ISSUE_URL,
		},
		"the cause should keep the rejected value, the expected behavior and the issue URL",
	);
});

Deno.test("satisfies calls its predicate as a method of the options", () => {
	/** The bound the predicate reads off its options; values must be below it. */
	const LIMIT = 10;

	// Given: options whose predicate reads a bound off the options
	const options = {
		limit: LIMIT,
		predicate(this: { limit: number }, n: number): boolean {
			return n < this.limit;
		},
		expectedBehavior: "a page should hold fewer than ten rows",
	};

	// When: satisfies checks a value under and over the bound
	const kept = satisfies(LIMIT - 1, options);
	const thrown = assertThrows(
		() => satisfies(LIMIT, options),
		Panic,
		undefined,
		"a value at the bound should be rejected",
	);

	// Then: the predicate saw the options as `this`
	assertEquals(kept, LIMIT - 1, "a value under the bound should be accepted");

	assert(isInvariantPanic(thrown), "satisfies should panic as an invariant");
});

Deno.test("satisfies treats a missing or non-function predicate as rejecting", () => {
	/** The value each check is given. */
	const VALUE = 1;

	// Given: untyped options without a usable predicate
	const untyped: unknown[] = [
		null,
		{ expectedBehavior: EXPECTED },
		{ predicate: "yes", expectedBehavior: EXPECTED },
	];

	// When: satisfies checks a value with each
	const checks = untyped.map((options) => {
		const thrown = assertThrows(
			() => {
				Reflect.apply(satisfies, undefined, [VALUE, options]);
			},
			Panic,
			undefined,
			"satisfies should panic without a usable predicate",
		);
		return isInvariantPanic(thrown)
			? Issue.fromMini(thrown.cause).value().check
			: undefined;
	});

	// Then: each panics as an invariant with the value
	assertEquals(
		checks,
		[
			{ kind: "satisfies", value: VALUE },
			{ kind: "satisfies", value: VALUE },
			{ kind: "satisfies", value: VALUE },
		],
		"each should panic as an invariant keeping the value",
	);
});

Deno.test("satisfies narrows to a type guard's type", () => {
	/** The circle's radius. */
	const RADIUS = 2;

	// Given: a shape that should be a circle
	const shape = widen<Shape>({ kind: "circle", r: RADIUS });

	// When: satisfies checks it with a guard, and with a discriminant check
	const circle = satisfies(shape, {
		predicate: isCircle,
		expectedBehavior: A_CIRCLE,
	});
	const unchanged = satisfies(shape, {
		predicate: (s) => s.kind === "circle",
		expectedBehavior: A_CIRCLE,
	});

	// Then: the guard narrows; TypeScript infers no guard from a discriminant
	// check, so it keeps the input type
	assertType<IsExact<typeof circle, Circle>>(true);
	assertType<IsExact<typeof unchanged, Shape>>(true);

	assertEquals(circle.r, RADIUS, "the narrowed circle should keep its radius");

	assertEquals(unchanged, circle, "both checks should return the same shape");
});

Deno.test("satisfies narrows by a type guard TypeScript infers", () => {
	/** An ID that is a string. */
	const ID = "a1";

	/** A name that is present. */
	const NAME = "Ada";

	// Given: values that may be a number, or undefined
	const id = widen<string | number>(ID);
	const name = widen<string | undefined>(NAME);

	// When: satisfies checks them with inline predicates not written as guards
	const text = satisfies(id, {
		predicate: (value) => typeof value === "string",
		expectedBehavior: "an ID should be a string",
	});
	const present = satisfies(name, {
		predicate: (value) => value !== undefined,
		expectedBehavior: "a user should have a name",
	});

	// Then: each narrows, since TypeScript 5.5 infers both as type guards
	assertType<IsExact<typeof text, string>>(true);
	assertType<IsExact<typeof present, string>>(true);

	assertEquals(
		[text, present],
		[ID, NAME],
		"both values should come back as themselves",
	);
});

Deno.test("satisfies infers the value's type from the value, not the predicate", () => {
	/** An ID that is a string. */
	const ID = "a1";

	// Given: a guard over unknown, applied to a string-or-number value
	const isString = (value: unknown): value is string => {
		return typeof value === "string";
	};
	const id = widen<string | number>(ID);

	// When: satisfies checks it
	const checked = satisfies(id, {
		predicate: isString,
		expectedBehavior: "an ID should be a string",
	});

	// Then: it is narrowed to the guard's type
	assertType<IsExact<typeof checked, string>>(true);

	assertEquals(checked, ID, "the ID should come back as itself");
});

Deno.test("satisfies rejects predicates and options that do not fit", () => {
	// Given: calls that must not compile, never run
	const neverRun = (): void => {
		// When: a predicate over another type, no predicate, or no expected behavior

		// Then: each is a type error
		// @ts-expect-error a predicate over numbers cannot check a string
		satisfies("a", { predicate: isPositive, expectedBehavior: EXPECTED });
		// @ts-expect-error the predicate is required
		satisfies(1, { expectedBehavior: EXPECTED });
		// @ts-expect-error the expected behavior is required
		satisfies(1, { predicate: isPositive });
	};

	assertEquals(
		typeof neverRun,
		"function",
		"the rejected calls should exist only to be type-checked",
	);
});

Deno.test("a satisfied value widens to its input, never the reverse", () => {
	// Given: a circle narrowed by satisfies, and a shape
	const shape = widen<Shape>({ kind: "circle", r: 1 });
	const circle = satisfies(shape, {
		predicate: isCircle,
		expectedBehavior: A_CIRCLE,
	});

	// When: assigning between what satisfies produced and its input both ways
	const widened: typeof shape = circle;
	// @ts-expect-error a shape is not known to be what satisfies produced
	const narrowed: typeof circle = shape;

	// Then: only widening compiles
	assertEquals(
		[widened, narrowed],
		[circle, shape],
		"both assignments should still run as plain assignments",
	);
});

Deno.test("satisfies lets a throwing predicate's error propagate unchanged", () => {
	// Given: a predicate that throws
	const boom = new Error("predicate ran");
	const predicate = (_: number): boolean => {
		throw boom;
	};

	// When: satisfies checks a value with it
	const thrown = assertThrows(() => {
		satisfies(1, { predicate, expectedBehavior: EXPECTED });
	}, "a throwing predicate should make satisfies throw");

	// Then: the predicate's own error arrives, not a panic
	assertStrictEquals(
		thrown,
		boom,
		"the predicate's own error should arrive unchanged",
	);

	assertEquals(
		isInvariantPanic(thrown),
		false,
		"a predicate's error should not become an invariant panic",
	);
});

Deno.test("a satisfied value rejects its input, then widens to it", () => {
	// Given: a circle narrowed by satisfies, and a shape
	const shape = widen<Shape>({ kind: "circle", r: 1 });
	const circle = satisfies(shape, {
		predicate: isCircle,
		expectedBehavior: A_CIRCLE,
	});

	// When: assigning between them, rejection first
	// @ts-expect-error a shape is not known to be what satisfies produced
	const narrowed: typeof circle = shape;
	const widened: typeof shape = circle;

	// Then: the order changes nothing: only widening compiles
	assertEquals(
		[narrowed, widened],
		[shape, circle],
		"both assignments should still run as plain assignments",
	);
});
