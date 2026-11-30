/**
 * The GraphError predicates: each `is…` holds for its own variant only, and narrows
 * it; each `is…And` also tests what the variant names.
 */
import { union } from "@sekhmet/enum/core/mini";
import { assert, assertEquals } from "@std/assert";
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
import {
	isCycle,
	isCycleAnd,
	isDuplicateKey,
	isDuplicateKeyAnd,
	isDuplicateName,
	isDuplicateNameAnd,
	isUndeclaredGuardRead,
	isUndeclaredGuardReadAnd,
} from "./predicates.ts";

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

Deno.test("each GraphError predicate holds for its own kind only", () => {
	// Given: one graph error of each kind

	// When: each predicate tests every graph error
	const table = [
		isDuplicateName,
		isDuplicateKey,
		isUndeclaredGuardRead,
		isCycle,
	].map((is) => {
		return ALL.map((value) => is(value));
	});

	// Then: each holds on the diagonal alone
	assertEquals(
		table,
		[
			[true, false, false, false],
			[false, true, false, false],
			[false, false, true, false],
			[false, false, false, true],
		],
		"each predicate should hold for its own kind and no other",
	);
});

Deno.test("isDuplicateName narrows to what a DuplicateName graph error names, and isDuplicateNameAnd tests it", () => {
	// Given: a DuplicateName graph error, typed as any graph error, and one of another kind
	const value: GraphError = DuplicateName(DUPLICATE_NAME.name);
	const other: GraphError = DuplicateKey(DUPLICATE_KEY);

	// When: it is narrowed
	assert(
		isDuplicateName(value),
		"a DuplicateName graph error should be DuplicateName",
	);

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		DUPLICATE_NAME,
		"the narrowed graph error should read what it names",
	);

	assert(
		isDuplicateNameAnd(value, ({ name }) => name === DUPLICATE_NAME.name),
		"isDuplicateNameAnd should hold when the predicate does",
	);

	assert(
		!isDuplicateNameAnd(value, () => false),
		"isDuplicateNameAnd should fail when the predicate does",
	);

	assert(
		!isDuplicateNameAnd(other, () => true),
		"isDuplicateNameAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isDuplicateKey narrows to what a DuplicateKey graph error names, and isDuplicateKeyAnd tests it", () => {
	// Given: a DuplicateKey graph error, typed as any graph error, and one of another kind
	const value: GraphError = DuplicateKey(DUPLICATE_KEY);
	const other: GraphError = UndeclaredGuardRead(UNDECLARED_GUARD_READ);

	// When: it is narrowed
	assert(
		isDuplicateKey(value),
		"a DuplicateKey graph error should be DuplicateKey",
	);

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		DUPLICATE_KEY,
		"the narrowed graph error should read what it names",
	);

	assert(
		isDuplicateKeyAnd(value, (named) => named === DUPLICATE_KEY),
		"isDuplicateKeyAnd should hold when the predicate does",
	);

	assert(
		!isDuplicateKeyAnd(value, () => false),
		"isDuplicateKeyAnd should fail when the predicate does",
	);

	assert(
		!isDuplicateKeyAnd(other, () => true),
		"isDuplicateKeyAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isUndeclaredGuardRead narrows to what a UndeclaredGuardRead graph error names, and isUndeclaredGuardReadAnd tests it", () => {
	// Given: a UndeclaredGuardRead graph error, typed as any graph error, and one of another kind
	const value: GraphError = UndeclaredGuardRead(UNDECLARED_GUARD_READ);
	const other: GraphError = Cycle(CYCLE.path);

	// When: it is narrowed
	assert(
		isUndeclaredGuardRead(value),
		"a UndeclaredGuardRead graph error should be UndeclaredGuardRead",
	);

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		UNDECLARED_GUARD_READ,
		"the narrowed graph error should read what it names",
	);

	assert(
		isUndeclaredGuardReadAnd(value, (named) => named === UNDECLARED_GUARD_READ),
		"isUndeclaredGuardReadAnd should hold when the predicate does",
	);

	assert(
		!isUndeclaredGuardReadAnd(value, () => false),
		"isUndeclaredGuardReadAnd should fail when the predicate does",
	);

	assert(
		!isUndeclaredGuardReadAnd(other, () => true),
		"isUndeclaredGuardReadAnd should fail on another kind, whatever the predicate",
	);
});

Deno.test("isCycle narrows to what a Cycle graph error names, and isCycleAnd tests it", () => {
	// Given: a Cycle graph error, typed as any graph error, and one of another kind
	const value: GraphError = Cycle(CYCLE.path);
	const other: GraphError = DuplicateName(DUPLICATE_NAME.name);

	// When: it is narrowed
	assert(isCycle(value), "a Cycle graph error should be Cycle");

	// Then: what it names reads directly, and the …And form tests it
	assertEquals(
		union(value),
		CYCLE,
		"the narrowed graph error should read what it names",
	);

	assert(
		isCycleAnd(value, ({ path }) => path === CYCLE.path),
		"isCycleAnd should hold when the predicate does",
	);

	assert(
		!isCycleAnd(value, () => false),
		"isCycleAnd should fail when the predicate does",
	);

	assert(
		!isCycleAnd(other, () => true),
		"isCycleAnd should fail on another kind, whatever the predicate",
	);
});
