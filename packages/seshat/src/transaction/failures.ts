/**
 * The panics a transaction raises, each caused by a `seshat/…` issue: a
 * rollback whose entries threw (`seshat/RollbackFailed`), several commit
 * hooks that threw (`seshat/CommitHooksThrew`), settle hooks that threw
 * (`seshat/SettleHooksThrew`), a body that returned a
 * thenable (`seshat/AsyncBody`) or something else that isn't a `Result`
 * (`seshat/NotAResult`), and the misuses `seshat/TransactionSettled`,
 * `seshat/NotInnermost` and `seshat/WriteDuringRollback`.
 *
 * @module
 */

import { Option } from "@sekhmet/enum/option";
import { code, value as issueValue } from "@sekhmet/issue/issue/mini/accessors";
import { type Issue, issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic, toPanic } from "@sekhmet/issue/issue/mini/raise";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { Panic } from "@sekhmet/panic";
import { describeThrown } from "@sekhmet/panic/mini/describe";
import { RollbackReason } from "../rollback-reason/main/mod.ts";

/** The code of the issue a failed rollback's panic carries. */
const ROLLBACK_FAILED = "seshat/RollbackFailed";

/** The code of the issue several throwing commit hooks' panic carries. */
const COMMIT_HOOKS_THREW = "seshat/CommitHooksThrew";

/** The code of the issue throwing settle hooks' panic carries. */
const SETTLE_HOOKS_THREW = "seshat/SettleHooksThrew";

/**
 * The facts of a `seshat/RollbackFailed` issue, the cause of the panic a
 * transaction raises when one or more of its undo-log entries threw. Every
 * entry still ran; the transaction's state is whatever they left.
 *
 * @example
 * ```ts
 * import { assert, assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
 * import { Err } from "@sekhmet/enum/result";
 * import { Issue } from "@sekhmet/issue/issue";
 * import { Panic } from "@sekhmet/panic";
 * import { isRollbackFailedPanic, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const broken = new Error("restore failed");
 * const thrown = assertThrows(() => {
 * 	return transact({
 * 		context: transactionContext(),
 * 		run: (tx) => {
 * 			tx.onRollback(() => {
 * 				throw broken;
 * 			});
 * 			return Err("abandoned");
 * 		},
 * 	});
 * });
 * assertInstanceOf(thrown, Panic);
 *
 * assert(isRollbackFailedPanic(thrown));
 *
 * const info = Issue.fromMini(thrown.cause).value();
 * assert(info.reason.isAbortedAnd((err) => err === "abandoned"));
 * assertEquals(info.failures, [broken]);
 * ```
 */
export interface RollbackFailedInfo {
	/** Why the transaction was rolling back: the body's `Err`, or its panic */
	readonly reason: RollbackReason;
	/** What each failing undo-log entry threw, in the order the entries ran */
	readonly failures: readonly unknown[];
}

/**
 * The facts of a `seshat/CommitHooksThrew` issue, the cause of the panic an
 * outermost commit raises when two or more of its commit hooks threw. The
 * state stays committed, and every hook still ran; a single throw is
 * rethrown unchanged instead.
 *
 * @example
 * ```ts
 * import { assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { readIssue } from "@sekhmet/issue/issue";
 * import { Panic } from "@sekhmet/panic";
 * import { type CommitHooksThrewInfo, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const [first, second] = [new Error("first"), new Error("second")];
 * const thrown = assertThrows(() => {
 * 	return transact({
 * 		context: transactionContext(),
 * 		run: (tx) => {
 * 			tx.onCommit(() => {
 * 				throw first;
 * 			});
 * 			tx.onCommit(() => {
 * 				throw second;
 * 			});
 * 			return Ok(undefined);
 * 		},
 * 	});
 * });
 * assertInstanceOf(thrown, Panic);
 *
 * const info: CommitHooksThrewInfo = { thrown: [first, second] };
 * assertEquals(readIssue(thrown.cause)?.value(), info);
 * ```
 */
