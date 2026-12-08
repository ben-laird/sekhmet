/** The main Recovery, in method form. */

import * as result from "@sekhmet/enum/result";
import { Ok, Outcome, Panicked } from "@sekhmet/panic/outcome";
import { resolved } from "@sekhmet/vow";
import { assertEquals, assertInstanceOf } from "@std/assert";
import * as mini from "../mini/mod.ts";
import { fail, firstOf, Recovery, succeed } from "./mod.ts";

Deno.test("main Recovery is a mini one, and fromMini views a mini one", () => {
	// Given: a mini recovery and a main one
	const fromMini = Recovery.fromMini(mini.succeed<string, number>(1));
	const main = succeed<string, number>(1);

	// When: each is checked against both classes

	// Then: both are main and mini
	assertInstanceOf(
		fromMini,
		Recovery,
		"fromMini should view a mini recovery as a main one",
	);

	assertInstanceOf(
		main,
		mini.Recovery,
		"a main recovery should also be a mini one",
	);
});

interface Config {
	readonly port: number;
}

Deno.test("or takes the wider residue in either direction", async () => {
	// Given: a fail (residue never) and a recovery yielding a Config
	/** The config the default recovery yields. */
	const DEFAULT_CONFIG: Config = { port: 8080 };

	/** The error the backup recovery fails with. */
	const NO_BACKUP = "no backup";

	const useDefault = succeed<string, Config>(DEFAULT_CONFIG);

	// When: they are chained either way, with no annotation
	const backupFirst = fail(NO_BACKUP).or(useDefault);
	const defaultFirst = useDefault.or(fail(NO_BACKUP));

	// Then: both are main Config recoveries
	const asConfig: Recovery<string, Config, never> = backupFirst;
	const asConfigToo: Recovery<string, Config, string> = defaultFirst;

	assertInstanceOf(backupFirst, Recovery, "or should build a main Recovery");

	assertEquals(
		(await asConfig.run("app.json").wait()).unwrap().unwrap(),
		DEFAULT_CONFIG,
		"the backup-first chain should run to the default config",
	);

	assertEquals(
		(await asConfigToo.run("app.json").wait()).unwrap().unwrap(),
		DEFAULT_CONFIG,
		"the default-first chain should yield the default config",
	);
});

Deno.test("or rejects an unrelated residue", () => {
	// Given: recoveries yielding a number and a Config
	const asNumber = succeed<string, number>(8080);
	const asConfig = succeed<string, Config>({ port: 8080 });

	// When: chaining them is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: number and Config have no wider residue but a union
		asNumber.or(asConfig);
	};

	// Then: it doesn't type-check
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("orElse builds the next from the error, widening either way", async () => {
	// Given: a fail with a status code, and a recovery yielding a Config
	/** The config the default recovery yields. */
	const DEFAULT_CONFIG: Config = { port: 8080 };

	/** The status the first recovery fails with, which the builder maps to {@linkcode DEFAULT_CONFIG}. */
	const UNAVAILABLE = 503;

	const useDefault = succeed<string, Config>(DEFAULT_CONFIG);

	// When: chained either way, the builder reading the error
	const backupFirst = fail(UNAVAILABLE).orElse((status) => {
		return succeed(status === UNAVAILABLE ? DEFAULT_CONFIG : { port: 80 });
	});
	const defaultFirst = useDefault.orElse(() => fail("no backup"));

	// Then: both are main Config recoveries, with no annotation
	const asConfig: Recovery<string, Config, never> = backupFirst;
	const asConfigToo: Recovery<string, Config, string> = defaultFirst;

	assertInstanceOf(
		backupFirst,
		Recovery,
		"orElse should build a main Recovery",
	);

	assertEquals(
		(await asConfig.run("app.json").wait()).unwrap().unwrap(),
		DEFAULT_CONFIG,
		"the builder should read the error and build the default",
	);

	assertEquals(
		(await asConfigToo.run("app.json").wait()).unwrap().unwrap(),
		DEFAULT_CONFIG,
		"the default-first chain should yield the default config",
	);
});

Deno.test("orElse rejects an unrelated residue", () => {
	// Given: recoveries yielding a number and a Config
	const asNumber = succeed<string, number>(8080);
	const asConfig = succeed<string, Config>({ port: 8080 });

	// When: chaining them is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: number and Config have no wider residue but a union
		asNumber.orElse(() => asConfig);
	};

	// Then: it doesn't type-check
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("methods chain, and run resolves with a main Outcome", async () => {
	// Given: a failing recovery
	/** The port the fallback recovery yields. */
	const PORT = 8080;

	const readBackup = fail<string, string>("no backup");

	// When: composing it with methods and running it
	const recovery = readBackup
		.or(succeed(PORT))
		.map((port) => ({ port }))
		.retry({ times: 1 });
	// {}
	const settled = await recovery.run("app.json").wait();

	// Then: it settles a main Outcome of a main Result
	assertInstanceOf(settled, Outcome, "run should settle a main Outcome");

	assertInstanceOf(
		settled.unwrap(),
		result.Result,
		"the Outcome should hold a main Result",
	);

	assertEquals(
		settled.unwrap().unwrap(),
		{ port: PORT },
		"the chain should run to the mapped fallback residue",
	);
});

Deno.test("new Recovery(fn) and firstOf build main recoveries", async () => {
	// Given: a recovery built with the main constructor
	/** The config path the recovery is run on; its length is the residue. */
	const PATH = "app.json";

	const byLength = new Recovery((path: string) => {
		return resolved(Ok(result.Ok<number, string>(path.length)));
	});

	// When: it is composed with firstOf and adapted
	const recovery = firstOf([fail<string, string>("no"), byLength]).mapInput(
		(file: { readonly path: string }) => file.path,
	);

	// Then: it is main, and runs
	assertInstanceOf(
		recovery,
		Recovery,
		"firstOf and mapInput should build a main Recovery",
	);

	assertEquals(
		(await recovery.run({ path: PATH }).wait()).unwrap().unwrap(),
		PATH.length,
		"the composed recovery should run to the second recovery's residue",
	);
});

Deno.test("main or, orElse, firstOf and retry settle with a Panicked outcome", async () => {
	// Given: a main recovery whose outcome is Panicked, and a fallback
	const bug = new Error("bad cache");
	const broken = new Recovery((_: string) => {
		return resolved(Panicked<result.Result<number, string>>(bug));
	});
	const fallback = succeed<string, number>(8080);

	// When: each composite is run
	const outcomes = await Promise.all(
		[
			broken.or(fallback),
			broken.orElse(() => fallback),
			firstOf([broken, fallback]),
			broken.retry({ times: 2 }),
		].map((recovery) => recovery.run("app.json").wait()),
	);

	// Then: each is a main Outcome, Panicked with the payload
	for (const outcome of outcomes) {
		assertInstanceOf(
			outcome,
			Outcome,
			"each composite should settle a main Outcome",
		);

		assertEquals(
			outcome.unwrapPanicked(),
			bug,
			"each composite should stop at the panic and keep its payload",
		);
	}
});
