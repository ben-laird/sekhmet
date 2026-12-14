/**
 * A dashboard keeps its report warm. The report is an `eagerMemo`: it
 * computes at each change though nothing reads it until someone opens the
 * dashboard, so the read is instant. It is owned, and its node in nun's
 * event graph shows it: it listens to its source while its owner lives,
 * whoever reads it, and lets go when the owner ends. Made inside a session
 * effect's run, it is replaced by the session's next run, which runs first,
 * so a logout never makes it compute on the data the logout cleared.
 *
 * Exercises `@sekhmet/atum`'s `realm`, `signal`, `eagerMemo`, `effect`,
 * `root` and `batch`.
 */

import {
	batch,
	eagerMemo,
	effect,
	realm,
	root,
	type SignalReader,
	signal,
} from "@sekhmet/atum";
import { definePanicRuntime } from "@sekhmet/panic";
import { assertEquals } from "@std/assert";

/** The sales the dashboard starts with. */
const SALES: readonly number[] = [120, 80];

/** A sale made later. */
const LATE_SALE = 50;

/** How many computations read a cell now: its node's listeners in nun's graph. */
function listening(reader: SignalReader<unknown>): number {
	return reader.meta.node().listeners().length;
}

Deno.test("a warm report computes per sale before anyone opens it", () => {
	// Given: a report kept warm by a root, and nobody reading it
	const world = realm({ panics: definePanicRuntime() });
	const sales = signal<readonly number[]>({
		realm: world,
		initial: SALES,
		label: "sales",
	});
	const computed: number[] = [];
	const dashboard = root({
		realm: world,
		run: () => {
			return eagerMemo({
				realm: world,
				label: "report",
				compute: () => {
					const total = sales.reader.get().reduce((sum, n) => sum + n, 0);
					computed.push(total);
					return total;
				},
			});
		},
	});
	const report = dashboard.value;

	// When: a sale comes in, then someone opens the dashboard
	sales.writer.update((list) => [...list, LATE_SALE]);
	const beforeOpen = [...computed];
	const opened = report.get();

	// Then: it computed for the sale before the read, and the read used it
	assertEquals(beforeOpen, [200, 250], "it should compute per sale, unread");

	assertEquals(opened, 250, "the read should see the warm total");

	assertEquals(computed.length, 2, "the read should not compute again");

	assertEquals(listening(sales.reader), 1, "it should listen while owned");

	assertEquals(listening(report), 0, "nothing reads the report itself");
});

Deno.test("a warm report keeps listening when its readers go, until its owner ends", () => {
	// Given: a warm report, and a viewer effect in its own root
	const world = realm({ panics: definePanicRuntime() });
	const sales = signal<readonly number[]>({ realm: world, initial: SALES });
	const dashboard = root({
		realm: world,
		run: () => {
			return eagerMemo({
				realm: world,
				compute: () => sales.reader.get().length,
			});
		},
	});
	const viewed: number[] = [];
	const viewer = root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => void viewed.push(dashboard.value.get()),
			});
		},
	});
	const whileViewed = [listening(sales.reader), listening(dashboard.value)];

	// When: the viewer closes, then the dashboard's owner ends
	viewer.lifetime.end();
	const afterViewer = [listening(sales.reader), listening(dashboard.value)];
	dashboard.lifetime.end();
	const afterOwner = listening(sales.reader);

	// Then: it listened through the viewer's exit, and let go with its owner
	assertEquals(whileViewed, [1, 1], "the report and its viewer should listen");

	assertEquals(afterViewer, [1, 0], "the report should outlive its viewer");

	assertEquals(afterOwner, 0, "its owner's end should let go of the source");

	assertEquals(viewed, [SALES.length], "the viewer saw the count once");
});

Deno.test("a logout never computes the report its session owned on cleared data", () => {
	// Given: a session effect that keeps a report warm while logged in
	const world = realm({ panics: definePanicRuntime() });
	const sales = signal<readonly number[]>({ realm: world, initial: SALES });
	const loggedIn = signal({ realm: world, initial: true });
	const reports: number[] = [];
	root({
		realm: world,
		run: () => {
			effect({
				realm: world,
				run: () => {
					if (!loggedIn.reader.get()) return;
					eagerMemo({
						realm: world,
						compute: () => {
							const total = sales.reader.get().reduce((sum, n) => sum + n, 0);
							reports.push(total);
							return total;
						},
					});
				},
			});
		},
	});

	// When: one batch clears the sales, then logs out
	batch({
		realm: world,
		run: () => {
			sales.writer.set([]);
			loggedIn.writer.set(false);
		},
	});

	// Then: the session ran first and disposed the report, which never computed the empty total
	assertEquals(reports, [200], "the report should not compute for the logout");

	assertEquals(listening(sales.reader), 0, "the disposed report let go");
});
