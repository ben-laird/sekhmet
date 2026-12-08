import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	Break,
	Continue,
	type ControlFlow,
} from "@/src/control-flow/mini/core.ts";
import * as TestSubject from "@/src/control-flow/mini/transform.ts";

Deno.test("mapBreak() maps only the break value", async (t) => {
	await t.step("Break is mapped", () => {
		// Given: a Break holding a number
		/** The number the Break holds. */
		const BREAK_VALUE = 2;

		const flow: ControlFlow<number, string> = Break(BREAK_VALUE);

		// When: mapping its break value to a string
		const subject = TestSubject.mapBreak(flow, (n) => `#${n}`);

		// Then: it is a Break holding the mapped value
		assertType<IsExact<typeof subject, ControlFlow<string, string>>>(true);

		assertEquals(
			subject,
			Break(`#${BREAK_VALUE}`),
			"a Break should hold its mapped break value",
		);
	});

	await t.step("Continue passes through without calling the mapping", () => {
		// Given: a Continue
		/** The value the Continue holds, which the mapping must not touch. */
		const CONTINUE_VALUE = "next";

		const flow: ControlFlow<number, string> = Continue(CONTINUE_VALUE);
		let calls = 0;

		// When: mapping its break value
		const subject = TestSubject.mapBreak(flow, (n) => {
			calls += 1;
			return n * 10;
		});

		// Then: the Continue is unchanged and the mapping never ran
		assertEquals(
			subject,
			Continue(CONTINUE_VALUE),
			"a Continue should pass through mapBreak unchanged",
		);

		assertEquals(
			calls,
			0,
			"mapBreak should not call the mapping on a Continue",
		);
	});
});

Deno.test("mapContinue() maps only the continue value", async (t) => {
	await t.step("Continue is mapped", () => {
		// Given: a Continue holding a number
		/** The number the Continue holds, above {@linkcode THRESHOLD}. */
		const CONTINUE_VALUE = 2;

		/** The bound the mapping tests the continue value against. */
		const THRESHOLD = 1;

		const flow: ControlFlow<string, number> = Continue(CONTINUE_VALUE);

		// When: mapping its continue value to a boolean
		const subject = TestSubject.mapContinue(flow, (n) => n > THRESHOLD);

		// Then: it is a Continue holding the mapped value
		assertType<IsExact<typeof subject, ControlFlow<string, boolean>>>(true);

		assertEquals(
			subject,
			Continue(true),
			"a Continue should hold its mapped continue value",
		);
	});

	await t.step("Break passes through without calling the mapping", () => {
		// Given: a Break
		/** The value the Break holds, which the mapping must not touch. */
		const BREAK_VALUE = "done";

		const flow: ControlFlow<string, number> = Break(BREAK_VALUE);
		let calls = 0;

		// When: mapping its continue value
		const subject = TestSubject.mapContinue(flow, (n) => {
			calls += 1;
			return n * 10;
		});

		// Then: the Break is unchanged and the mapping never ran
		assertEquals(
			subject,
			Break(BREAK_VALUE),
			"a Break should pass through mapContinue unchanged",
		);

		assertEquals(
			calls,
			0,
			"mapContinue should not call the mapping on a Break",
		);
	});
});
