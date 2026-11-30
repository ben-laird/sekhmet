/**
 * The GraphError accessors: each variant's accessor is `Some` of what it names
 * for that variant only.
 */
import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import {
	cycle,
	duplicateKey,
	duplicateName,
	undeclaredGuardRead,
} from "./accessors.ts";
import {
	Cycle,
	type CycleCause,
	DuplicateKey,
	type DuplicateKeyCause,
	DuplicateName,
	type DuplicateNameCause,
	type GraphError,
	UndeclaredGuardRead,
	type UndeclaredGuardReadCause,
} from "./core.ts";

/** What the shared `DuplicateName` graph error names. */
const DUPLICATE_NAME: DuplicateNameCause = { name: "build" };

/** What the shared `DuplicateKey` graph error names. */
const DUPLICATE_KEY: DuplicateKeyCause = {
	key: "linux",
	names: ["test linux", "test-linux"],
};

/** What the shared `UndeclaredGuardRead` graph error names. */
const UNDECLARED_GUARD_READ: UndeclaredGuardReadCause = {
	job: "publish",
	guard: "version succeeded",
	read: "version",
};

/** What the shared `Cycle` graph error names. */
const CYCLE: CycleCause = { path: ["a", "b", "a"] };

/** One graph error of each kind, in the order the variants are declared. */
const ALL: readonly GraphError[] = [
	DuplicateName(DUPLICATE_NAME.name),
	DuplicateKey(DUPLICATE_KEY),
	UndeclaredGuardRead(UNDECLARED_GUARD_READ),
	Cycle(CYCLE.path),
];

Deno.test("duplicateName is Some for DuplicateName only", () => {
	// Given: one graph error of each kind

	// When: each is read with duplicateName
	const read = ALL.map((value) => duplicateName(value));

	// Then: only the DuplicateName one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 0) {
			assertEquals(
				unwrap(named),
				DUPLICATE_NAME,
				"duplicateName should give what a DuplicateName graph error names",
			);
		} else {
			assert(isNone(named), "duplicateName should be None for another kind");
		}
	}
});

Deno.test("duplicateKey is Some for DuplicateKey only", () => {
	// Given: one graph error of each kind

	// When: each is read with duplicateKey
	const read = ALL.map((value) => duplicateKey(value));

	// Then: only the DuplicateKey one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 1) {
			assertEquals(
				unwrap(named),
				DUPLICATE_KEY,
				"duplicateKey should give what a DuplicateKey graph error names",
			);
		} else {
			assert(isNone(named), "duplicateKey should be None for another kind");
		}
	}
});

Deno.test("undeclaredGuardRead is Some for UndeclaredGuardRead only", () => {
	// Given: one graph error of each kind

	// When: each is read with undeclaredGuardRead
	const read = ALL.map((value) => undeclaredGuardRead(value));

	// Then: only the UndeclaredGuardRead one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 2) {
			assertEquals(
				unwrap(named),
				UNDECLARED_GUARD_READ,
				"undeclaredGuardRead should give what a UndeclaredGuardRead graph error names",
			);
		} else {
			assert(
				isNone(named),
				"undeclaredGuardRead should be None for another kind",
			);
		}
	}
});

Deno.test("cycle is Some for Cycle only", () => {
	// Given: one graph error of each kind

	// When: each is read with cycle
	const read = ALL.map((value) => cycle(value));

	// Then: only the Cycle one gives what it names
	for (const [index, named] of read.entries()) {
		if (index === 3) {
			assertEquals(
				unwrap(named),
				CYCLE,
				"cycle should give what a Cycle graph error names",
			);
		} else {
			assert(isNone(named), "cycle should be None for another kind");
		}
	}
});
