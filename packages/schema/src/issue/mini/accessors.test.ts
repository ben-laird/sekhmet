/**
 * How a `SchemaIssue`'s accessors read its details as an `Option`: each
 * `…Details` accessor is `Some` of the details for its own kind, and `None`
 * for every other. `input` reads the rejected value of every kind.
 */

import { union } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import { assertEquals } from "@std/assert";

import {
	customDetails,
	input,
	invalidFormatDetails,
	invalidTypeDetails,
	invalidUnionDetails,
	invalidValueDetails,
	notMultipleOfDetails,
	tooBigDetails,
	tooSmallDetails,
	unknownKeyDetails,
} from "./accessors.ts";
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

/** One issue of each kind with details, with its accessor. */
const KINDS: readonly {
	readonly kind: string;
	readonly value: SchemaIssue;
	readonly details: (self: SchemaIssue) => Option<unknown>;
}[] = [
	{
		kind: "InvalidType",
		value: InvalidType({ input: 42, expected: "string" }),
		details: invalidTypeDetails,
	},
	{
		kind: "InvalidValue",
		value: InvalidValue({ input: "maybe", expected: ["yes", "no"] }),
		details: invalidValueDetails,
	},
	{
		kind: "InvalidFormat",
		value: InvalidFormat({ input: "abc", format: "email" }),
		details: invalidFormatDetails,
	},
	{
		kind: "TooSmall",
		value: TooSmall({
			input: "ab",
			origin: "string",
			minimum: 3,
			inclusive: true,
		}),
		details: tooSmallDetails,
	},
	{
		kind: "TooBig",
		value: TooBig({
			input: 11,
			origin: "number",
			maximum: 10,
			inclusive: true,
		}),
		details: tooBigDetails,
	},
	{
		kind: "NotMultipleOf",
		value: NotMultipleOf({ input: 7, origin: "number", divisor: 2 }),
		details: notMultipleOfDetails,
	},
	{
		kind: "UnknownKey",
		value: UnknownKey({ input: true, key: "admin" }),
		details: unknownKeyDetails,
	},
	{
		kind: "InvalidUnion",
		value: InvalidUnion({ input: null, branches: [] }),
		details: invalidUnionDetails,
	},
	{
		kind: "Custom",
		value: Custom({ input: "bob", message: "Username is taken" }),
		details: customDetails,
	},
];

Deno.test("each accessor is Some of its own kind's details, and None otherwise", () => {
	// Given: one issue of each kind with details
	const values = [...KINDS.map(({ value }) => value)];

	// When: each kind's accessor reads every issue
	const read = KINDS.map(({ details }) => values.map(details));

	// Then: each reads its own kind's details, and None for every other
	assertEquals(
		read,
		KINDS.map(({ value: own }) => {
			return values.map((value) => {
				return value === own ? Some(union(own)) : None();
			});
		}),
		"each accessor should read only its own kind's details",
	);
});

Deno.test("input reads the rejected value of every kind", () => {
	// Given: one issue of each kind

	// When: each is read for its input
	const inputs = KINDS.map(({ value }) => input(value));

	// Then: each gives its details' input
	assertEquals(
		inputs,
		KINDS.map(({ value }) => union(value).input),
		"input should read each issue's rejected value",
	);
});
