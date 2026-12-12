/**
 * A fallible source end to end: a CSV importer. A reader parses each line
 * into a `Result`, so the stream it feeds is a
 * `channel<Result<Row, RowError>>`, and the importer reads it through
 * `failFast()`: every good row passes on as a bare `Row`, and the first bad
 * row ends the import with `Ended(Ok(Err(error)))`. The import's progress
 * line matches every level of the end exhaustively with the one free
 * `match`: the `Outcome` (did anything panic?), the `Result` (did a row
 * fail?) and the `Ending` (did the file end, or was the import closed, and
 * by whom?). A stream that can't fail has no `Err` level to match.
 *
 * Failing fast is the reader's view, not the source's: the source stays
 * open and takes every send, so the parser learns the import stopped by
 * asking its sender's audience, which the ended view has left (R13).
 *
 * Exercises `@sekhmet/nun`'s `failFast`, `Signal`, `Ending`,
 * `SubscriptionStatus` and `meta.audience()`, with `@sekhmet/enum`'s
 * `match` and `Result`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Err, Ok, type Result } from "@sekhmet/enum/result";
import {
	channel,
	type Ending,
	type Receiver,
	type Sender,
	type Signal,
} from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import type { Outcome } from "@sekhmet/panic/outcome";
import { assert, assertEquals } from "@std/assert";

/** One imported row: a customer and what they owe, in cents. */
interface Row {
	readonly customer: string;
	readonly cents: number;
}

/** Why a line couldn't become a row: expected, so typed. */
type RowError =
	| { readonly kind: "columns"; readonly line: number; readonly found: number }
	| { readonly kind: "amount"; readonly line: number; readonly text: string };
// {}

/** A file whose every line parses. */
const GOOD_FILE: readonly string[] = ["ada,1250", "bob,300", "cyd,75"];

/** A file whose third line has an amount that isn't a number. */
const BAD_AMOUNT_FILE: readonly string[] = ["ada,1250", "bob,300", "cyd,lots"];

/** Parses one line of the file, numbered from 1. */
function parseLine({
	line,
	text,
}: {
	readonly line: number;
	readonly text: string;
}): Result<Row, RowError> {
	const columns = text.split(",");
	const [customer, amount] = columns;
	if (columns.length !== 2 || customer === undefined || amount === undefined) {
		return Err({ kind: "columns", line, found: columns.length });
	}
	const cents = Number(amount);
	if (!Number.isInteger(cents)) {
		return Err({ kind: "amount", line, text: amount });
	}
	return Ok({ customer, cents });
}

/**
 * Reads a file into the parser's sender, line by line, then finishes,
 * keeping whether each send was taken.
 */
function readFile({
	parsed,
	lines,
}: {
	readonly parsed: Sender<Result<Row, RowError>>;
	readonly lines: readonly string[];
}): readonly boolean[] {
	const taken = lines.map((text, index) => {
		return parsed.send(parseLine({ line: index + 1, text })).isOk();
	});
	parsed.done();
	return taken;
}

/** How the progress line words a row error. */
function describeRowError(error: RowError): string {
	switch (error.kind) {
		case "columns": {
			return `line ${error.line}: ${error.found} columns`;
		}
		case "amount": {
			return `line ${error.line}: "${error.text}" is not an amount`;
		}
	}
}

/**
 * How the progress line words the import's end: four levels, each matched
 * exhaustively.
 */
function describeEnd(outcome: Outcome<Result<Ending, RowError>>): string {
	return core.match(outcome)({
		Panicked: () => "importer bug",
		Ok: (end) => {
			return core.match(end)({
				Err: (error) => `failed at ${describeRowError(error)}`,
				Ok: (ending) => {
					return core.match(ending)({
						Done: () => "imported",
						Closed: ({ by }) => `cancelled by ${by}`,
					});
				},
			});
		},
	});
}

/** The progress line for one signal of the import. */
function progress(signal: Signal<Row, Result<Ending, RowError>>): string {
	return core.match(signal)({
		Next: ({ customer, cents }) => `${customer} owes ${cents}`,
		Ended: describeEnd,
	});
}

