/**
 * Synchronous transactions over a context: `transactionContext` makes the
 * context, `transact` runs a body as one transaction on it, `current` finds
 * the innermost open one, and the `Transaction` handle is what participants
 * register their undo-log entries and commit hooks with.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option";
import { Result } from "@sekhmet/enum/result";
import type * as mini from "@sekhmet/enum/result/mini";
import type { Panic } from "@sekhmet/primordials/panic";
import { getStructParams, Struct } from "@sekhmet/primordials/struct";
import {
	Aborted,
	Panicked,
	type RollbackReason,
} from "../rollback-reason/main/mod.ts";
import {
	asyncBodyPanic,
	notAResultPanic,
	raiseCommitHooksThrew,
	raiseNotInnermost,
	raiseRollbackFailed,
	raiseTransactionSettled,
	raiseWriteDuringRollback,
} from "./failures.ts";

/**
 * An open transaction, as its body and its participants see it. Each
 * registration goes to this transaction's own undo log or commit list; the
 * framework flattens savepoints, so nobody registering ever sees a level.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { transact, transactionContext } from "@sekhmet/seshat";
 *
 * const context = transactionContext();
 * const heard: string[] = [];
 * transact({
 * 	context,
 * 	run: (tx) => {
 * 		tx.onCommit(() => heard.push("committed"));
 * 		return Ok(tx.depth());
 * 	},
 * });
 *
 * assertEquals(heard, ["committed"]);
 * ```
 */
export interface Transaction {
	/**
	 * How many transactions enclose this one on its context: `0` for the
	 * outermost, `1` for a savepoint opened inside it, and so on.
	 */
	readonly depth: () => number;
	/**
	 * Registers one undo-log entry: an inverse operation, or the restore of a
	 * snapshot. It runs at most once, only if this transaction (or one that
	 * encloses it) rolls back, after every entry registered later.
	 */
	readonly onRollback: (undo: () => void) => void;
	/**
	 * Registers a commit hook: a deferred notification, such as a flush or a
	 * held send. It runs at most once, only after the outermost transaction
	 * commits and the stack is empty, after every hook registered earlier.
	 */
	readonly onCommit: (publish: () => void) => void;
	/**
	 * Enlists a keyed participant: the first `enlist` of a key in this
	 * transaction calls `participant` and registers its `rollback` as one
	 * undo-log entry and its `commit` as one commit hook; later ones with the
	 * same key do nothing. So a thousand writes to one resource take one
	 * snapshot. A savepoint calls the factory again, for its own snapshot;
	 * when it commits, the parent's participant for the key wins if it has
	 * one, since its snapshot is older.
	 */
	readonly enlist: (enlistment: Enlistment) => void;
}

/**
 * What a keyed participant registers once per transaction: how to put back
 * what the transaction changed, and what to announce if it commits.
 *
 * @example
 * ```ts
 * import type { Participant } from "@sekhmet/seshat";
 *
 * const cell = { value: 1 };
 * const announced: number[] = [];
 * const before = cell.value;
 * const participant: Participant = {
 * 	rollback: () => {
 * 		cell.value = before;
 * 	},
 * 	commit: () => void announced.push(cell.value),
 * };
 * ```
 */
export interface Participant {
	/** Puts back what the transaction changed: restores the snapshot. */
	readonly rollback: () => void;
	/** Announces the change; runs only once the outermost transaction commits. */
	readonly commit?: () => void;
}

/**
 * A keyed participant's enlistment: its key, and the factory that makes its
 * {@linkcode Participant} the first time the key enlists in a transaction.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { type Enlistment, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const context = transactionContext();
 * const cell = { value: 1 };
 * let snapshots = 0;
 * const enlistment: Enlistment = {
 * 	key: cell,
 * 	participant: () => {
 * 		snapshots += 1;
 * 		const before = cell.value;
 * 		return {
 * 			rollback: () => {
 * 				cell.value = before;
 * 			},
 * 		};
 * 	},
 * };
 * transact({
 * 	context,
 * 	run: (tx) => {
 * 		tx.enlist(enlistment);
 * 		tx.enlist(enlistment);
 * 		return Ok(undefined);
 * 	},
 * });
 *
 * assertEquals(snapshots, 1);
 * ```
 */
export interface Enlistment {
	/** Identifies the participant, by identity: usually the resource itself. */
	readonly key: object;
	/** Makes the participant, taking its snapshot; called once per key per transaction. */
	readonly participant: () => Participant;
}

/**
 * One entry of a transaction's undo log or commit list. Kept in a record so
 * entries can move between levels; a keyed participant's carry its key.
 */
