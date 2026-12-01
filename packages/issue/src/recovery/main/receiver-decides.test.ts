/**
 * What main `Recovery`'s `orElse`, `andThen` and `when` accept, and the exact
 * type they return: the receiver's residue and error are kept, and the argument
 * supplies one only where the receiver's is `never`. The input is what both
 * repair: an argument may repair less than the receiver does.
 */

import { Err, Ok, type Outcome } from "@sekhmet/panic/outcome";
import * as miniOutcome from "@sekhmet/panic/outcome/mini";
import { resolved, type Vow } from "@sekhmet/vow";
import * as miniVow from "@sekhmet/vow/mini";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as mini from "../mini/mod.ts";
import { fail, Recovery, succeed } from "./mod.ts";

/** Nothing was found under an id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** The caller may not read it. */
class Denied {
	/** Who asked */
	readonly user = "b";
}

/** A missing file. */
class Missing extends Error {}

/** A slow file, which has everything {@linkcode Missing} has. */
class Timeout extends Error {
	/** How long was waited */
	readonly ms = 1;
}

/** Where a config comes from. */
type Source = { readonly kind: "file" } | { readonly kind: "remote" };

/** A residue with an optional field. */
interface Settings {
	/** The port */
	readonly port: number;

	/** The host, if any */
	readonly host?: string;
}

/** A recovery of paths, which yields nothing: its residue is open. */
const noBackup = fail<string, string>("no backup");

/** A recovery of paths that yields `residue`. */
const yielding = <R>(residue: R): Recovery<string, R, string> => {
	return new Recovery((_) => resolved(Ok<R, string>(residue)));
};

Deno.test("orElse takes the built recovery's residue where the receiver has none", async () => {
	// Given: recoveries of one residue, of a declared union, and of `any`
	/** The residue the fallback yields. */
	const PORT = 8080;

	const single = yielding(new NotFound());
	const union = yielding<NotFound | Denied>(new Denied());
	const fitting = yielding<Missing | Timeout>(new Missing());
	const untyped =
		yielding<
			// deno-lint-ignore no-explicit-any
			any
		>(1);

	// When: a fail is followed by each
	const one = noBackup.orElse(() => single);
	const either = noBackup.orElse(() => union);
	const members = noBackup.orElse(() => fitting);
	const anything = noBackup.orElse(() => untyped);
	const inline = noBackup.orElse(() => succeed<string, number>(PORT));

	// Then: the residue is exactly the fallback's, a union kept whole
	assertType<IsExact<typeof one, Recovery<string, NotFound, string>>>(true);
	assertType<
		IsExact<typeof either, Recovery<string, NotFound | Denied, string>>
	>(true);
	assertType<
		IsExact<typeof members, Recovery<string, Missing | Timeout, string>>
	>(true);
	// deno-lint-ignore no-explicit-any
	assertType<IsExact<typeof anything, Recovery<string, any, string>>>(true);

	assertEquals(
		(await inline.run("app.json").wait()).unwrap(),
		PORT,
		"the fail should fall back to the port",
	);
});

Deno.test("orElse leaves a residue that nothing fixes open", () => {
	// Given: a builder whose residue is its own
	const build = <R>(error: string): Recovery<string, R, number> => {
		return new Recovery((_) => resolved(Err<R, number>(error.length)));
	};

	// When: it follows a fail, and a recovery with a residue
	const open = noBackup.orElse((error) => build(error));
	const decided = yielding(new NotFound()).orElse((error) => build(error));
	const named = yielding(new NotFound()).orElse(build);

	// Then: the residue is never, or the receiver's, and not unknown
	assertType<IsExact<typeof open, Recovery<string, never, number>>>(true);
	assertType<IsExact<typeof decided, Recovery<string, NotFound, number>>>(true);
	assertType<IsExact<typeof named, Recovery<string, NotFound, number>>>(true);
});

Deno.test("orElse keeps the receiver's residue, exactly", () => {
	// Given: recoveries of precise residues
	const ports = yielding<Map<string, number>>(new Map());
	const settings = yielding<Settings>({ port: 80 });
	const mode = yielding<"dev" | "prod">("dev");
	const source = yielding<Source>({ kind: "file" });

	// When: each falls back to a looser value
	const samePorts = ports.orElse(() => succeed(new Map()));
	const sameSettings = settings.orElse(() => succeed({ port: 80 }));
	const sameMode = mode.orElse(() => succeed("prod"));
	const sameSource = source.orElse(() => succeed({ kind: "remote" }));

	// Then: none widens
	assertType<
		IsExact<typeof samePorts, Recovery<string, Map<string, number>, never>>
	>(true);
	assertType<IsExact<typeof sameSettings, Recovery<string, Settings, never>>>(
		true,
	);
	assertType<IsExact<typeof sameMode, Recovery<string, "dev" | "prod", never>>>(
		true,
	);
	assertType<IsExact<typeof sameSource, Recovery<string, Source, never>>>(true);
});

Deno.test("orElse rejects what would widen the receiver's residue", () => {
	// Given: recoveries of one residue, and fallbacks that yield another
	const found = yielding(new NotFound());
	const timedOut = yielding(new Timeout());
	const mode = yielding<"dev" | "prod">("dev");
	const source = yielding<Source>({ kind: "file" });
	const union = yielding<NotFound | Denied>(new Denied());

	// When: each is written (never run)
	const misuses = [
		// @ts-expect-error: an unrelated class
		(): unknown => found.orElse(() => yielding(new Denied())),
		// @ts-expect-error: a declared union that is wider
		(): unknown => found.orElse(() => union),
		// @ts-expect-error: null
		(): unknown => found.orElse(() => succeed(null)),
		// @ts-expect-error: a class the receiver's structurally fits
		(): unknown => timedOut.orElse(() => succeed(new Missing())),
		// @ts-expect-error: another literal
		(): unknown => mode.orElse(() => succeed("production")),
		// @ts-expect-error: a misspelled variant
		(): unknown => source.orElse(() => succeed({ kind: "fil" })),
		(): Recovery<string, NotFound | null, never> => {
			// @ts-expect-error: an annotated result doesn't widen the receiver
			return found.orElse(() => succeed(null));
		},
	];

	// Then: none type-checks
	assertEquals(
		misuses.map((misuse) => typeof misuse),
		misuses.map(() => "function"),
		"the misuses should only be written, never run",
	);
});

