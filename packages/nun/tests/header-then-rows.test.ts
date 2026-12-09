/**
 * Reading a header, then handing the rest on: an importer reads a CSV
 * upload's lines from a receiver. It reads the first line with one loop to
 * learn the columns, breaks, and hands the same iterator to a row parser,
 * which reads the rows with a loop of its own.
 *
 * - **`preventCancel` makes the iterator resumable:** a `break` pauses it
 *   instead of finishing it. The subscription stays, the lines that arrive
 *   meanwhile wait in its buffer, and the parser's loop resumes where the
 *   header's stopped, with nothing dropped.
 * - **Giving up:** an importer that rejects the header never resumes; it
 *   closes the view it reads, which ends the paused iterator's subscription,
 *   so nothing keeps buffering, and `ended` says the reader closed.
 *
 * Exercises `@sekhmet/nun`'s `values({ preventCancel })`, its `ended`, and
 * `meta.audience().observers()`.
 */

import { channel, type Sender } from "@sekhmet/nun";
import { definePanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** The header line of an upload the importer accepts. */
const HEADER = "name,email";

/** An upload's rows, after its header. */
const ROWS: readonly string[] = [
	"ada,ada@example.com",
	"alan,alan@example.com",
];

/** A row the parser can read: one value per column. */
type Row = Readonly<Record<string, string>>;

/** Reads the first line as the header, then breaks: the loop is paused. */
async function readHeader(
	lines: AsyncIterable<string, undefined>,
): Promise<string[]> {
	for await (const line of lines) {
		return line.split(",");
	}
	return [];
}

/** Reads every remaining line as a row of the given columns. */
async function readRows({
	lines,
	columns,
}: {
	readonly lines: AsyncIterable<string, undefined>;
	readonly columns: readonly string[];
}): Promise<Row[]> {
	const rows: Row[] = [];
	for await (const line of lines) {
		const cells = line.split(",");
		rows.push(
			Object.fromEntries(columns.map((column, i) => [column, cells[i] ?? ""])),
		);
	}
	return rows;
}

/** Uploads lines, each on its own microtask, then finishes the upload. */
async function upload({
	file,
	lines,
}: {
	readonly file: Sender<string>;
	readonly lines: readonly string[];
}): Promise<void> {
	for (const line of lines) {
		await Promise.resolve();
		file.send(line);
	}
	file.done();
}

Deno.test("the importer reads the header, then the parser resumes the same iterator for the rows", async () => {
	// Given: an upload, and the importer's resumable iterator over its lines
	const file = channel<string>({ panics: definePanicRuntime() });
	const lines = file.receiver.values({ preventCancel: true });

	// When: the header and the first row arrive before the importer reads,
	// it reads the header, and the last row and the end arrive while its
	// iterator is paused, before the parser resumes it
	const [firstRow, ...laterRows] = ROWS;

	assert(firstRow !== undefined, "the upload should have a first row");
	file.sender.send(HEADER);
	file.sender.send(firstRow);
	const columns = await readHeader(lines);
	const listening = file.receiver.meta.audience().observers();
	await upload({ file: file.sender, lines: laterRows });
	const rows = await readRows({ lines, columns });

	// Then: the header named the columns, the parser read every row, none
	// dropped, the paused iterator kept listening, and ended holds the Done
	assertEquals(
		columns,
		["name", "email"],
		"the header should name the columns",
	);

	assertEquals(
		rows.map((row) => row.name),
		["ada", "alan"],
		"the parser should read every row after the header",
	);

	assertEquals(listening, 1, "the paused iterator should still be listening");

	assert(
		(await lines.ended.wait()).unwrap().isDone(),
		"ended should say the upload finished",
	);
});

Deno.test("an importer that rejects the header gives the paused iterator up by closing its view", async () => {
	/** A header the importer doesn't accept. */
	const WRONG_HEADER = "id,phone";

	// Given: an upload with the wrong header, read through a view of the
	// importer's own, with a resumable iterator
	const file = channel<string>({ panics: definePanicRuntime() });
	const view = file.receiver.map((line) => line.trim());
	const lines = view.values({ preventCancel: true });
	file.sender.send(WRONG_HEADER);
	const columns = await readHeader(lines);

	// When: it rejects the header and closes its view, and the upload goes on
	view.close();
	await upload({ file: file.sender, lines: ROWS });
	const resumed = await readRows({ lines, columns });

	// Then: nothing listens any more, so nothing buffered the rows (a loop
	// over the iterator reads none), and ended says the reader closed
	assertEquals(columns, ["id", "phone"], "the importer should read the header");

	assertEquals(resumed, [], "a given-up iterator should have buffered nothing");

	assertEquals(
		file.receiver.meta.audience().observers(),
		0,
		"the closed view should stop listening to the upload",
	);

	assert(
		(await lines.ended.wait())
			.unwrap()
			.isClosedAnd(({ by }) => by === "receiver"),
		"ended should say the reader closed",
	);
});
