/**
 * Testing a SchemaIssue: an `is…` predicate per variant, each narrowing it to
 * that variant, and an `is…And` form for each variant with details that also
 * tests them.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type {
	CustomDetails,
	InvalidFormatDetails,
	InvalidTypeDetails,
	InvalidUnionDetails,
	InvalidValueDetails,
	NotMultipleOfDetails,
	SchemaIssueVariants,
	TooBigDetails,
	TooSmallDetails,
	UnknownKeyDetails,
} from "./core.ts";
import { SchemaIssue } from "./core.ts";

/**
 * Whether a value is a {@linkcode SchemaIssue}.
 *
 * @param value The value to check
 * @returns `true` if it is a `SchemaIssue`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isSchemaIssue } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isSchemaIssue(Custom({ input: 1, message: "no" })), true, "an issue should be one");
 * assertEquals(isSchemaIssue(new TypeError("no")), false, "an error should not be");
 * ```
 */
export function isSchemaIssue(value: unknown): value is SchemaIssue {
	return value instanceof SchemaIssue;
}

/**
 * Checks whether a issue is `InvalidType`: the value has the wrong type.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `InvalidType`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidType, isInvalidType } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isInvalidType(InvalidType({ input: 42, expected: "string" })), true, "a InvalidType should be one");
 * assertEquals(isInvalidType(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isInvalidType(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidType">> & SchemaIssue {
	return isolate(self, "InvalidType");
}

/**
 * Checks whether a issue is `InvalidType` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidType` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidType, isInvalidTypeAnd } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isInvalidTypeAnd(InvalidType({ input: 42, expected: "string" }), (details) => details !== undefined),
 * 	true,
 * 	"a InvalidType whose details pass should hold",
 * );
 * assertEquals(isInvalidTypeAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isInvalidTypeAnd(
	self: Enum<Isolate<SchemaIssueVariants, "InvalidType">> & SchemaIssue,
	predicate: (invalidTypeDetails: InvalidTypeDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `InvalidType` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `InvalidType`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidType` and the predicate holds
 */
