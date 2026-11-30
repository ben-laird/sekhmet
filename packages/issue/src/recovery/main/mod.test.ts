/** The main Recovery, in method form. */

import { Err, Ok, Outcome, Panicked } from "@sekhmet/panic/outcome";
import { resolved } from "@sekhmet/vow";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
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

Deno.test("Recovery is contravariant in what it repairs", () => {
	// Given: a recovery of paths and codes, and one of paths alone
	const repairsAny = succeed<string | number, Config>({ port: 8080 });
	const repairsPath = succeed<string, Config>({ port: 8080 });

	// When: each is used as the other

	// Then: the one that repairs more fits, and not the reverse
	const asPath: Recovery<string, Config, never> = repairsAny;
	// @ts-expect-error: a recovery of paths can't repair a code
	const asAny: Recovery<string | number, Config, never> = repairsPath;

	assertInstanceOf(asPath, Recovery, "the wider recovery should fit");

	assertInstanceOf(
		asAny,
		Recovery,
		"the misuse should only fail to type-check",
	);
});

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
		(await asConfig.run("app.json").wait()).unwrap(),
		DEFAULT_CONFIG,
		"the backup-first chain should run to the default config",
	);

	assertEquals(
		(await asConfigToo.run("app.json").wait()).unwrap(),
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
		(await asConfig.run("app.json").wait()).unwrap(),
		DEFAULT_CONFIG,
		"the builder should read the error and build the default",
	);

	assertEquals(
		(await asConfigToo.run("app.json").wait()).unwrap(),
		DEFAULT_CONFIG,
		"the default-first chain should yield the default config",
	);
});

/** Reads a backup config: from its return type, either a success or a failure. */
const readBackup = ({ backup }: { readonly backup: Config | undefined }) => {
	if (backup === undefined) return fail("no backup");

	return succeed<string, Config>(backup);
};

Deno.test("orElse infers from the receiver and the built recovery", async () => {
	// Given: a fallback that repairs paths
	/** The config the fallback yields. */
	const DEFAULT_CONFIG: Config = { port: 8080 };

	const useDefault = succeed<string, Config>(DEFAULT_CONFIG);

	// When: an unannotated fail falls back to it
	const recovered = fail("no backup").orElse(() => useDefault);

	// Then: the input and the residue come from the fallback
	assertType<IsExact<typeof recovered, Recovery<string, Config, never>>>(true);

	assertEquals(
		(await recovered.run("app.json").wait()).unwrap(),
		DEFAULT_CONFIG,
		"the fail should fall back to the config",
	);
});

Deno.test("orElse takes a receiver that is a conditional's two arms", async () => {
	// Given: a fallback, and a recovery that is a succeed or a fail
	/** The config the fallback yields. */
	const DEFAULT_CONFIG: Config = { port: 8080 };

	const useDefault = succeed<string, Config>(DEFAULT_CONFIG);
	const backup = readBackup({ backup: undefined });

	// When: it falls back, and its error is mapped to another failure
	const recovered = backup.orElse(() => useDefault);
	const counted = backup.orElse((error) => fail(error.length));

	// Then: the arms join, and the callback is handed the fail's error
	assertType<IsExact<typeof recovered, Recovery<string, Config, never>>>(true);
	counted satisfies Recovery<string, Config, number>;

	assertEquals(
		(await recovered.run("app.json").wait()).unwrap(),
		DEFAULT_CONFIG,
		"the fail arm should fall back to the config",
	);
});

Deno.test("orElse takes a receiver that repairs more than the fallback does", async () => {
	// Given: a recovery of paths and codes, and a fallback of paths alone
	/** The config the fallback yields. */
	const DEFAULT_CONFIG: Config = { port: 8080 };

	const readAny = fail<string | number, string>("no backup");
	const useDefault = succeed<string, Config>(DEFAULT_CONFIG);

	// When: chained
	const recovered = readAny.orElse(() => useDefault);

	// Then: the composite repairs what both do: paths
	assertType<IsExact<typeof recovered, Recovery<string, Config, never>>>(true);

	assertEquals(
		(await recovered.run("app.json").wait()).unwrap(),
		DEFAULT_CONFIG,
		"the composite should repair a path",
	);
});

Deno.test("orElse reads an unrelated error from each arm of a union", () => {
	// Given: two recoveries of one config, failing with a code and a reason
	const timedOut = resolved(Err<Config, number>(504));
	const unreachable = resolved(Err<Config, string>("offline"));
	const pickRemote = ({ cached }: { readonly cached: boolean }) => {
		if (cached) return new Recovery((_: string) => timedOut);

		return new Recovery((_: string) => unreachable);
	};

	// When: their error is mapped to another failure
	const named = pickRemote({ cached: true }).orElse((error) => {
		return fail({ reason: error });
	});

	// Then: the callback is handed either error
	type Named = Recovery<string, Config, { reason: string | number }>;
	assertType<IsExact<typeof named, Named>>(true);
});

