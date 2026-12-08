/**
 * How a `SchemaIssue`'s unwraps get its details out: for its own kind, `expect…`
 * and `unwrap…` give them, and for any other they panic, while
 * `unwrap…Or` and `unwrap…OrElse` fall back.
 */

import { union } from "@sekhmet/enum/core/mini";
import * as panicIssue from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import { assert, assertEquals, assertThrows } from "@std/assert";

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
	expectCustom,
	expectInvalidFormat,
	expectInvalidType,
	expectInvalidUnion,
	expectInvalidValue,
	expectNotMultipleOf,
	expectTooBig,
	expectTooSmall,
	expectUnknownKey,
	unwrapCustom,
	unwrapCustomOr,
	unwrapCustomOrElse,
	unwrapInvalidFormat,
	unwrapInvalidFormatOr,
	unwrapInvalidFormatOrElse,
	unwrapInvalidType,
	unwrapInvalidTypeOr,
	unwrapInvalidTypeOrElse,
	unwrapInvalidUnion,
	unwrapInvalidUnionOr,
	unwrapInvalidUnionOrElse,
	unwrapInvalidValue,
	unwrapInvalidValueOr,
	unwrapInvalidValueOrElse,
	unwrapNotMultipleOf,
	unwrapNotMultipleOfOr,
	unwrapNotMultipleOfOrElse,
	unwrapTooBig,
	unwrapTooBigOr,
	unwrapTooBigOrElse,
	unwrapTooSmall,
	unwrapTooSmallOr,
	unwrapTooSmallOrElse,
	unwrapUnknownKey,
	unwrapUnknownKeyOr,
	unwrapUnknownKeyOrElse,
} from "./unwrap.ts";

/** The caller's expectation, which a panic should carry. */
const EXPECTATION = "must be this kind";

