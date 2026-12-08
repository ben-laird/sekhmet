import { Some } from "@sekhmet/enum/option/mini";
import * as result from "@sekhmet/enum/result/mini";
import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome/mini";
import {
	resolved,
	type Vow,
	value,
	vowWithResolver,
	wait,
} from "@sekhmet/vow/mini";
import { assertEquals } from "@std/assert";
import { fail, Recovery, run, succeed } from "./core.ts";
import {
	andThen,
	inspect,
	inspectErr,
	map,
	mapErr,
	mapInput,
} from "./transform.ts";

Deno.test("map() maps the residue and passes a failure through", () => {
	// Given: a succeeding and a failing recovery
	/** The residue the succeeding recovery yields. */
	const PORT = 80;

	/** The error the failing recovery fails with. */
	const OFFLINE = "offline";

	const ok: Recovery<string, number, string> = succeed(PORT);
	const failing: Recovery<string, number, string> = fail(OFFLINE);

	// When: mapping each one's residue
	const mapped = [ok, failing].map((recovery) => {
		return value(
			run(
				map(recovery, (port) => ({ port })),
				"app.json",
			),
		);
	});

	// Then: only the residue changed
	assertEquals(
		mapped,
		[Some(Ok(result.Ok({ port: PORT }))), Some(Ok(result.Err(OFFLINE)))],
		"map should map the residue and pass the failure through",
	);
});

Deno.test("mapErr() maps the error and passes a success through", () => {
	// Given: a succeeding and a failing recovery
	/** The residue the succeeding recovery yields. */
	const PORT = 80;

	/** The error the failing recovery fails with; its length is the mapped error. */
	const OFFLINE = "offline";

	const ok: Recovery<string, number, string> = succeed(PORT);
	const failing: Recovery<string, number, string> = fail(OFFLINE);

	// When: mapping each one's error
	const mapped = [ok, failing].map((recovery) => {
		return value(
			run(
				mapErr(recovery, (e) => e.length),
				"app.json",
			),
		);
	});

	// Then: only the error changed
	assertEquals(
		mapped,
		[Some(Ok(result.Ok(PORT))), Some(Ok(result.Err(OFFLINE.length)))],
		"mapErr should map the error and pass the success through",
	);
});

Deno.test("andThen() runs the next step on the residue, and skips it on failure", () => {
	// Given: a step that rejects privileged ports, and a log of its runs
	/** A privileged port, which the step rejects. */
	const LOW_PORT = 80;

	/** An unprivileged port, which the step accepts. */
	const HIGH_PORT = 8080;

	/** The highest privileged port. */
	const PRIVILEGED_PORT_LIMIT = 1024;

	/** The error the step rejects a privileged port with. */
	const PRIVILEGED = "privileged port";

	/** The error the failing recovery fails with. */
	const OFFLINE = "offline";

	const seen: number[] = [];
	const checked = (recovery: Recovery<string, number, string>) => {
		return andThen(recovery, (port) => {
			seen.push(port);
			return resolved<Outcome<result.Result<string, string>>>(
				port > PRIVILEGED_PORT_LIMIT
					? Ok(result.Ok(`:${port}`))
					: Ok(result.Err(PRIVILEGED)),
			);
		});
	};

	// When: it follows a success, a high port, and a failure
	const low = value(run(checked(succeed(LOW_PORT)), "app.json"));
	const high = value(run(checked(succeed(HIGH_PORT)), "app.json"));
	const failed = value(run(checked(fail(OFFLINE)), "app.json"));

	// Then: the step decided the first two, and never ran for the failure
	assertEquals(
		low,
		Some(Ok(result.Err(PRIVILEGED))),
		"the step should reject a privileged port",
	);

	assertEquals(
		high,
		Some(Ok(result.Ok(`:${HIGH_PORT}`))),
		"the step should accept a high port",
	);

	assertEquals(
		failed,
		Some(Ok(result.Err(OFFLINE))),
		"a failure should pass through without the step",
	);

	assertEquals(
		seen,
		[LOW_PORT, HIGH_PORT],
		"the step should run for each residue, and never for the failure",
	);
});

