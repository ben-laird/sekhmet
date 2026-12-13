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

import { None, Option, Some } from "@sekhmet/enum/option";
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
 * import { assert, assertEquals, assertThrows } from "@std/assert";
 * import { Err } from "@sekhmet/enum/result";
 * import { rollbackFailedInfo, transact, transactionContext } from "@sekhmet/seshat";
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
 *
 * const info = rollbackFailedInfo(thrown).expect("a failed rollback");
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
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Some } from "@sekhmet/enum/option";
 * import { Ok } from "@sekhmet/enum/result";
 * import {
 * 	type CommitHooksThrewInfo,
 * 	commitHooksThrewInfo,
 * 	transact,
 * 	transactionContext,
 * } from "@sekhmet/seshat";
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
 *
 * const info: CommitHooksThrewInfo = { thrown: [first, second] };
 * assertEquals(commitHooksThrewInfo(thrown), Some(info));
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
 * The {@linkcode RollbackFailedInfo} of a failed rollback's panic, read by
 * its issue, from any copy of seshat that shares this one's
 * `RollbackReason`: `Some` of it when `thrown` is a `Panic` whose cause is an
 * issue coded `seshat/RollbackFailed` with a reason and an array of
 * failures, and `None` for anything else. It never throws.
 *
 * @param thrown Anything caught
 * @returns `Some` of the failed rollback's info, or `None`
 *
 * @example
 * ```ts
 * import { assert, assertThrows } from "@std/assert";
 * import { Err } from "@sekhmet/enum/result";
 * import { Panic } from "@sekhmet/panic";
 * import { rollbackFailedInfo, transact, transactionContext } from "@sekhmet/seshat";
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
 * assert(rollbackFailedInfo(thrown).isSome());
 * assert(rollbackFailedInfo(new Panic({ message: "other", cause: null })).isNone());
 * ```
 */
export function rollbackFailedInfo(
	thrown: unknown,
): Option<RollbackFailedInfo> {
	return carried({
		thrown,
		code: ROLLBACK_FAILED,
		isInfo: isRollbackFailedInfo,
	});
}

/**
 * The {@linkcode CommitHooksThrewInfo} of the panic of several throwing
 * commit hooks, read by its issue: `Some` of it when `thrown` is a `Panic`
 * whose cause is an issue coded `seshat/CommitHooksThrew` with an array of
 * throws, and `None` for anything else. It never throws.
 *
 * @param thrown Anything caught
 * @returns `Some` of the panic's info, or `None`
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { commitHooksThrewInfo, transact, transactionContext } from "@sekhmet/seshat";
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
 * assertEquals(commitHooksThrewInfo(thrown).map((info) => info.thrown.length).unwrap(), 2);
 * ```
 */
export function commitHooksThrewInfo(
	thrown: unknown,
): Option<CommitHooksThrewInfo> {
	return carried({
		thrown,
		code: COMMIT_HOOKS_THREW,
		isInfo: isCommitHooksThrewInfo,
	});
}

/** Whether `info` has a reason and an array of failures; a trap may throw. */
function isRollbackFailedInfo(info: unknown): info is RollbackFailedInfo {
	return (
		isObject(info) &&
		Reflect.get(info, "reason") instanceof RollbackReason &&
		Array.isArray(Reflect.get(info, "failures"))
	);
}

/** Whether `info` has an array of throws; a trap may throw. */
function isCommitHooksThrewInfo(info: unknown): info is CommitHooksThrewInfo {
	return isObject(info) && Array.isArray(Reflect.get(info, "thrown"));
}

/** Whether `value` is a non-null object, so its fields can be read. */
function isObject(value: unknown): value is object {
	return typeof value === "object" && value !== null;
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
	return carried({
		thrown: value,
		code: SETTLE_HOOKS_THREW,
		isInfo: isSettleHooksThrewInfo,
	}).isSome();
}

/** Whether `info` has an array of throws and the throw it replaced. */
function isSettleHooksThrewInfo(info: unknown): info is SettleHooksThrewInfo {
	return (
		isObject(info) &&
		Array.isArray(Reflect.get(info, "thrown")) &&
		Reflect.get(info, "replaced") instanceof Option
	);
}

/**
 * The value of the issue coded `code` that causes `thrown`, if `thrown` is a
 * `Panic` and the value passes `isInfo`. Reads the cause once, and never
 * throws.
 */
function carried<T>({
	thrown,
	code: expected,
	isInfo,
}: {
	readonly thrown: unknown;
	readonly code: string;
	readonly isInfo: (info: unknown) => info is T;
}): Option<T> {
	if (!(thrown instanceof Panic)) return None();

	try {
		const cause = readIssue(thrown.cause);
		if (cause === undefined || code(cause) !== expected) return None();

		const info = issueValue(cause);
		return isInfo(info) ? Some(info) : None();
	} catch {
		// The `cause` getter, or a getter or Proxy trap of the value, threw
		return None();
	}
}
