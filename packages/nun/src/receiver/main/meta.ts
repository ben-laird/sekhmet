/**
 * Internal: a main receiver's `meta`, which the generated `Receiver`
 * declares as a field (gen-main's `fields`), built once per main receiver.
 * The package never exports this module.
 *
 * @module
 */

import { getStructParams } from "@sekhmet/primordials/struct";
import { mainNodeOf } from "@/src/graph/main/handle.ts";
import { CENSUS, GRAPH_KEY, PLACE } from "@/src/kernel/nun.ts";
import type { Receiver } from "@/src/receiver/mini/core.ts";
import type { Meta } from "@/src/sender/main/mod.ts";
import { mainAudience } from "./forms.ts";

export type { Meta } from "@/src/sender/main/mod.ts";

/**
 * Builds a main receiver's `meta`: what you read about it, its main
 * audience built once, and its node's graph handle.
 *
 * @param self The new main receiver
 * @returns Its meta
 */
export function receiverMeta(self: Receiver<unknown, unknown>): Meta {
	const params = getStructParams(self);
	const audience = mainAudience({
		census: params[CENSUS],
		panics: params.panics,
	});
	return {
		audience: () => audience,
		node: () => mainNodeOf(audience[PLACE](GRAPH_KEY)),
	};
}
