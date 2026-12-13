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
import { getStructParams, Struct } from "@sekhmet/primordials/struct";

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
}

/**
 * One entry of a transaction's undo log or commit list. Kept in a record so
 * entries can move between levels.
 */
interface Entry {
	/** What the entry does when it runs. */
	readonly run: () => void;
}

/** One open transaction: its handle and what it has registered. */
interface Level {
	/** The handle its body and its participants register with. */
	readonly transaction: Transaction;
	/** Its undo log, in registration order; a rollback runs it backwards. */
	readonly undo: Entry[];
	/** Its commit hooks, in registration order. */
	readonly commits: Entry[];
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
 * @throws What `run` threw, after the rollback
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
	const level = openLevel(levels);

	let returned: mini.Result<T, E>;
	try {
		returned = run(level.transaction);
	} catch (thrown: unknown) {
		levels.pop();
		rollBack(level);
		throw thrown;
	}
	levels.pop();

	const result = Result.fromMini(returned);
	if (result.isErr()) {
		rollBack(level);
	} else if (parent === undefined) {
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

	const level: Level = {
		undo,
		commits,
		transaction: {
			depth: () => depth,
			onRollback: (run) => {
				undo.push({ run });
			},
			onCommit: (run) => {
				commits.push({ run });
			},
		},
	};
	levels.push(level);
	return level;
}

/** Runs a transaction's undo log, newest entry first. */
function rollBack(level: Level): void {
	for (let index = level.undo.length - 1; index >= 0; index--) {
		level.undo[index]?.run();
	}
}

/** Runs the commit hooks of an outermost transaction, in order. */
function runCommitHooks(commits: readonly Entry[]): void {
	for (const entry of commits) {
		entry.run();
	}
}

/**
 * Commits a savepoint into the transaction around it: its undo log and
 * commit hooks append to the parent's, still in registration order, since
 * only the innermost transaction accepts registrations.
 */
function handUp({
	child,
	parent,
}: {
	readonly child: Level;
	readonly parent: Level;
}): void {
	parent.undo.push(...child.undo);
	parent.commits.push(...child.commits);
}
