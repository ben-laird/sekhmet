/**
 * What main `Recovery`'s `orElse`, `andThen` and `when` accept, and the exact
 * type they return: the receiver's residue and error are kept, and the argument
 * supplies one only where the receiver's is `never`. The input is what both
 * repair: an argument may repair less than the receiver does.
 */

import { Err, Ok } from "@sekhmet/panic/outcome";
import { resolved } from "@sekhmet/vow";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import type * as mini from "../mini/mod.ts";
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
