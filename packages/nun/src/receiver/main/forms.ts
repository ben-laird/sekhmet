/**
 * Internal: main's presence forms, so a main view's presence stream holds
 * main `Presence`s and ends with main `Ending`s, and the main audience
 * built over them. The package never exports this module.
 *
 * @module
 */

import type { PanicBoundary } from "@sekhmet/panic/mini";
import { Closed, Done, type Ending } from "@/src/ending/main/mod.ts";
import { type Census, PLACE } from "@/src/kernel/nun.ts";
import { Joined, Left, type Presence } from "@/src/presence/main/mod.ts";
import { type PresenceForms, presenceOf } from "@/src/receiver/mini/node.ts";
import type { Audience } from "@/src/sender/main/mod.ts";
import { Receiver } from "./receiver.ts";

/** Main's forms: what a main view's audience hands out. */
export const MAIN_PRESENCE: PresenceForms<Presence, Ending> = {
	joined: Joined,
	left: Left,
	done: Done,
	closed: () => Closed({ by: "receiver" }),
};

/**
 * The main audience over a census: its count now, and a new main presence
 * stream of it on each call. Build it once per view.
 *
 * @param options The census, and the panic runtime its streams run under
 * @returns The main audience
 */
export function mainAudience({
	census,
	panics,
}: {
	readonly census: Census;
	readonly panics: PanicBoundary;
}): Audience {
	return {
		observers: () => census.observers(),
		presence: () => {
			return Receiver.fromMini(
				presenceOf({ census, panics, forms: MAIN_PRESENCE }),
			);
		},
		[PLACE]: (key) => census.place(key),
	};
}