interface Entry {
	/** What the entry does when it runs. */
	readonly run: () => void;
	/** The key of the participant that registered it, if one did. */
	readonly key: object | undefined;
}

/** One open transaction: its handle and what it has registered. */
interface Level {
	/** The handle its body and its participants register with. */
	readonly transaction: Transaction;
	/** Its undo log, in registration order; a rollback runs it backwards. */
	readonly undo: Entry[];
	/** Its commit hooks, in registration order. */
	readonly commits: Entry[];
	/** The keys of the participants enlisted in it, or handed up to it. */
	readonly keys: Set<object>;
	/** How many transactions enclose it on its context. */
	readonly depth: number;
	/**
	 * Where it is in its life: `Open` while its body runs, `RollingBack`
	 * while its undo log runs (still on the stack, accepting nothing), and
	 * `Settled` once popped.
	 */
	phase: "Open" | "RollingBack" | "Settled";
}

/**
 * What {@linkcode transact} and {@linkcode current} call on a context: its
 * stack of open transactions lives in these closures and nowhere else.
 */
export interface TransactionContextParams {
	/** Runs `run` as a transaction on this context; see {@linkcode transact}. */
	readonly transact: <T, E>(
		run: (tx: Transaction) => mini.Result<T, E>,
	) => Result<T, E>;
	/** The innermost open transaction on this context, if any. */
	readonly current: () => Option<Transaction>;
}

/**
 * Holds a stack of transactions: made once with
 * {@linkcode transactionContext} and passed to every participant that should
 * commit and roll back together. Opaque: read it with {@linkcode current},
 * and open a transaction on it with {@linkcode transact}.
 *
 * @example
 * ```ts
 * import { assert } from "@std/assert";
 * import { current, transactionContext } from "@sekhmet/seshat";
 *
 * const context = transactionContext();
 *
 * assert(current(context).isNone());
 * ```
 */
export class TransactionContext extends Struct<TransactionContextParams> {}

/**
 * Makes a context with no transaction open. A context is a value, not a
 * global: share one among the participants that should commit and roll back
 * together.
 *
 * @returns A new context
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { transact, transactionContext } from "@sekhmet/seshat";
 *
 * const context = transactionContext();
 *
 * assertEquals(transact({ context, run: () => Ok(1) }), Ok(1));
 * ```
 */
export function transactionContext(): TransactionContext {
	const levels: Level[] = [];

	return new TransactionContext({
		transact: (run) => transactOn({ levels, run }),
		current: () => {
			const innermost = levels.at(-1);
			if (innermost === undefined) return None();
			return Some(innermost.transaction);
		},
	});
}

/**
 * Finds the innermost open transaction on a context. A participant that
 * holds the context calls it beside each write, and registers with the
 * transaction it finds; with none open, it writes and notifies at once.
 * While a transaction rolls back, `current` still finds it, and any
 * registration with it panics with `seshat/WriteDuringRollback`: an undo
 * entry restores directly, and never registers.
 *
 * @param context The context to look on
 * @returns `Some` of the innermost open transaction, or `None`
 *
 * @example
 * ```ts
 * import { assert } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result";
 * import { current, transact, transactionContext } from "@sekhmet/seshat";
 *
 * const context = transactionContext();
 * transact({
 * 	context,
 * 	run: (tx) => {
 * 		assert(current(context).isSomeAnd((found) => found === tx));
 * 		return Ok(undefined);
 * 	},
 * });
 *
 * assert(current(context).isNone());
 * ```
 */
export function current(context: TransactionContext): Option<Transaction> {
	return getStructParams(context).current();
}

