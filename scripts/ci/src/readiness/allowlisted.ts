import type { AllowlistEntry } from "./allowlist.ts";
import { RATCHETED } from "./ratcheted.ts";

/**
 * Readiness failures known on `main` that wait on tracked work. Each entry
 * names its issue; remove it when the issue lands (a stale entry fails the
 * gate). Never add an entry to get a new failure past the gate. The
 * per-file counts of `ratcheted.ts` come first.
 */
export const ALLOWLIST: readonly AllowlistEntry[] = [...RATCHETED];