Deno.test("orElse ignores an any from its argument, and keeps the receiver's", () => {
	// Given: a recovery of an any residue, and one of a NotFound
	const untyped =
		yielding<
			// deno-lint-ignore no-explicit-any
			any
		>(1);
	const found = yielding(new NotFound());

	// When: each falls back to the other
	const kept = found.orElse(() => untyped);
	const loose = untyped.orElse(() => found);

	// Then: the receiver's type decides
	assertType<IsExact<typeof kept, Recovery<string, NotFound, string>>>(true);
	// deno-lint-ignore no-explicit-any
	assertType<IsExact<typeof loose, Recovery<string, any, string>>>(true);
});

Deno.test("orElse joins the receiver's input with the built recovery's", () => {
	// Given: recoveries of paths, of codes, and of either
	const path = succeed<string, number>(1);
	const code = succeed<number, number>(1);
	const either = succeed<string | number, number>(1);

	// When: each falls back to another
	const fromEither = either.orElse(() => path);
	const toEither = path.orElse(() => either);
	// @ts-expect-error: nothing is both a path and a code
	const misuse = (): unknown => path.orElse(() => code);

	// Then: the composite repairs what both do
	assertType<IsExact<typeof fromEither, Recovery<string, number, never>>>(true);
	assertType<IsExact<typeof toEither, Recovery<string, number, never>>>(true);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("orElse reads an unrelated error from each arm of a union", () => {
	// Given: two recoveries of one residue, failing with a code and a reason
	const pick = ({ coded }: { readonly coded: boolean }) => {
		if (coded) return new Recovery((_: string) => timedOut);

		return new Recovery((_: string) => offline);
	};
	const timedOut = resolved(Err<NotFound, number>(504));
	const offline = resolved(Err<NotFound, string>("offline"));

	// When: their error is mapped to another failure
	const named = pick({ coded: true }).orElse((error) => {
		return fail({ reason: error });
	});

	// Then: the callback is handed either error
	type Named = Recovery<string, NotFound, { reason: string | number }>;
	assertType<IsExact<typeof named, Named>>(true);
});

Deno.test("orElse rejects arms that yield unrelated residues", () => {
	// Given: a recovery that yields a NotFound, or one that yields a Denied
	const pick = ({ found }: { readonly found: boolean }) => {
		return found ? yielding(new NotFound()) : yielding(new Denied());
	};

	// When: recovering either is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: the residue can't be both
		pick({ found: true }).orElse(() => fail(1));
	};

	// Then: it doesn't type-check, until an annotation gives it one type
	const either: Recovery<string, NotFound | Denied, string> = pick({
		found: true,
	});
	const chained = either.orElse(() => fail(1));
	assertType<
		IsExact<typeof chained, Recovery<string, NotFound | Denied, number>>
	>(true);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("orElse takes explicit type arguments, the built error first", () => {
	// Given: a recovery of one residue, and a fallback of a wider one
	const found = yielding(new NotFound());
	const union = yielding<NotFound | Denied>(new Denied());

	// When: naming the error, and naming the receiver's types to widen them
	const coded = found.orElse<number>((error) => fail(error.length));
	const widened = found.orElse<string, string, NotFound | Denied>(() => union);

	// Then: the rest default to the receiver's
	assertType<IsExact<typeof coded, Recovery<string, NotFound, number>>>(true);
	assertType<
		IsExact<typeof widened, Recovery<string, NotFound | Denied, string>>
	>(true);
});

Deno.test("orElse keeps a subclass's types, and rejects a wrong callback", () => {
	// Given: a subclass, the only narrowing a recovery has
	class Backup extends Recovery<string, number, string> {}
	const backup = new Backup((_) => resolved(Err<number, string>("no backup")));

	// When: chaining it, with a callback of its error and of another
	const recovered = backup.orElse((error) => succeed(error.length));
	const misuse = (): void => {
		// @ts-expect-error: the error is a string, not a number
		backup.orElse((error: number) => fail(error));
	};

	// Then: its types are kept, and the mismatch is reported
	assertType<IsExact<typeof recovered, Recovery<string, number, never>>>(true);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("orElse chains in generic code", () => {
	// Given: steps generic over everything a recovery has
	interface Steps<T, R, E> {
		readonly first: Recovery<T, R, E>;
		readonly next: (error: E) => mini.Recovery<T, R, number>;
	}
	const chain = <T, R, E>({ first, next }: Steps<T, R, E>) => {
		return first.orElse(next);
	};
	const open = <T, E>(next: Recovery<T, number, E>): Recovery<T, number, E> => {
		return fail("x").orElse(() => next);
	};

	// When: they are called with types of their own
	const chained = chain({ first: noBackup, next: (e) => fail(e.length) });
	const opened = open(yielding(1));

	// Then: the parameters come out as they went in
	assertType<IsExact<typeof chained, Recovery<string, never, number>>>(true);
	assertType<IsExact<typeof opened, Recovery<string, number, string>>>(true);
});

Deno.test("orElse chains on in generic code after a fallback that only fails", async () => {
	// Given: a recovery and a fallback generic over everything they have
	interface Steps<T, R, E> {
		readonly first: Recovery<T, R, E>;
		readonly last: Recovery<T, R, number>;
	}
	const chain = <T, R, E>({
		first,
		last,
	}: Steps<T, R, E>): Recovery<T, R, number> => {
		return first.orElse((error) => fail(error)).orElse(() => last);
	};

	/** The residue the last fallback yields. */
	const PORT = 8080;

	// When: it is called with types of its own
	const chained = chain({
		first: new Recovery((_: string) => resolved(Err<number, string>("no"))),
		last: new Recovery((_: string) => resolved(Ok<number, number>(PORT))),
	});

	// Then: the fail's open residue leaves the receiver's as it was
	assertType<IsExact<typeof chained, Recovery<string, number, number>>>(true);

	assertEquals(
		(await chained.run("app.json").wait()).unwrap(),
		PORT,
		"the last fallback should yield its port",
	);

	// When: the last fallback yields another residue (never run)
	const misuses = [
		<T, R, E>(first: Recovery<T, R, E>): unknown => {
			const failed = first.orElse((error) => fail(error));
			// @ts-expect-error: a NotFound isn't R
			return failed.orElse(() => succeed(new NotFound()));
		},
		<T, R, U, E>(
			first: Recovery<T, R, E>,
			last: Recovery<T, U, E>,
		): unknown => {
			const failed = first.orElse((error) => fail(error));
			// @ts-expect-error: U isn't R
			return failed.orElse(() => last);
		},
	];

	// Then: neither type-checks
	assertEquals(
		misuses.map((misuse) => typeof misuse),
		misuses.map(() => "function"),
		"the misuses should only be written, never run",
	);
});

/** A recovery of paths that yields a port, and fails with an `E`. */
const failing = <E>(error: E): Recovery<string, number, E> => {
	return new Recovery((_) => resolved(Err<number, E>(error)));
};

/** A step that fails with an `E`. */
const failingStep = <E>(error: E) => {
	return (_: number): Vow<Outcome<boolean, E, unknown>> => {
		return resolved(Err<boolean, E>(error));
	};
};

Deno.test("andThen takes the step's error where the receiver has none", async () => {
	// Given: a recovery that can't fail, and steps that can
	/** The error the failing step reports. */
	const PRIVILEGED = "privileged port";

	const port = succeed<string, number>(80);
	const single = failingStep(new NotFound());
	const union = failingStep<NotFound | Denied>(new Denied());
	const fitting = failingStep<Missing | Timeout>(new Missing());

	// When: each follows, by name, by callback and as another recovery's run
	const one = port.andThen(single);
	const either = port.andThen(union);
	const members = port.andThen(fitting);
	const called = port.andThen((n) => union(n));
	const ran = port.andThen(() =>
		failing<NotFound | Denied>(new Denied()).run("x"),
	);
	const inline = port.andThen((n) => {
		return resolved(n > 1024 ? Ok(n) : Err(PRIVILEGED));
	});

	// Then: the error is exactly the step's, a union kept whole inside its vow
	type Either = Recovery<string, boolean, NotFound | Denied>;
	assertType<IsExact<typeof one, Recovery<string, boolean, NotFound>>>(true);
	assertType<IsExact<typeof either, Either>>(true);
	assertType<
		IsExact<typeof members, Recovery<string, boolean, Missing | Timeout>>
	>(true);
	assertType<IsExact<typeof called, Either>>(true);
	assertType<IsExact<typeof ran, Recovery<string, number, NotFound | Denied>>>(
		true,
	);
	assertType<IsExact<typeof inline, Recovery<string, number, string>>>(true);

	assertEquals(
		(await inline.run("app.json").wait()).unwrapErr(),
		PRIVILEGED,
		"the step's failure should be the composite's",
	);
});

Deno.test("andThen leaves an error that nothing fixes open", () => {
	// Given: a step whose error is its own
	const parse = <T, E>(value: T): Vow<Outcome<T, E, unknown>> => {
		return resolved(Ok<T, E>(value));
	};
	const port = succeed<string, number>(80);
	const found = failing(new NotFound());

	// When: it follows a recovery that can't fail, and one that can
	const open = port.andThen((n) => parse(n));
	const fresh = port.andThen((n) => resolved(Ok(n)));
	const decided = found.andThen((n) => parse(n));
	const named = found.andThen(parse);
	const openNamed = port.andThen(parse);

	// Then: the error is never, or the receiver's
	assertType<IsExact<typeof open, Recovery<string, number, never>>>(true);
	assertType<IsExact<typeof fresh, Recovery<string, number, never>>>(true);
	assertType<IsExact<typeof decided, Recovery<string, number, NotFound>>>(true);
	assertType<IsExact<typeof named, Recovery<string, number, NotFound>>>(true);

	// Then: by name on an open receiver it is unknown, a known limit of the form
	assertType<IsExact<typeof openNamed, Recovery<string, number, unknown>>>(
		true,
	);
});

Deno.test("andThen keeps the receiver's error, exactly", () => {
	// Given: recoveries that fail with precise errors
	const ports = failing<Map<string, number>>(new Map());
	const settings = failing<Settings>({ port: 80 });
	const mode = failing<"dev" | "prod">("dev");
	const source = failing<Source>({ kind: "file" });
	const union = failing<NotFound | Denied>(new Denied());

	// When: a step fails with a looser value, or with one of a union
	const samePorts = ports.andThen((n) => {
		return resolved(n > 1 ? Ok(n) : Err(new Map()));
	});
	const sameSettings = settings.andThen((n) => {
		return resolved(n > 1 ? Ok(n) : Err({ port: 80 }));
	});
	const sameMode = mode.andThen((n) => {
		return resolved(n > 1 ? Ok(n) : Err("prod"));
	});
	const sameSource = source.andThen((n) => {
		return resolved(n > 1 ? Ok(n) : Err({ kind: "remote" }));
	});
	const sameUnion = union.andThen(failingStep(new NotFound()));

	// Then: none widens or narrows
	assertType<
		IsExact<typeof samePorts, Recovery<string, number, Map<string, number>>>
	>(true);
	assertType<IsExact<typeof sameSettings, Recovery<string, number, Settings>>>(
		true,
	);
	assertType<
		IsExact<typeof sameMode, Recovery<string, number, "dev" | "prod">>
	>(true);
	assertType<IsExact<typeof sameSource, Recovery<string, number, Source>>>(
		true,
	);
	assertType<
		IsExact<typeof sameUnion, Recovery<string, boolean, NotFound | Denied>>
	>(true);
});

Deno.test("andThen rejects what would widen the receiver's error", () => {
	// Given: recoveries that fail with one error
	const found = failing(new NotFound());
	const timedOut = failing(new Timeout());
	const mode = failing<"dev" | "prod">("dev");
	const source = failing<Source>({ kind: "file" });

	// When: a step that fails with another is written (never run)
	const misuses = [
		// @ts-expect-error: an unrelated class
		(): unknown => found.andThen(failingStep(new Denied())),
		// @ts-expect-error: a declared union that is wider
		(): unknown => found.andThen(failingStep<NotFound | Denied>(new Denied())),
		// @ts-expect-error: null
		(): unknown => found.andThen(() => resolved(Err(null))),
		// @ts-expect-error: a class the receiver's structurally fits
		(): unknown => timedOut.andThen(failingStep(new Missing())),
		// @ts-expect-error: another literal
		(): unknown => mode.andThen(() => resolved(Err("production"))),
		// @ts-expect-error: a misspelled variant
		(): unknown => source.andThen(() => resolved(Err({ kind: "fil" }))),
	];

	// Then: none type-checks
	assertEquals(
		misuses.map((misuse) => typeof misuse),
		misuses.map(() => "function"),
		"the misuses should only be written, never run",
	);
});

Deno.test("andThen ignores an any from its step, and keeps the receiver's", () => {
	// Given: a step that fails with an any, and recoveries with and without one
	const untyped =
		failingStep<
			// deno-lint-ignore no-explicit-any
			any
		>(1);

	// When: it follows a recovery that fails, and one that can't
	const kept = failing(new NotFound()).andThen(untyped);
	const open = succeed<string, number>(80).andThen(untyped);

	// Then: the any is taken only where the receiver is open
	assertType<IsExact<typeof kept, Recovery<string, boolean, NotFound>>>(true);
	// deno-lint-ignore no-explicit-any
	assertType<IsExact<typeof open, Recovery<string, boolean, any>>>(true);
});

Deno.test("andThen takes a main vow in one arm and a mini one in the other", async () => {
	// Given: a recovery that can't fail, and one that can
	/** A port the steps accept. */
	const PORT = 8080;

	const open = succeed<string, number>(PORT);
	const found = yielding(PORT).mapErr(() => new NotFound());

	// When: each step returns a main vow or a mini one, by the port
	const opened = open.andThen((port) => {
		if (port > 1024) return resolved(Ok(port));

		return miniVow.resolved(miniOutcome.Err(new NotFound()));
	});
	const decided = found.andThen((port) => {
		if (port > 1024) return resolved(Ok(port));

		return miniVow.resolved(miniOutcome.Err(new NotFound()));
	});

	// Then: the two arms are one step, with the error the arms supply
	assertType<IsExact<typeof opened, Recovery<string, number, NotFound>>>(true);
	assertType<IsExact<typeof decided, Recovery<string, number, NotFound>>>(true);

	assertEquals(
		(await opened.run("app.json").wait()).unwrap(),
		PORT,
		"the main arm should run",
	);
});

Deno.test("andThen takes arms that repair unrelated inputs", () => {
	// Given: a recovery of paths, or one of codes, with one error
	const byPath = fail<string, boolean>(false);
	const byCode = fail<number, boolean>(false);
	const pick = ({ path }: { readonly path: boolean }) => {
		return path ? byPath : byCode;
	};

	// When: a step follows either
	const chained = pick({ path: true }).andThen(() => resolved(Ok(1)));

	// Then: each arm keeps what it repairs, since the step reads no input
	type ByPath = Recovery<string, number, boolean>;
	type ByCode = Recovery<number, number, boolean>;
	chained satisfies ByPath | ByCode;
	// @ts-expect-error: it may be a recovery of codes
	chained satisfies ByPath;
});

Deno.test("an argument that mixes a main and a mini value needs an annotation", () => {
	// Given: recoveries of one residue, one of them open
	const open = succeed<string, number>(80);
	const found = yielding(80).mapErr(() => new NotFound());
	const missing = new NotFound();
	const isPath = (error: string): boolean => error === "path";

	// When: a step's one vow holds a main Ok and a mini Err, and a fallback is
	// main in one arm and mini in the other, with nothing naming their type
	const misuses = [
		(): unknown => {
			// @ts-expect-error: the outcome in the vow is two classes
			return open.andThen((port) => {
				return resolved(port > 1 ? Ok(port) : miniOutcome.Err(missing));
			});
		},
		(): unknown => {
			// @ts-expect-error: as on an open receiver
			return found.andThen((port) => {
				return resolved(port > 1 ? Ok(port) : miniOutcome.Err(missing));
			});
		},
		(): unknown => {
			// @ts-expect-error: the arms are two classes
			return noBackup.orElse((error) => {
				return isPath(error) ? mini.succeed<string, number>(1) : fail("no");
			});
		},
		(): unknown => {
			// @ts-expect-error: and so are these
			return noBackup.orElse((error) => {
				return isPath(error) ? succeed<string, number>(1) : mini.fail("no");
			});
		},
	];

	// Then: naming what the argument returns is enough
	const steps = open.andThen(
		(port): Vow<miniOutcome.Outcome<number, NotFound, unknown>> => {
			return resolved(port > 1024 ? Ok(port) : miniOutcome.Err(new NotFound()));
		},
	);
	const fallback = noBackup.orElse(
		(error): mini.Recovery<string, number, string> => {
			return isPath(error) ? mini.succeed(1) : fail("no");
		},
	);
	assertType<IsExact<typeof steps, Recovery<string, number, NotFound>>>(true);
	assertType<IsExact<typeof fallback, Recovery<string, number, string>>>(true);

	assertEquals(
		misuses.map((misuse) => typeof misuse),
		misuses.map(() => "function"),
		"the misuses should only be written, never run",
	);
});

Deno.test("andThen takes a receiver that is a conditional's two arms", () => {
	// Given: a recovery that is a succeed or a fail
	const pickPort = ({ known }: { readonly known: boolean }) => {
		return known ? succeed(8080) : fail("no port");
	};

	// When: a step that can't fail follows, and one that fails as the fail does
	const passed = pickPort({ known: true }).andThen((n) => resolved(Ok(n + 1)));
	const checked = pickPort({ known: true }).andThen(failingStep("low"));
	const misuse = (): void => {
		// @ts-expect-error: the fail's error is a string
		pickPort({ known: true }).andThen(failingStep(new NotFound()));
	};

	// Then: the error is the fail's
	assertType<IsExact<typeof passed, Recovery<unknown, number, string>>>(true);
	assertType<IsExact<typeof checked, Recovery<unknown, boolean, string>>>(true);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("andThen rejects arms that fail with unrelated errors", () => {
	// Given: a recovery that fails with a NotFound, or one with a Denied
	const pick = ({ found }: { readonly found: boolean }) => {
		return found ? failing(new NotFound()) : failing(new Denied());
	};

	// When: chaining either is written (never run)
	const misuse = (): void => {
		// @ts-expect-error: the error can't be both
		pick({ found: true }).andThen((n) => resolved(Ok(n)));
	};

	// Then: it doesn't type-check, until an annotation gives it one type
	const either: Recovery<string, number, NotFound | Denied> = pick({
		found: true,
	});
	const chained = either.andThen((n) => resolved(Ok(n)));
	assertType<
		IsExact<typeof chained, Recovery<string, number, NotFound | Denied>>
	>(true);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("andThen takes explicit type arguments, the residue first", () => {
	// Given: a recovery that fails, and a step that fails with more
	const found = failing(new NotFound());
	const union = failingStep<NotFound | Denied>(new Denied());

	// When: naming the residue, and naming the error to widen it
	const named = found.andThen<boolean>(failingStep(new NotFound()));
	const widened = found.andThen<boolean, NotFound | Denied>(union);

	// Then: the rest default to the receiver's
	assertType<IsExact<typeof named, Recovery<string, boolean, NotFound>>>(true);
	assertType<
		IsExact<typeof widened, Recovery<string, boolean, NotFound | Denied>>
	>(true);
});

Deno.test("andThen chains in generic code", () => {
	// Given: steps generic over everything a recovery has
	interface Steps<T, R, E> {
		readonly first: Recovery<T, R, E>;
		readonly next: (residue: R) => Vow<Outcome<R, E, unknown>>;
	}
	const chain = <T, R, E>({
		first,
		next,
	}: Steps<T, R, E>): Recovery<T, R, E> => {
		return first.andThen(next).andThen(next);
	};
	const opened = <T>(first: Recovery<T, number, never>) => {
		return first.andThen(failingStep(new NotFound()));
	};

	// When: they are called with types of their own
	const chained = chain({
		first: failing(new NotFound()),
		next: (n) => resolved(Ok<number, NotFound>(n)),
	});
	const fails = opened(succeed<string, number>(80));

	// Then: the parameters come out as they went in
	assertType<IsExact<typeof chained, Recovery<string, number, NotFound>>>(true);
	assertType<IsExact<typeof fails, Recovery<string, boolean, NotFound>>>(true);
});

Deno.test("andThen chains on in generic code after a step that can't fail", async () => {
	// Given: a recovery and a step generic over everything they have
	interface Steps<T, R, E> {
		readonly first: Recovery<T, R, E>;
		readonly next: (residue: R) => Vow<Outcome<R, E, unknown>>;
	}
	const chain = <T, R, E>({
		first,
		next,
	}: Steps<T, R, E>): Recovery<T, R, E> => {
		return first.andThen((residue) => resolved(Ok(residue))).andThen(next);
	};

	/** The residue the recovery yields. */
	const PORT = 8080;

	// When: it is called with types of its own
	const chained = chain({
		first: new Recovery((_: string) => resolved(Ok<number, string>(PORT))),
		next: (port) => resolved(Ok<number, string>(port + 1)),
	});

	// Then: the Ok's open error leaves the receiver's as it was
	assertType<IsExact<typeof chained, Recovery<string, number, string>>>(true);

	assertEquals(
		(await chained.run("app.json").wait()).unwrap(),
		PORT + 1,
		"the next step should run on the residue",
	);

	// When: the next step fails with another error (never run)
	const misuses = [
		<T, R, E>(first: Recovery<T, R, E>): unknown => {
			const kept = first.andThen((residue) => resolved(Ok(residue)));
			// @ts-expect-error: a NotFound isn't E
			return kept.andThen(() => resolved(Err(new NotFound())));
		},
		<T, R, E, F>(
			first: Recovery<T, R, E>,
			next: (residue: R) => Vow<Outcome<R, F, unknown>>,
		): unknown => {
			const kept = first.andThen((residue) => resolved(Ok(residue)));
			// @ts-expect-error: F isn't E
			return kept.andThen(next);
		},
	];

	// Then: neither type-checks
	assertEquals(
		misuses.map((misuse) => typeof misuse),
		misuses.map(() => "function"),
		"the misuses should only be written, never run",
	);
});

/** A step generic over its error, which nothing fixes. */
const parse = <T, E>(value: T): Vow<Outcome<T, E, unknown>> => {
	return resolved(Ok<T, E>(value));
};

/** A fallback generic over its residue, which nothing fixes. */
const build = <R, E>(error: E): Recovery<unknown, R, E> => {
	return new Recovery((_) => resolved(Err<R, E>(error)));
};

Deno.test("andThen takes the rest of a generic error after a step that has part", async () => {
	// Given: a helper whose recovery's error is a union, whose first step has
	// the generic part, and whose second has the rest
	type Step<E> = (port: number) => Vow<Outcome<number, E, unknown>>;
	const chain = <T, E>(
		first: Recovery<T, number, E | NotFound>,
		step: Step<E>,
	): Recovery<T, never, E | NotFound> => {
		return first.andThen(step).andThen(() => resolved(Err(new NotFound())));
	};

	// When: it is called with types of its own
	const chained = chain(
		succeed<string, number>(80).mapErr((): string | NotFound => "no"),
		(port) => resolved(Ok<number, string>(port)),
	);

	// Then: the error is the recovery's, and the last step fails
	type Chained = Recovery<string, never, string | NotFound>;
	assertType<IsExact<typeof chained, Chained>>(true);

	assertInstanceOf(
		(await chained.run("app.json").wait()).unwrapErr(),
		NotFound,
		"the last step's failure should be the composite's",
	);

	// When: the second step has neither part (never run)
	const misuse = <T, E>(
		first: Recovery<T, number, E | NotFound>,
		step: Step<E>,
	): unknown => {
		// @ts-expect-error: a Denied is neither E nor a NotFound
		return first.andThen(step).andThen(() => resolved(Err(new Denied())));
	};

	// Then: it doesn't type-check
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("orElse takes the rest of a generic residue after a fallback that has part", async () => {
	// Given: a helper whose recovery's residue is a union, whose first fallback
	// has the generic part, and whose second has the rest
	const chain = <T, R, E>(
		first: Recovery<T, R | NotFound, E>,
		second: Recovery<T, R, E>,
	): Recovery<T, R | NotFound, never> => {
		return first.orElse(() => second).orElse(() => succeed(new NotFound()));
	};

	// When: it is called with types of its own
	const chained = chain(
		fail<string, string>("first").map((): number | NotFound => 1),
		fail<string, string>("second").map(() => 1),
	);

	// Then: the residue is the recovery's, and the last fallback yields it
	type Chained = Recovery<string, number | NotFound, never>;
	assertType<IsExact<typeof chained, Chained>>(true);

	assertInstanceOf(
		(await chained.run("app.json").wait()).unwrap(),
		NotFound,
		"the last fallback's residue should be the composite's",
	);

	// When: the second fallback has neither part (never run)
	const misuse = <T, R, E>(
		first: Recovery<T, R | NotFound, E>,
		second: Recovery<T, R, E>,
	): unknown => {
		const either = first.orElse(() => second);
		// @ts-expect-error: a Denied is neither R nor a NotFound
		return either.orElse(() => succeed(new Denied()));
	};

	// Then: it doesn't type-check
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("andThen needs an open step annotated in generic code, after one step per part", async () => {
	// Given: a recovery whose error is a union, a step that has its generic
	// part, and one that has the rest
	/** The residue the open step yields. */
	const PORT = 80;

	type First<T, E> = Recovery<T, number, E | NotFound>;
	type Step<E> = (port: number) => Vow<Outcome<number, E, unknown>>;
	const missing = () => resolved(Err(new NotFound()));

	// When: a step that leaves the error open says so, names the receiver's, is
	// called on an annotated receiver, or supplies it
	const annotated = <T, E>(first: First<T, E>, step: Step<E>): First<T, E> => {
		const both = first.andThen(step).andThen(missing);
		return both.andThen(
			(): Vow<Outcome<number, never, unknown>> => parse(PORT),
		);
	};
	const named = <T, E>(first: First<T, E>, step: Step<E>): First<T, E> => {
		const both = first.andThen(step).andThen(missing);
		return both.andThen<number, E | NotFound>(() => parse(PORT));
	};
	const received = <T, E>(first: First<T, E>, step: Step<E>): First<T, E> => {
		const both: First<T, E> = first.andThen(step).andThen(missing);
		return both.andThen((port) => parse(port));
	};
	const inline = <T, E>(first: First<T, E>, step: Step<E>): First<T, E> => {
		const both = first.andThen(step).andThen(missing);
		return both.andThen(() => resolved(Ok<number, never>(PORT)));
	};
	const apart = <T, E>(first: First<T, E>, step: Step<E>): First<T, E> => {
		const both = first.andThen(step).andThen(missing);
		const opened = both.andThen(() => resolved(Ok(PORT)));
		return opened;
	};

	// Then: each fails as its second step does
	const first = succeed<string, number>(PORT).mapErr(
		(): string | NotFound => "no",
	);
	const step = (port: number) => resolved(Ok<number, string>(port));
	const chains = [annotated, named, received, inline, apart].map((chain) => {
		return chain(first, step);
	});
	const ends = await Promise.all(
		chains.map((chain) => chain.run("app.json").wait()),
	);

	assertEquals(
		ends.map((end) => end.isErr()),
		chains.map(() => true),
		"the second step's failure should be each composite's",
	);

	// When: the step doesn't say so, or the error is narrowed to one part
	const misuses = [
		<T, E>(first: First<T, E>, step: Step<E>): First<T, E> => {
			const both = first.andThen(step).andThen(missing);
			// @ts-expect-error: what Ok leaves open isn't settled
			return both.andThen(() => resolved(Ok(PORT)));
		},
		<T, E>(first: First<T, E>, step: Step<E>): First<T, E> => {
			const both = first.andThen(missing).andThen(() => step(PORT));
			// @ts-expect-error: nor in the other order
			return both.andThen(() => resolved(Ok(PORT)));
		},
		<T, E>(first: First<T, E>, step: Step<E>): unknown => {
			const both = first.andThen(step).andThen(missing);
			// @ts-expect-error: nor what a generic step does, annotated or not
			return both.andThen((port) => parse(port));
		},
		<T, E>(first: First<T, E>, step: Step<E>): Recovery<T, number, E> => {
			return first.andThen(step).mapErr((error): E => {
				if (error instanceof NotFound) throw error;
				// @ts-expect-error: Decided<E | NotFound, E> isn't narrowed to E
				return error;
			});
		},
	];

	// Then: none type-checks
	assertEquals(
		misuses.map((misuse) => typeof misuse),
		misuses.map(() => "function"),
		"the misuses should only be written, never run",
	);
});

Deno.test("orElse needs an open fallback annotated in generic code, after one fallback per part", async () => {
	// Given: a recovery whose residue is a union, a fallback that has its
	// generic part, and one that has the rest
	/** The error the open fallback fails with. */
	const CODE = 1;

	type First<T, R, E> = Recovery<T, R | NotFound, E>;
	const missing = () => succeed(new NotFound());

	// When: a fallback that leaves the residue open says so, names the
	// receiver's, is called on an annotated receiver, or is a fail
	const annotated = <T, R, E>(
		first: First<T, R, E>,
		second: Recovery<T, R, E>,
	): First<T, R, number> => {
		const either = first.orElse(() => second).orElse(missing);
		return either.orElse((): Recovery<unknown, never, number> => build(CODE));
	};
	const named = <T, R, E>(
		first: First<T, R, E>,
		second: Recovery<T, R, E>,
	): First<T, R, number> => {
		const either = first.orElse(() => second).orElse(missing);
		return either.orElse<number, T, R | NotFound>(() => build(CODE));
	};
	const received = <T, R, E>(
		first: First<T, R, E>,
		second: Recovery<T, R, E>,
	): First<T, R, number> => {
		const either: First<T, R, never> = first
			.orElse(() => second)
			.orElse(missing);
		// {}
		return either.orElse(() => build(CODE));
	};
	const failed = <T, R, E>(
		first: First<T, R, E>,
		second: Recovery<T, R, E>,
	): First<T, R, number> => {
		const either = first.orElse(() => second).orElse(missing);
		return either.orElse(() => fail(CODE));
	};

	// Then: each yields what its second fallback does
	const first = fail<string, string>("first").map((): number | NotFound => 1);
	const second = fail<string, string>("second").map(() => 1);
	const chains = [annotated, named, received, failed].map((chain) => {
		return chain(first, second);
	});
	const ends = await Promise.all(
		chains.map((chain) => chain.run("app.json").wait()),
	);

	assertEquals(
		ends.map((end) => end.unwrap() instanceof NotFound),
		chains.map(() => true),
		"the second fallback's residue should be each composite's",
	);

	// When: the fallback doesn't say so, or the residue is narrowed to one part
	const misuses = [
		<T, R, E>(first: First<T, R, E>, second: Recovery<T, R, E>): unknown => {
			const either = first.orElse(() => second).orElse(missing);
			// @ts-expect-error: the residue that build leaves open isn't settled
			return either.orElse(() => build(CODE));
		},
		<T, R, E>(first: First<T, R, E>, second: Recovery<T, R, E>): unknown => {
			const either = first.orElse(missing).orElse(() => second);
			// @ts-expect-error: nor in the other order
			return either.orElse(() => build(CODE));
		},
		<T, R, E>(
			first: First<T, R, E>,
			second: Recovery<T, R, E>,
		): Recovery<T, R, E> => {
			return first
				.orElse(() => second)
				.map((residue): R => {
					if (residue instanceof NotFound) throw residue;
					// @ts-expect-error: Decided<R | NotFound, R> isn't narrowed to R
					return residue;
				});
			// {}
		},
	];

	// Then: none type-checks
	assertEquals(
		misuses.map((misuse) => typeof misuse),
		misuses.map(() => "function"),
		"the misuses should only be written, never run",
	);
});

Deno.test("a generic step passed by name to a generic receiver doesn't give back its types", () => {
	// Given: a recovery generic over everything it has
	type Any<T, R, E> = Recovery<T, R, E>;

	// When: a generic step or fallback is passed by name, and the result isn't
	// annotated, or its types are named, or it is called in a callback
	const chained = <T, R, E>(
		first: Any<T, R, E>,
		next: (residue: R) => Vow<Outcome<R, E, unknown>>,
	): unknown => first.andThen(parse).andThen(next);
	const named = <T, R, E>(first: Any<T, R, E>): Any<T, R, E> => {
		return first.andThen<R>(parse).orElse<E>(build);
	};
	const instantiated = <T, R, E>(first: Any<T, R, E>): Any<T, R, E> => {
		return first.andThen(parse<R, E>).orElse(build<R, E>);
	};
	const called = <T, R, E>(first: Any<T, R, E>): Any<T, R, E> => {
		return first
			.andThen((residue) => parse(residue))
			.orElse((error) => build(error));
		// {}
	};
	const concrete = <T>(
		first: Any<T, number, string>,
	): Any<T, number, string> => {
		return first.andThen(parse).orElse(build);
	};

	// When: it is passed by name where the receiver's types are wanted
	const misuses = [
		// @ts-expect-error: Decided<E, unknown> isn't E
		<T, R, E>(first: Any<T, R, E>): Any<T, R, E> => first.andThen(parse),
		// @ts-expect-error: Decided<R, unknown> isn't R
		<T, R, E>(first: Any<T, R, E>): Any<T, R, E> => first.orElse(build),
	];

	// Then: the first five type-check, and the misuses don't
	const kept = called(failing("no"));
	assertType<IsExact<typeof kept, Recovery<string, number, string>>>(true);

	assertEquals(
		[chained, named, instantiated, concrete, ...misuses].map((each) => {
			return typeof each;
		}),
		["function", "function", "function", "function", "function", "function"],
		"each should only be written",
	);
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

	// Then: it repairs paths
	assertType<IsExact<typeof guarded, Recovery<string, number, string>>>(true);

	assertEquals(
		(await guarded.run("dev.json").wait()).unwrap(),
		PORT,
		"a value that passes the test should be repaired",
	);
});

Deno.test("when joins the receiver's input with its test's", () => {
	// Given: a recovery of paths and codes, and one of paths
	const readAny = fail<string | number, boolean>(false);
	const readPath = succeed<string, number>(3000);

	// When: guarding them with tests of less, the same, more and something else
	const less = readAny.when({
		test: (path: string) => path.startsWith("dev"),
		otherwise: "no",
	});
	const same = readAny.when({ test: (value) => value !== "", otherwise: "no" });
	const more = readPath.when({
		test: (value: unknown) => value !== "",
		otherwise: "no",
	});
	const misuse = (): void => {
		readPath.when({
			// @ts-expect-error: the recovery repairs a string, not a number
			test: (code: number) => code > 400,
			otherwise: "no",
		});
	};

	// Then: the result repairs what both do
	type Failure = string | boolean;
	assertType<IsExact<typeof less, Recovery<string, never, Failure>>>(true);
	assertType<IsExact<typeof same, Recovery<string | number, never, Failure>>>(
		true,
	);
	assertType<IsExact<typeof more, Recovery<string, number, string>>>(true);

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("when adds its own failure to the receiver's", async () => {
	// Given: a recovery that fails with a NotFound, and one that can't fail
	/** The failure of a value the test rejects. */
	const SKIPPED = "skipped";

	const found = yielding(80).mapErr(() => new NotFound());
	const open = succeed<string, number>(80);
	const test = (path: string): boolean => path.startsWith("dev");

	// When: each is guarded, with failures of several types
	const either = found.when({ test, otherwise: new Denied() });
	const literal = found.when({ test, otherwise: SKIPPED });
	const exact = found.when<typeof SKIPPED>({ test, otherwise: SKIPPED });
	const careless = found.when({ test, otherwise: null });
	const only = open.when({ test, otherwise: new Denied() });

	// Then: either error can come out, so the result names both
	type Guarded<E> = Recovery<string, number, NotFound | E>;
	assertType<IsExact<typeof either, Guarded<Denied>>>(true);
	assertType<IsExact<typeof literal, Guarded<string>>>(true);
	assertType<IsExact<typeof exact, Guarded<"skipped">>>(true);
	assertType<IsExact<typeof only, Recovery<string, number, Denied>>>(true);

	// Then: so does a careless null
	assertType<IsExact<typeof careless, Guarded<null>>>(true);

	assertEquals(
		(await literal.run("app.json").wait()).unwrapErr(),
		SKIPPED,
		"a value the test rejects should fail with otherwise",
	);
});

Deno.test("when takes a conditional's two arms, unless their inputs are unrelated", () => {
	// Given: a succeed or a fail, and recoveries of unrelated inputs
	const pickPort = ({ known }: { readonly known: boolean }) => {
		return known ? succeed(8080) : fail("no port");
	};
	const pickInput = ({ byPath }: { readonly byPath: boolean }) => {
		return byPath ? fail<string, number>(404) : fail<number, number>(500);
	};

	// When: guarding each
	const guarded = pickPort({ known: true }).when({
		test: (path: string) => path.startsWith("dev"),
		otherwise: false,
	});
	const misuse = (): void => {
		// @ts-expect-error: nothing is both a path and a code
		pickInput({ byPath: true }).when({ test: () => true, otherwise: "no" });
	};

	// Then: the first fails either way, and the second doesn't type-check
	guarded satisfies Recovery<string, number, string | boolean>;

	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never run",
	);
});

Deno.test("when takes explicit type arguments, the error first", () => {
	// Given: a recovery of paths
	const readPath = succeed<string, number>(3000);

	// When: naming the error for a rejected value, and the input too
	const named = readPath.when<string>({
		test: (path) => path.startsWith("dev"),
		otherwise: "no",
	});
	const narrowed = readPath.when<string, "dev.json" | "app.json">({
		test: (path) => path === "dev.json",
		otherwise: "no",
	});

	// Then: the input defaults to the receiver's
	assertType<IsExact<typeof named, Recovery<string, number, string>>>(true);
	assertType<
		IsExact<typeof narrowed, Recovery<"dev.json" | "app.json", number, string>>
	>(true);
});

Deno.test("andThen and when keep a subclass's types", () => {
	// Given: a subclass, the only narrowing a recovery has
	class DefaultPort extends Recovery<string, number, never> {}
	const useDefault = new DefaultPort((_) => resolved(Ok(8080)));

	// When: guarding it, and following it with a step that can fail
	const guarded = useDefault.when({
		test: (path) => path.startsWith("dev"),
		otherwise: false,
	});
	const checked = useDefault.andThen(failingStep(new NotFound()));

	// Then: each is a recovery of the subclass's input
	assertType<IsExact<typeof guarded, Recovery<string, number, boolean>>>(true);
	assertType<IsExact<typeof checked, Recovery<string, boolean, NotFound>>>(
		true,
	);
});
