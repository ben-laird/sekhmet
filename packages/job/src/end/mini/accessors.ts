/**
 * Reading an outcome's payload as an `Option`, each accessor named after
 * its variant: `succeeded`, `failed` and `blocked`.
 *
 * @module
 */

import { isolate, union } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type { JobEnd } from "./core.ts";

/**
 * The value, if the job succeeded.
 *
 * @template T What a succeeded job returned
 * @param self The outcome
 * @returns `Some` with the value for `Succeeded`, else `None`
 *
 * @example
 * ```ts
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { Succeeded, succeeded } from "@sekhmet/job/end/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(unwrap(succeeded(Succeeded("dist"))), "dist");
 * ```
 */
export function succeeded<T>(self: JobEnd<T>): Option<T> {
	if (isolate(self, "Succeeded")) return Some(union(self));
	return None();
}

/**
 * What the job's body threw, if it failed.
 *
 * @template T What a succeeded job returned
 * @param self The outcome
 * @returns `Some` with the error for `Failed`, else `None`
 *
 * @example
 * ```ts
 * import { isNone } from "@sekhmet/enum/option/mini";
 * import { failed, Succeeded } from "@sekhmet/job/end/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(isNone(failed(Succeeded(1))), true);
 * ```
 */
export function failed<T>(self: JobEnd<T>): Option<unknown> {
	if (isolate(self, "Failed")) return Some(union(self));
	return None();
}

/**
 * The needs that blocked the job, if it was blocked, in declaration order.
 *
 * @template T What a succeeded job returned
 * @param self The outcome
 * @returns `Some` with the needs' names for `Blocked`, else `None`
 *
 * @example
 * ```ts
 * import { unwrap } from "@sekhmet/enum/option/mini";
 * import { Blocked, blocked } from "@sekhmet/job/end/mini";
 * import { assertEquals } from "@std/assert";
 *
 * assertEquals(unwrap(blocked(Blocked(["lint"]))), ["lint"]);
 * ```
 */
export function blocked<T>(self: JobEnd<T>): Option<readonly string[]> {
	if (isolate(self, "Blocked")) return Some(union(self));
	return None();
}
