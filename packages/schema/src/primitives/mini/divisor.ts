/**
 * The panic `multipleOf` raises, for `number` and `bigint` alike, when its
 * divisor can't divide: a `schema/InvalidDivisor` issue.
 *
 * @module
 */

import { issue as panicCause } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { describeThrown } from "@sekhmet/panic/mini/describe";

/** The facts of a `schema/InvalidDivisor` issue: the divisor given. */
interface InvalidDivisorInfo {
	readonly divisor: number | bigint;
}

/**
 * Panics with a `schema/InvalidDivisor` issue whose value is `{ divisor }`,
 * and a message saying what kind of divisor `multipleOf` `needs` and which
 * one it got, described with `describeThrown`, so a divisor passed past the
 * types never runs its own conversions.
 */
export function raiseInvalidDivisor({
	divisor,
	needs,
}: {
	readonly divisor: number | bigint;
	readonly needs: string;
}): never {
	const invalidDivisor = panicCause<InvalidDivisorInfo>({
		value: { divisor },
		code: "schema/InvalidDivisor",
		message:
			"multipleOf needs a positive divisor; a number divisor must also be finite.",
	});

	return raiseToPanic(invalidDivisor, {
		message: `multipleOf needs a ${needs} divisor, got ${describeThrown(divisor)}`,
	});
}