export function isInvalidTypeAnd(
	self: SchemaIssue,
	predicate: (invalidTypeDetails: InvalidTypeDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidType">> & SchemaIssue;
export function isInvalidTypeAnd(
	self: SchemaIssue,
	predicate: (invalidTypeDetails: InvalidTypeDetails) => boolean,
): boolean {
	return isolateAnd(self, "InvalidType", predicate);
}

/**
 * Checks whether a issue is `InvalidValue`: the value is not one of the allowed values.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `InvalidValue`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidValue, isInvalidValue } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isInvalidValue(InvalidValue({ input: "maybe", expected: ["yes", "no"] })), true, "a InvalidValue should be one");
 * assertEquals(isInvalidValue(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isInvalidValue(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidValue">> & SchemaIssue {
	return isolate(self, "InvalidValue");
}

/**
 * Checks whether a issue is `InvalidValue` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidValue` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidValue, isInvalidValueAnd } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isInvalidValueAnd(InvalidValue({ input: "maybe", expected: ["yes", "no"] }), (details) => details !== undefined),
 * 	true,
 * 	"a InvalidValue whose details pass should hold",
 * );
 * assertEquals(isInvalidValueAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isInvalidValueAnd(
	self: Enum<Isolate<SchemaIssueVariants, "InvalidValue">> & SchemaIssue,
	predicate: (invalidValueDetails: InvalidValueDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `InvalidValue` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `InvalidValue`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidValue` and the predicate holds
 */
export function isInvalidValueAnd(
	self: SchemaIssue,
	predicate: (invalidValueDetails: InvalidValueDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidValue">> & SchemaIssue;
export function isInvalidValueAnd(
	self: SchemaIssue,
	predicate: (invalidValueDetails: InvalidValueDetails) => boolean,
): boolean {
	return isolateAnd(self, "InvalidValue", predicate);
}

/**
 * Checks whether a issue is `InvalidFormat`: a string format, affix or pattern check failed.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `InvalidFormat`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidFormat, isInvalidFormat } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isInvalidFormat(InvalidFormat({ input: "abc", format: "email" })), true, "a InvalidFormat should be one");
 * assertEquals(isInvalidFormat(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isInvalidFormat(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidFormat">> & SchemaIssue {
	return isolate(self, "InvalidFormat");
}

/**
 * Checks whether a issue is `InvalidFormat` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidFormat` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidFormat, isInvalidFormatAnd } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isInvalidFormatAnd(InvalidFormat({ input: "abc", format: "email" }), (details) => details !== undefined),
 * 	true,
 * 	"a InvalidFormat whose details pass should hold",
 * );
 * assertEquals(isInvalidFormatAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isInvalidFormatAnd(
	self: Enum<Isolate<SchemaIssueVariants, "InvalidFormat">> & SchemaIssue,
	predicate: (invalidFormatDetails: InvalidFormatDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `InvalidFormat` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `InvalidFormat`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidFormat` and the predicate holds
 */
export function isInvalidFormatAnd(
	self: SchemaIssue,
	predicate: (invalidFormatDetails: InvalidFormatDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidFormat">> & SchemaIssue;
export function isInvalidFormatAnd(
	self: SchemaIssue,
	predicate: (invalidFormatDetails: InvalidFormatDetails) => boolean,
): boolean {
	return isolateAnd(self, "InvalidFormat", predicate);
}

/**
 * Checks whether a issue is `TooSmall`: the value, length or size is below a minimum.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `TooSmall`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isTooSmall, TooSmall } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isTooSmall(TooSmall({ input: "ab", origin: "string", minimum: 3, inclusive: true })), true, "a TooSmall should be one");
 * assertEquals(isTooSmall(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isTooSmall(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "TooSmall">> & SchemaIssue {
	return isolate(self, "TooSmall");
}

/**
 * Checks whether a issue is `TooSmall` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `TooSmall` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isTooSmallAnd, TooSmall } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isTooSmallAnd(TooSmall({ input: "ab", origin: "string", minimum: 3, inclusive: true }), (details) => details !== undefined),
 * 	true,
 * 	"a TooSmall whose details pass should hold",
 * );
 * assertEquals(isTooSmallAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isTooSmallAnd(
	self: Enum<Isolate<SchemaIssueVariants, "TooSmall">> & SchemaIssue,
	predicate: (tooSmallDetails: TooSmallDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `TooSmall` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `TooSmall`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `TooSmall` and the predicate holds
 */
export function isTooSmallAnd(
	self: SchemaIssue,
	predicate: (tooSmallDetails: TooSmallDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "TooSmall">> & SchemaIssue;
export function isTooSmallAnd(
	self: SchemaIssue,
	predicate: (tooSmallDetails: TooSmallDetails) => boolean,
): boolean {
	return isolateAnd(self, "TooSmall", predicate);
}

/**
 * Checks whether a issue is `TooBig`: the value, length or size is above a maximum.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `TooBig`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isTooBig, TooBig } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isTooBig(TooBig({ input: 11, origin: "number", maximum: 10, inclusive: true })), true, "a TooBig should be one");
 * assertEquals(isTooBig(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isTooBig(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "TooBig">> & SchemaIssue {
	return isolate(self, "TooBig");
}

/**
 * Checks whether a issue is `TooBig` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `TooBig` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isTooBigAnd, TooBig } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isTooBigAnd(TooBig({ input: 11, origin: "number", maximum: 10, inclusive: true }), (details) => details !== undefined),
 * 	true,
 * 	"a TooBig whose details pass should hold",
 * );
 * assertEquals(isTooBigAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isTooBigAnd(
	self: Enum<Isolate<SchemaIssueVariants, "TooBig">> & SchemaIssue,
	predicate: (tooBigDetails: TooBigDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `TooBig` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `TooBig`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `TooBig` and the predicate holds
 */
export function isTooBigAnd(
	self: SchemaIssue,
	predicate: (tooBigDetails: TooBigDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "TooBig">> & SchemaIssue;
export function isTooBigAnd(
	self: SchemaIssue,
	predicate: (tooBigDetails: TooBigDetails) => boolean,
): boolean {
	return isolateAnd(self, "TooBig", predicate);
}

/**
 * Checks whether a issue is `NotMultipleOf`: a `multipleOf` check failed.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `NotMultipleOf`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isNotMultipleOf, NotMultipleOf } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isNotMultipleOf(NotMultipleOf({ input: 7, origin: "number", divisor: 2 })), true, "a NotMultipleOf should be one");
 * assertEquals(isNotMultipleOf(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isNotMultipleOf(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "NotMultipleOf">> & SchemaIssue {
	return isolate(self, "NotMultipleOf");
}

/**
 * Checks whether a issue is `NotMultipleOf` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `NotMultipleOf` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isNotMultipleOfAnd, NotMultipleOf } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isNotMultipleOfAnd(NotMultipleOf({ input: 7, origin: "number", divisor: 2 }), (details) => details !== undefined),
 * 	true,
 * 	"a NotMultipleOf whose details pass should hold",
 * );
 * assertEquals(isNotMultipleOfAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isNotMultipleOfAnd(
	self: Enum<Isolate<SchemaIssueVariants, "NotMultipleOf">> & SchemaIssue,
	predicate: (notMultipleOfDetails: NotMultipleOfDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `NotMultipleOf` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `NotMultipleOf`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `NotMultipleOf` and the predicate holds
 */
export function isNotMultipleOfAnd(
	self: SchemaIssue,
	predicate: (notMultipleOfDetails: NotMultipleOfDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "NotMultipleOf">> & SchemaIssue;
export function isNotMultipleOfAnd(
	self: SchemaIssue,
	predicate: (notMultipleOfDetails: NotMultipleOfDetails) => boolean,
): boolean {
	return isolateAnd(self, "NotMultipleOf", predicate);
}

/**
 * Checks whether a issue is `UnknownKey`: a `"strict"` object found an undeclared key.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `UnknownKey`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isUnknownKey, UnknownKey } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isUnknownKey(UnknownKey({ input: true, key: "admin" })), true, "a UnknownKey should be one");
 * assertEquals(isUnknownKey(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isUnknownKey(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "UnknownKey">> & SchemaIssue {
	return isolate(self, "UnknownKey");
}

/**
 * Checks whether a issue is `UnknownKey` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `UnknownKey` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, isUnknownKeyAnd, UnknownKey } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isUnknownKeyAnd(UnknownKey({ input: true, key: "admin" }), (details) => details !== undefined),
 * 	true,
 * 	"a UnknownKey whose details pass should hold",
 * );
 * assertEquals(isUnknownKeyAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isUnknownKeyAnd(
	self: Enum<Isolate<SchemaIssueVariants, "UnknownKey">> & SchemaIssue,
	predicate: (unknownKeyDetails: UnknownKeyDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `UnknownKey` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `UnknownKey`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `UnknownKey` and the predicate holds
 */
export function isUnknownKeyAnd(
	self: SchemaIssue,
	predicate: (unknownKeyDetails: UnknownKeyDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "UnknownKey">> & SchemaIssue;
export function isUnknownKeyAnd(
	self: SchemaIssue,
	predicate: (unknownKeyDetails: UnknownKeyDetails) => boolean,
): boolean {
	return isolateAnd(self, "UnknownKey", predicate);
}

/**
 * Checks whether a issue is `InvalidUnion`: no union branch accepted the value.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `InvalidUnion`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidUnion, isInvalidUnion } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isInvalidUnion(InvalidUnion({ input: null, branches: [] })), true, "a InvalidUnion should be one");
 * assertEquals(isInvalidUnion(Custom({ input: "bob", message: "Username is taken" })), false, "another kind should not be");
 * ```
 */
export function isInvalidUnion(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidUnion">> & SchemaIssue {
	return isolate(self, "InvalidUnion");
}

/**
 * Checks whether a issue is `InvalidUnion` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidUnion` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidUnion, isInvalidUnionAnd } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isInvalidUnionAnd(InvalidUnion({ input: null, branches: [] }), (details) => details !== undefined),
 * 	true,
 * 	"a InvalidUnion whose details pass should hold",
 * );
 * assertEquals(isInvalidUnionAnd(Custom({ input: "bob", message: "Username is taken" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isInvalidUnionAnd(
	self: Enum<Isolate<SchemaIssueVariants, "InvalidUnion">> & SchemaIssue,
	predicate: (invalidUnionDetails: InvalidUnionDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `InvalidUnion` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `InvalidUnion`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `InvalidUnion` and the predicate holds
 */
export function isInvalidUnionAnd(
	self: SchemaIssue,
	predicate: (invalidUnionDetails: InvalidUnionDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "InvalidUnion">> & SchemaIssue;
export function isInvalidUnionAnd(
	self: SchemaIssue,
	predicate: (invalidUnionDetails: InvalidUnionDetails) => boolean,
): boolean {
	return isolateAnd(self, "InvalidUnion", predicate);
}

/**
 * Checks whether a issue is `Custom`: a user check failed.
 *
 * Narrows the variant, so its details can be read directly.
 *
 * @param self The issue to check
 * @returns Whether it is `Custom`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidType, isCustom } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(isCustom(Custom({ input: "bob", message: "Username is taken" })), true, "a Custom should be one");
 * assertEquals(isCustom(InvalidType({ input: 42, expected: "string" })), false, "another kind should not be");
 * ```
 */
export function isCustom(
	self: SchemaIssue,
): self is Enum<Isolate<SchemaIssueVariants, "Custom">> & SchemaIssue {
	return isolate(self, "Custom");
}

/**
 * Checks whether a issue is `Custom` with details that satisfy a
 * predicate.
 *
 * On a issue already narrowed to that variant, it returns a plain
 * boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `Custom` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Custom, InvalidType, isCustomAnd } from "@sekhmet/schema/issue/mini";
 *
 * assertEquals(
 * 	isCustomAnd(Custom({ input: "bob", message: "Username is taken" }), (details) => details !== undefined),
 * 	true,
 * 	"a Custom whose details pass should hold",
 * );
 * assertEquals(isCustomAnd(InvalidType({ input: 42, expected: "string" }), () => true), false, "another kind should not hold");
 * ```
 */
export function isCustomAnd(
	self: Enum<Isolate<SchemaIssueVariants, "Custom">> & SchemaIssue,
	predicate: (customDetails: CustomDetails) => boolean,
): boolean;
/**
 * Checks whether a issue is `Custom` with details that satisfy a
 * predicate, narrowing the variant when it is: the form for a
 * issue not yet narrowed to `Custom`.
 *
 * @param self The issue to check
 * @param predicate Tests the details
 * @returns Whether it is `Custom` and the predicate holds
 */
export function isCustomAnd(
	self: SchemaIssue,
	predicate: (customDetails: CustomDetails) => boolean,
): self is Enum<Isolate<SchemaIssueVariants, "Custom">> & SchemaIssue;
export function isCustomAnd(
	self: SchemaIssue,
	predicate: (customDetails: CustomDetails) => boolean,
): boolean {
	return isolateAnd(self, "Custom", predicate);
}
