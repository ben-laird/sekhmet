/**
 * Getting the details out of a SchemaIssue: for each variant with details,
 * `expect…` and `unwrap…` return them and panic otherwise, and `unwrap…Or`
 * and `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { assertIsolated, isolate, union } from "@sekhmet/enum/core/mini";
import type {
	CustomDetails,
	InvalidFormatDetails,
	InvalidTypeDetails,
	InvalidUnionDetails,
	InvalidValueDetails,
	NotMultipleOfDetails,
	SchemaIssue,
	TooBigDetails,
	TooSmallDetails,
	UnknownKeyDetails,
} from "./core.ts";

/**
 * Returns the details of `InvalidType`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `InvalidType`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidType, InvalidType, unwrapInvalidType } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidType({ input: 42, expected: "string" });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectInvalidType(held, "must be InvalidType"), unwrapInvalidType(held), "both should give the details");
 * assertThrows(
 * 	() => expectInvalidType(other, "must be InvalidType"),
 * 	Panic,
 * 	"must be InvalidType",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectInvalidType(
	self: SchemaIssue,
	message: string,
): InvalidTypeDetails {
	assertIsolated(self, "InvalidType", message);

	return union(self);
}

/**
 * Returns the details of `InvalidType`, or panics otherwise. Prefer
 * {@linkcode expectInvalidType}, whose message says why it should be
 * `InvalidType`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapInvalidType failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidType, InvalidType, unwrapInvalidType } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidType({ input: 42, expected: "string" });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapInvalidType(other),
 * 	Panic,
 * 	"SchemaIssue unwrapInvalidType failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapInvalidType(held), expectInvalidType(held, "must be InvalidType"), "it should give the details");
 * ```
 */
export function unwrapInvalidType(self: SchemaIssue): InvalidTypeDetails {
	return expectInvalidType(self, "SchemaIssue unwrapInvalidType failed!");
}

/**
 * Returns the details of `InvalidType`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `InvalidType`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidTypeDetails, unwrapInvalidTypeOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidTypeDetails = { input: 42, expected: "string", received: "number" };
 *
 * assertEquals(unwrapInvalidTypeOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapInvalidTypeOr(
	self: SchemaIssue,
	fallback: InvalidTypeDetails,
): InvalidTypeDetails {
	if (isolate(self, "InvalidType")) return union(self);

	return fallback;
}

/**
 * Returns the details of `InvalidType`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `InvalidType`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidTypeDetails, unwrapInvalidTypeOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidTypeDetails = { input: 42, expected: "string", received: "number" };
 *
 * assertEquals(unwrapInvalidTypeOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapInvalidTypeOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => InvalidTypeDetails,
): InvalidTypeDetails {
	if (isolate(self, "InvalidType")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `InvalidValue`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `InvalidValue`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidValue, InvalidValue, unwrapInvalidValue } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidValue({ input: "maybe", expected: ["yes", "no"] });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectInvalidValue(held, "must be InvalidValue"), unwrapInvalidValue(held), "both should give the details");
 * assertThrows(
 * 	() => expectInvalidValue(other, "must be InvalidValue"),
 * 	Panic,
 * 	"must be InvalidValue",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectInvalidValue(
	self: SchemaIssue,
	message: string,
): InvalidValueDetails {
	assertIsolated(self, "InvalidValue", message);

	return union(self);
}

/**
 * Returns the details of `InvalidValue`, or panics otherwise. Prefer
 * {@linkcode expectInvalidValue}, whose message says why it should be
 * `InvalidValue`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapInvalidValue failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidValue, InvalidValue, unwrapInvalidValue } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidValue({ input: "maybe", expected: ["yes", "no"] });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapInvalidValue(other),
 * 	Panic,
 * 	"SchemaIssue unwrapInvalidValue failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapInvalidValue(held), expectInvalidValue(held, "must be InvalidValue"), "it should give the details");
 * ```
 */
export function unwrapInvalidValue(self: SchemaIssue): InvalidValueDetails {
	return expectInvalidValue(self, "SchemaIssue unwrapInvalidValue failed!");
}

