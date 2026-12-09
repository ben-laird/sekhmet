/**
 * Internal: main's presence forms, so a main view's presence stream holds
 * main `Presence`s and ends with main `Ending`s. The package never exports
 * this module.
 *
 * @module
 */

import { Closed, Done, type Ending } from "@/src/ending/main/mod.ts";
import { Joined, Left, type Presence } from "@/src/presence/main/mod.ts";
import type { PresenceForms } from "@/src/receiver/mini/census.ts";

/** Main's forms: what main's `presence`, `Sender` and operator sink hand out. */
export const MAIN_PRESENCE: PresenceForms<Presence, Ending> = {
	joined: Joined,
	left: Left,
	done: Done,
	closed: () => Closed({ by: "receiver" }),
};