/**
 * Runs `run` as one transaction on `context`, handing it the transaction.
 *
 * - `run` returns `Ok`: the transaction commits, and `transact` returns the
 *   `Ok`. Its commit hooks run once the outermost transaction commits, after
 *   the stack is empty.
 * - `run` returns `Err`: the transaction rolls back (its undo log runs in
 *   reverse, its commit hooks are dropped), and `transact` returns the `Err`.
 * - `run` throws: the transaction rolls back, and the same payload is
 *   rethrown, untouched and unreported: a panic propagates.
 * - `run` returns a thenable: the transaction rolls back, then panics with
 *   `seshat/AsyncBody`, since writes after an `await` would land outside it.
 *   seshat leaves the thenable alone: if it rejects later, that rejection
 *   is the caller's to handle.
 * - `run` returns anything else that isn't a `Result` (only untyped code
 *   can): the transaction rolls back, then panics with `seshat/NotAResult`.
 *
 * When participants fail: if undo-log entries throw, the rest still run,
 * then `transact` panics with one `seshat/RollbackFailed` whose
 * `RollbackFailedInfo` holds why it was rolling back and every
 * failure in run order. If commit hooks throw, the state stays committed
 * and the rest still run; a single throw is rethrown unchanged, and several
 * become one `seshat/CommitHooksThrew` (`CommitHooksThrewInfo`).
 * Registering with a handle whose transaction has settled panics with
 * `seshat/TransactionSettled`, and with an outer handle while a savepoint is
 * open, `seshat/NotInnermost`.
 *
 * A rollback runs while its transaction is still on the stack, marked as
 * rolling back: `current(context)` finds that transaction, and any
 * registration with it (or with any handle on the context), or a nested
 * `transact` on the context, panics with `seshat/WriteDuringRollback`. An
 * undo entry restores directly; it never registers. The transaction is
 * popped once its undo log has run, even when the rollback fails.
 *
 * A `transact` on a context that already has one open is a savepoint: an
 * `Err` undoes only what it registered, and an `Ok` hands its undo log and
 * commit hooks to the transaction around it, so an outer rollback undoes it
 * too and nobody hears anything until the outermost commits.
 *
 * @param options.context The context to open the transaction on
 * @param options.run The body: the work, returning `Ok` to commit or `Err` to
 *   roll back
 * @returns What `run` returned, as a main `Result`
 * @throws What `run` threw, after the rollback; `seshat/AsyncBody`,
 *   `seshat/NotAResult`, `seshat/RollbackFailed`, `seshat/CommitHooksThrew` or a single commit
 *   hook's throw, as above
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Err } from "@sekhmet/enum/result";
 * import { transact, transactionContext } from "@sekhmet/seshat";
 *
 * const context = transactionContext();
 * const balance = { amount: 10 };
 *
 * const withdrawn = transact({
 * 	context,
 * 	run: (tx) => {
 * 		const before = balance.amount;
 * 		tx.onRollback(() => {
 * 			balance.amount = before;
 * 		});
 * 		balance.amount -= 25;
 * 		return Err("insufficient funds");
 * 	},
 * });
 *
 * assertEquals(withdrawn, Err("insufficient funds"));
 * assertEquals(balance.amount, 10);
 * ```
 */
export function transact<T, E>({
	context,
	run,
}: {
	readonly context: TransactionContext;
	readonly run: (tx: Transaction) => mini.Result<T, E>;
}): Result<T, E> {
	return getStructParams(context).transact(run);
}

/** Opens a transaction on `levels`, runs `run` in it, and settles it. */
function transactOn<T, E>({
	levels,
	run,
}: {
	readonly levels: Level[];
	readonly run: (tx: Transaction) => mini.Result<T, E>;
}): Result<T, E> {
	const parent = levels.at(-1);
	if (parent?.phase === "RollingBack") {
		raiseWriteDuringRollback({ operation: "transact", depth: parent.depth });
	}
	const level = openLevel(levels);

	let returned: mini.Result<T, E>;
	try {
		returned = run(level.transaction);
	} catch (thrown: unknown) {
		rollBack({ levels, level, reason: Panicked(thrown) });
		throw thrown;
	}

	const ending = endingOf(returned);
	if (ending.kind === "Refused") {
		rollBack({ levels, level, reason: Panicked(ending.panic) });
		throw ending.panic;
	}

	const { result } = ending;
	if (result.isErr()) {
		rollBack({ levels, level, reason: Aborted(result.unwrapErr()) });
		return result;
	}

	settle({ levels, level });
	if (parent === undefined) {
		runCommitHooks(level.commits);
	} else {
		handUp({ child: level, parent });
	}
	return result;
}

/** Pushes a new, empty transaction onto `levels`. */
function openLevel(levels: Level[]): Level {
	const depth = levels.length;
	const undo: Entry[] = [];
	const commits: Entry[] = [];
	const keys = new Set<object>();

	/**
	 * Panics unless this transaction is open and the innermost, and nothing
	 * on its context is rolling back.
	 */
	const assertWritable = (operation: string): void => {
		if (level.phase === "Settled") {
			raiseTransactionSettled({ operation, depth });
		}

		const innermost = levels.at(-1);
		if (innermost?.phase === "RollingBack") {
			raiseWriteDuringRollback({ operation, depth: innermost.depth });
		}
		if (levels.length - 1 !== depth) {
			raiseNotInnermost({ operation, depth, innermost: levels.length - 1 });
		}
	};

	const level: Level = {
		undo,
		commits,
		keys,
		depth,
		phase: "Open",
		transaction: {
			depth: () => depth,
			onRollback: (run) => {
				assertWritable("onRollback");
				undo.push({ run, key: undefined });
			},
			onCommit: (run) => {
				assertWritable("onCommit");
				commits.push({ run, key: undefined });
			},
			enlist: ({ key, participant }) => {
				assertWritable("enlist");
				if (keys.has(key)) return;

				// The key goes in first, so a factory that enlists it again does
				// nothing; a factory that throws gives it back
				keys.add(key);
				let enlisted: Participant;
				try {
					enlisted = participant();
				} catch (thrown: unknown) {
					keys.delete(key);
					throw thrown;
				}
				const commit = enlisted.commit;
				undo.push({ run: () => enlisted.rollback(), key });
				if (commit !== undefined) {
					commits.push({ run: () => commit.call(enlisted), key });
				}
			},
		},
	};
	levels.push(level);
	return level;
}

