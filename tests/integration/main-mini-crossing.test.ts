import {
	Breaker,
	consecutiveFailures,
	failClosed,
	type Turnaway,
} from "@sekhmet/breaker";
import { Blocked, Failed, GuardError } from "@sekhmet/breaker/guard-error";
import { Open } from "@sekhmet/breaker/state";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Attempt, Handled } from "@sekhmet/issue/attempt";
import * as miniAttempt from "@sekhmet/issue/attempt/mini";
import { type Issue, issue, recoverWith } from "@sekhmet/issue/issue";
import * as miniIssue from "@sekhmet/issue/issue/mini";
import { Recovery } from "@sekhmet/issue/recovery";
import * as miniRecovery from "@sekhmet/issue/recovery/mini";
import { Err, Ok, Outcome } from "@sekhmet/panic/outcome";
import * as miniOutcome from "@sekhmet/panic/outcome/mini";
import { Schema } from "@sekhmet/schema/core";
import { all, Vow } from "@sekhmet/vow";
import * as miniVow from "@sekhmet/vow/mini";
import {
	assert,
	assertEquals,
	assertInstanceOf,
	assertNotInstanceOf,
	assertStrictEquals,
} from "@std/assert";
import { fakeClock, recordingPanicRuntime } from "../support/mod.ts";

