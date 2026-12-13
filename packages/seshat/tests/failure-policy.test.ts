/**
 * When participants fail: a throwing undo-log entry still lets the rest run,
 * then one `seshat/RollbackFailed` panic names why the transaction was
 * rolling back; throwing commit hooks leave the state committed; an async
 * body, a settled handle, an outer handle and a registration from an undo
 * entry each panic with their own issue. Exercises `@sekhmet/seshat` and `@sekhmet/issue`.
 */

import { Err, Ok } from "@sekhmet/enum/result";
import { Issue, readIssue } from "@sekhmet/issue/issue";
import { Panic, panic } from "@sekhmet/panic";
import {
	current,
	isCommitHooksThrewPanic,
	isRollbackFailedPanic,
	type Transaction,
	transact,
	transactionContext,
} from "@sekhmet/seshat";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";

/** Runs `work` and hands back what it threw, or `undefined` if it returned. */
function thrownBy(work: () => unknown): unknown {
	try {
		work();
	} catch (thrown: unknown) {
		return thrown;
	}
	return undefined;
}

/** The code of the issue that caused a panic, or `undefined` for anything else. */
function issueCode(thrown: unknown): string | undefined {
	if (!(thrown instanceof Panic)) return undefined;
	return readIssue(thrown.cause)?.code();
}

Deno.test("a throwing undo entry lets the rest run, then panics with the body's reason", () => {
	/** Why the body gave up. */
	const REASON = "card declined";

	// Given: a context, and a journal of the undo entries that ran
	const context = transactionContext();
	const undone: string[] = [];
	const broken = new Error("the stock service is down");

	// When: a body registers three undo entries, the middle one broken, and
	// returns Err
	const thrown = thrownBy(() => {
		return transact({
			context,
			run: (tx) => {
				tx.onRollback(() => void undone.push("release the seat"));
				tx.onRollback(() => {
					throw broken;
				});
				tx.onRollback(() => void undone.push("refund the points"));
				return Err(REASON);
			},
		});
	});

	// Then: every other entry still ran, newest first
	assertEquals(
		undone,
		["refund the points", "release the seat"],
		"the entries around the broken one should run",
	);

	// Then: one RollbackFailed panic holds the body's Err and the failure
	assert(isRollbackFailedPanic(thrown), "it should be a RollbackFailed panic");

	const { reason, failures } = Issue.fromMini(thrown.cause).value();

	assert(
		reason.isAbortedAnd((err) => err === REASON),
		"its reason should be the body's Err",
	);

	assertEquals(failures, [broken], "it should hold the failure");

	assertEquals(
		thrown.message,
		"1 undo-log entry threw while a transaction rolled back.",
		"its message should count the failures",
	);
});

Deno.test("a throwing undo entry under a panicking body names the panic as its reason", () => {
	// Given: a context
	const context = transactionContext();
	const broken = new Error("cannot restore");
	let bodyPanic: unknown;

	// When: a body registers a broken undo entry, then panics
	const thrown = thrownBy(() => {
		return transact({
			context,
			run: (tx) => {
				tx.onRollback(() => {
					throw broken;
				});
				try {
					return panic({ message: "bad row", cause: null });
				} catch (payload: unknown) {
					bodyPanic = payload;
					throw payload;
				}
			},
		});
	});

	// Then: the RollbackFailed panic holds the body's panic as its reason
	assert(isRollbackFailedPanic(thrown), "it should be a RollbackFailed panic");

	const { reason } = Issue.fromMini(thrown.cause).value();

	assert(
		reason.isPanickedAnd((payload) => payload === bodyPanic),
		"its reason should be the body's panic",
	);
});

Deno.test("throwing commit hooks leave the state committed and the rest run", async (t) => {
	await t.step("one throw is rethrown unchanged", () => {
		// Given: a context, and a saved value
		const context = transactionContext();
		const saved: string[] = [];
		const heard: string[] = [];
		const broken = new Error("the mailer is down");

		// When: a body saves, registers a broken hook and a working one, and commits
		const thrown = thrownBy(() => {
			return transact({
				context,
				run: (tx) => {
					saved.push("order 7");
					tx.onRollback(() => void saved.pop());
					tx.onCommit(() => {
						throw broken;
					});
					tx.onCommit(() => void heard.push("receipt sent"));
					return Ok(undefined);
				},
			});
		});

		// Then: the very throw comes out, the save stays, and the later hook ran
		assertStrictEquals(thrown, broken, "one throw should come out unchanged");

		assertEquals(saved, ["order 7"], "the state should stay committed");

		assertEquals(heard, ["receipt sent"], "the other hook should still run");
	});

	await t.step("several throws become one CommitHooksThrew panic", () => {
		// Given: a context
		const context = transactionContext();
		const [first, second] = [new Error("mailer"), new Error("webhook")];

		// When: two hooks throw after a commit
		const thrown = thrownBy(() => {
			return transact({
				context,
				run: (tx) => {
					tx.onCommit(() => {
						throw first;
					});
					tx.onCommit(() => {
						throw second;
					});
					return Ok(undefined);
				},
			});
		});

		// Then: one panic holds both throws, in the order the hooks ran
		assert(isCommitHooksThrewPanic(thrown), "it should be CommitHooksThrew");

		assertEquals(
			Issue.fromMini(thrown.cause).value().thrown,
			[first, second],
			"it should hold every throw in order",
		);
	});
});

