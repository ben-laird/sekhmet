import { assertEquals, assertInstanceOf, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as coreMini from "@/src/core/mini/mod.ts";
import { Option } from "@/src/option/main/mod.ts";
import { Result } from "@/src/result/main/mod.ts";
import * as mini from "../mini/mod.ts";
import { Break, Continue, ControlFlow } from "./mod.ts";

Deno.test("ControlFlow methods chain on main constructors", () => {
	// Given: a main Break and a main Continue
	/** The number the Break holds. */
	const BREAK_VALUE = 2;

	/** The factor the break mapping scales by. */
	const FACTOR = 10;

	/** The text the Continue holds, whose length the continue mapping takes. */
	const CONTINUE_TEXT = "a";

	const stopped: ControlFlow<number, string> = Break(BREAK_VALUE);
	const going: ControlFlow<number, string> = Continue(CONTINUE_TEXT);

	// When: mapping both sides
	const mappedBreak = stopped
		.mapBreak((n) => n * FACTOR)
		.mapContinue((s) => s.length);
	// {}
	const mappedContinue = going
		.mapBreak((n) => n * FACTOR)
		.mapContinue((s) => s.length);
	// {}

	// Then: the results are main ControlFlows holding the mapped values
	assertInstanceOf(
		mappedBreak,
		ControlFlow,
		"a chain of main methods should stay a main ControlFlow",
	);
	assertType<IsExact<typeof mappedBreak, ControlFlow<number, number>>>(true);

	assertEquals(
		coreMini.union(mappedBreak),
		BREAK_VALUE * FACTOR,
		"the Break should hold its scaled break value",
	);

	assertEquals(
		coreMini.union(mappedContinue),
		CONTINUE_TEXT.length,
		"the Continue should hold its string's length",
	);
});

Deno.test("main ControlFlow is an instance of mini ControlFlow and mini Enum", () => {
	// Given: a main Break
	const flow = Break(1);

	// When: checking it against the mini classes
	const classes = [
		flow instanceof ControlFlow,
		flow instanceof mini.ControlFlow,
		flow instanceof coreMini.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main ControlFlow should also be a mini ControlFlow and a mini Enum",
	);

	assertEquals(
		mini.isBreak(flow),
		true,
		"a mini predicate should accept a main Break",
	);
});

Deno.test("fromMini() views a mini ControlFlow as a main one", () => {
	// Given: a mini Continue
	/** The value the mini Continue holds. */
	const CONTINUE_VALUE = 3;

	const flow = mini.Continue<string, number>(CONTINUE_VALUE);

	// When: converting it to main
	const subject = ControlFlow.fromMini(flow);

	// Then: it is a main ControlFlow holding the same value
	assertInstanceOf(
		subject,
		ControlFlow,
		"fromMini() should hand back a main ControlFlow",
	);

	assertEquals(
		subject.continueValue().unwrap(),
		CONTINUE_VALUE,
		"the main view should hold the mini Continue's value",
	);
});

Deno.test("main isBreak() narrows and keeps a main ControlFlow", () => {
	// Given: a main ControlFlow typed as either variant
	/** The value the Break holds. */
	const BREAK_VALUE = "stop";

	const flow: ControlFlow<string, number> = Break(BREAK_VALUE);

	// When: guarding it with isBreak()
	if (flow.isBreak()) {
		// Then: only the Break arm is needed, and main methods still chain
		const value = coreMini.match(flow)({ Break: (b) => b });
		assertType<IsExact<typeof value, string>>(true);

		assertEquals(
			value,
			BREAK_VALUE,
			"the guarded Break should match on its Break arm",
		);

		assertEquals(
			flow.mapBreak((s) => s.length).intoValue(),
			BREAK_VALUE.length,
			"the guarded Break should still map with main methods",
		);
	} else {
		unreachable("a Break should pass the isBreak() guard");
	}
});

Deno.test("main isContinue() narrows and keeps a main ControlFlow", () => {
	// Given: a main ControlFlow typed as either variant
	/** The value the Continue holds. */
	const CONTINUE_VALUE = 5;

	const flow: ControlFlow<string, number> = Continue(CONTINUE_VALUE);

	// When: guarding it with isContinue()
	if (flow.isContinue()) {
		// Then: only the Continue arm is needed, and main methods still chain
		const value = coreMini.match(flow)({ Continue: (c) => c });
		assertType<IsExact<typeof value, number>>(true);

		assertEquals(
			value,
			CONTINUE_VALUE,
			"the guarded Continue should match on its Continue arm",
		);

		assertEquals(
			flow.mapContinue((n) => n + 1).intoValue(),
			CONTINUE_VALUE + 1,
			"the guarded Continue should still map with main methods",
		);
	} else {
		unreachable("a Continue should pass the isContinue() guard");
	}
});

Deno.test("breakValue() and continueValue() return main Options", () => {
	// Given: a main Break
	const flow: ControlFlow<string, number> = Break("stop");

	// When: reading each side as an Option
	const onBreak = flow.breakValue();
	const onContinue = flow.continueValue();

	// Then: both are main Options, so they chain
	assertInstanceOf(
		onBreak,
		Option,
		"breakValue() should hand back a main Option",
	);

	assertInstanceOf(
		onContinue,
		Option,
		"continueValue() should hand back a main Option",
	);
	assertType<IsExact<typeof onBreak, Option<string>>>(true);

	assertEquals(
		onBreak.map((s) => s.toUpperCase()).unwrapOr(""),
		"STOP",
		"a Break's break value should chain as a main Some",
	);

	assertEquals(
		onContinue.isNone(),
		true,
		"a Break should have no continue value",
	);
});

Deno.test("breakOk() and continueOk() return main Results", () => {
	// Given: a main Continue
	/** The value the Continue holds. */
	const CONTINUE_VALUE = 1;

	const flow: ControlFlow<string, number> = Continue(CONTINUE_VALUE);

	// When: reading it as a Result each way
	const asBreakOk = flow.breakOk();
	const asContinueOk = flow.continueOk();

	// Then: both are main Results with the matching sides
	assertInstanceOf(
		asBreakOk,
		Result,
		"breakOk() should hand back a main Result",
	);

	assertInstanceOf(
		asContinueOk,
		Result,
		"continueOk() should hand back a main Result",
	);
	assertType<IsExact<typeof asBreakOk, Result<string, number>>>(true);
	assertType<IsExact<typeof asContinueOk, Result<number, string>>>(true);

	assertEquals(
		asBreakOk.unwrapErr(),
		CONTINUE_VALUE,
		"breakOk() should make a Continue's value the Err",
	);

	assertEquals(
		asContinueOk.map((n) => n + 1).unwrap(),
		CONTINUE_VALUE + 1,
		"continueOk() should make a Continue's value an Ok that chains",
	);
});

Deno.test("ControlFlow.intoValue returns either variant's value", () => {
	// Given: a Break and a Continue sharing one type
	/** The value the Break holds. */
	const BREAK_VALUE = 1;

	/** The value the Continue holds. */
	const CONTINUE_VALUE = 2;

	const stopped: ControlFlow<number, number> = Break(BREAK_VALUE);
	const going: ControlFlow<number, number> = Continue(CONTINUE_VALUE);

	// When: extracting their values
	const values = [stopped.intoValue(), going.intoValue()];

	// Then: each is its variant's value
	assertEquals(
		values,
		[BREAK_VALUE, CONTINUE_VALUE],
		"intoValue should return each variant's own value",
	);
});

Deno.test("ControlFlow.intoValue exists only when break and continue share a type", () => {
	// Given: ControlFlows whose break and continue types differ
	const mixed: ControlFlow<string, number> = Break("stop");
	const swapped: ControlFlow<number, string> = Continue("next");

	// When: writing an intoValue on each
	// @ts-expect-error: intoValue's this is a ControlFlow<T, T>
	const onMixed = (): unknown => mixed.intoValue();
	// @ts-expect-error: intoValue's this is a ControlFlow<T, T>
	const onSwapped = (): unknown => swapped.intoValue();

	// Then: neither compiles, so neither is called
	assertEquals(
		[typeof onMixed, typeof onSwapped],
		["function", "function"],
		"the rejected intoValue calls should exist only as uncalled functions",
	);
});