export interface CommitHooksThrewInfo {
	/** Every throw, unchanged, in the order the hooks ran */
	readonly thrown: readonly unknown[];
}

/**
 * The facts of a `seshat/SettleHooksThrew` issue, the cause of the panic an
 * outermost transaction raises when its settle hooks threw: two or more of
 * them, or any while the transaction was already throwing. Every hook still
 * ran; a single throw with nothing else thrown is rethrown unchanged
 * instead.
 *
 * @example
 * ```ts
 * import { assert, assertEquals, assertInstanceOf, assertThrows } from "@std/assert";
 * import { Issue } from "@sekhmet/issue/issue";
 * import { Panic } from "@sekhmet/panic";
 * import { isSettleHooksThrewPanic, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const [body, hook] = [new Error("body"), new Error("hook")];
 * const thrown = assertThrows(() => {
 * 	return transact({
 * 		context: transactionContext(),
 * 		run: (tx) => {
 * 			tx.onSettle(() => {
 * 				throw hook;
 * 			});
 * 			throw body;
 * 		},
 * 	});
 * });
 * assertInstanceOf(thrown, Panic);
 *
 * assert(isSettleHooksThrewPanic(thrown));
 *
 * const info = Issue.fromMini(thrown.cause).value();
 * assertEquals(info.thrown, [hook]);
 * assert(info.replaced.isSomeAnd((replaced) => replaced === body));
 * ```
 */
export interface SettleHooksThrewInfo {
	/** Every throw, unchanged, in the order the hooks ran */
	readonly thrown: readonly unknown[];
	/** What the transaction was already throwing, which this panic replaces */
	readonly replaced: Option<unknown>;
}

/**
 * The facts of a `seshat/TransactionSettled`, `seshat/NotInnermost` or
 * `seshat/WriteDuringRollback` issue.
 */
interface MisuseInfo {
	/** What was called: `onRollback`, `onCommit`, `enlist` or `transact` */
	readonly operation: string;
	/** The depth of the transaction whose handle was used */
	readonly depth: number;
}

/**
 * Panics with every failure of one rollback, in the order the entries ran,
 * as the value of a `seshat/RollbackFailed` issue. Only the count goes in
 * the panic's message, so building it never reads a failure.
 */
export function raiseRollbackFailed(info: RollbackFailedInfo): never {
	const count = info.failures.length;
	let entries = `${count} undo-log entries`;
	if (count === 1) entries = "1 undo-log entry";
	return raiseToPanic(
		issue({
			code: ROLLBACK_FAILED,
			message: "A transaction's undo log threw while it rolled back.",
			value: info,
		}),
		{ message: `${entries} threw while a transaction rolled back.` },
	);
}

/**
 * Panics with every throw of one commit's hooks, in the order they ran, as
 * the value of a `seshat/CommitHooksThrew` issue. Only the count goes in the
 * panic's message, so building it never reads a thrown value.
 */
export function raiseCommitHooksThrew(thrown: readonly unknown[]): never {
	const info: CommitHooksThrewInfo = { thrown };
	return raiseToPanic(
		issue({
			code: COMMIT_HOOKS_THREW,
			message: "Several commit hooks threw after a transaction committed.",
			value: info,
		}),
		{
			message: `${thrown.length} commit hooks threw after a transaction committed.`,
		},
	);
}

/**
 * Panics with every throw of one transaction's settle hooks, in the order
 * they ran, and what it was already throwing, as the value of a
 * `seshat/SettleHooksThrew` issue. Only the count goes in the panic's
 * message, so building it never reads a thrown value.
 */
export function raiseSettleHooksThrew(info: SettleHooksThrewInfo): never {
	return raiseToPanic(
		issue({
			code: SETTLE_HOOKS_THREW,
			message: "Settle hooks threw after a transaction settled.",
			value: info,
		}),
		{
			message: `${info.thrown.length} settle hook(s) threw after a transaction settled.`,
		},
	);
}

