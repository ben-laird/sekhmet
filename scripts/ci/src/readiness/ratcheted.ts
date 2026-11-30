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
			"packages/schema/src/standard/mini/from-standard.test.ts": 15,
			"packages/schema/src/standard/mini/to-standard.test.ts": 24,
		},
	}),
	...counted({
		check: "test-forms",
		until: "#150",
		counts: {
			"packages/schema/src/standard/mini/from-standard.test.ts": 1,
			"packages/schema/src/standard/mini/to-standard.test.ts": 1,
		},
	}),
];
