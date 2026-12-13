import type { AllowlistEntry } from "./allowlist.ts";
import { RATCHETED } from "./ratcheted.ts";

/**
 * Nun's private-type-refs within the package itself, each a file, its public
 * type and the internal type it names (#113, an unpublished prototype).
 * `Receiver`'s `ReceiverParams` stays: its internal constructor names it.
 * So does `AUDIENCE`, the internal key a `Sender` and an `OperatorSink` hold
 * their audience under, which only mini's `audience` reads (nun R18), and
 * `PANICS`, the internal key a `Sender` holds its panic runtime under, which
 * only nun's sender combinators read (nun R22). And `PLACE`, the internal key
 * an `OperatorSink` holds its output's way to its `Place` under, which only
 * mini's `graphNode` and main's `meta.node()` read (a receiver's is in its
 * params' census; nun R27), and `GRAPH_KEY`, the unexported key that alone
 * opens it, so nothing a user holds reaches the place. Settle them before
 * nun publishes.
 */
const NUN_INTERNAL_TYPE_REFS: readonly (readonly [string, string, string])[] = [
	["receiver/mini/core.ts", "Receiver", "ReceiverParams"],
	["receiver/mini/operator.ts", 'OperatorSink["AUDIENCE"]', "AUDIENCE"],
	["receiver/mini/operator.ts", 'OperatorSink["PLACE"]', "PLACE"],
	["receiver/mini/operator.ts", 'OperatorSink["PLACE"]', "Place"],
	["receiver/mini/operator.ts", 'OperatorSink["PLACE"]', "GRAPH_KEY"],
	["sender/mini/sender.ts", 'Sender["AUDIENCE"]', "AUDIENCE"],
	["sender/mini/sender.ts", 'Sender["PANICS"]', "PANICS"],
];

/**
 * Readiness failures known on `main` that wait on tracked work. Each entry
 * names its issue; remove it when the issue lands (a stale entry fails the
 * gate). Never add an entry to get a new failure past the gate. The
 * per-file counts of `ratcheted.ts` come first.
 */
export const ALLOWLIST: readonly AllowlistEntry[] = [
	...RATCHETED,
	...NUN_INTERNAL_TYPE_REFS.map(([file, publicType, privateType]) => {
		return {
			check: "doc-lint" as const,
			file: `packages/nun/src/${file}`,
			message: `private-type-ref: public type '${publicType}' references private type '${privateType}'`,
			until: "#113" as const,
		};
	}),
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
