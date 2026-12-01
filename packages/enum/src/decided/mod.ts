/**
 * How a main method settles on one type where its receiver and its argument
 * each have their own: the receiver decides, so a call never joins the two
 * into a union.
 *
 * @example
 * ```ts
 * import type { Decided } from "@sekhmet/enum/decided";
 * import { Ok, type Result } from "@sekhmet/enum/result";
 *
 * const positive = (n: number): Result<number, string> => Ok(n);
 *
 * // `Ok(1)` can't fail, so the step decides the error
 * const checked: Result<number, Decided<never, string>> =
 * 	Ok(1).andThen(positive);
 * ```
 *
 * @module
 */

export type * from "./decided.ts";
