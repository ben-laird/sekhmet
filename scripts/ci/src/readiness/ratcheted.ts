/**
 * Ratchets: how many findings each file may still have, per check (see
 * `AllowlistEntry`). Generated: lower a count by fixing findings, then run
 * `update-ratchet.ts`; never raise one by hand.
 *
 * @module
 */

import type { AllowlistEntry } from "./allowlist.ts";

/** Every ratchet, as allowlist entries. */
export const RATCHETED: readonly AllowlistEntry[] = [];