/** Subscribes a progress view to the import, recording each line it shows. */
function showProgress(rows: Receiver<Row, Result<Ending, RowError>>): {
	readonly shown: string[];
	readonly status: () => string;
} {
	const shown: string[] = [];
	const subscription = rows.subscribe((signal) => {
		shown.push(progress(signal));
	});
	return {
		shown,
		status: () => {
			return core.match(subscription.status())({
				Active: () => "importing",
				Ended: describeEnd,
				Unsubscribed: () => "detached",
			});
		},
	};
}

Deno.test("a file that parses imports every row, then ends with the file", () => {
	// Given: a parser's stream of Results, read fail-fast by a progress view
	const parser = channel<Result<Row, RowError>>({
		panics: definePanicRuntime(),
	});
	const view = showProgress(parser.receiver.failFast());

	// When: a good file is read
	readFile({ parsed: parser.sender, lines: GOOD_FILE });

	// Then: every row showed, then the end, matched down to Done
	assertEquals(
		view.shown,
		["ada owes 1250", "bob owes 300", "cyd owes 75", "imported"],
		"every row should show, then the end",
	);

	assertEquals(
		view.status(),
		"imported",
		"the status should read the same end as the last signal",
	);
});

Deno.test("the first bad row ends the import with its typed error", () => {
	// Given: a parser's stream read fail-fast by a progress view
	const parser = channel<Result<Row, RowError>>({
		panics: definePanicRuntime(),
	});
	const view = showProgress(parser.receiver.failFast());

	// When: a file whose third line has a bad amount is read
	readFile({ parsed: parser.sender, lines: BAD_AMOUNT_FILE });

	// Then: the good rows showed, then the end held the row's error, Ok
	// outside (nothing panicked) and Err inside
	assertEquals(
		view.shown,
		[
			"ada owes 1250",
			"bob owes 300",
			'failed at line 3: "lots" is not an amount',
		],
		"the rows before the bad one should show, then the error",
	);
});

Deno.test("failing fast is the reader's view: the parser's sends are still taken", () => {
	// Given: a parser's stream, read fail-fast
	const parser = channel<Result<Row, RowError>>({
		panics: definePanicRuntime(),
	});
	const view = showProgress(parser.receiver.failFast());

	// When: a bad line comes first, then two good ones
	const taken = readFile({
		parsed: parser.sender,
		lines: ["cyd;lots", ...GOOD_FILE.slice(0, 2)],
	});

	// Then: the view ended at the first line, but the source never ended, so
	// every send was taken; the parser can tell its reader stopped only from
	// its audience, which the ended view has left
	assertEquals(
		view.shown,
		["failed at line 1: 1 columns"],
		"the view should end at the first bad line",
	);

	assertEquals(
		taken,
		[true, true, true],
		"the source should take every send, since only the view failed fast",
	);

	assertEquals(
		parser.sender.meta.audience().observers(),
		0,
		"the ended view should have left the parser's audience",
	);
});

Deno.test("the end reads with main methods too: status, outcome, result, ending", () => {
	// Given: a fail-fast import with a subscription kept
	const parser = channel<Result<Row, RowError>>({
		panics: definePanicRuntime(),
	});
	const subscription = parser.receiver.failFast().subscribe(() => {});

	// When: a line with the wrong number of columns is read
	readFile({ parsed: parser.sender, lines: ["ada,1250,extra"] });

	// Then: each level unwraps to the next with main methods, down to the
	// typed error
	const error = subscription.status().unwrapEnded().unwrap().unwrapErr();

	assertEquals(
		error,
		{ kind: "columns", line: 1, found: 3 },
		"the status should hold the row's error under Ended(Ok(Err))",
	);
});

Deno.test("the importer cancelling the import is a clean end, not a failure", () => {
	// Given: a fail-fast import with a progress view
	const parser = channel<Result<Row, RowError>>({
		panics: definePanicRuntime(),
	});
	const rows = parser.receiver.failFast();
	const view = showProgress(rows);

	// When: one row arrives, then the user cancels the import, closing the
	// fail-fast view, then the parser sends another row
	parser.sender.send(parseLine({ line: 1, text: "ada,1250" }));
	rows.close();
	const late = parser.sender.send(parseLine({ line: 2, text: "bob,300" }));

	// Then: the view ended Ok(Ok(Closed)), by the receiver, and the source,
	// which wasn't closed, still took the late row
	assertEquals(
		view.shown,
		["ada owes 1250", "cancelled by receiver"],
		"closing the fail-fast view should end it, by the receiver",
	);

	assert(late.isOk(), "the source itself should still be open");
});
