/**
 * The laws of `transact`: `Ok` commits and fires the commit hooks once the
 * stack is empty, `Err` runs the undo log backwards and drops the hooks, a
 * throw rolls back and propagates untouched, and `current` finds the
 * innermost open transaction.
 */

import { Err, Ok } from "@sekhmet/enum/result";
import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { current, transact, transactionContext } from "./transaction.ts";

/** A log of what ran, in the order it ran. */
function journal(): {
	readonly ran: string[];
	readonly note: (entry: string) => () => void;
} {
	const ran: string[] = [];
	return {
		ran,
		note: (entry) => {
			return () => void ran.push(entry);
		},
	};
}

Deno.test("an Ok body commits: its hooks run in order, its undo log never", () => {
	/** What the body returns. */
	const VALUE = 42;

	// Given: a context and a journal
	const context = transactionContext();
	const { ran, note } = journal();

	// When: a body registers undo entries and commit hooks, then returns Ok
	const result = transact({
		context,
		run: (tx) => {
			tx.onRollback(note("undo first"));
			tx.onCommit(note("publish first"));
			tx.onCommit(note("publish second"));
			tx.onRollback(note("undo second"));
			return Ok(VALUE);
		},
	});

	// Then: transact hands back the Ok, and only the commit hooks ran, in order
	assertEquals(result, Ok(VALUE), "transact should return the body's Ok");

	assertEquals(
		ran,
		["publish first", "publish second"],
		"commit hooks should run in registration order, undo entries not at all",
	);
});

Deno.test("an Err body rolls back: its undo log runs backwards, its hooks never", () => {
	/** Why the body gave up. */
	const REASON = "no room";

	// Given: a context and a journal
	const context = transactionContext();
	const { ran, note } = journal();

	// When: a body registers undo entries and a commit hook, then returns Err
	const result = transact({
		context,
		run: (tx) => {
			tx.onRollback(note("undo first"));
			tx.onCommit(note("publish"));
			tx.onRollback(note("undo second"));
			return Err(REASON);
		},
	});

	// Then: transact hands back the Err, and the undo log ran newest first
	assertEquals(result, Err(REASON), "transact should return the body's Err");

	assertEquals(
		ran,
		["undo second", "undo first"],
		"undo entries should run in reverse, commit hooks not at all",
	);
});

Deno.test("a throwing body rolls back and its payload propagates untouched", () => {
	// Given: a context, a journal and a payload to throw
	const context = transactionContext();
	const { ran, note } = journal();
	const payload = new Error("disk on fire");

	// When: a body registers an undo entry, then throws
	let caught: unknown;
	try {
		transact({
			context,
			run: (tx) => {
				tx.onRollback(note("undo"));
				tx.onCommit(note("publish"));
				throw payload;
			},
		});
	} catch (thrown: unknown) {
		caught = thrown;
	}

	// Then: the very payload comes out, after the undo entry ran
	assertStrictEquals(caught, payload, "the same payload should be rethrown");

	assertEquals(ran, ["undo"], "the undo log should run, the hooks never");
});

Deno.test("current finds the innermost open transaction, and None outside one", () => {
	// Given: a context with no transaction open
	const context = transactionContext();

	// Then: current finds nothing
	assert(current(context).isNone(), "current should be None outside");

	// When: a transaction and a savepoint inside it are open
	transact({
		context,
		run: (outer) => {
			assert(
				current(context).isSomeAnd((tx) => tx === outer),
				"current should find the outer transaction in its body",
			);

			return transact({
				context,
				run: (inner) => {
					// Then: current finds the savepoint, one level deeper
					assert(
						current(context).isSomeAnd((tx) => tx === inner),
						"current should find the innermost transaction",
					);

					assertEquals(
						[outer.depth(), inner.depth()],
						[0, 1],
						"the outermost should be depth 0 and its savepoint depth 1",
					);

					return Ok(undefined);
				},
			});
		},
	});

	// Then: once both settle, current finds nothing again
	assert(current(context).isNone(), "current should be None afterwards");
});

Deno.test("commit hooks run once the stack is empty", () => {
	// Given: a context
	const context = transactionContext();
	const seen: boolean[] = [];

	// When: a commit hook checks for an open transaction as it runs
	transact({
		context,
		run: (tx) => {
			tx.onCommit(() => void seen.push(current(context).isNone()));
			return Ok(undefined);
		},
	});

	// Then: none was open, so a write in a hook is outside any transaction
	assertEquals(seen, [true], "the hook should run with no transaction open");
});

Deno.test("contexts are independent", () => {
	// Given: two contexts
	const first = transactionContext();
	const second = transactionContext();

	// When: a transaction is open on the first
	transact({
		context: first,
		run: () => {
			// Then: the second has none
			assert(current(second).isNone(), "the other context should be idle");

			return Ok(undefined);
		},
	});
});

Deno.test("enlist calls a key's factory once per transaction", () => {
	// Given: a context, a journal and a key
	const context = transactionContext();
	const { ran, note } = journal();
	const key = {};
	let made = 0;

	// When: a body enlists the same key three times, then rolls back
	transact({
		context,
		run: (tx) => {
			for (let time = 0; time < 3; time++) {
				tx.enlist({
					key,
					participant: () => {
						made += 1;
						return { rollback: note(`restore ${made}`) };
					},
				});
			}
			return Err("undo it");
		},
	});

	// Then: one participant was made, and its rollback ran once
	assertEquals(made, 1, "the factory should run once for the key");

	assertEquals(ran, ["restore 1"], "its rollback should run once");
});

