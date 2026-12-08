/**
 * Reading a SchemaIssue's details as an `Option`: an accessor per variant with
 * details, named for its kind in camelCase, and `input`, the rejected value every issue carries.
 *
 * @module
 */

import { isolate, union } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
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
 * The value an issue rejected: every variant's details carry it.
 *
 * @param self The issue to read
 * @returns The rejected input
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { input, InvalidType } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(input(InvalidType({ input: 42, expected: "string" })), 42, "an issue should give the value it rejected");
 * ```
 */
export function input(self: SchemaIssue): unknown {
	return union(self).input;
}

/**
 * The details of a `InvalidType` issue: `Some` of them for `InvalidType`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `InvalidType`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidType, invalidType } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(invalidType(InvalidType({ input: 42, expected: "string" }))), true, "a InvalidType should have its details");
 * assertEquals(isNone(invalidType(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function invalidType(self: SchemaIssue): Option<InvalidTypeDetails> {
	if (isolate(self, "InvalidType")) return Some(union(self));

	return None();
}

/**
 * The details of a `InvalidValue` issue: `Some` of them for `InvalidValue`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `InvalidValue`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, invalidValue, InvalidValue } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(invalidValue(InvalidValue({ input: "maybe", expected: ["yes", "no"] }))), true, "a InvalidValue should have its details");
 * assertEquals(isNone(invalidValue(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function invalidValue(self: SchemaIssue): Option<InvalidValueDetails> {
	if (isolate(self, "InvalidValue")) return Some(union(self));

	return None();
}

/**
 * The details of a `InvalidFormat` issue: `Some` of them for `InvalidFormat`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `InvalidFormat`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidFormat, invalidFormat } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(invalidFormat(InvalidFormat({ input: "abc", format: "email" }))), true, "a InvalidFormat should have its details");
 * assertEquals(isNone(invalidFormat(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function invalidFormat(self: SchemaIssue): Option<InvalidFormatDetails> {
	if (isolate(self, "InvalidFormat")) return Some(union(self));

	return None();
}

/**
 * The details of a `TooSmall` issue: `Some` of them for `TooSmall`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `TooSmall`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, tooSmall, TooSmall } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(tooSmall(TooSmall({ input: "ab", origin: "string", minimum: 3, inclusive: true }))), true, "a TooSmall should have its details");
 * assertEquals(isNone(tooSmall(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function tooSmall(self: SchemaIssue): Option<TooSmallDetails> {
	if (isolate(self, "TooSmall")) return Some(union(self));

	return None();
}

/**
 * The details of a `TooBig` issue: `Some` of them for `TooBig`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `TooBig`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, TooBig, tooBig } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(tooBig(TooBig({ input: 11, origin: "number", maximum: 10, inclusive: true }))), true, "a TooBig should have its details");
 * assertEquals(isNone(tooBig(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function tooBig(self: SchemaIssue): Option<TooBigDetails> {
	if (isolate(self, "TooBig")) return Some(union(self));

	return None();
}

/**
 * The details of a `NotMultipleOf` issue: `Some` of them for `NotMultipleOf`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `NotMultipleOf`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, NotMultipleOf, notMultipleOf } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(notMultipleOf(NotMultipleOf({ input: 7, origin: "number", divisor: 2 }))), true, "a NotMultipleOf should have its details");
 * assertEquals(isNone(notMultipleOf(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function notMultipleOf(self: SchemaIssue): Option<NotMultipleOfDetails> {
	if (isolate(self, "NotMultipleOf")) return Some(union(self));

	return None();
}

/**
 * The details of a `UnknownKey` issue: `Some` of them for `UnknownKey`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `UnknownKey`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, UnknownKey, unknownKey } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(unknownKey(UnknownKey({ input: true, key: "admin" }))), true, "a UnknownKey should have its details");
 * assertEquals(isNone(unknownKey(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function unknownKey(self: SchemaIssue): Option<UnknownKeyDetails> {
	if (isolate(self, "UnknownKey")) return Some(union(self));

	return None();
}

/**
 * The details of a `InvalidUnion` issue: `Some` of them for `InvalidUnion`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `InvalidUnion`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, invalidUnion, InvalidUnion } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(invalidUnion(InvalidUnion({ input: null, branches: [] }))), true, "a InvalidUnion should have its details");
 * assertEquals(isNone(invalidUnion(Custom({ input: "bob", message: "Username is taken" }))), true, "another kind should have none");
 * ```
 */
export function invalidUnion(self: SchemaIssue): Option<InvalidUnionDetails> {
	if (isolate(self, "InvalidUnion")) return Some(union(self));

	return None();
}

/**
 * The details of a `Custom` issue: `Some` of them for `Custom`, else
 * `None`.
 *
 * @param self The value to read
 * @returns `Some(details)` for `Custom`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { custom, Custom, InvalidType } from "@sekhmet/schema/issue/mini";
 * import { isNone, isSome } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(isSome(custom(Custom({ input: "bob", message: "Username is taken" }))), true, "a Custom should have its details");
 * assertEquals(isNone(custom(InvalidType({ input: 42, expected: "string" }))), true, "another kind should have none");
 * ```
 */
export function custom(self: SchemaIssue): Option<CustomDetails> {
	if (isolate(self, "Custom")) return Some(union(self));

	return None();
}
