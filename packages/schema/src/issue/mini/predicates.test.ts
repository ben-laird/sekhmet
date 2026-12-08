/**
 * How the `SchemaIssue` predicates tell its variants apart: each `is…` holds for
 * its own kind only, and each `is…And` also needs its predicate to hold.
 * One issue of each kind, in a table, is tested against every predicate.
 */

import { assertEquals } from "@std/assert";

import {
	Custom,
	InvalidFormat,
	InvalidType,
	InvalidUnion,
	InvalidValue,
	NotMultipleOf,
	type SchemaIssue,
	TooBig,
	TooSmall,
	UnknownKey,
} from "./core.ts";
import {
	isCustom,
	isCustomAnd,
	isInvalidFormat,
	isInvalidFormatAnd,
	isInvalidType,
	isInvalidTypeAnd,
	isInvalidUnion,
	isInvalidUnionAnd,
	isInvalidValue,
	isInvalidValueAnd,
	isNotMultipleOf,
	isNotMultipleOfAnd,
	isSchemaIssue,
	isTooBig,
	isTooBigAnd,
	isTooSmall,
	isTooSmallAnd,
	isUnknownKey,
	isUnknownKeyAnd,
} from "./predicates.ts";

/** One issue of each kind, with its predicates. */
const KINDS: readonly {
	readonly kind: string;
	readonly value: SchemaIssue;
	readonly is: (self: SchemaIssue) => boolean;
	readonly isAnd: ((self: SchemaIssue, holds: boolean) => boolean) | undefined;
}[] = [
	{
		kind: "InvalidType",
		value: InvalidType({ input: 42, expected: "string" }),
		is: isInvalidType,
		isAnd: (self, holds) => {
			return isInvalidTypeAnd(self, () => holds);
		},
	},
	{
		kind: "InvalidValue",
		value: InvalidValue({ input: "maybe", expected: ["yes", "no"] }),
		is: isInvalidValue,
		isAnd: (self, holds) => {
			return isInvalidValueAnd(self, () => holds);
		},
	},
	{
		kind: "InvalidFormat",
		value: InvalidFormat({ input: "abc", format: "email" }),
		is: isInvalidFormat,
		isAnd: (self, holds) => {
			return isInvalidFormatAnd(self, () => holds);
		},
	},
	{
		kind: "TooSmall",
		value: TooSmall({
			input: "ab",
			origin: "string",
			minimum: 3,
			inclusive: true,
		}),
		is: isTooSmall,
		isAnd: (self, holds) => {
			return isTooSmallAnd(self, () => holds);
		},
	},
	{
		kind: "TooBig",
		value: TooBig({
			input: 11,
			origin: "number",
			maximum: 10,
			inclusive: true,
		}),
		is: isTooBig,
		isAnd: (self, holds) => {
			return isTooBigAnd(self, () => holds);
		},
	},
	{
		kind: "NotMultipleOf",
		value: NotMultipleOf({ input: 7, origin: "number", divisor: 2 }),
		is: isNotMultipleOf,
		isAnd: (self, holds) => {
			return isNotMultipleOfAnd(self, () => holds);
		},
	},
	{
		kind: "UnknownKey",
		value: UnknownKey({ input: true, key: "admin" }),
		is: isUnknownKey,
		isAnd: (self, holds) => {
			return isUnknownKeyAnd(self, () => holds);
		},
	},
	{
		kind: "InvalidUnion",
		value: InvalidUnion({ input: null, branches: [] }),
		is: isInvalidUnion,
		isAnd: (self, holds) => {
			return isInvalidUnionAnd(self, () => holds);
		},
	},
	{
		kind: "Custom",
		value: Custom({ input: "bob", message: "Username is taken" }),
		is: isCustom,
		isAnd: (self, holds) => {
			return isCustomAnd(self, () => holds);
		},
	},
];

Deno.test("each predicate holds for its own kind only", () => {
	// Given: one issue of each kind

	// When: each kind's predicate tests every issue
	const holding = KINDS.map(({ is }) => {
		return KINDS.filter(({ value }) => is(value)).map(({ kind }) => kind);
	});

	// Then: each holds for its own kind, and no other
	assertEquals(
		holding,
		KINDS.map(({ kind }) => [kind]),
		"each predicate should hold for its own kind only",
	);
});

Deno.test("each …And predicate holds for its own kind when its predicate does", () => {
	// Given: the kinds with details, and so an …And predicate
	const tested = KINDS.flatMap(({ kind, value, isAnd }) => {
		return isAnd === undefined ? [] : [{ kind, value, isAnd }];
	});

	// When: each …And predicate tests every issue, with a predicate that holds and one that fails
	const holding = tested.map(({ isAnd }) => {
		return KINDS.filter(({ value }) => isAnd(value, true)).map(
			({ kind }) => kind,
		);
	});
	const failing = tested.filter(({ value, isAnd }) => isAnd(value, false));

	// Then: each holds for its own kind only, and never when its predicate fails
	assertEquals(
		holding,
		tested.map(({ kind }) => [kind]),
		"each …And predicate should hold for its own kind when its predicate holds",
	);

	assertEquals(
		failing,
		[],
		"no …And predicate should hold when its predicate fails",
	);
});

Deno.test("isSchemaIssue holds for issues only", () => {
	// Given: every kind of issue, and values that aren't issues
	const others: unknown[] = [new TypeError("no"), "no", undefined];

	// When: each is tested
	const issues = KINDS.map(({ value }) => isSchemaIssue(value));
	const notIssues = others.map(isSchemaIssue);

	// Then: only the issues are
	assertEquals(
		issues,
		KINDS.map(() => true),
		"every issue should be a SchemaIssue",
	);

	assertEquals(
		notIssues,
		others.map(() => false),
		"other values should not be",
	);
});
