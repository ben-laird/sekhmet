/**
 * Main and mini values cross package boundaries in both directions. A mini
 * value goes into a main API and comes out main, and a main value goes into a
 * mini function, which reads it and hands back mini, as mini functions do.
 * The scenarios cross `@sekhmet/breaker`'s guard, `@sekhmet/schema`'s parse,
 * `@sekhmet/vow`'s `all`, and `@sekhmet/issue`'s attempts and recoveries, with
 * `@sekhmet/panic`'s outcomes and `@sekhmet/enum`'s results between them; a
 * namespace import of each mini form is the one crossing the file allows.
 */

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

/** The SKU the price service knows. */
const KNOWN_SKU = "apple";

/** A SKU the price service doesn't know. */
const UNKNOWN_SKU = "durian";

/** The price of the known SKU. */
const PRICE = 42;

/** Why the price service fails an unknown SKU. */
const PRICE_NOT_FOUND = "price/NotFound";

/** The failures in a row that open the price service's breaker. */
const TRIP_AFTER = 1;

/** Why an open breaker turns a call away before its cooldown ends. */
const COOLING_DOWN = "cooling down";

/** A port that parses. */
const GOOD_PORT = "8080";

/** A port that doesn't. */
const BAD_PORT = "eighty";

/** Why the port schema rejects a port. */
const NOT_A_PORT = "config/NotAPort";

/** The port the config recovery falls back to. */
const DEFAULT_PORT = 8080;

/** The config file that is missing. */
const CONFIG_PATH = "app.json";

/** The missing-config issues' permanent code. */
const CONFIG_NOT_FOUND = "config/NotFound";

/** The missing-config issues' message. */
const MISSING_CONFIG_MESSAGE = "No config file at `app.json`.";

/**
 * A main schema whose parser hands back mini results: an integer port, or
 * {@linkcode NOT_A_PORT}.
 */
function portSchema(): Schema<string, number, string> {
	return new Schema({
		parse: (input: string) => {
			const port = Number(input);
			if (Number.isInteger(port)) return miniResult.Ok<number, string>(port);

			return miniResult.Err<number, string>(NOT_A_PORT);
		},
	});
}

/** A fresh, unhandled issue for the missing config file. */
function missingConfig(): Issue<string, number> {
	return issue<string, number>({
		value: CONFIG_PATH,
		code: CONFIG_NOT_FOUND,
		message: MISSING_CONFIG_MESSAGE,
	});
}

Deno.test("a mini recovery goes into a breaker's guard and comes out a main recovery that settles main outcomes", () => {
	// Given: a breaker that opens after one failure
	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = new Breaker({
		clock,
		panics,
		trips: consecutiveFailures(TRIP_AFTER),
	});

	// Given: a mini recovery that prices the known SKU and fails any other
	const fetchPrice = miniRecovery.sync((sku: string) => {
		if (sku === KNOWN_SKU) return miniResult.Ok(PRICE);

		return miniResult.Err(PRICE_NOT_FOUND);
	});

	// When: the mini recovery is guarded
	const price = breaker.guard({ recovery: fetchPrice, whenOpen: failClosed });

	// When: the guard runs on the known SKU, on the unknown one (which opens
	// the breaker), and on the known one again
	const priced = price.run(KNOWN_SKU);
	const failed = price.run(UNKNOWN_SKU);
	const blocked = price.run(KNOWN_SKU);

	// Then: the guard is a main recovery
	assertInstanceOf(
		price,
		Recovery,
		"a guard over a mini recovery should hand back a main recovery",
	);

	// Then: each run is a main vow of a main outcome
	for (const run of [priced, failed, blocked]) {
		assertInstanceOf(run, Vow, "a guarded run should hand back a main vow");

		assertInstanceOf(
			run.poll().expectReady("a sync guarded run should settle at once"),
			Outcome,
			"a guarded run should settle a main outcome",
		);
	}

	// Then: each settles main: Ok with the price, or a main guard error
	// holding main state
	assertEquals(
		priced.poll().expectReady("a sync guarded run should settle at once"),
		Ok(PRICE),
		"a call let through should settle Ok with the recovery's residue",
	);

	assertEquals(
		failed.poll().expectReady("a sync guarded run should settle at once"),
		Err(Failed(PRICE_NOT_FOUND)),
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

	// The fake clock never moved, so the breaker opened at its current time
	const turnaway: Turnaway = {
		state: Open(clock()),
		reason: COOLING_DOWN,
	};

	assertEquals(
		turnedAway,
		Blocked(turnaway),
		"a call to an open breaker should be blocked with the main snapshot that turned it away",
	);

	// Then: the breaker opened, and nothing panicked
	assert(breaker.isOpen(), "one failure should open the breaker");

	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("main vows from schema parses go into mini all, which hands back a mini vow of the same main outcomes", () => {
	// Given: a main schema that parses a port
	const { panics, reported } = recordingPanicRuntime();
	const ports = portSchema();

	// Given: two parses of it, one good and one bad
	const good = ports.parse({ input: GOOD_PORT, panics });
	const bad = ports.parse({ input: BAD_PORT, panics });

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
	// very main outcomes it was given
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

	// Then: main all hands back a main vow of the same outcomes
	assertInstanceOf(joinedMain, Vow, "main all should hand back a main vow");

	assertEquals(
		joinedMain.poll().expectReady("all of sync parses should settle at once"),
		[Ok(Number(GOOD_PORT)), Err(NOT_A_PORT)],
		"main all should hold each parse's main outcome, in order",
	);

	// Then: nothing panicked
	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a guarded recovery's main outcomes feed issue's mini functions, and issue's main forms hand back main values", () => {
	// Given: a breaker guarding a mini recovery that falls back to a default
	// port
	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = new Breaker({ clock, panics });
	const useDefault = breaker.guard({
		recovery: miniRecovery.succeed<string, number>(DEFAULT_PORT),
		whenOpen: failClosed,
	});

	// Given: three unhandled issues for the missing config, one per form
	const forMini = missingConfig();
	const forMain = missingConfig();
	const forRecoverWith = missingConfig();

	// When: one issue is attempted with mini attempt
	const miniAttempted = miniIssue.attempt(forMini, useDefault);

	// When: one is attempted with the main method
	const mainAttempted = forMain.attempt(useDefault);

	// When: one is recovered from an Err with main recoverWith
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

	// Then: nothing panicked
	assertEquals(reported, [], "nothing should panic on the way");
});
