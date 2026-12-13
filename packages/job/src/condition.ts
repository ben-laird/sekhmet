/**
 * `runIf` conditions, as GitHub Actions' status functions:
 * {@linkcode success} (the default), {@linkcode failure},
 * {@linkcode canceled} and {@linkcode always}.
 *
 * @module
 */

import { all, type JobEnd } from "@/src/end/main/mod.ts";
import type { ConditionKind } from "@/src/need.ts";

/**
 * The settled needs' {@linkcode JobEnd}s, by job name, in the order the plan declared
 * them. A `needsIf` whose guard was false is absent.
 */
export type NeedEnds = { readonly [job: string]: JobEnd<unknown> };

/**
 * What a condition is tested with, once the job's needs have settled.
 */
export interface ConditionInput {
	/** Whether the run has been canceled (its signal, or `failFast`) */
	readonly canceled: boolean;
	/** The settled needs' outcomes, by job name */
	readonly outcomes: NeedEnds;
}

/**
 * A built-in `runIf` condition. `kind` decides what `run` receives for each
 * need (see {@linkcode ConditionKind}); `describe` is what a dry run shows.
 *
 * @template K What `run` receives for each need
 */
export interface Condition<K extends ConditionKind> {
	/** What `run` receives for each need */
	readonly kind: K;
	/** The condition, for a dry run (`always()`) */
	readonly describe: string;
	/** Whether `run` is called */
	readonly test: (input: ConditionInput) => boolean;
}

/**
 * The default: every need succeeded (`all` of them is a success), and the
 * run isn't canceled. When it's false, the job ends with exactly the
 * outcome `all` gives (`Blocked`, `Canceled` or `Skipped`), or `Canceled`
 * if the needs succeeded but the run was canceled.
 *
 * @returns The `success()` condition
 *
 * @example
 * ```ts
 * import { success } from "@sekhmet/job";
 * import { Succeeded } from "@sekhmet/job/end";
 * import { assertEquals } from "@std/assert";
 *
 * const outcomes = { build: Succeeded("dist") };
 * assertEquals(success().test({ canceled: false, outcomes }), true);
 * assertEquals(success().test({ canceled: true, outcomes }), false);
 * ```
 */
export function success(): Condition<"success"> {
	return {
		kind: "success",
		describe: "success()",
		test: ({ canceled, outcomes }) => {
			return !canceled && all(outcomes).isSucceeded();
		},
	};
}

/**
 * Some need is unhealthy: it failed, or was blocked by a failure. For a
 * notifier that runs only when something broke.
 *
 * @returns The `failure()` condition
 *
 * @example
 * ```ts
 * import { failure } from "@sekhmet/job";
 * import { Failed } from "@sekhmet/job/end";
 * import { assertEquals } from "@std/assert";
 *
 * const outcomes = { build: Failed(new Error("boom")) };
 * assertEquals(failure().test({ canceled: false, outcomes }), true);
 * ```
 */
export function failure(): Condition<"any"> {
	return {
		kind: "any",
		describe: "failure()",
		test: ({ outcomes }) => {
			return Object.values(outcomes).some((outcome) => outcome.isUnhealthy());
		},
	};
}

/**
 * The run was canceled, by its signal or `failFast`.
 *
 * @returns The `canceled()` condition
 *
 * @example
 * ```ts
 * import { canceled } from "@sekhmet/job";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(canceled().test({ canceled: true, outcomes: {} }), true);
 * ```
 */
export function canceled(): Condition<"any"> {
	return {
		kind: "any",
		describe: "canceled()",
		test: ({ canceled }) => canceled,
	};
}

/**
 * Run whatever happened, even after a cancel (`r.signal` is then already
 * aborted). For cleanups.
 *
 * @returns The `always()` condition
 *
 * @example
 * ```ts
 * import { always } from "@sekhmet/job";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(always().test({ canceled: true, outcomes: {} }), true);
 * ```
 */
export function always(): Condition<"any"> {
	return { kind: "any", describe: "always()", test: () => true };
}