/** One issue of each kind with details, with its unwraps. */
const KINDS: readonly {
	readonly kind: string;
	readonly value: SchemaIssue;
	readonly expect: (self: SchemaIssue, message: string) => unknown;
	readonly unwrap: (self: SchemaIssue) => unknown;
	/** Unwraps `self`, falling back to the details of `fallback`, of this kind. */
	readonly unwrapOr: (self: SchemaIssue, fallback: SchemaIssue) => unknown;
	/** Unwraps `self`, computing the details of `fallback`, of this kind. */
	readonly unwrapOrElse: (self: SchemaIssue, fallback: SchemaIssue) => unknown;
}[] = [
	{
		kind: "InvalidType",
		value: InvalidType({ input: 42, expected: "string" }),
		expect: expectInvalidType,
		unwrap: unwrapInvalidType,
		unwrapOr: (self, fallback) => {
			return unwrapInvalidTypeOr(self, unwrapInvalidType(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapInvalidTypeOrElse(self, () => unwrapInvalidType(fallback));
		},
	},
	{
		kind: "InvalidValue",
		value: InvalidValue({ input: "maybe", expected: ["yes", "no"] }),
		expect: expectInvalidValue,
		unwrap: unwrapInvalidValue,
		unwrapOr: (self, fallback) => {
			return unwrapInvalidValueOr(self, unwrapInvalidValue(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapInvalidValueOrElse(self, () => unwrapInvalidValue(fallback));
		},
	},
	{
		kind: "InvalidFormat",
		value: InvalidFormat({ input: "abc", format: "email" }),
		expect: expectInvalidFormat,
		unwrap: unwrapInvalidFormat,
		unwrapOr: (self, fallback) => {
			return unwrapInvalidFormatOr(self, unwrapInvalidFormat(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapInvalidFormatOrElse(self, () =>
				unwrapInvalidFormat(fallback),
			);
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
		expect: expectTooSmall,
		unwrap: unwrapTooSmall,
		unwrapOr: (self, fallback) => {
			return unwrapTooSmallOr(self, unwrapTooSmall(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapTooSmallOrElse(self, () => unwrapTooSmall(fallback));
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
		expect: expectTooBig,
		unwrap: unwrapTooBig,
		unwrapOr: (self, fallback) => {
			return unwrapTooBigOr(self, unwrapTooBig(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapTooBigOrElse(self, () => unwrapTooBig(fallback));
		},
	},
	{
		kind: "NotMultipleOf",
		value: NotMultipleOf({ input: 7, origin: "number", divisor: 2 }),
		expect: expectNotMultipleOf,
		unwrap: unwrapNotMultipleOf,
		unwrapOr: (self, fallback) => {
			return unwrapNotMultipleOfOr(self, unwrapNotMultipleOf(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapNotMultipleOfOrElse(self, () =>
				unwrapNotMultipleOf(fallback),
			);
		},
	},
	{
		kind: "UnknownKey",
		value: UnknownKey({ input: true, key: "admin" }),
		expect: expectUnknownKey,
		unwrap: unwrapUnknownKey,
		unwrapOr: (self, fallback) => {
			return unwrapUnknownKeyOr(self, unwrapUnknownKey(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapUnknownKeyOrElse(self, () => unwrapUnknownKey(fallback));
		},
	},
	{
		kind: "InvalidUnion",
		value: InvalidUnion({ input: null, branches: [] }),
		expect: expectInvalidUnion,
		unwrap: unwrapInvalidUnion,
		unwrapOr: (self, fallback) => {
			return unwrapInvalidUnionOr(self, unwrapInvalidUnion(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapInvalidUnionOrElse(self, () => unwrapInvalidUnion(fallback));
		},
	},
	{
		kind: "Custom",
		value: Custom({ input: "bob", message: "Username is taken" }),
		expect: expectCustom,
		unwrap: unwrapCustom,
		unwrapOr: (self, fallback) => {
			return unwrapCustomOr(self, unwrapCustom(fallback));
		},
		unwrapOrElse: (self, fallback) => {
			return unwrapCustomOrElse(self, () => unwrapCustom(fallback));
		},
	},
];

Deno.test("expect… and unwrap… give their own kind's details", () => {
	// Given: one issue of each kind with details

	// When: each is unwrapped as its own kind
	const expected = KINDS.map(({ value, expect }) => expect(value, EXPECTATION));
	const unwrapped = KINDS.map(({ value, unwrap }) => unwrap(value));

	// Then: each gives its details
	const details = KINDS.map(({ value }) => union(value));

	assertEquals(expected, details, "expect… should give its own kind's details");

	assertEquals(
		unwrapped,
		details,
		"unwrap… should give its own kind's details",
	);
});

Deno.test("expect… and unwrap… panic on every other kind", () => {
	// Given: each kind, and an issue of another kind
	const pairs = KINDS.map((own, i) => {
		const other = KINDS[(i + 1) % KINDS.length] ?? own;

		return { own, other: other.value };
	});

	// When: each is unwrapped as the wrong kind

	// Then: each panics, expect… with the expectation and unwrap… with its name
	for (const { own, other } of pairs) {
		const thrown = assertThrows(
			() => own.expect(other, EXPECTATION),
			Panic,
			EXPECTATION,
			`expect${own.kind} should panic with the expectation on another kind`,
		);

		assertThrows(
			() => own.unwrap(other),
			Panic,
			`SchemaIssue unwrap${own.kind} failed!`,
			`unwrap${own.kind} should panic on another kind`,
		);

		// Then: its cause is enum's issue, naming the kind expected and the one found
		const cause = panicIssue.readIssue(thrown.cause);

		assert(cause !== undefined, "the panic's cause should be an issue");

		assertEquals(
			panicIssue.code(cause),
			"enum/UnexpectedVariant",
			"the issue's code should say the variant was unexpected",
		);

		assertEquals(
			panicIssue.value(cause),
			{ expected: [own.kind], actual: other, cause: union(other) },
			"the issue should hold the kind expected, the value, and its details as the cause",
		);
	}
});

Deno.test("unwrap…Or and unwrap…OrElse give their own kind's details, or fall back", () => {
	// Given: each kind, and an issue of another kind
	const pairs = KINDS.map((own, i) => {
		const other = KINDS[(i + 1) % KINDS.length] ?? own;

		return { own, other: other.value };
	});

	// When: each is unwrapped with its own issue as the fallback
	const held = pairs.map(({ own }) => [
		own.unwrapOr(own.value, own.value),
		own.unwrapOrElse(own.value, own.value),
	]);
	const fallen = pairs.map(({ own, other }) => [
		own.unwrapOr(other, own.value),
		own.unwrapOrElse(other, own.value),
	]);

	// Then: its own kind gives its details, and another kind the fallback's
	const details = KINDS.map(({ value }) => [union(value), union(value)]);

	assertEquals(held, details, "its own kind should give its details");

	assertEquals(
		fallen,
		details,
		"another kind should give the fallback's details",
	);
});