/**
 * Returns the details of `InvalidValue`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `InvalidValue`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidValueDetails, unwrapInvalidValueOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidValueDetails = { input: "maybe", expected: ["yes", "no"] };
 *
 * assertEquals(unwrapInvalidValueOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapInvalidValueOr(
	self: SchemaIssue,
	fallback: InvalidValueDetails,
): InvalidValueDetails {
	if (isolate(self, "InvalidValue")) return union(self);

	return fallback;
}

/**
 * Returns the details of `InvalidValue`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `InvalidValue`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidValueDetails, unwrapInvalidValueOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidValueDetails = { input: "maybe", expected: ["yes", "no"] };
 *
 * assertEquals(unwrapInvalidValueOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapInvalidValueOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => InvalidValueDetails,
): InvalidValueDetails {
	if (isolate(self, "InvalidValue")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `InvalidFormat`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `InvalidFormat`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidFormat, InvalidFormat, unwrapInvalidFormat } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidFormat({ input: "abc", format: "email" });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectInvalidFormat(held, "must be InvalidFormat"), unwrapInvalidFormat(held), "both should give the details");
 * assertThrows(
 * 	() => expectInvalidFormat(other, "must be InvalidFormat"),
 * 	Panic,
 * 	"must be InvalidFormat",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectInvalidFormat(
	self: SchemaIssue,
	message: string,
): InvalidFormatDetails {
	assertIsolated(self, "InvalidFormat", message);

	return union(self);
}

/**
 * Returns the details of `InvalidFormat`, or panics otherwise. Prefer
 * {@linkcode expectInvalidFormat}, whose message says why it should be
 * `InvalidFormat`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapInvalidFormat failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidFormat, InvalidFormat, unwrapInvalidFormat } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidFormat({ input: "abc", format: "email" });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapInvalidFormat(other),
 * 	Panic,
 * 	"SchemaIssue unwrapInvalidFormat failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapInvalidFormat(held), expectInvalidFormat(held, "must be InvalidFormat"), "it should give the details");
 * ```
 */
export function unwrapInvalidFormat(self: SchemaIssue): InvalidFormatDetails {
	return expectInvalidFormat(self, "SchemaIssue unwrapInvalidFormat failed!");
}

/**
 * Returns the details of `InvalidFormat`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `InvalidFormat`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidFormatDetails, unwrapInvalidFormatOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidFormatDetails = { input: "abc", format: "email" };
 *
 * assertEquals(unwrapInvalidFormatOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapInvalidFormatOr(
	self: SchemaIssue,
	fallback: InvalidFormatDetails,
): InvalidFormatDetails {
	if (isolate(self, "InvalidFormat")) return union(self);

	return fallback;
}

/**
 * Returns the details of `InvalidFormat`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `InvalidFormat`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidFormatDetails, unwrapInvalidFormatOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidFormatDetails = { input: "abc", format: "email" };
 *
 * assertEquals(unwrapInvalidFormatOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapInvalidFormatOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => InvalidFormatDetails,
): InvalidFormatDetails {
	if (isolate(self, "InvalidFormat")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `TooSmall`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `TooSmall`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectTooSmall, TooSmall, unwrapTooSmall } from "@sekhmet/schema/issue/mini";
 *
 * const held = TooSmall({ input: "ab", origin: "string", minimum: 3, inclusive: true });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectTooSmall(held, "must be TooSmall"), unwrapTooSmall(held), "both should give the details");
 * assertThrows(
 * 	() => expectTooSmall(other, "must be TooSmall"),
 * 	Panic,
 * 	"must be TooSmall",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectTooSmall(
	self: SchemaIssue,
	message: string,
): TooSmallDetails {
	assertIsolated(self, "TooSmall", message);

	return union(self);
}

/**
 * Returns the details of `TooSmall`, or panics otherwise. Prefer
 * {@linkcode expectTooSmall}, whose message says why it should be
 * `TooSmall`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapTooSmall failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectTooSmall, TooSmall, unwrapTooSmall } from "@sekhmet/schema/issue/mini";
 *
 * const held = TooSmall({ input: "ab", origin: "string", minimum: 3, inclusive: true });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapTooSmall(other),
 * 	Panic,
 * 	"SchemaIssue unwrapTooSmall failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapTooSmall(held), expectTooSmall(held, "must be TooSmall"), "it should give the details");
 * ```
 */
export function unwrapTooSmall(self: SchemaIssue): TooSmallDetails {
	return expectTooSmall(self, "SchemaIssue unwrapTooSmall failed!");
}

