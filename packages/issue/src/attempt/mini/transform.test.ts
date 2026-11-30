import { assertEquals, assertStrictEquals } from "@std/assert";
import {
	AlreadyHandled,
	type Attempt,
	Failed,
	Handled,
	Panicked,
} from "./core.ts";
import { inspect, inspectFailed, map, mapFailed } from "./transform.ts";

Deno.test("map() maps the residue and keeps the variant", () => {
	// Given: one attempt of each variant
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	/** The error the failed recovery reported. */
	const OFFLINE = "offline";

	/** The factor the mapping scales each residue by. */
	const SCALE = 10;

	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(EARLIER),
		Handled(REPAIRED),
		Failed(OFFLINE),
	];

	// When: mapping the residue
	const mapped = attempts.map((attempt) => {
		return map(attempt, (n) => n * SCALE);
	});

	// Then: handled residues are mapped in their own variant; Failed passes
	assertEquals(
		mapped,
		[
			AlreadyHandled(EARLIER * SCALE),
			Handled(REPAIRED * SCALE),
			Failed(OFFLINE),
		],
		"map should map both handled residues in place and pass Failed through",
	);
});

Deno.test("mapFailed() maps the error and passes handled attempts through", () => {
	// Given: one attempt of each variant
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	/** The error the failed recovery reported. */
	const OFFLINE = "offline";

	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(EARLIER),
		Handled(REPAIRED),
		Failed(OFFLINE),
	];

	// When: mapping the error
	const mapped = attempts.map((attempt) => {
		return mapFailed(attempt, (e) => e.length);
	});

	// Then: only Failed changes
	assertEquals(
		mapped,
		[AlreadyHandled(EARLIER), Handled(REPAIRED), Failed(OFFLINE.length)],
		"mapFailed should map only a Failed attempt's error",
	);
});

Deno.test("inspect() sees the residue of both handled variants and returns self", () => {
	// Given: one attempt of each variant, and a log
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	const already: Attempt<number, string> = AlreadyHandled(EARLIER);
	const failed: Attempt<number, string> = Failed("offline");
	const seen: number[] = [];

	// When: inspecting each
	const returned = [already, Handled(REPAIRED), failed].map((attempt) => {
		return inspect(attempt, (n) => seen.push(n));
	});

	// Then: it saw both residues, and each attempt came back itself
	assertEquals(
		seen,
		[EARLIER, REPAIRED],
		"inspect should see the residue of both handled variants",
	);

	assertStrictEquals(
		returned[0],
		already,
		"inspect should return a handled attempt itself",
	);

	assertStrictEquals(
		returned[2],
		failed,
		"inspect should return a Failed attempt itself",
	);
});

Deno.test("inspectFailed() sees the error of Failed only and returns self", () => {
	// Given: one attempt of each variant, and a log
	/** The error the failed recovery reported. */
	const OFFLINE = "offline";

	const handled: Attempt<number, string> = Handled(2);
	const seen: string[] = [];

	// When: inspecting each one's error
	const returned = [AlreadyHandled(1), handled, Failed(OFFLINE)].map(
		(attempt: Attempt<number, string>) => {
			return inspectFailed(attempt, (e) => seen.push(e));
		},
	);

	// Then: it saw the one error, and each attempt came back itself
	assertEquals(
		seen,
		[OFFLINE],
		"inspectFailed should see the error of a Failed attempt only",
	);

	assertStrictEquals(
		returned[1],
		handled,
		"inspectFailed should return a handled attempt itself",
	);
});

Deno.test("map(), mapFailed() and the inspectors leave a Panicked attempt alone", () => {
	// Given: a panicked attempt, and counting steps
	const bug = new Error("bad cache");
	const broken: Attempt<number, string> = Panicked(bug);
	let calls = 0;
	const count = (): void => {
		calls += 1;
	};

	// When: each transform is applied
	const mapped = map(broken, (port) => {
		count();
		return port + 1;
	});
	const mappedErr = mapFailed(broken, (error) => {
		count();
		return error.length;
	});

	// Then: each is still Panicked with the payload, and no step ran
	assertEquals(
		mapped,
		Panicked(bug),
		"map should pass a Panicked attempt through with its payload",
	);

	assertEquals(
		mappedErr,
		Panicked(bug),
		"mapFailed should pass a Panicked attempt through with its payload",
	);

	assertStrictEquals(
		inspect(broken, count),
		broken,
		"inspect should return a Panicked attempt itself",
	);

	assertStrictEquals(
		inspectFailed(broken, count),
		broken,
		"inspectFailed should return a Panicked attempt itself",
	);

	assertEquals(calls, 0, "no step should run on a Panicked attempt");
});