/**
 * The `seshat/AsyncBody` panic for a body that returned a thenable: its
 * writes would land after the transaction ended. Made, not thrown, so the
 * rollback can carry it as its reason before it is thrown.
 */
export function asyncBodyPanic(): Panic<unknown> {
	return toPanic(
		issue({
			code: "seshat/AsyncBody",
			message:
				"A transaction's body returned a thenable; it must be synchronous.",
			value: undefined,
		}),
	);
}

/** The facts of a `seshat/NotAResult` issue. */
interface NotAResultInfo {
	/** What the body returned */
	readonly returned: unknown;
	/** What reading it as a `Result` threw */
	readonly cause: unknown;
}

/**
 * The `seshat/NotAResult` panic for a body that returned something that
 * isn't a `Result`, which only untyped code can. Made, not thrown, so the
 * rollback can carry it as its reason before it is thrown.
 */
export function notAResultPanic(info: NotAResultInfo): Panic<unknown> {
	return toPanic(
		issue<NotAResultInfo>({
			code: "seshat/NotAResult",
			message: "A transaction's body returned something other than a Result.",
			value: info,
		}),
		{
			message: `A transaction's body returned ${describeThrown(info.returned)}, not a Result.`,
		},
	);
}

/** Panics for a handle used after its transaction settled. */
export function raiseTransactionSettled(info: MisuseInfo): never {
	return raiseToPanic(
		issue<MisuseInfo>({
			code: "seshat/TransactionSettled",
			message: "A transaction's handle was used after the transaction settled.",
			hint: "Register with the transaction current(context) finds, while its body runs.",
			value: info,
		}),
		{
			message: `tx.${info.operation} was called on a settled transaction (depth ${info.depth}).`,
		},
	);
}

/**
 * Panics for a registration, or a nested `transact`, while a transaction on
 * the context rolls back: `depth` is the one rolling back.
 */
export function raiseWriteDuringRollback(info: MisuseInfo): never {
	let call = `tx.${info.operation}`;
	if (info.operation === "transact") call = "transact";
	return raiseToPanic(
		issue<MisuseInfo>({
			code: "seshat/WriteDuringRollback",
			message: "A transaction was written to while it rolled back.",
			hint: "An undo entry restores directly: it never registers with a transaction or opens one.",
			value: info,
		}),
		{
			message: `${call} was called while the transaction at depth ${info.depth} rolled back.`,
		},
	);
}

/** Panics for an outer handle used while a savepoint inside it is open. */
export function raiseNotInnermost(
	info: MisuseInfo & { readonly innermost: number },
): never {
	return raiseToPanic(
		issue({
			code: "seshat/NotInnermost",
			message:
				"A transaction's handle was used while a savepoint inside it was open.",
			hint: "Register with the innermost transaction: the handle the savepoint's body was given, or current(context).",
			value: info,
		}),
		{
			message: `tx.${info.operation} was called on depth ${info.depth} while depth ${info.innermost} was open.`,
		},
	);
}

/**
 * Recognizes the panic of a failed rollback by its issue, from any copy of
 * seshat that shares this one's `RollbackReason`: a `Panic` whose cause is
 * an issue coded `seshat/RollbackFailed` with a reason and an array of
 * failures. It never throws.
 *
 * @param value Anything caught
 * @returns Whether it is a failed rollback's panic, narrowing it to one
 *
 * @example
 * ```ts
 * import { assert, assertFalse, assertThrows } from "@std/assert";
 * import { Err } from "@sekhmet/enum/result";
 * import { Panic } from "@sekhmet/panic";
 * import { isRollbackFailedPanic, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const thrown = assertThrows(() => {
 * 	return transact({
 * 		context: transactionContext(),
 * 		run: (tx) => {
 * 			tx.onRollback(() => {
 * 				throw new Error("restore failed");
 * 			});
 * 			return Err("abandoned");
 * 		},
 * 	});
 * });
 *
 * assert(isRollbackFailedPanic(thrown));
 * assertFalse(isRollbackFailedPanic(new Panic({ message: "other", cause: null })));
 * ```
 */