/**
 * Returns the details of `TooSmall`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `TooSmall`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type TooSmallDetails, unwrapTooSmallOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: TooSmallDetails = { input: "ab", origin: "string", minimum: 3, inclusive: true };
 *
 * assertEquals(unwrapTooSmallOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapTooSmallOr(
	self: SchemaIssue,
	fallback: TooSmallDetails,
): TooSmallDetails {
	if (isolate(self, "TooSmall")) return union(self);

	return fallback;
}

/**
 * Returns the details of `TooSmall`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `TooSmall`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type TooSmallDetails, unwrapTooSmallOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: TooSmallDetails = { input: "ab", origin: "string", minimum: 3, inclusive: true };
 *
 * assertEquals(unwrapTooSmallOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapTooSmallOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => TooSmallDetails,
): TooSmallDetails {
	if (isolate(self, "TooSmall")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `TooBig`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `TooBig`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectTooBig, TooBig, unwrapTooBig } from "@sekhmet/schema/issue/mini";
 *
 * const held = TooBig({ input: 11, origin: "number", maximum: 10, inclusive: true });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectTooBig(held, "must be TooBig"), unwrapTooBig(held), "both should give the details");
 * assertThrows(
 * 	() => expectTooBig(other, "must be TooBig"),
 * 	Panic,
 * 	"must be TooBig",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectTooBig(
	self: SchemaIssue,
	message: string,
): TooBigDetails {
	assertIsolated(self, "TooBig", message);

	return union(self);
}

/**
 * Returns the details of `TooBig`, or panics otherwise. Prefer
 * {@linkcode expectTooBig}, whose message says why it should be
 * `TooBig`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapTooBig failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectTooBig, TooBig, unwrapTooBig } from "@sekhmet/schema/issue/mini";
 *
 * const held = TooBig({ input: 11, origin: "number", maximum: 10, inclusive: true });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapTooBig(other),
 * 	Panic,
 * 	"SchemaIssue unwrapTooBig failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapTooBig(held), expectTooBig(held, "must be TooBig"), "it should give the details");
 * ```
 */
export function unwrapTooBig(self: SchemaIssue): TooBigDetails {
	return expectTooBig(self, "SchemaIssue unwrapTooBig failed!");
}

/**
 * Returns the details of `TooBig`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `TooBig`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type TooBigDetails, unwrapTooBigOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: TooBigDetails = { input: 11, origin: "number", maximum: 10, inclusive: true };
 *
 * assertEquals(unwrapTooBigOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapTooBigOr(
	self: SchemaIssue,
	fallback: TooBigDetails,
): TooBigDetails {
	if (isolate(self, "TooBig")) return union(self);

	return fallback;
}

/**
 * Returns the details of `TooBig`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `TooBig`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type TooBigDetails, unwrapTooBigOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: TooBigDetails = { input: 11, origin: "number", maximum: 10, inclusive: true };
 *
 * assertEquals(unwrapTooBigOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapTooBigOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => TooBigDetails,
): TooBigDetails {
	if (isolate(self, "TooBig")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `NotMultipleOf`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `NotMultipleOf`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectNotMultipleOf, NotMultipleOf, unwrapNotMultipleOf } from "@sekhmet/schema/issue/mini";
 *
 * const held = NotMultipleOf({ input: 7, origin: "number", divisor: 2 });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectNotMultipleOf(held, "must be NotMultipleOf"), unwrapNotMultipleOf(held), "both should give the details");
 * assertThrows(
 * 	() => expectNotMultipleOf(other, "must be NotMultipleOf"),
 * 	Panic,
 * 	"must be NotMultipleOf",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectNotMultipleOf(
	self: SchemaIssue,
	message: string,
): NotMultipleOfDetails {
	assertIsolated(self, "NotMultipleOf", message);

	return union(self);
}

/**
 * Returns the details of `NotMultipleOf`, or panics otherwise. Prefer
 * {@linkcode expectNotMultipleOf}, whose message says why it should be
 * `NotMultipleOf`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapNotMultipleOf failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectNotMultipleOf, NotMultipleOf, unwrapNotMultipleOf } from "@sekhmet/schema/issue/mini";
 *
 * const held = NotMultipleOf({ input: 7, origin: "number", divisor: 2 });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapNotMultipleOf(other),
 * 	Panic,
 * 	"SchemaIssue unwrapNotMultipleOf failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapNotMultipleOf(held), expectNotMultipleOf(held, "must be NotMultipleOf"), "it should give the details");
 * ```
 */
export function unwrapNotMultipleOf(self: SchemaIssue): NotMultipleOfDetails {
	return expectNotMultipleOf(self, "SchemaIssue unwrapNotMultipleOf failed!");
}

