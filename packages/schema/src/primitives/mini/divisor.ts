/**
 * The panic `multipleOf` raises, for `number` and `bigint` alike, when its
 * divisor can't divide: a `schema/InvalidDivisor` issue.
 *
 * @module
 */

import { issue as panicCause } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";

/**
 * Describes a divisor for a panic's message without running its code: a
 * number or bigint as written, and anything else (passed past the types) by
 * its type, so building the message never throws.
 */
function describeDivisor(divisor: number | bigint): string {
	if (typeof divisor === "number" || typeof divisor === "bigint") {
		return String(divisor);
	}

	return `a value of type ${typeof divisor}`;
}

/**
 * Panics with a `schema/InvalidDivisor` issue whose value is `{ divisor }`,
 * and a message saying what kind of divisor `multipleOf` `needs` and which
 * one it got.
 */
export function raiseInvalidDivisor({
	divisor,
	needs,
}: {
	readonly divisor: number | bigint;
	readonly needs: string;
}): never {
	const invalidDivisor = panicCause({
		value: { divisor },
		code: "schema/InvalidDivisor",
		message: "multipleOf needs a positive, finite divisor.",
	});

	return raiseToPanic(invalidDivisor, {
		message: `multipleOf needs a ${needs} divisor, got ${describeDivisor(divisor)}`,
	});
}
