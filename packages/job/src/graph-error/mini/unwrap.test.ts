/**
 * The GraphError unwraps: each gives what its variant names, and panics or
 * falls back on another kind.
 */
import { code, message, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/panic/mini";
import {
	assert,
	assertEquals,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
import {
	Cycle,
	type CycleCause,
	DuplicateKey,
	type DuplicateKeyCause,
	DuplicateName,
	type DuplicateNameCause,
	UndeclaredGuardRead,
	type UndeclaredGuardReadCause,
} from "./core.ts";
import {
	expectCycle,
	expectDuplicateKey,
	expectDuplicateName,
	expectUndeclaredGuardRead,
	unwrapCycle,
	unwrapCycleOr,
	unwrapCycleOrElse,
	unwrapDuplicateKey,
	unwrapDuplicateKeyOr,
	unwrapDuplicateKeyOrElse,
	unwrapDuplicateName,
	unwrapDuplicateNameOr,
	unwrapDuplicateNameOrElse,
	unwrapUndeclaredGuardRead,
	unwrapUndeclaredGuardReadOr,
	unwrapUndeclaredGuardReadOrElse,
} from "./unwrap.ts";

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

Deno.test("the DuplicateName unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a DuplicateName graph error and one of another kind
	const held = DuplicateName(DUPLICATE_NAME.name);
	const other = DuplicateKey(DUPLICATE_KEY);

	// When: each is unwrapped

	// Then: the DuplicateName one gives what it names; the other panics or falls back
	await t.step("expectDuplicateName and unwrapDuplicateName", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be DuplicateName";

		assertEquals(
			expectDuplicateName(held, EXPECTATION),
			DUPLICATE_NAME,
			"expectDuplicateName should give what a DuplicateName graph error names",
		);

		assertEquals(
			unwrapDuplicateName(held),
			DUPLICATE_NAME,
			"unwrapDuplicateName should give what a DuplicateName graph error names",
		);

		assertThrows(
			() => expectDuplicateName(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectDuplicateName on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapDuplicateName(other),
			Panic,
			"GraphError unwrapDuplicateName failed!",
			"unwrapDuplicateName on another kind should panic",
		);
	});

	await t.step("unwrapDuplicateNameOr and unwrapDuplicateNameOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: DuplicateNameCause = { name: "none" };

		assertEquals(
			unwrapDuplicateNameOr(held, FALLBACK),
			DUPLICATE_NAME,
			"unwrapDuplicateNameOr should give a DuplicateName graph error's own value",
		);

		assertStrictEquals(
			unwrapDuplicateNameOr(other, FALLBACK),
			FALLBACK,
			"unwrapDuplicateNameOr should fall back on another kind",
		);

		assertEquals(
			unwrapDuplicateNameOrElse(held, () => FALLBACK),
			DUPLICATE_NAME,
			"unwrapDuplicateNameOrElse should give a DuplicateName graph error's own value",
		);

		assertStrictEquals(
			unwrapDuplicateNameOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the graph error itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapDuplicateNameOrElse should fall back on another kind",
		);
	});
});

Deno.test("the DuplicateKey unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a DuplicateKey graph error and one of another kind
	const held = DuplicateKey(DUPLICATE_KEY);
	const other = UndeclaredGuardRead(UNDECLARED_GUARD_READ);

	// When: each is unwrapped

	// Then: the DuplicateKey one gives what it names; the other panics or falls back
	await t.step("expectDuplicateKey and unwrapDuplicateKey", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be DuplicateKey";

		assertEquals(
			expectDuplicateKey(held, EXPECTATION),
			DUPLICATE_KEY,
			"expectDuplicateKey should give what a DuplicateKey graph error names",
		);

		assertEquals(
			unwrapDuplicateKey(held),
			DUPLICATE_KEY,
			"unwrapDuplicateKey should give what a DuplicateKey graph error names",
		);

		assertThrows(
			() => expectDuplicateKey(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectDuplicateKey on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapDuplicateKey(other),
			Panic,
			"GraphError unwrapDuplicateKey failed!",
			"unwrapDuplicateKey on another kind should panic",
		);
	});

	await t.step("unwrapDuplicateKeyOr and unwrapDuplicateKeyOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: DuplicateKeyCause = { key: "none", names: ["a", "b"] };

		assertEquals(
			unwrapDuplicateKeyOr(held, FALLBACK),
			DUPLICATE_KEY,
			"unwrapDuplicateKeyOr should give a DuplicateKey graph error's own value",
		);

		assertStrictEquals(
			unwrapDuplicateKeyOr(other, FALLBACK),
			FALLBACK,
			"unwrapDuplicateKeyOr should fall back on another kind",
		);

		assertEquals(
			unwrapDuplicateKeyOrElse(held, () => FALLBACK),
			DUPLICATE_KEY,
			"unwrapDuplicateKeyOrElse should give a DuplicateKey graph error's own value",
		);

		assertStrictEquals(
			unwrapDuplicateKeyOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the graph error itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapDuplicateKeyOrElse should fall back on another kind",
		);
	});
});

