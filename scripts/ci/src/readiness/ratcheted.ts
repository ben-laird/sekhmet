/**
 * Ratchets: how many findings each file may still have, per check (see
 * `AllowlistEntry`). Generated: lower a count by fixing findings, then run
 * `deno task readiness:ratchet`; never raise one by hand.
 *
 * @module
 */

import type { AllowlistEntry } from "./allowlist.ts";
import { counted } from "./ratchet.ts";

/** Every ratchet, as allowlist entries. */
export const RATCHETED: readonly AllowlistEntry[] = [
	...counted({
		check: "assertion-messages",
		until: "#150",
		counts: {
			"packages/schema/src/algebra/mini/brand.test.ts": 9,
			"packages/schema/src/algebra/mini/or.test.ts": 19,
			"packages/schema/src/algebra/mini/readonly.test.ts": 28,
			"packages/schema/src/algebra/mini/shape.test.ts": 15,
			"packages/schema/src/composites/main/mod.test.ts": 16,
			"packages/schema/src/composites/mini/array.test.ts": 15,
			"packages/schema/src/composites/mini/discriminated-union.test.ts": 13,
			"packages/schema/src/composites/mini/enum-of.test.ts": 3,
			"packages/schema/src/composites/mini/modifiers.test.ts": 18,
			"packages/schema/src/composites/mini/nodes.test.ts": 27,
			"packages/schema/src/composites/mini/object.test.ts": 41,
			"packages/schema/src/composites/mini/record.test.ts": 8,
			"packages/schema/src/composites/mini/tuple.test.ts": 10,
			"packages/schema/src/composites/mini/union.test.ts": 12,
			"packages/schema/src/primitives/mini/bigint.test.ts": 10,
			"packages/schema/src/primitives/mini/boolean.test.ts": 4,
			"packages/schema/src/primitives/mini/coerce.test.ts": 7,
			"packages/schema/src/primitives/mini/date.test.ts": 8,
			"packages/schema/src/primitives/mini/literal.test.ts": 4,
			"packages/schema/src/primitives/mini/never.test.ts": 1,
			"packages/schema/src/primitives/mini/nodes.test.ts": 6,
			"packages/schema/src/primitives/mini/null.test.ts": 2,
			"packages/schema/src/primitives/mini/number-checks.test.ts": 6,
			"packages/schema/src/primitives/mini/number.test.ts": 7,
			"packages/schema/src/primitives/mini/string-checks.test.ts": 39,
			"packages/schema/src/primitives/mini/string-formats.test.ts": 17,
			"packages/schema/src/primitives/mini/string.test.ts": 3,
			"packages/schema/src/primitives/mini/stringbool.test.ts": 11,
			"packages/schema/src/primitives/mini/symbol.test.ts": 2,
			"packages/schema/src/primitives/mini/undefined.test.ts": 2,
			"packages/schema/src/primitives/mini/unknown.test.ts": 1,
			"packages/schema/src/standard/mini/from-standard.test.ts": 15,
			"packages/schema/src/standard/mini/to-standard.test.ts": 24,
		},
	}),
	...counted({
		check: "test-forms",
		until: "#150",
		counts: {
			"packages/schema/src/algebra/mini/brand.test.ts": 1,
			"packages/schema/src/algebra/mini/or.test.ts": 4,
			"packages/schema/src/algebra/mini/readonly.test.ts": 1,
			"packages/schema/src/algebra/mini/shape.test.ts": 1,
			"packages/schema/src/composites/main/mod.test.ts": 9,
			"packages/schema/src/composites/mini/array.test.ts": 1,
			"packages/schema/src/composites/mini/discriminated-union.test.ts": 1,
			"packages/schema/src/composites/mini/enum-of.test.ts": 1,
			"packages/schema/src/composites/mini/modifiers.test.ts": 1,
			"packages/schema/src/composites/mini/nodes.test.ts": 5,
			"packages/schema/src/composites/mini/object.test.ts": 1,
			"packages/schema/src/composites/mini/record.test.ts": 1,
			"packages/schema/src/composites/mini/tuple.test.ts": 1,
			"packages/schema/src/composites/mini/union.test.ts": 1,
			"packages/schema/src/primitives/mini/bigint.test.ts": 1,
			"packages/schema/src/primitives/mini/boolean.test.ts": 1,
			"packages/schema/src/primitives/mini/coerce.test.ts": 1,
			"packages/schema/src/primitives/mini/date.test.ts": 1,
			"packages/schema/src/primitives/mini/literal.test.ts": 1,
			"packages/schema/src/primitives/mini/never.test.ts": 1,
			"packages/schema/src/primitives/mini/null.test.ts": 1,
			"packages/schema/src/primitives/mini/number-checks.test.ts": 1,
			"packages/schema/src/primitives/mini/number.test.ts": 2,
			"packages/schema/src/primitives/mini/string-checks.test.ts": 1,
			"packages/schema/src/primitives/mini/string-formats.test.ts": 2,
			"packages/schema/src/primitives/mini/string.test.ts": 1,
			"packages/schema/src/primitives/mini/stringbool.test.ts": 1,
			"packages/schema/src/primitives/mini/symbol.test.ts": 1,
			"packages/schema/src/primitives/mini/undefined.test.ts": 1,
			"packages/schema/src/primitives/mini/unknown.test.ts": 1,
			"packages/schema/src/standard/mini/from-standard.test.ts": 1,
			"packages/schema/src/standard/mini/to-standard.test.ts": 1,
		},
	}),
];
