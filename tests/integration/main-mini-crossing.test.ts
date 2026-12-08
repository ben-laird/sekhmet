/**
 * Main and mini values cross package boundaries in both directions. A mini
 * value goes into a main API and comes out main, and a main value goes into a
 * mini function, which reads it and hands back mini, as mini functions do.
 * The scenarios cross `@sekhmet/breaker`'s guard, `@sekhmet/schema`'s parse,
 * `@sekhmet/vow`'s `all`, `@sekhmet/issue`'s issues and breaker's recoveries, with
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
import { Recovery } from "@sekhmet/breaker/recovery";
import * as miniRecovery from "@sekhmet/breaker/recovery/mini";
import { Open } from "@sekhmet/breaker/state";
import * as result from "@sekhmet/enum/result";
import * as miniResult from "@sekhmet/enum/result/mini";
import { Issue, issue } from "@sekhmet/issue/issue";
import * as miniIssue from "@sekhmet/issue/issue/mini";
import { Ok, Outcome } from "@sekhmet/panic/outcome";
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

/** The config file that is missing. */
const CONFIG_PATH = "app.json";

/** The missing-config issues' permanent code. */
const CONFIG_NOT_FOUND = "config/NotFound";

/** The missing-config issues' message. */
const MISSING_CONFIG_MESSAGE = "No config file at `app.json`.";

/** The wording an issue for the missing config is wrapped with. */
const WRAPPING = {
	code: "config/LoadFailed",
	message: "Couldn't load the config.",
} as const;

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

/** An issue for the missing config file. */
function missingConfig(): Issue<string> {
	return issue({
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
		Ok(result.Ok(PRICE)),
		"a call let through should settle Ok with the recovery's residue",
	);

	assertEquals(
		failed.poll().expectReady("a sync guarded run should settle at once"),
		Ok(result.Err(Failed(PRICE_NOT_FOUND))),
		"a failed call should settle Err with its own error, as a main Failed",
	);

	const turnedAway = blocked
		.poll()
		.expectReady("a sync guarded run should settle at once")
		.unwrap()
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
		[Ok(result.Ok(Number(GOOD_PORT))), Ok(result.Err(NOT_A_PORT))],
		"main all should hold each parse's main outcome, in order",
	);

	// Then: nothing panicked
	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("a breaker's main guard goes into mini run, which hands back a mini vow of a mini outcome", () => {
	// Given: a breaker guarding a mini recovery that prices the known SKU
	const { panics, reported } = recordingPanicRuntime();
	const { clock } = fakeClock();
	const breaker = new Breaker({ clock, panics });
	const price = breaker.guard({
		recovery: miniRecovery.succeed<string, number>(PRICE),
		whenOpen: failClosed,
	});

	// When: the main guard is run with mini run
	const viaMini = miniRecovery.run(price, KNOWN_SKU);

	// Then: mini run hands back a mini vow of a mini outcome, as a mini
	// function does, even for a main recovery
	assertNotInstanceOf(viaMini, Vow, "mini run should hand back a mini vow");

	const settled = Vow.fromMini(viaMini)
		.poll()
		.expectReady("a sync guarded run should settle at once");
	// {}

	assertNotInstanceOf(
		settled,
		Outcome,
		"mini run should settle a mini outcome",
	);

	assertEquals(
		settled,
		miniOutcome.Ok(miniResult.Ok(PRICE)),
		"the guarded run should settle Ok with the price",
	);

	// Then: nothing panicked
	assertEquals(reported, [], "nothing should panic on the way");
});

Deno.test("issue's mini functions read a main issue and hand back mini, and its main forms hand back main", () => {
	// Given: a main issue for the missing config, and a mini one
	const main = missingConfig();
	const mini = miniIssue.issue({
		value: CONFIG_PATH,
		code: CONFIG_NOT_FOUND,
		message: MISSING_CONFIG_MESSAGE,
	});

	// When: mini wrap wraps the main issue, and the main method wraps the
	// mini one viewed as main
	const wrappedByMini = miniIssue.wrap(main, WRAPPING);
	const wrappedByMain = Issue.fromMini(mini).wrap(WRAPPING);

	// Then: mini wrap hands back a mini issue, whose cause is the main issue
	assertNotInstanceOf(
		wrappedByMini,
		Issue,
		"mini wrap should hand back a mini issue",
	);

	assertStrictEquals(
		miniIssue.value(wrappedByMini).cause,
		main,
		"mini wrap should hold the main issue as its cause",
	);

	// Then: the main method hands back a main issue, and both render alike
	assertInstanceOf(
		wrappedByMain,
		Issue,
		"an issue's wrap method should hand back a main issue",
	);

	assertEquals(
		wrappedByMain.render(),
		miniIssue.render(wrappedByMini),
		"a wrapper should render the same whichever form built it",
	);
});