/**
 * Pops a transaction off `levels` once it has committed or rolled back, and
 * marks it settled, so its handle accepts nothing more.
 */
function settle({
	levels,
	level,
}: {
	readonly levels: Level[];
	readonly level: Level;
}): void {
	levels.pop();
	level.phase = "Settled";
}

/**
 * What a body's return means for its transaction: a `Result` to commit or
 * roll back with, or a panic to roll back and throw.
 */
type Ending<T, E> =
	| { readonly kind: "Returned"; readonly result: Result<T, E> }
	| { readonly kind: "Refused"; readonly panic: Panic<unknown> };
// {}

/**
 * Reads what a body returned without letting a throw escape, so the
 * transaction always settles: a thenable is refused with
 * `seshat/AsyncBody`, and anything that fails to read as a `Result` (or
 * whose `then` getter throws) with `seshat/NotAResult`.
 */
function endingOf<T, E>(returned: mini.Result<T, E>): Ending<T, E> {
	try {
		if (isThenable(returned)) {
			return { kind: "Refused", panic: asyncBodyPanic() };
		}
		const result = Result.fromMini(returned);
		// Reading the variant is what fails for a value that isn't a Result
		result.isErr();
		return { kind: "Returned", result };
	} catch (cause: unknown) {
		return { kind: "Refused", panic: notAResultPanic({ returned, cause }) };
	}
}

/** Whether a body's return is a thenable: anything with a callable `then`. */
function isThenable(value: unknown): boolean {
	if (
		(typeof value !== "object" || value === null) &&
		typeof value !== "function"
	) {
		return false;
	}
	return typeof Reflect.get(value, "then") === "function";
}

/**
 * Runs a transaction's undo log, newest entry first, while the transaction
 * is still on the stack, marked as rolling back, so a registration from an
 * entry panics. Every entry runs even if one throws; then the transaction
 * is popped and, if any entry threw, it panics with
 * `seshat/RollbackFailed`.
 */
function rollBack({
	levels,
	level,
	reason,
}: {
	readonly levels: Level[];
	readonly level: Level;
	readonly reason: RollbackReason;
}): void {
	level.phase = "RollingBack";
	const failures: unknown[] = [];
	for (let index = level.undo.length - 1; index >= 0; index--) {
		try {
			level.undo[index]?.run();
		} catch (failure: unknown) {
			failures.push(failure);
		}
	}
	settle({ levels, level });
	if (failures.length > 0) raiseRollbackFailed({ reason, failures });
}

/**
 * Runs the commit hooks of an outermost transaction, in order. Every hook
 * runs even if one throws; then one throw is rethrown unchanged, and
 * several panic as one `seshat/CommitHooksThrew`.
 */
function runCommitHooks(commits: readonly Entry[]): void {
	const thrown: unknown[] = [];
	for (const entry of commits) {
		try {
			entry.run();
		} catch (cause: unknown) {
			thrown.push(cause);
		}
	}

	// One throw keeps its identity, so a boundary still recognizes it
	const [single, ...rest] = thrown;
	if (thrown.length === 1) throw single;
	if (rest.length > 0) raiseCommitHooksThrew(thrown);
}

/**
 * Commits a savepoint into the transaction around it: its undo log and
 * commit hooks append to the parent's, still in registration order, since
 * only the innermost transaction accepts registrations. A keyed
 * participant whose key the parent already has is dropped, rollback and
 * commit both: the parent's snapshot is older, so it wins. The rest move up
 * with their keys.
 */
function handUp({
	child,
	parent,
}: {
	readonly child: Level;
	readonly parent: Level;
}): void {
	const movesUp = (entry: Entry): boolean => {
		return entry.key === undefined || !parent.keys.has(entry.key);
	};
	parent.undo.push(...child.undo.filter(movesUp));
	parent.commits.push(...child.commits.filter(movesUp));
	for (const key of child.keys) {
		parent.keys.add(key);
	}
}