Deno.test("an async body rolls back and panics with AsyncBody", () => {
	// Given: a context and a journal of undo entries
	const context = transactionContext();
	const undone: string[] = [];

	// When: a body registers an undo entry and returns a promise
	const thrown = thrownBy(() => {
		return transact({
			context,
			// @ts-expect-error a body must be synchronous: it returns a Result
			run: (tx: Transaction) => {
				tx.onRollback(() => void undone.push("undone"));
				return Promise.resolve(Ok(undefined));
			},
		});
	});

	// Then: it rolled back, and panicked with seshat/AsyncBody
	assertEquals(undone, ["undone"], "the undo log should run");

	assertEquals(
		issueCode(thrown),
		"seshat/AsyncBody",
		"it should panic with AsyncBody",
	);
});

Deno.test("a body that returns no Result rolls back and panics with NotAResult", async (t) => {
	await t.step("at the outermost transaction", () => {
		// Given: a context and a journal of undo entries
		const context = transactionContext();
		const undone: string[] = [];

		// When: a body registers an undo entry and returns nothing
		const thrown = thrownBy(() => {
			return transact({
				context,
				// @ts-expect-error a body must return a Result
				run: (tx: Transaction) => {
					tx.onRollback(() => void undone.push("undone"));
				},
			});
		});

		// Then: it rolled back, and panicked with seshat/NotAResult
		assertEquals(undone, ["undone"], "the undo log should run");

		assertEquals(
			issueCode(thrown),
			"seshat/NotAResult",
			"it should panic with NotAResult",
		);
	});

	await t.step(
		"in a savepoint, whose entries an outer abort still undoes",
		() => {
			/** What the savepoint's untyped body returns. */
			const NOT_A_RESULT = 42;

			// Given: a context and a journal of undo entries
			const context = transactionContext();
			const undone: string[] = [];

			// When: a savepoint registers an undo entry and returns a number, and
			// the outer body catches the panic and returns Err
			let inner: unknown;
			transact({
				context,
				run: () => {
					inner = thrownBy(() => {
						return transact({
							context,
							// @ts-expect-error a body must return a Result
							run: (tx: Transaction) => {
								tx.onRollback(() => void undone.push("inner undone"));
								return NOT_A_RESULT;
							},
						});
					});
					return Err("give up");
				},
			});

			// Then: the savepoint rolled back once, and panicked with NotAResult
			assertEquals(undone, ["inner undone"], "the savepoint should roll back");

			assertEquals(
				issueCode(inner),
				"seshat/NotAResult",
				"the savepoint should panic with NotAResult",
			);
		},
	);

	await t.step("when reading its then throws", () => {
		// Given: a context, a journal, and a value any read of which throws
		const context = transactionContext();
		const undone: string[] = [];
		const treacherous = new Proxy(
			{},
			{
				get: () => {
					throw new Error("no reading me");
				},
			},
		);

		// When: a body registers an undo entry and returns it
		const thrown = thrownBy(() => {
			return transact({
				context,
				// @ts-expect-error a body must return a Result
				run: (tx: Transaction) => {
					tx.onRollback(() => void undone.push("undone"));
					return treacherous;
				},
			});
		});

		// Then: it still rolled back, and panicked with NotAResult
		assertEquals(undone, ["undone"], "the undo log should run");

		assertEquals(
			issueCode(thrown),
			"seshat/NotAResult",
			"it should panic with NotAResult",
		);
	});
});

Deno.test("an outer handle used inside a savepoint panics with NotInnermost", () => {
	// Given: a context
	const context = transactionContext();

	// When: a savepoint's body registers with the outer transaction's handle
	let thrown: unknown;
	transact({
		context,
		run: (outer) => {
			thrown = thrownBy(() => {
				return transact({
					context,
					run: () => {
						outer.onRollback(() => {});
						return Ok(undefined);
					},
				});
			});
			return Ok(undefined);
		},
	});

	// Then: it panicked with seshat/NotInnermost
	assertEquals(
		issueCode(thrown),
		"seshat/NotInnermost",
		"only the innermost transaction should accept registrations",
	);
});

