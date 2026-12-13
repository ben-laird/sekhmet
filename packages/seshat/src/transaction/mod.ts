/**
 * Synchronous transactions: `transactionContext`, `transact`, `current`,
 * the `Transaction` handle participants register undo-log entries and
 * commit hooks with, and the guards that recognize a failed rollback's and
 * failed commit hooks' panics.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Err } from "@sekhmet/enum/result";
 * import { transact, transactionContext } from "@sekhmet/seshat/transaction";
 *
 * const context = transactionContext();
 * const names = new Set<string>();
 * transact({
 * 	context,
 * 	run: (tx) => {
 * 		names.add("ada");
 * 		tx.onRollback(() => names.delete("ada"));
 * 		return Err("changed my mind");
 * 	},
 * });
 *
 * assertEquals(names.size, 0);
 * ```
 *
 * @module
 */

export {
	type CommitHooksThrewInfo,
	isCommitHooksThrewPanic,
	isRollbackFailedPanic,
	isSettleHooksThrewPanic,
	type RollbackFailedInfo,
	type SettleHooksThrewInfo,
} from "./failures.ts";
export * from "./transaction.ts";
