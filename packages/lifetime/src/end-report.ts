/**
 * How ending went: {@linkcode EndReport}, the main `Result` a lifetime's
 * `ended` signal dispatches.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import type { Result } from "@sekhmet/enum/result";
import type { Result as MiniResult } from "@sekhmet/enum/result/mini";
import type { EndFailure } from "./phase/mini/phase.ts";

/**
 * How ending went: `Ok(cause)` when every cleanup succeeded, or
 * `Err(failure)` with the cause and each cleanup's panic. It is a main
 * `Result`, so it has methods.
 *
 * @template C The type of the cause
 *
 * @example
 * ```ts
 * import { Ok } from "@sekhmet/enum/result";
 * import { Ready } from "@sekhmet/enum/poll";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { type EndReport, Lifetime } from "@sekhmet/lifetime";
 * import { assertEquals } from "@std/assert";
 *
 * const lifetime = new Lifetime<undefined, string>({
 * 	value: undefined,
 * 	panics: definePanicRuntime(),
 * });
 * lifetime.defer(() => {});
 *
 * const polled = lifetime.end("done").poll();
 * const expected: EndReport<string> = Ok("done");
 * assertEquals(polled, Ready(expected));
 * ```
 */
export type EndReport<C> = Result<C, EndFailure<C>>;

/**
 * The cause a report carries, whether ending went cleanly or not.
 *
 * @internal
 */
export function causeOf<C>(report: MiniResult<C, EndFailure<C>>): C {
	return match(report)({
		Ok: (cause) => cause,
		Err: (failure) => failure.cause,
	});
}