Deno.test("orElse takes the built recovery's error as its one type argument", () => {
	// Given: a recovery that can fail
	const readConfig = new Recovery((_: string) => {
		return resolved(Err<Config, string>("no backup"));
	});

	// When: naming the error the built recovery fails with
	const coded = readConfig.orElse<number>((error) => fail(error.length));

	// Then: the input and the residue default to the receiver's
	assertType<IsExact<typeof coded, Recovery<string, Config, number>>>(true);
});

Deno.test("orElse keeps a subclass's recovery, and its callback's error", () => {
	// Given: a narrower Recovery: a subclass that fails with a string
	class Backup extends Recovery<string, Config, string> {}
	const backup = new Backup((_) => resolved(Err<Config, string>("no backup")));

	// When: chaining it, with a callback of the right error and of a wrong one
	const recovered = backup.orElse((error) => succeed({ port: error.length }));
	const misuse = (): void => {
		// @ts-expect-error: the error is a string, not a number
		backup.orElse((error: number) => fail(error));
	};

	// Then: the first fits its inputs, and the second doesn't type-check
	recovered satisfies Recovery<string, Config, never>;

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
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
	const result = await recovery.run("app.json").wait();

	// Then: the result is a main Outcome
	assertInstanceOf(result, Outcome, "run should settle a main Outcome");

	assertEquals(
		result.unwrap(),
		{ port: PORT },
		"the chain should run to the mapped fallback residue",
	);
});

