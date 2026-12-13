/**
 * Settle hooks and `isRollingBack`: a settle hook runs once the outermost
 * transaction settles, committed or rolled back, after its commit hooks and
 * with the stack empty; a savepoint's hooks survive its rollback; a hook
 * may be registered while a transaction rolls back; throwing hooks follow
 * the commit hooks' rule, or replace a throw already under way; and
 * `isRollingBack` is true exactly while an undo log runs.
 */

import { Err, Ok } from "@sekhmet/enum/result";
import { Issue } from "@sekhmet/issue/issue";
import {
	assert,
	assertEquals,
	assertFalse,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import {
	isSettleHooksThrewPanic,
	type SettleHooksThrewInfo,
} from "./failures.ts";
import {
	current,
	isRollingBack,
	transact,
	transactionContext,
} from "./transaction.ts";

/** Why the aborting bodies here roll back. */
const ABORTED = "aborted";

/** Reads a `seshat/SettleHooksThrew` panic's facts; anything else is a test bug. */
function settleInfo(thrown: unknown): SettleHooksThrewInfo {
	if (!isSettleHooksThrewPanic(thrown)) {
		throw new Error("expected a seshat/SettleHooksThrew panic");
	}
	return Issue.fromMini(thrown.cause).value();
}

Deno.test("a settle hook runs after the commit hooks, once the stack is empty", () => {
	// Given: a context and a log
	const context = transactionContext();
	const ran: string[] = [];
	const empty: boolean[] = [];

	// When: a body registers a settle hook before a commit hook, and commits
	transact({
		context,
		run: (tx) => {
			tx.onSettle(() => {
				empty.push(current(context).isNone());
				ran.push("settle");
			});
			tx.onCommit(() => void ran.push("commit"));
			return Ok(undefined);
		},
	});

	// Then: the commit hook ran first, and the settle hook found no transaction
	assertEquals(ran, ["commit", "settle"], "settle hooks should run last");

	assertEquals(empty, [true], "a settle hook should run with the stack empty");
});

Deno.test("a settle hook runs after a rollback too, once the undo log has run", () => {
	// Given: a context and a log
	const context = transactionContext();
	const ran: string[] = [];

	// When: a body registers a settle hook and an undo entry, then aborts
	const out = transact({
		context,
		run: (tx) => {
			tx.onSettle(() => void ran.push("settle"));
			tx.onRollback(() => void ran.push("undo"));
			return Err(ABORTED);
		},
	});

	// Then: the undo entry ran, then the settle hook, and the Err came back
	assertEquals(
		ran,
		["undo", "settle"],
		"settle hooks should run after a rollback",
	);

	assertEquals(out, Err(ABORTED), "transact should return the body's Err");
});

Deno.test("a savepoint's settle hooks wait for the outermost, even when it rolls back", () => {
	// Given: a context and a log
	const context = transactionContext();
	const ran: string[] = [];

	// When: a savepoint registers a settle hook and aborts, and the outer commits
	transact({
		context,
		run: () => {
			transact({
				context,
				run: (inner) => {
					inner.onSettle(() => void ran.push("inner settle"));
					return Err(ABORTED);
				},
			});
			ran.push("outer body");
			return Ok(undefined);
		},
	});

	// Then: the savepoint's hook ran once the outer settled, not when the savepoint did
	assertEquals(
		ran,
		["outer body", "inner settle"],
		"a rolled-back savepoint's settle hook should move to its parent",
	);
});

Deno.test("a settle hook may be registered while a transaction rolls back", () => {
	// Given: a context and a log
	const context = transactionContext();
	const ran: string[] = [];

	// When: an undo entry registers a settle hook with the rolling-back transaction
	transact({
		context,
		run: (tx) => {
			tx.onRollback(() => {
				const rollingBack = current(context).unwrap();
				rollingBack.onSettle(() => void ran.push("deferred"));
				ran.push("undo");
			});
			return Err(ABORTED);
		},
	});

	// Then: the rollback succeeded, and the hook ran after it
	assertEquals(ran, ["undo", "deferred"], "the deferred hook should run last");
});

Deno.test("a single throwing settle hook is rethrown unchanged, after the rest ran", () => {
	// Given: a context, a failure, and a log
	const context = transactionContext();
	const failure = new Error("settle failed");
	const ran: string[] = [];

	// When: one of two settle hooks throws after a commit
	const thrown = assertThrows(
		() => {
			transact({
				context,
				run: (tx) => {
					tx.onSettle(() => {
						throw failure;
					});
					tx.onSettle(() => void ran.push("second"));
					return Ok(undefined);
				},
			});
		},
		Error,
		undefined,
		"the hook's throw should reach the caller",
	);

	// Then: it is the hook's own throw, and the other hook ran
	assertStrictEquals(thrown, failure, "one throw should be rethrown unchanged");

	assertEquals(ran, ["second"], "every settle hook should still run");
});

Deno.test("several throwing settle hooks panic as one seshat/SettleHooksThrew", () => {
	// Given: a context and two failures
	const context = transactionContext();
	const [first, second] = [new Error("first"), new Error("second")];

	// When: both hooks throw after a commit
	const thrown = assertThrows(
		() => {
			transact({
				context,
				run: (tx) => {
					tx.onSettle(() => {
						throw first;
					});
					tx.onSettle(() => {
						throw second;
					});
					return Ok(undefined);
				},
			});
		},
		Error,
		undefined,
		"the hooks' throws should reach the caller",
	);

	// Then: one panic holds both, in order, and replaced nothing
	const info = settleInfo(thrown);

	assert(
		isSettleHooksThrewPanic(thrown),
		"it should be a SettleHooksThrew panic",
	);

	assertEquals(
		info.thrown,
		[first, second],
		"it should hold both throws in order",
	);

	assert(info.replaced.isNone(), "it should replace no throw");
});

Deno.test("a settle hook that throws while the body's panic propagates replaces it, keeping it", () => {
	// Given: a context, the body's panic and a hook's failure
	const context = transactionContext();
	const [body, hook] = [new Error("body"), new Error("hook")];

	// When: the body throws, and its settle hook throws too
	const thrown = assertThrows(
		() => {
			transact({
				context,
				run: (tx) => {
					tx.onSettle(() => {
						throw hook;
					});
					throw body;
				},
			});
		},
		Error,
		undefined,
		"a throw should reach the caller",
	);

	// Then: a SettleHooksThrew panic arrived, keeping the body's panic as what it replaced
	const info = settleInfo(thrown);

	assert(
		isSettleHooksThrewPanic(thrown),
		"it should be a SettleHooksThrew panic",
	);

	assertEquals(info.thrown, [hook], "it should hold the hook's throw");

	assert(
		info.replaced.isSomeAnd((replaced) => replaced === body),
		"it should keep the body's throw it replaced",
	);
});

Deno.test("isRollingBack is true exactly while an undo log runs", () => {
	// Given: a context and a log of what isRollingBack said
	const context = transactionContext();
	const said: boolean[] = [];

	// When: it is asked in the body, in an undo entry, and in a settle hook
	transact({
		context,
		run: (tx) => {
			said.push(isRollingBack(context));
			tx.onRollback(() => void said.push(isRollingBack(context)));
			tx.onSettle(() => void said.push(isRollingBack(context)));
			return Err(ABORTED);
		},
	});

	// Then: only the undo entry saw a rollback under way
	assertEquals(said, [false, true, false], "only the undo entry should see it");

	assertFalse(isRollingBack(context), "nothing should be rolling back after");
});
