/**
 * Internal: a main receiver's `meta`, which the generated `Receiver`
 * declares as a field (gen-main's `fields`), built once per main receiver.
 * The package never exports this module.
 *
 * @module
 */

import { mainNodeOf } from "@/src/graph/main/handle.ts";
import { openReceiver } from "@/src/kernel/seal.ts";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import type { NodeMeta } from "@/src/sender/main/mod.ts";
import { mainAudience } from "./forms.ts";

export type { NodeMeta } from "@/src/sender/main/mod.ts";

/**
 * Builds a main receiver's `meta`: what you read about it, its main
 * audience built once, and its node's graph handle.
 *
 * @param self The new main receiver
 * @returns Its meta
 */
export function receiverMeta(self: Receiver<unknown, unknown>): NodeMeta {
	const { census, panics } = openReceiver(self);
	const audience = mainAudience({ census, panics });
	return Object.freeze({
		audience: () => audience,
		node: () => mainNodeOf(census.place()),
	});
}
