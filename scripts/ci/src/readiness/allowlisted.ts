import type { AllowlistEntry } from "./allowlist.ts";
import { RATCHETED } from "./ratcheted.ts";

/**
 * Readiness failures known on `main` that wait on tracked work. Each entry
 * names its issue; remove it when the issue lands (a stale entry fails the
 * gate). Never add an entry to get a new failure past the gate. The
 * per-file counts of `ratcheted.ts` come first.
 */
export const ALLOWLIST: readonly AllowlistEntry[] = [
	...RATCHETED,
	{
		check: "doc-lint",
		file: "packages/atum/src/realm.ts",
		message:
			"private-type-ref: public type 'Realm' references private type 'RealmState'",
		// The realm is a `Struct` over its internal state, which no public path
		// exports (atum P13, an unpublished prototype).
		until: "#342",
	},
];
