/**
 * `@sekhmet/seshat`: synchronous, in-memory transactions any resource can
 * take part in. A body runs inside `transact`; participants register an
 * undo-log entry beside each write and a commit hook for each notification.
 * `Ok` commits and fires the hooks once the outermost transaction ends; `Err`
 * or a panic runs the undo log in reverse, and nobody hears anything.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { transact, transactionContext } from "@sekhmet/seshat";
 *
 * const context = transactionContext();
 * const heard: string[] = [];
 * const committed = transact({
 * 	context,
 * 	run: (tx) => {
 * 		tx.onCommit(() => heard.push("saved"));
 * 		// Nobody has heard anything yet
 * 		assertEquals(heard, []);
 * 		return Ok("done");
 * 	},
 * });
 *
 * assertEquals(committed, Ok("done"));
 * assertEquals(heard, ["saved"]);
 * ```
 *
 * @module
 */

export * from "./src/transaction/mod.ts";