Deno.test("a keyed participant's rollback keeps its place in the undo log", () => {
	// Given: a context and a journal
	const context = transactionContext();
	const { ran, note } = journal();

	// When: an undo entry, a keyed participant and another undo entry register,
	// then the body rolls back
	transact({
		context,
		run: (tx) => {
			tx.onRollback(note("first"));
			tx.enlist({ key: tx, participant: () => ({ rollback: note("keyed") }) });
			tx.onRollback(note("last"));
			return Err("undo it");
		},
	});

	// Then: they ran newest first, the keyed one where it enlisted
	assertEquals(
		ran,
		["last", "keyed", "first"],
		"a participant's rollback should run in its registration position",
	);
});

Deno.test("a savepoint's participant for a key its parent has is dropped on commit", () => {
	// Given: a context, a journal and a key
	const context = transactionContext();
	const { ran, note } = journal();
	const key = {};

	// When: the outer and a committed savepoint both enlist the key, and the
	// outer then rolls back
	transact({
		context,
		run: (outer) => {
			outer.enlist({
				key,
				participant: () => ({
					rollback: note("outer restore"),
					commit: note("outer publish"),
				}),
			});
			transact({
				context,
				run: (inner) => {
					inner.enlist({
						key,
						participant: () => ({
							rollback: note("inner restore"),
							commit: note("inner publish"),
						}),
					});
					return Ok(undefined);
				},
			});
			return Err("undo it");
		},
	});

	// Then: only the parent's participant rolled back
	assertEquals(
		ran,
		["outer restore"],
		"the parent's participant should win the key",
	);
});

Deno.test("a savepoint's participant for a new key moves up and runs with the outermost", () => {
	// Given: a context, a journal and a key
	const context = transactionContext();
	const { ran, note } = journal();
	const key = {};

	// When: only a committed savepoint enlists the key, then the outer enlists
	// it again and commits
	transact({
		context,
		run: (outer) => {
			transact({
				context,
				run: (inner) => {
					inner.enlist({
						key,
						participant: () => ({
							rollback: note("inner restore"),
							commit: note("inner publish"),
						}),
					});
					return Ok(undefined);
				},
			});
			outer.enlist({
				key,
				participant: () => ({
					rollback: note("outer restore"),
					commit: note("outer publish"),
				}),
			});
			return Ok(undefined);
		},
	});

	// Then: the savepoint's participant moved up, so the outer's enlist did nothing
	assertEquals(ran, ["inner publish"], "the moved-up participant should run");
});

Deno.test("a savepoint's commit hook for a key its parent has is dropped on commit", () => {
	// Given: a context, a journal and a key
	const context = transactionContext();
	const { ran, note } = journal();
	const key = {};

	// When: the outer and a committed savepoint both enlist the key, and the
	// outer then commits
	transact({
		context,
		run: (outer) => {
			outer.enlist({
				key,
				participant: () => ({
					rollback: note("outer restore"),
					commit: note("outer publish"),
				}),
			});
			transact({
				context,
				run: (inner) => {
					inner.enlist({
						key,
						participant: () => ({
							rollback: note("inner restore"),
							commit: note("inner publish"),
						}),
					});
					return Ok(undefined);
				},
			});
			return Ok(undefined);
		},
	});

	// Then: only the parent's participant published
	assertEquals(
		ran,
		["outer publish"],
		"the parent's participant should win the key",
	);
});

Deno.test("a savepoint's participant that moved up rolls back with the outermost", () => {
	// Given: a context, a journal and a key
	const context = transactionContext();
	const { ran, note } = journal();
	const key = {};

	// When: only a committed savepoint enlists the key, and the outer rolls back
	transact({
		context,
		run: () => {
			transact({
				context,
				run: (inner) => {
					inner.enlist({
						key,
						participant: () => ({
							rollback: note("inner restore"),
							commit: note("inner publish"),
						}),
					});
					return Ok(undefined);
				},
			});
			return Err("undo it");
		},
	});

	// Then: the moved-up participant restored, and never published
	assertEquals(
		ran,
		["inner restore"],
		"the moved-up participant should roll back with the outermost",
	);
});

Deno.test("a factory that enlists its own key again registers once", () => {
	// Given: a context, a journal and a key
	const context = transactionContext();
	const { ran, note } = journal();
	const key = {};
	let made = 0;

	// When: the key's factory enlists the same key while it runs, and the body
	// rolls back
	transact({
		context,
		run: (tx) => {
			const enlist = (): void => {
				tx.enlist({
					key,
					participant: () => {
						made += 1;
						enlist();
						return { rollback: note(`restore ${made}`) };
					},
				});
			};
			enlist();
			return Err("undo it");
		},
	});

	// Then: the factory ran once, and one rollback ran
	assertEquals(made, 1, "the re-entrant enlist should do nothing");

	assertEquals(ran, ["restore 1"], "one rollback should be registered");
});

Deno.test("a factory that throws leaves its key free to enlist again", () => {
	// Given: a context, a journal and a key
	const context = transactionContext();
	const { ran, note } = journal();
	const key = {};
	const broken = new Error("no snapshot");

	// When: the key's factory throws once, then a later enlist of the key
	// succeeds, and the body rolls back
	let caught: unknown;
	transact({
		context,
		run: (tx) => {
			try {
				tx.enlist({
					key,
					participant: () => {
						throw broken;
					},
				});
			} catch (thrown: unknown) {
				caught = thrown;
			}
			tx.enlist({ key, participant: () => ({ rollback: note("restore") }) });
			return Err("undo it");
		},
	});

	// Then: the throw reached the body, and the later participant rolled back
	assertStrictEquals(caught, broken, "the factory's throw should propagate");

	assertEquals(ran, ["restore"], "the key should enlist again after a throw");
});