export function isRollbackFailedPanic(
	value: unknown,
): value is Panic<Issue<RollbackFailedInfo>> {
	return carries({
		value,
		code: ROLLBACK_FAILED,
		facts: (info) => {
			return (
				Reflect.get(info, "reason") instanceof RollbackReason &&
				Array.isArray(Reflect.get(info, "failures"))
			);
		},
	});
}

/**
 * Recognizes the panic of several throwing commit hooks by its issue: a
 * `Panic` whose cause is an issue coded `seshat/CommitHooksThrew` with an
 * array of throws. It never throws.
 *
 * @param value Anything caught
 * @returns Whether it is that panic, narrowing it to one
 *
 * @example
 * ```ts
 * import { assert, assertThrows } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { isCommitHooksThrewPanic, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const thrown = assertThrows(() => {
 * 	return transact({
 * 		context: transactionContext(),
 * 		run: (tx) => {
 * 			tx.onCommit(() => {
 * 				throw new Error("first");
 * 			});
 * 			tx.onCommit(() => {
 * 				throw new Error("second");
 * 			});
 * 			return Ok(undefined);
 * 		},
 * 	});
 * });
 *
 * assert(isCommitHooksThrewPanic(thrown));
 * ```
 */
export function isCommitHooksThrewPanic(
	value: unknown,
): value is Panic<Issue<CommitHooksThrewInfo>> {
	return carries({
		value,
		code: COMMIT_HOOKS_THREW,
		facts: (info) => Array.isArray(Reflect.get(info, "thrown")),
	});
}

/**
 * Recognizes the panic of throwing settle hooks by its issue, from any copy
 * of seshat that shares this one's `Option`: a `Panic` whose cause is an
 * issue coded `seshat/SettleHooksThrew` with an array of throws and the
 * throw it replaced. It never throws.
 *
 * @param value Anything caught
 * @returns Whether it is that panic, narrowing it to one
 *
 * @example
 * ```ts
 * import { assert, assertThrows } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { isSettleHooksThrewPanic, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const thrown = assertThrows(() => {
 * 	return transact({
 * 		context: transactionContext(),
 * 		run: (tx) => {
 * 			tx.onSettle(() => {
 * 				throw new Error("first");
 * 			});
 * 			tx.onSettle(() => {
 * 				throw new Error("second");
 * 			});
 * 			return Ok(undefined);
 * 		},
 * 	});
 * });
 *
 * assert(isSettleHooksThrewPanic(thrown));
 * ```
 */
export function isSettleHooksThrewPanic(
	value: unknown,
): value is Panic<Issue<SettleHooksThrewInfo>> {
	return carries({
		value,
		code: SETTLE_HOOKS_THREW,
		facts: (info) => {
			return (
				Array.isArray(Reflect.get(info, "thrown")) &&
				Reflect.get(info, "replaced") instanceof Option
			);
		},
	});
}

/**
 * Whether `value` is a `Panic` caused by an issue coded `code` whose value
 * is an object `facts` accepts. Reads the cause once, and never throws.
 */
function carries({
	value,
	code: expected,
	facts,
}: {
	readonly value: unknown;
	readonly code: string;
	readonly facts: (info: object) => boolean;
}): boolean {
	if (!(value instanceof Panic)) return false;

	try {
		const cause = readIssue(value.cause);
		if (cause === undefined || code(cause) !== expected) return false;

		const info = issueValue(cause);
		return typeof info === "object" && info !== null && facts(info);
	} catch {
		// The `cause` getter, or a getter or Proxy trap of the value, threw
		return false;
	}
}