Deno.test("new Recovery(fn) and firstOf build main recoveries", async () => {
	// Given: a recovery built with the main constructor
	/** The config path the recovery is run on; its length is the residue. */
	const PATH = "app.json";

	const byLength = new Recovery((path: string) => {
		return resolved(Ok<number, string>(path.length));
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
		(await recovery.run({ path: PATH }).wait()).unwrap(),
		PATH.length,
		"the composed recovery should run to the second recovery's residue",
	);
});

Deno.test("main or, orElse, firstOf and retry settle with a Panicked outcome", async () => {
	// Given: a main recovery whose outcome is Panicked, and a fallback
	const bug = new Error("bad cache");
	const broken = new Recovery((_: string) => {
		return resolved(Panicked<number, string, unknown>(bug));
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

Deno.test("when infers the input from its test", async () => {
	// Given: a succeed, whose input nothing has fixed yet
	/** The port it yields. */
	const PORT = 3000;

	const useDevPort = succeed(PORT);

	// When: guarding it with a test of paths
	const guarded = useDevPort.when({
		test: (path: string) => path.startsWith("dev"),
		otherwise: "not a dev config",
	});

	// Then: it repairs paths, where main's when used to reject the test
	assertType<IsExact<typeof guarded, Recovery<string, number, string>>>(true);

	assertEquals(
		(await guarded.run("dev.json").wait()).unwrap(),
		PORT,
		"a value that passes the test should be repaired",
	);
});

Deno.test("when takes a test of some of what the receiver repairs", () => {
	// Given: a recovery of paths and codes
	const readAny = fail<string | number, boolean>(false);

	// When: guarding it with a test of paths, and with one of either
	const paths = readAny.when({
		test: (path: string) => path.startsWith("dev"),
		otherwise: "not a dev config",
	});
	const either = readAny.when({
		test: (value) => value !== "",
		otherwise: "empty",
	});

	// Then: the result repairs what both do
	type Failure = string | boolean;
	assertType<IsExact<typeof paths, Recovery<string, never, Failure>>>(true);
	assertType<IsExact<typeof either, Recovery<string | number, never, Failure>>>(
		true,
	);
});

Deno.test("when rejects a test of an input the receiver doesn't repair", () => {
	// Given: a recovery of paths
	const useDevPort = succeed<string, number>(3000);

	// When: guarding it with a test of numbers is written (never run)
	const misuse = (): void => {
		useDevPort.when({
			// @ts-expect-error: the recovery repairs a string, not a number
			test: (code: number) => code > 400,
			otherwise: "not a client error",
		});
	};

	// Then: it doesn't type-check
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("when takes a receiver that is a conditional's two arms", () => {
	// Given: a recovery that is a succeed or a fail
	const backup = readBackup({ backup: undefined });

	// When: guarding it
	const guarded = backup.when({
		test: (path: string) => path.startsWith("dev"),
		otherwise: false,
	});

	// Then: each arm is guarded, and together they can fail either way
	guarded satisfies Recovery<string, Config, string | boolean>;
});

Deno.test("when rejects arms that repair different inputs", () => {
	// Given: a recovery of paths, or one of codes
	const pick = ({ byPath }: { readonly byPath: boolean }) => {
		return byPath ? fail<string, number>(404) : fail<number, number>(500);
	};

	// When: guarding either is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: nothing is both a path and a code
		pick({ byPath: true }).when({ test: () => true, otherwise: "no" });
	};

	// Then: it doesn't type-check, in mini as in main
	const miniMisuse = (): void => {
		// @ts-expect-error: nothing is both a path and a code
		mini.when(pick({ byPath: true }), { test: () => true, otherwise: "no" });
	};

	assertEquals(
		[typeof misuse, typeof miniMisuse],
		["function", "function"],
		"the misuses should only be written, never run",
	);
});

Deno.test("when takes its error as its one type argument", () => {
	// Given: a recovery of paths
	const useDevPort = succeed<string, number>(3000);

	// When: naming the error for a rejected value
	const guarded = useDevPort.when<string>({
		test: (path) => path.startsWith("dev"),
		otherwise: "not a dev config",
	});

	// Then: the input defaults to the receiver's
	assertType<IsExact<typeof guarded, Recovery<string, number, string>>>(true);
});

/** A step that checks a port, which may fail. */
const checkPort = (port: number) => {
	return resolved<Outcome<Config, string>>(
		port > 1024 ? Ok({ port }) : Err("privileged port"),
	);
};

Deno.test("andThen infers the error from the receiver and the step", async () => {
	// Given: a port to check, from a recovery that can't fail
	/** The port it yields, which the check rejects. */
	const PRIVILEGED = 80;

	const useDefault = succeed<string, number>(PRIVILEGED);

	// When: a step that can fail follows
	const checked = useDefault.andThen(checkPort);

	// Then: the error is the step's, where main's andThen used to reject it
	assertType<IsExact<typeof checked, Recovery<string, Config, string>>>(true);

	assertEquals(
		(await checked.run("app.json").wait()).unwrapErr(),
		"privileged port",
		"the step's failure should be the composite's",
	);
});

Deno.test("andThen rejects a step that fails with an unrelated error", () => {
	// Given: a recovery that fails with a status
	const fetchPort = fail<string, { readonly status: number }>({ status: 503 });

	// When: a step that fails with a string is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: a status object and a string don't join
		fetchPort.andThen(() => checkPort(80));
	};

	// Then: it doesn't type-check
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("andThen takes a receiver that is a conditional's two arms", () => {
	// Given: a recovery that is a succeed or a fail
	const pickPort = ({ known }: { readonly known: boolean }) => {
		return known ? succeed(8080) : fail("no port");
	};

	// When: a step that can fail follows
	const checked = pickPort({ known: true }).andThen((port) => checkPort(port));

	// Then: the arms and the step share their error
	assertType<IsExact<typeof checked, Recovery<unknown, Config, string>>>(true);
});

Deno.test("andThen rejects arms that fail with unrelated errors", () => {
	// Given: a recovery that fails with a status, or one with a reason
	const pick = ({ coded }: { readonly coded: boolean }) => {
		return coded ? fail<string, number>(503) : fail<string, string>("offline");
	};

	// When: chaining either is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: the error can't be both a number and a string
		pick({ coded: true }).andThen(() => resolved(Ok(1)));
	};

	// Then: it doesn't type-check, until an annotation gives it one type
	const either: Recovery<string, never, number | string> = pick({
		coded: true,
	});
	const chained = either.andThen(() => resolved(Ok(1)));
	assertType<
		IsExact<typeof chained, Recovery<string, number, number | string>>
	>(true);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("andThen takes the residue as its one type argument", () => {
	// Given: a recovery that can fail
	const readPort = new Recovery((_: string) => {
		return resolved(Ok<number, string>(8080));
	});

	// When: naming the next residue
	const checked = readPort.andThen<Config>((port) => checkPort(port));

	// Then: the error defaults to the receiver's
	assertType<IsExact<typeof checked, Recovery<string, Config, string>>>(true);
});

Deno.test("when and andThen keep a subclass's recovery", () => {
	// Given: a subclass, the only narrowing a recovery has
	class DefaultPort extends Recovery<string, number, never> {}
	const useDefault = new DefaultPort((_) => resolved(Ok(8080)));

	// When: guarding it, and following it with a step that can fail
	const guarded = useDefault.when({
		test: (path) => path.startsWith("dev"),
		otherwise: false,
	});
	const checked = useDefault.andThen(checkPort);

	// Then: each is a recovery of the subclass's input
	assertType<IsExact<typeof guarded, Recovery<string, number, boolean>>>(true);
	assertType<IsExact<typeof checked, Recovery<string, Config, string>>>(true);
});