Deno.test("andThen() waits for an async next step", async () => {
	// Given: a next step that settles later
	/** The residue the async step settles with. */
	const STEP_RESIDUE = 1;

	const { vow, resolve } =
		vowWithResolver<Outcome<result.Result<number, string>>>();
	const chained = andThen(succeed<string, number>(80), () => vow);

	// When: it is run, then the step settles
	const ran = run(chained, "app.json");
	resolve(Ok(result.Ok(STEP_RESIDUE)));

	// Then: the step's result is the composite's
	assertEquals(
		await wait(ran),
		Ok(result.Ok(STEP_RESIDUE)),
		"the composite should settle with the async step's result",
	);
});

Deno.test("mapInput() adapts the recovery to another value type", () => {
	// Given: a recovery of paths, and the values it should repair
	/** The config path the file holds; its length is the residue. */
	const PATH = "app.json";

	const seen: string[] = [];
	const byPath = new Recovery((path: string) => {
		seen.push(path);
		return resolved(Ok(result.Ok<number, never>(path.length)));
	});
	const byFile = mapInput(
		byPath,
		(file: { readonly path: string }) => file.path,
	);

	// When: the adapted recovery runs on a file
	const ran = value(run(byFile, { path: PATH }));

	// Then: the original saw the adapted value
	assertEquals(
		ran,
		Some(Ok(result.Ok(PATH.length))),
		"the adapted recovery should yield the original's residue",
	);

	assertEquals(
		seen,
		[PATH],
		"the original recovery should see the adapted value",
	);
});

Deno.test("inspect() sees each residue and passes the result on", () => {
	// Given: a log
	/** The residue the succeeding recovery yields. */
	const PORT = 80;

	/** The error the failing recovery fails with. */
	const OFFLINE = "offline";

	const ok: Recovery<string, number, string> = succeed(PORT);
	const failing: Recovery<string, number, string> = fail(OFFLINE);
	const seen: number[] = [];

	// When: a succeeding and a failing recovery are inspected and run
	const results = [ok, failing].map((recovery) => {
		return value(
			run(
				inspect(recovery, (port) => seen.push(port)),
				"app.json",
			),
		);
	});

	// Then: it saw the one residue, and both results are unchanged
	assertEquals(seen, [PORT], "inspect should see the one residue");

	assertEquals(
		results,
		[Some(Ok(result.Ok(PORT))), Some(Ok(result.Err(OFFLINE)))],
		"inspect should leave both results unchanged",
	);
});

Deno.test("inspectErr() sees each error and passes the result on", () => {
	// Given: a log
	/** The residue the succeeding recovery yields. */
	const PORT = 80;

	/** The error the failing recovery fails with. */
	const OFFLINE = "offline";

	const ok: Recovery<string, number, string> = succeed(PORT);
	const failing: Recovery<string, number, string> = fail(OFFLINE);
	const seen: string[] = [];

	// When: a succeeding and a failing recovery are inspected and run
	const results = [ok, failing].map((recovery) => {
		return value(
			run(
				inspectErr(recovery, (e) => seen.push(e)),
				"app.json",
			),
		);
	});

	// Then: it saw the one error, and both results are unchanged
	assertEquals(seen, [OFFLINE], "inspectErr should see the one error");

	assertEquals(
		results,
		[Some(Ok(result.Ok(PORT))), Some(Ok(result.Err(OFFLINE)))],
		"inspectErr should leave both results unchanged",
	);
});

Deno.test("map(), mapErr(), andThen() and the inspectors pass a Panicked outcome through", () => {
	// Given: a recovery whose outcome is Panicked, and counting steps
	/** The value every transform is run on. */
	const PATH = "app.json";

	const bug = new Error("bad cache");
	const broken = new Recovery((_: string) => {
		return resolved(Panicked<result.Result<number, string>>(bug));
	});
	let calls = 0;
	const count = (): void => {
		calls += 1;
	};

	// When: each transform is run on it
	const vows: Vow<Outcome<result.Result<number, unknown>>>[] = [
		run(
			map(broken, (port) => port + 1),
			PATH,
		),
		run(
			mapErr(broken, (error) => error.length),
			PATH,
		),
		run(
			andThen(broken, (port) => {
				count();
				return resolved(Ok(result.Ok<number, string>(port)));
			}),
			PATH,
		),
		run(inspect(broken, count), PATH),
		run(inspectErr(broken, count), PATH),
	];
	const results = vows.map((vow) => value(vow));

	// Then: each is the same Panicked outcome, and no step ran
	assertEquals(
		results,
		Array(vows.length).fill(Some(Panicked(bug))),
		"every transform should pass the Panicked outcome through",
	);

	assertEquals(calls, 0, "no step should run on a Panicked outcome");
});