Deno.test("a handle used after its transaction settled panics with TransactionSettled", () => {
	// Given: the handle of a transaction that has committed
	const context = transactionContext();
	let kept: Transaction | undefined;
	transact({
		context,
		run: (tx) => {
			kept = tx;
			return Ok(undefined);
		},
	});

	// When: something registers with it afterwards
	const thrown = thrownBy(() => kept?.onCommit(() => {}));

	// Then: it panicked with seshat/TransactionSettled
	assertEquals(
		issueCode(thrown),
		"seshat/TransactionSettled",
		"a settled transaction should accept nothing",
	);
});

Deno.test("an undo entry that registers panics with WriteDuringRollback", async (t) => {
	await t.step("at the outermost transaction", () => {
		// Given: a context, and an undo entry that enlists with the transaction
		// current(context) finds
		const context = transactionContext();
		let found: number | undefined;

		// When: the body rolls back
		const thrown = thrownBy(() => {
			return transact({
				context,
				run: (tx) => {
					tx.onRollback(() => {
						const rollingBack = current(context).unwrap();
						found = rollingBack.depth();
						rollingBack.enlist({
							key: {},
							participant: () => ({ rollback: () => {} }),
						});
					});
					return Err("abandoned");
				},
			});
		});

		// Then: current found the rolling-back transaction, the enlist panicked
		// with WriteDuringRollback, and the rollback reported it
		assertEquals(found, 0, "current should find the transaction rolling back");

		assert(isRollbackFailedPanic(thrown), "the rollback should fail");

		const [failure] = Issue.fromMini(thrown.cause).value().failures;

		assertEquals(
			issueCode(failure),
			"seshat/WriteDuringRollback",
			"a registration during a rollback should panic",
		);

		assert(
			current(context).isNone(),
			"the transaction should be popped once its rollback ends",
		);
	});

	await t.step("at a savepoint, leaving the outer transaction intact", () => {
		/** What the outer transaction's commit hook records. */
		const OUTER_PUBLISH = "outer publish";

		/** What the outer transaction's later commit hook records. */
		const LATE_PUBLISH = "late publish";

		// Given: a context, an outer transaction with a commit hook, and a
		// savepoint whose undo entry registers with current(context)
		const context = transactionContext();
		const published: string[] = [];
		let inner: unknown;

		// When: the savepoint rolls back, and the outer registers again and
		// commits
		transact({
			context,
			run: (outer) => {
				outer.onCommit(() => published.push(OUTER_PUBLISH));
				inner = thrownBy(() => {
					return transact({
						context,
						run: (savepoint) => {
							savepoint.onRollback(() => {
								current(context)
									.unwrap()
									.onRollback(() => {});
							});
							return Err("abandoned");
						},
					});
				});
				outer.onCommit(() => published.push(LATE_PUBLISH));
				return Ok(undefined);
			},
		});

		// Then: the savepoint's rollback failed with WriteDuringRollback, and the
		// outer accepted the later hook and committed both
		assert(
			isRollbackFailedPanic(inner),
			"the savepoint's rollback should fail",
		);

		const [failure] = Issue.fromMini(inner.cause).value().failures;

		assertEquals(
			issueCode(failure),
			"seshat/WriteDuringRollback",
			"a registration during a savepoint's rollback should panic",
		);

		assertEquals(
			published,
			[OUTER_PUBLISH, LATE_PUBLISH],
			"the outer transaction should be uncorrupted",
		);
	});
});

Deno.test("a transact inside an undo entry panics with WriteDuringRollback", () => {
	// Given: a context, and an undo entry that opens a transaction on it
	const context = transactionContext();
	let opened = false;

	// When: the body rolls back
	const thrown = thrownBy(() => {
		return transact({
			context,
			run: (tx) => {
				tx.onRollback(() => {
					transact({
						context,
						run: () => {
							opened = true;
							return Ok(undefined);
						},
					});
				});
				return Err("abandoned");
			},
		});
	});

	// Then: the nested body never ran, and the rollback reported the panic
	assert(!opened, "no transaction should open during a rollback");

	assert(isRollbackFailedPanic(thrown), "the rollback should fail");

	const [failure] = Issue.fromMini(thrown.cause).value().failures;

	assertEquals(
		issueCode(failure),
		"seshat/WriteDuringRollback",
		"a transact during a rollback should panic",
	);
});
