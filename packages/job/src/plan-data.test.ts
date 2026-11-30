import { defineJobs, type Need } from "@sekhmet/job";
import { getStructParams } from "@sekhmet/primordials/struct";
import { assert, assertEquals } from "@std/assert";
import { collectNeeds, isPlainRecord, resolveNeeds } from "@/src/plan-data.ts";

const { job } = defineJobs((_meta: null) => ({}));
const a = job({ name: "a", run: () => 1 });
const b = job({ name: "b", run: () => 2 });

/** Builds needs on a and b, as a plan would. */
function needs(): {
	readonly onA: Need<number, false>;
	readonly onB: Need<number, false>;
} {
	let found: { onA: Need<number, false>; onB: Need<number, false> } | undefined;
	const probe = job({
		name: "probe",
		plan: (p) => {
			found = { onA: p.needs(a), onB: p.needs(b) };
			return {};
		},
		run: () => {},
	});
	getStructParams(probe).bind(null).plan();

	assert(found !== undefined, "binding the probe should call its plan");
	return found;
}

Deno.test("isPlainRecord accepts only plain objects", () => {
	// Given: plain and non-plain values

	// When: each is tested

	// Then: object literals and null-prototype objects are plain; the rest aren't
	assertEquals(isPlainRecord({}), true, "an object literal should be plain");

	assertEquals(
		isPlainRecord(Object.create(null)),
		true,
		"a null-prototype object should be plain",
	);

	assertEquals(isPlainRecord([]), false, "an array should not be a record");

	assertEquals(
		isPlainRecord(new Map()),
		false,
		"a Map should not be a plain record",
	);

	assertEquals(isPlainRecord(null), false, "null should not be a record");
});

Deno.test("collectNeeds finds needs at any depth, in order", () => {
	// Given: needs nested in arrays and records, beside a Map holding one
	const { onA, onB } = needs();
	const hidden = new Map([["need", onA]]);
	const plan = { first: [{ deep: onA }], hidden, second: { onB } };

	// When: needs are collected
	const found = collectNeeds(plan);

	// Then: both plain-data needs, in order; the Map isn't walked
	assertEquals(
		found.length,
		2,
		"only the needs in plain data should be found, not the one in the Map",
	);

	assert(
		found[0] === onA && found[1] === onB,
		"needs should be found in the plan's key order",
	);
});

Deno.test("resolveNeeds copies plain data, replacing each need", () => {
	// Given: a plan with needs under string and symbol keys, and a Map
	/** A plain value beside a need, kept as is. */
	const PLAIN = 3;

	const { onA, onB } = needs();
	const key = Symbol("key");
	const lookup = new Map<string, number>();
	const plan = { list: [onA, PLAIN], [key]: onB, lookup };

	// When: each need resolves to its job's name
	const resolved = resolveNeeds({
		value: plan,
		resolve: (need) => getStructParams(need).job.name,
	});

	// Then: needs are replaced in copies; the Map is passed through
	assert(isPlainRecord(resolved), "the resolved plan should be a plain record");

	assertEquals(
		resolved.list,
		["a", PLAIN],
		"a need in an array should be replaced, and plain values kept",
	);

	assertEquals(
		resolved[key],
		"b",
		"a need under a symbol key should be replaced",
	);

	assert(resolved.lookup === lookup, "a Map should be passed through as is");

	assertEquals(plan.list[0], onA, "the original plan should be left unchanged");
});
