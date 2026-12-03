import { code, readIssue, value } from "@sekhmet/issue/issue/mini";
import { Panic } from "@sekhmet/primordials/panic";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { Active, Inactive, type Latch } from "@/src/latch/mini/core.ts";
import * as TestSubject from "@/src/latch/mini/unwrap.ts";

Deno.test("expect() returns the Active value", () => {
	// Given: Active(1)
	/** The value the latch holds while Active. */
	const ACTIVE_VALUE = 1;

	// When: expecting it
	const subject = TestSubject.expect(Active(ACTIVE_VALUE), "must be active");

	// Then: the value
	assertEquals(
		subject,
		ACTIVE_VALUE,
		"expect() should return the value of an Active latch",
	);
});

Deno.test("expect() panics with the custom message on Inactive, and an issue holding the latch as cause", () => {
	// Given: an Inactive latch
	/** The caller's message for an expect() that fails. */
	const EXPECT_MESSAGE = "must be active";

	/** The value the latch holds while Inactive. */
	const INACTIVE_VALUE = "off";

	const latch: Latch<number, string> = Inactive(INACTIVE_VALUE);

	// When: expecting it
	const thrown = assertThrows(
		() => TestSubject.expect(latch, EXPECT_MESSAGE),
		Panic,
		EXPECT_MESSAGE,
		"expect() on an Inactive latch should panic with the caller's message",
	);

	// Then: its cause is an issue saying Active was expected, holding the latch
	const cause = readIssue(thrown.cause);

	assert(cause !== undefined, "the panic's cause should be an issue");

	assertEquals(
		code(cause),
		"enum/UnexpectedVariant",
		"the issue's code should say the variant was unexpected",
	);

	assertEquals(
		value(cause),
		{ expected: ["Active"], actual: latch, cause: INACTIVE_VALUE },
		"the issue should hold the kind expected, the latch, and its value as the cause",
	);
});

Deno.test("unwrap() returns Active and throws a fixed message on Inactive", async (t) => {
	await t.step("Active", () => {
		// Given: Active("v")
		/** The value the latch holds while Active. */
		const ACTIVE_VALUE = "v";

		// When: unwrapping
		const subject = TestSubject.unwrap(Active(ACTIVE_VALUE));

		// Then: the value
		assertEquals(
			subject,
			ACTIVE_VALUE,
			"unwrap() should return the value of an Active latch",
		);
	});

	await t.step("Inactive", () => {
		// Given: an Inactive latch
		const latch: Latch<number, string> = Inactive("off");

		// When: unwrapping

		// Then: it panics with the default message
		assertThrows(
			() => TestSubject.unwrap(latch),
			Panic,
			"Latch unwrap failed!",
			"unwrap() on an Inactive latch should throw the default message",
		);
	});
});

Deno.test("expectInactive() returns the Inactive value and throws on Active", async (t) => {
	await t.step("Inactive", () => {
		// Given: Inactive("off")
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = "off";

		// When: expecting the inactive value
		const subject = TestSubject.expectInactive(
			Inactive(INACTIVE_VALUE),
			"must be off",
		);

		// Then: the value
		assertEquals(
			subject,
			INACTIVE_VALUE,
			"expectInactive() should return the value of an Inactive latch",
		);
	});

	await t.step("Active", () => {
		// Given: an Active latch
		/** The caller's message for an expectInactive() that fails. */
		const EXPECT_MESSAGE = "must be off";

		const latch: Latch<number, string> = Active(1);

		// When: expecting the inactive value

		// Then: it panics with the custom message
		assertThrows(
			() => TestSubject.expectInactive(latch, EXPECT_MESSAGE),
			Panic,
			EXPECT_MESSAGE,
			"expectInactive() on an Active latch should throw the caller's message",
		);
	});
});

Deno.test("unwrapInactive() returns Inactive and throws a fixed message on Active", async (t) => {
	await t.step("Inactive", () => {
		// Given: Inactive(5)
		/** The value the latch holds while Inactive. */
		const INACTIVE_VALUE = 5;

		// When: unwrapping the inactive value
		const subject = TestSubject.unwrapInactive(Inactive(INACTIVE_VALUE));

		// Then: the value
		assertEquals(
			subject,
			INACTIVE_VALUE,
			"unwrapInactive() should return the value of an Inactive latch",
		);
	});

	await t.step("Active", () => {
		// Given: an Active latch
		const latch: Latch<number, string> = Active(1);

		// When: unwrapping the inactive value

		// Then: it panics with the default message
		assertThrows(
			() => TestSubject.unwrapInactive(latch),
			Panic,
			"Latch unwrap failed!",
			"unwrapInactive() on an Active latch should throw the default message",
		);
	});
});