Deno.test("a mini recovery goes into a breaker's guard and comes out a main recovery that settles main outcomes", () => {
	// Given: a breaker that opens after one failure, guarding a mini recovery
	// that prices a known SKU and fails any other
	/** The SKU the price service knows. */
	const KNOWN_SKU = "apple";

	/** A SKU the price service doesn't know. */
	const UNKNOWN_SKU = "durian";

	/** The price of the known SKU. */
	const PRICE = 42;

	/** Why the price service fails an unknown SKU. */
	const NOT_FOUND = "price/NotFound";

	/** The failures in a row that open the breaker. */
	const TRIP_AFTER = 1;

	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(TRIP_AFTER),
	});
	const fetchPrice = miniRecovery.sync((sku: string) => {
		return sku === KNOWN_SKU ? miniResult.Ok(PRICE) : miniResult.Err(NOT_FOUND);
	});

	// When: the recovery is guarded, then run on the known SKU, on the unknown
	// one (which opens the breaker), and on the known one again
	const price = breaker.guard({ recovery: fetchPrice, whenOpen: failClosed });
	const priced = price.run(KNOWN_SKU);
	const failed = price.run(UNKNOWN_SKU);
	const blocked = price.run(KNOWN_SKU);

	// Then: the guard is a main recovery, each run a main vow of a main
	// outcome, and each error a main guard error holding main state
	assertInstanceOf(
		price,
		Recovery,
		"a guard over a mini recovery should hand back a main recovery",
	);

	for (const run of [priced, failed, blocked]) {
		assertInstanceOf(run, Vow, "a guarded run should hand back a main vow");

		assertInstanceOf(
			run.poll().expectReady("a sync guarded run should settle at once"),
			Outcome,
			"a guarded run should settle a main outcome",
		);
	}

	assertEquals(
		priced.poll().expectReady("a sync guarded run should settle at once"),
		Ok(PRICE),
		"a call let through should settle Ok with the recovery's residue",
	);

	assertEquals(
		failed.poll().expectReady("a sync guarded run should settle at once"),
		Err(Failed(NOT_FOUND)),
		"a failed call should settle Err with its own error, as a main Failed",
	);

	const turnedAway = blocked
		.poll()
		.expectReady("a sync guarded run should settle at once")
		.expectErr("a call to an open breaker should fail");
	// {}

	assertInstanceOf(
		turnedAway,
		GuardError,
		"a blocked call's error should be a main guard error",
	);

	const turnaway: Turnaway = {
		state: Open(clock()),
		reason: "cooling down",
	};

	assertEquals(
		turnedAway,
		Blocked(turnaway),
		"a call to an open breaker should be blocked with the main snapshot that turned it away",
	);

	assert(breaker.isOpen(), "one failure should open the breaker");

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("main vows from schema parses go into mini all, which hands back a mini vow of the same main outcomes", () => {
	// Given: a schema that parses a port, and two parses of it, one good and
	// one bad
	/** A port that parses. */
	const GOOD_PORT = "8080";

	/** A port that doesn't. */
	const BAD_PORT = "eighty";

	/** Why the schema rejects a port. */
	const NOT_A_PORT = "config/NotAPort";

	const { panics, reported } = recordingPanicRuntime();
	const portSchema = new Schema({
		parse: (input: string) => {
			const port = Number(input);
			if (Number.isInteger(port)) return miniResult.Ok<number, string>(port);

			return miniResult.Err<number, string>(NOT_A_PORT);
		},
	});
	const good = portSchema.parse({ input: GOOD_PORT, panics });
	const bad = portSchema.parse({ input: BAD_PORT, panics });

	// When: both parses are joined, with mini all and with main all
	const joinedMini = miniVow.all([good, bad]);
	const joinedMain = all([good, bad]);

	// Then: each parse handed back a main vow of a main outcome
	for (const parsed of [good, bad]) {
		assertInstanceOf(parsed, Vow, "a main schema's parse should be a main vow");

		assertInstanceOf(
			parsed.poll().expectReady("a sync parse should settle at once"),
			Outcome,
			"a main schema's parse should settle a main outcome",
		);
	}

	// Then: mini all hands back a mini vow, as a mini function does, of the
	// very main outcomes it was given; main all hands back a main vow
	assertNotInstanceOf(
		joinedMini,
		Vow,
		"mini all should hand back a mini vow, even of main vows",
	);

	const [first, second] = Vow.fromMini(joinedMini)
		.poll()
		.expectReady("all of sync parses should settle at once");
	// {}

	assertStrictEquals(
		first,
		good.poll().expectReady("a sync parse should settle at once"),
		"mini all should hold the good parse's main outcome itself",
	);

	assertStrictEquals(
		second,
		bad.poll().expectReady("a sync parse should settle at once"),
		"mini all should hold the bad parse's main outcome itself",
	);

	assertInstanceOf(joinedMain, Vow, "main all should hand back a main vow");

	assertEquals(
		joinedMain.poll().expectReady("all of sync parses should settle at once"),
		[Ok(Number(GOOD_PORT)), Err(NOT_A_PORT)],
		"main all should hold each parse's main outcome, in order",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a guarded recovery's main outcomes feed issue's mini functions, and issue's main forms hand back main values", () => {
	// Given: a breaker guarding a mini recovery that falls back to a default
	// port, and three unhandled issues for a missing config
	/** The port the recovery falls back to. */
	const DEFAULT_PORT = 8080;

	/** The config file that is missing. */
	const CONFIG_PATH = "app.json";

	/** The issues' permanent code. */
	const NOT_FOUND = "config/NotFound";

	/** The issues' message. */
	const MESSAGE = "No config file at `app.json`.";

	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = new Breaker({ clock, panics });
	const useDefault = breaker.guard({
		recovery: miniRecovery.succeed<string, number>(DEFAULT_PORT),
		whenOpen: failClosed,
	});
	const missing = (): Issue<string, number> => {
		return issue<string, number>({
			value: CONFIG_PATH,
			code: NOT_FOUND,
			message: MESSAGE,
		});
	};
	const forMini = missing();
	const forMain = missing();
	const forRecoverWith = missing();

	// When: one issue is attempted with mini attempt, one with the main
	// method, and one is recovered from an Err with main recoverWith
	const miniAttempted = miniIssue.attempt(forMini, useDefault);
	const mainAttempted = forMain.attempt(useDefault);
	const recovered = recoverWith({
		result: miniResult.Err(forRecoverWith),
		recovery: useDefault,
	});

	// Then: mini attempt hands back a mini vow of a mini attempt, as a mini
	// function does, and still handles the main issue in place
	assertNotInstanceOf(
		miniAttempted,
		Vow,
		"mini attempt should hand back a mini vow",
	);

	const miniEnded = Vow.fromMini(miniAttempted)
		.poll()
		.expectReady("a sync guarded attempt should settle at once");
	// {}

	assertNotInstanceOf(
		miniEnded,
		Attempt,
		"mini attempt should settle a mini attempt",
	);

	assertEquals(
		miniEnded,
		miniAttempt.Handled(DEFAULT_PORT),
		"mini attempt should handle the issue with the guarded default",
	);

	assertEquals(
		forMini.residue().unwrap(),
		DEFAULT_PORT,
		"the main issue should be handled in place by the mini attempt",
	);

	// Then: the main method hands back a main vow of a main attempt, whose
	// own forms are main, while mini attempt functions read it as mini
	assertInstanceOf(
		mainAttempted,
		Vow,
		"an issue's attempt method should hand back a main vow",
	);

	const mainEnded = mainAttempted
		.poll()
		.expectReady("a sync guarded attempt should settle at once");
	// {}

	assertEquals(
		mainEnded,
		Handled(DEFAULT_PORT),
		"the attempt method should settle a main Handled with the guarded default",
	);

	assertEquals(
		mainEnded.toOutcome(),
		Ok(DEFAULT_PORT),
		"a main attempt's toOutcome should hand back a main outcome",
	);

	assertEquals(
		miniAttempt.toOutcome(mainEnded),
		miniOutcome.Ok(DEFAULT_PORT),
		"mini toOutcome should read a main attempt and hand back a mini outcome",
	);

	// Then: main recoverWith hands back a main vow of a main outcome
	assertInstanceOf(
		recovered,
		Vow,
		"main recoverWith should hand back a main vow",
	);

	assertEquals(
		recovered.poll().expectReady("a sync recoverWith should settle at once"),
		Ok(DEFAULT_PORT),
		"main recoverWith should settle a main Ok with the guarded default",
	);

	assertEquals(reported, [], "nothing should panic on the way");
});