/**
 * Returns the details of `NotMultipleOf`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `NotMultipleOf`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type NotMultipleOfDetails, unwrapNotMultipleOfOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: NotMultipleOfDetails = { input: 7, origin: "number", divisor: 2 };
 *
 * assertEquals(unwrapNotMultipleOfOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapNotMultipleOfOr(
	self: SchemaIssue,
	fallback: NotMultipleOfDetails,
): NotMultipleOfDetails {
	if (isolate(self, "NotMultipleOf")) return union(self);

	return fallback;
}

/**
 * Returns the details of `NotMultipleOf`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `NotMultipleOf`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type NotMultipleOfDetails, unwrapNotMultipleOfOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: NotMultipleOfDetails = { input: 7, origin: "number", divisor: 2 };
 *
 * assertEquals(unwrapNotMultipleOfOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapNotMultipleOfOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => NotMultipleOfDetails,
): NotMultipleOfDetails {
	if (isolate(self, "NotMultipleOf")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `UnknownKey`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `UnknownKey`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectUnknownKey, UnknownKey, unwrapUnknownKey } from "@sekhmet/schema/issue/mini";
 *
 * const held = UnknownKey({ input: true, key: "admin" });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectUnknownKey(held, "must be UnknownKey"), unwrapUnknownKey(held), "both should give the details");
 * assertThrows(
 * 	() => expectUnknownKey(other, "must be UnknownKey"),
 * 	Panic,
 * 	"must be UnknownKey",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectUnknownKey(
	self: SchemaIssue,
	message: string,
): UnknownKeyDetails {
	assertIsolated(self, "UnknownKey", message);

	return union(self);
}

/**
 * Returns the details of `UnknownKey`, or panics otherwise. Prefer
 * {@linkcode expectUnknownKey}, whose message says why it should be
 * `UnknownKey`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapUnknownKey failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectUnknownKey, UnknownKey, unwrapUnknownKey } from "@sekhmet/schema/issue/mini";
 *
 * const held = UnknownKey({ input: true, key: "admin" });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapUnknownKey(other),
 * 	Panic,
 * 	"SchemaIssue unwrapUnknownKey failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapUnknownKey(held), expectUnknownKey(held, "must be UnknownKey"), "it should give the details");
 * ```
 */
export function unwrapUnknownKey(self: SchemaIssue): UnknownKeyDetails {
	return expectUnknownKey(self, "SchemaIssue unwrapUnknownKey failed!");
}

/**
 * Returns the details of `UnknownKey`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `UnknownKey`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type UnknownKeyDetails, unwrapUnknownKeyOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: UnknownKeyDetails = { input: true, key: "admin" };
 *
 * assertEquals(unwrapUnknownKeyOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapUnknownKeyOr(
	self: SchemaIssue,
	fallback: UnknownKeyDetails,
): UnknownKeyDetails {
	if (isolate(self, "UnknownKey")) return union(self);

	return fallback;
}

/**
 * Returns the details of `UnknownKey`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `UnknownKey`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type UnknownKeyDetails, unwrapUnknownKeyOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: UnknownKeyDetails = { input: true, key: "admin" };
 *
 * assertEquals(unwrapUnknownKeyOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapUnknownKeyOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => UnknownKeyDetails,
): UnknownKeyDetails {
	if (isolate(self, "UnknownKey")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `InvalidUnion`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `InvalidUnion`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidUnion, InvalidUnion, unwrapInvalidUnion } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidUnion({ input: null, branches: [] });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertEquals(expectInvalidUnion(held, "must be InvalidUnion"), unwrapInvalidUnion(held), "both should give the details");
 * assertThrows(
 * 	() => expectInvalidUnion(other, "must be InvalidUnion"),
 * 	Panic,
 * 	"must be InvalidUnion",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectInvalidUnion(
	self: SchemaIssue,
	message: string,
): InvalidUnionDetails {
	assertIsolated(self, "InvalidUnion", message);

	return union(self);
}

/**
 * Returns the details of `InvalidUnion`, or panics otherwise. Prefer
 * {@linkcode expectInvalidUnion}, whose message says why it should be
 * `InvalidUnion`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapInvalidUnion failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectInvalidUnion, InvalidUnion, unwrapInvalidUnion } from "@sekhmet/schema/issue/mini";
 *
 * const held = InvalidUnion({ input: null, branches: [] });
 * const other = Custom({ input: "bob", message: "Username is taken" });
 *
 * assertThrows(
 * 	() => unwrapInvalidUnion(other),
 * 	Panic,
 * 	"SchemaIssue unwrapInvalidUnion failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapInvalidUnion(held), expectInvalidUnion(held, "must be InvalidUnion"), "it should give the details");
 * ```
 */
export function unwrapInvalidUnion(self: SchemaIssue): InvalidUnionDetails {
	return expectInvalidUnion(self, "SchemaIssue unwrapInvalidUnion failed!");
}

