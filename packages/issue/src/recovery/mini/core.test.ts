import { Some } from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result/mini";
import { Err, Ok, type Outcome } from "@sekhmet/panic/outcome/mini";
import { Struct } from "@sekhmet/primordials/struct";
import {
	isPending,
	resolved,
	value,
	vowWithResolver,
	wait,
} from "@sekhmet/vow/mini";
import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { fail, Recovery, run, succeed, sync } from "./core.ts";

Deno.test("new Recovery(fn) wraps a repair, and run() calls it with the value", () => {
	// Given: a recovery that records the value it repairs
	/** The config path the recovery is run on; its length is the residue. */
	const PATH = "app.json";

	const seen: string[] = [];
	const recovery = new Recovery((path: string) => {
		seen.push(path);
		return resolved(Ok<number, never>(path.length));
	});

	// When: it is run
	const ran = run(recovery, PATH);

	// Then: it is a Struct, it saw the value, and its vow already holds Ok
	assertInstanceOf(recovery, Struct, "a Recovery should be a Struct");

	assertEquals(seen, [PATH], "run should call the repair with the value");

	assertEquals(
		value(ran),
		Some(Ok(PATH.length)),
		"a sync repair's vow should already hold its Ok",
	);
});

Deno.test("run() of an async recovery stays pending until it settles", async () => {
	// Given: a recovery waiting on a resolver
	/** The error the recovery settles with. */
	const OFFLINE = "offline";

	const { vow, resolve } = vowWithResolver<Outcome<number, string>>();
	const recovery = new Recovery((_: string) => vow);

	// When: it is run, then settled
	const ran = run(recovery, "app.json");
	const before = isPending(ran);
	resolve(Err(OFFLINE));

	// Then: it was pending, and resolves with the result
	assert(before, "an async recovery should be pending until it settles");

	assertEquals(
		await wait(ran),
		Err(OFFLINE),
		"the run should resolve with what the recovery settled",
	);
});

Deno.test("succeed() always yields its residue, synchronously", () => {
	// Given: a recovery that succeeds with a config
	/** The config the recovery always yields. */
	const CONFIG = { port: 8080 };

	const useDefault = succeed<string, { port: number }>(CONFIG);

	// When: it is run on different values
	const results = ["a", "b"].map((path) => value(run(useDefault, path)));

	// Then: each is already Ok with the same residue
	assertEquals(
		results,
		[Some(Ok(CONFIG)), Some(Ok(CONFIG))],
		"succeed should yield its residue at once, whatever the value",
	);
});

Deno.test("fail() always fails with its error, synchronously", () => {
	// Given: a recovery that fails
	/** The error the recovery always fails with. */
	const READ_ONLY = "read-only";

	const readOnly = fail<string, string>(READ_ONLY);

	// When: it is run
	const ran = value(run(readOnly, "app.json"));

	// Then: it is already Err
	assertEquals(
		ran,
		Some(Err(READ_ONLY)),
		"fail should fail with its error at once",
	);
});

Deno.test("sync() wraps a Result-returning repair in a resolved vow", () => {
	// Given: a synchronous parser
	/** Text that parses as a port. */
	const GOOD = "8080";

	/** Text that doesn't parse as a port. */
	const BAD = "eighty";

	const parsePort = sync((text: string): result.Result<number, string> => {
		const port = Number(text);
		if (Number.isInteger(port)) {
			return result.Ok(port);
		}
		return result.Err(`not a port: ${text}`);
	});

	// When: it is run on good and bad input
	const good = value(run(parsePort, GOOD));
	const bad = value(run(parsePort, BAD));

	// Then: both are already resolved with the parser's results
	assertEquals(
		good,
		Some(Ok(Number(GOOD))),
		"a repair's Ok should already be resolved as Ok",
	);

	assertEquals(
		bad,
		Some(Err(`not a port: ${BAD}`)),
		"a repair's Err should already be resolved as Err",
	);
});

Deno.test("Recovery is contravariant in its value: a wider one fits a narrower use", () => {
	// Given: a recovery that accepts any value
	/** The residue the recovery always yields. */
	const RESIDUE = 1;

	const anything: Recovery<unknown, number, never> = succeed(RESIDUE);

	// When: it is used where a recovery of strings is expected
	const ofStrings: Recovery<string, number, never> = anything;

	// Then: it is the same recovery
	assertEquals(
		value(run(ofStrings, "x")),
		Some(Ok(RESIDUE)),
		"the narrowed view should run the same recovery",
	);
});

Deno.test("Recovery is contravariant in what it repairs", () => {
	// Given: a recovery of paths and codes, and one of paths alone
	const repairsAny = succeed<string | number, number>(8080);
	const repairsPath = succeed<string, number>(8080);

	// When: each is used as the other

	// Then: the one that repairs more fits, and not the reverse
	const asPath: Recovery<string, number, never> = repairsAny;
	// @ts-expect-error: a recovery of paths can't repair a code
	const asAny: Recovery<string | number, number, never> = repairsPath;

	assertInstanceOf(asPath, Recovery, "the wider recovery should fit");

	assertInstanceOf(
		asAny,
		Recovery,
		"the misuse should only fail to type-check",
	);
});