Deno.test("the UndeclaredGuardRead unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a UndeclaredGuardRead graph error and one of another kind
	const held = UndeclaredGuardRead(UNDECLARED_GUARD_READ);
	const other = Cycle(CYCLE.path);

	// When: each is unwrapped

	// Then: the UndeclaredGuardRead one gives what it names; the other panics or falls back
	await t.step(
		"expectUndeclaredGuardRead and unwrapUndeclaredGuardRead",
		() => {
			/** The caller's expectation, which a panic should carry. */
			const EXPECTATION = "must be UndeclaredGuardRead";

			assertEquals(
				expectUndeclaredGuardRead(held, EXPECTATION),
				UNDECLARED_GUARD_READ,
				"expectUndeclaredGuardRead should give what a UndeclaredGuardRead graph error names",
			);

			assertEquals(
				unwrapUndeclaredGuardRead(held),
				UNDECLARED_GUARD_READ,
				"unwrapUndeclaredGuardRead should give what a UndeclaredGuardRead graph error names",
			);

			assertThrows(
				() => expectUndeclaredGuardRead(other, EXPECTATION),
				Panic,
				EXPECTATION,
				"expectUndeclaredGuardRead on another kind should panic with the expectation",
			);

			assertThrows(
				() => unwrapUndeclaredGuardRead(other),
				Panic,
				"GraphError unwrapUndeclaredGuardRead failed!",
				"unwrapUndeclaredGuardRead on another kind should panic",
			);
		},
	);

	await t.step(
		"unwrapUndeclaredGuardReadOr and unwrapUndeclaredGuardReadOrElse",
		() => {
			/** What to fall back on. */
			const FALLBACK: UndeclaredGuardReadCause = {
				job: "none",
				guard: "none",
				read: "none",
			};

			assertEquals(
				unwrapUndeclaredGuardReadOr(held, FALLBACK),
				UNDECLARED_GUARD_READ,
				"unwrapUndeclaredGuardReadOr should give a UndeclaredGuardRead graph error's own value",
			);

			assertStrictEquals(
				unwrapUndeclaredGuardReadOr(other, FALLBACK),
				FALLBACK,
				"unwrapUndeclaredGuardReadOr should fall back on another kind",
			);

			assertEquals(
				unwrapUndeclaredGuardReadOrElse(held, () => FALLBACK),
				UNDECLARED_GUARD_READ,
				"unwrapUndeclaredGuardReadOrElse should give a UndeclaredGuardRead graph error's own value",
			);

			assertStrictEquals(
				unwrapUndeclaredGuardReadOrElse(other, (value) => {
					assertStrictEquals(
						value,
						other,
						"the fallback should be given the graph error itself",
					);

					return FALLBACK;
				}),
				FALLBACK,
				"unwrapUndeclaredGuardReadOrElse should fall back on another kind",
			);
		},
	);
});

Deno.test("the Cycle unwraps give what it names, or panic or fall back otherwise", async (t) => {
	// Given: a Cycle graph error and one of another kind
	const held = Cycle(CYCLE.path);
	const other = DuplicateName(DUPLICATE_NAME.name);

	// When: each is unwrapped

	// Then: the Cycle one gives what it names; the other panics or falls back
	await t.step("expectCycle and unwrapCycle", () => {
		/** The caller's expectation, which a panic should carry. */
		const EXPECTATION = "must be Cycle";

		assertEquals(
			expectCycle(held, EXPECTATION),
			CYCLE,
			"expectCycle should give what a Cycle graph error names",
		);

		assertEquals(
			unwrapCycle(held),
			CYCLE,
			"unwrapCycle should give what a Cycle graph error names",
		);

		assertThrows(
			() => expectCycle(other, EXPECTATION),
			Panic,
			EXPECTATION,
			"expectCycle on another kind should panic with the expectation",
		);

		assertThrows(
			() => unwrapCycle(other),
			Panic,
			"GraphError unwrapCycle failed!",
			"unwrapCycle on another kind should panic",
		);
	});

	await t.step("unwrapCycleOr and unwrapCycleOrElse", () => {
		/** What to fall back on. */
		const FALLBACK: CycleCause = { path: [] };

		assertEquals(
			unwrapCycleOr(held, FALLBACK),
			CYCLE,
			"unwrapCycleOr should give a Cycle graph error's own value",
		);

		assertStrictEquals(
			unwrapCycleOr(other, FALLBACK),
			FALLBACK,
			"unwrapCycleOr should fall back on another kind",
		);

		assertEquals(
			unwrapCycleOrElse(held, () => FALLBACK),
			CYCLE,
			"unwrapCycleOrElse should give a Cycle graph error's own value",
		);

		assertStrictEquals(
			unwrapCycleOrElse(other, (value) => {
				assertStrictEquals(
					value,
					other,
					"the fallback should be given the graph error itself",
				);

				return FALLBACK;
			}),
			FALLBACK,
			"unwrapCycleOrElse should fall back on another kind",
		);
	});
});

Deno.test("a failed unwrap panics with enum's UnexpectedVariant issue, holding the graph error and what it names", () => {
	// Given: a Cycle graph error
	const error = Cycle(CYCLE.path);

	// When: it is unwrapped as a DuplicateName
	const thrown = assertThrows(
		() => unwrapDuplicateName(error),
		Panic,
		"GraphError unwrapDuplicateName failed!",
		"unwrapDuplicateName on a Cycle should panic",
	);

	// Then: the panic is named after enum's code, and its cause is that issue
	assertEquals(
		thrown.name,
		"Panic (enum/UnexpectedVariant)",
		"the panic should be named after the issue's code",
	);

	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		message(cause),
		"Expected DuplicateName, found Cycle.",
		"the issue's message should name the kind expected and the kind found",
	);

	assertEquals(
		value(cause),
		{ expected: ["DuplicateName"], actual: error, cause: CYCLE },
		"the issue should hold the kind expected, the graph error, and what it names as the cause",
	);
});