/**
 * Returns the details of `InvalidUnion`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `InvalidUnion`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidUnionDetails, unwrapInvalidUnionOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidUnionDetails = { input: null, branches: [] };
 *
 * assertEquals(unwrapInvalidUnionOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapInvalidUnionOr(
	self: SchemaIssue,
	fallback: InvalidUnionDetails,
): InvalidUnionDetails {
	if (isolate(self, "InvalidUnion")) return union(self);

	return fallback;
}

/**
 * Returns the details of `InvalidUnion`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `InvalidUnion`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, type InvalidUnionDetails, unwrapInvalidUnionOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = Custom({ input: "bob", message: "Username is taken" });
 * const fallback: InvalidUnionDetails = { input: null, branches: [] };
 *
 * assertEquals(unwrapInvalidUnionOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapInvalidUnionOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => InvalidUnionDetails,
): InvalidUnionDetails {
	if (isolate(self, "InvalidUnion")) return union(self);

	return fallback(self);
}

/**
 * Returns the details of `Custom`, or panics with `message` otherwise.
 *
 * @param self The value to unwrap
 * @param message The panic's message if it is not `Custom`
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with `message`
 *   and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectCustom, InvalidType, unwrapCustom } from "@sekhmet/schema/issue/mini";
 *
 * const held = Custom({ input: "bob", message: "Username is taken" });
 * const other = InvalidType({ input: 42, expected: "string" });
 *
 * assertEquals(expectCustom(held, "must be Custom"), unwrapCustom(held), "both should give the details");
 * assertThrows(
 * 	() => expectCustom(other, "must be Custom"),
 * 	Panic,
 * 	"must be Custom",
 * 	"another kind should panic with the message",
 * );
 * ```
 */
export function expectCustom(
	self: SchemaIssue,
	message: string,
): CustomDetails {
	assertIsolated(self, "Custom", message);

	return union(self);
}

/**
 * Returns the details of `Custom`, or panics otherwise. Prefer
 * {@linkcode expectCustom}, whose message says why it should be
 * `Custom`.
 *
 * @param self The value to unwrap
 * @returns The details
 * @throws {Panic} `Panic (enum/UnexpectedVariant)` otherwise, with the message
 *   `SchemaIssue unwrapCustom failed!` and an `enum/UnexpectedVariant` issue as its cause
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { Custom, expectCustom, InvalidType, unwrapCustom } from "@sekhmet/schema/issue/mini";
 *
 * const held = Custom({ input: "bob", message: "Username is taken" });
 * const other = InvalidType({ input: 42, expected: "string" });
 *
 * assertThrows(
 * 	() => unwrapCustom(other),
 * 	Panic,
 * 	"SchemaIssue unwrapCustom failed!",
 * 	"another kind should panic",
 * );
 * assertEquals(unwrapCustom(held), expectCustom(held, "must be Custom"), "it should give the details");
 * ```
 */
export function unwrapCustom(self: SchemaIssue): CustomDetails {
	return expectCustom(self, "SchemaIssue unwrapCustom failed!");
}

/**
 * Returns the details of `Custom`, or `fallback` otherwise.
 *
 * @param self The value to unwrap
 * @param fallback The details to return if it is not `Custom`
 * @returns The details, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type CustomDetails, InvalidType, unwrapCustomOr } from "@sekhmet/schema/issue/mini";
 *
 * const other = InvalidType({ input: 42, expected: "string" });
 * const fallback: CustomDetails = { input: "bob", message: "Username is taken" };
 *
 * assertEquals(unwrapCustomOr(other, fallback), fallback, "another kind should give the fallback");
 * ```
 */
export function unwrapCustomOr(
	self: SchemaIssue,
	fallback: CustomDetails,
): CustomDetails {
	if (isolate(self, "Custom")) return union(self);

	return fallback;
}

/**
 * Returns the details of `Custom`, or computes them from the value
 * otherwise.
 *
 * @param self The value to unwrap
 * @param fallback Computes the details from the value, if it is not `Custom`
 * @returns The details, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { type CustomDetails, InvalidType, unwrapCustomOrElse } from "@sekhmet/schema/issue/mini";
 *
 * const other = InvalidType({ input: 42, expected: "string" });
 * const fallback: CustomDetails = { input: "bob", message: "Username is taken" };
 *
 * assertEquals(unwrapCustomOrElse(other, () => fallback), fallback, "another kind should give the computed fallback");
 * ```
 */
export function unwrapCustomOrElse(
	self: SchemaIssue,
	fallback: (other: SchemaIssue) => CustomDetails,
): CustomDetails {
	if (isolate(self, "Custom")) return union(self);

	return fallback(self);
}
