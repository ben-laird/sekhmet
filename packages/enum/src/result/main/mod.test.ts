import { assertEquals, assertInstanceOf, unreachable } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as coreMini from "@/src/core/mini/mod.ts";
import { None, Option, Some } from "@/src/option/main/mod.ts";
import * as mini from "../mini/mod.ts";
import {
	Err,
	fallible,
	fallibleAsync,
	Ok,
	promiseResult,
	Result,
} from "./mod.ts";

Deno.test("Result methods chain on main constructors", () => {
	// Given: a main Ok and a main Err
	/** The value the Ok holds, which clears andThen()'s bound once mapped. */
	const VALUE = 2;

	/** The error the Err holds. */
	const ERROR = "bad";

	const ok = Ok<number, string>(VALUE);
	const err = Err<number, string>(ERROR);

	// When: chaining transformations on each
	const fromOk = ok
		.map((n) => n + 1)
		.andThen((n) => (n > 2 ? Ok(n * 2) : Err("small")))
		.unwrapOr(0);
	// {}
	const fromErr = err.mapErr((e) => e.toUpperCase()).unwrapErr();

	// Then: every step ran
	assertEquals(
		fromOk,
		(VALUE + 1) * 2,
		"an Ok should run map, andThen and unwrapOr in turn",
	);

	assertEquals(
		fromErr,
		ERROR.toUpperCase(),
		"an Err should run mapErr and unwrapErr in turn",
	);
});

Deno.test("main Result is an instance of mini Result and mini Enum", () => {
	// Given: a main Ok
	/** The value the Ok holds. */
	const VALUE = 1;

	const result = Ok(VALUE);

	// When: checking it against the mini classes
	const classes = [
		result instanceof Result,
		result instanceof mini.Result,
		result instanceof coreMini.Enum,
	];

	// Then: it is all of them, so mini functions accept it
	assertEquals(
		classes,
		[true, true, true],
		"a main Ok should be a main Result, a mini Result and a mini Enum",
	);

	assertEquals(
		mini.unwrap(result),
		VALUE,
		"mini unwrap() should accept a main Result",
	);
});

Deno.test("Result.ok and Result.err return main Options", () => {
	// Given: a main Ok and a main Err
	/** The value the Ok holds. */
	const VALUE = 3;

	/** The error the Err holds. */
	const ERROR = "nope";

	const ok = Ok<number, string>(VALUE);
	const err = Err<number, string>(ERROR);

	// When: projecting them to Options and chaining Option methods
	const value = ok.ok().map((n) => n * 2);
	const error = err.err().map((e) => e.length);

	// Then: the projections chain as main Options
	assertInstanceOf(value, Option, "ok() should return a main Option");

	assertEquals(
		value.unwrap(),
		VALUE * 2,
		"ok()'s Option should chain map on the Ok's value",
	);

	assertEquals(
		error.unwrap(),
		ERROR.length,
		"err()'s Option should chain map on the Err's error",
	);
});

Deno.test("main isOk() narrows to Ok and to a main Result<T, never>", async (t) => {
	await t.step(
		"the guarded result matches on Ok alone and keeps its methods",
		() => {
			// Given: a main Result typed as either variant
			/** The value the Ok holds. */
			const VALUE = 42;

			const result: Result<number, string> = Ok(VALUE);

			// When: guarding it with isOk()
			if (result.isOk()) {
				// Then: only the Ok arm is required, the payload is a number,
				// and it is a main Result with any error type
				const value = coreMini.match(result)({ Ok: (n) => n });
				assertType<IsExact<typeof value, number>>(true);
				const other: Result<number, Error> = result;

				assertEquals(
					other.map((n) => n + 1).unwrap(),
					VALUE + 1,
					"the narrowed Ok should keep its main methods under another error type",
				);
			} else {
				unreachable("isOk() should hold for an Ok");
			}
		},
	);

	await t.step("an unguarded result needs the Err arm too", () => {
		// Given: a main Result typed as either variant
		/** The value the Ok holds. */
		const VALUE = 42;

		const result: Result<number, string> = Ok(VALUE);

		// When: matching it with only an Ok arm
		// @ts-expect-error: the Err arm is missing
		const value = coreMini.match(result)({ Ok: (n: number) => n });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			VALUE,
			"the rejected match should still run the Ok arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Result typed as either variant
		const result: Result<number, string> = Err("bad");

		// When: the guard fails
		if (result.isOk()) {
			unreachable("isOk() should not hold for an Err");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<number, string>>>(true);
		}
	});
});

Deno.test("main isOkAnd() narrows to Ok and a main Result<U, never>", async (t) => {
	await t.step("a type-guard predicate narrows the value", () => {
		// Given: a main Result whose value may be a string or a number
		/** The string the Ok holds. */
		const VALUE = "hi";

		const result: Result<string | number, Error> = Ok(VALUE);

		// When: guarding it with a guard for strings
		if (result.isOkAnd((v): v is string => typeof v === "string")) {
			// Then: only the Ok arm is required, and it is a main Result<string, never>
			const value = coreMini.match(result)({ Ok: (v) => v });
			assertType<IsExact<typeof value, string>>(true);
			const narrowed: Result<string, boolean> = result;

			assertEquals(
				narrowed.map((s) => s.length).unwrap(),
				VALUE.length,
				"the narrowed Ok should keep its main methods on the string",
			);
		} else {
			unreachable("isOkAnd() should hold for an Ok holding a string");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Result holding a number
		const result: Result<string | number, Error> = Ok(42);

		// When: the string guard fails
		if (result.isOkAnd((v): v is string => typeof v === "string")) {
			unreachable("isOkAnd() should not hold for an Ok holding a number");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<string | number, Error>>>(true);
		}
	});
});

Deno.test("main isErr() narrows to Err and to a main Result<never, E>", async (t) => {
	await t.step(
		"the guarded result matches on Err alone and keeps its methods",
		() => {
			// Given: a main Result typed as either variant
			/** The error the Err holds. */
			const ERROR = "bad";

			const result: Result<number, string> = Err(ERROR);

			// When: guarding it with isErr()
			if (result.isErr()) {
				// Then: only the Err arm is required, the error is a string,
				// and it is a main Result with any value type
				const error = coreMini.match(result)({ Err: (e) => e });
				assertType<IsExact<typeof error, string>>(true);
				const other: Result<boolean, string> = result;

				assertEquals(
					other.mapErr((e) => e.length).unwrapErr(),
					ERROR.length,
					"the narrowed Err should keep its main methods under another value type",
				);
			} else {
				unreachable("isErr() should hold for an Err");
			}
		},
	);

	await t.step("an unguarded result needs the Ok arm too", () => {
		// Given: a main Result typed as either variant
		/** The error the Err holds. */
		const ERROR = "bad";

		const result: Result<number, string> = Err(ERROR);

		// When: matching it with only an Err arm
		// @ts-expect-error: the Ok arm is missing
		const value = coreMini.match(result)({ Err: (e: string) => e.length });

		// Then: the match is rejected at compile time
		assertEquals(
			value,
			ERROR.length,
			"the rejected match should still run the Err arm at runtime",
		);
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Result typed as either variant
		const result: Result<number, string> = Ok(42);

		// When: the guard fails
		if (result.isErr()) {
			unreachable("isErr() should not hold for an Ok");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<number, string>>>(true);
		}
	});
});

Deno.test("main isErrAnd() narrows to Err and a main Result<never, F>", async (t) => {
	type NetworkError = { code: number };
	const isNetworkError = (e: Error | NetworkError): e is NetworkError => {
		return "code" in e;
	};

	await t.step("a type-guard predicate narrows the error", () => {
		// Given: a main Result whose error is a union
		/** The network error's status code. */
		const CODE = 404;

		const result: Result<string, Error | NetworkError> = Err({ code: CODE });

		// When: guarding it with a type-guard predicate
		if (result.isErrAnd(isNetworkError)) {
			// Then: only the Err arm is required, and it is a main Result<never, NetworkError>
			const error = coreMini.match(result)({ Err: (e) => e });
			assertType<IsExact<typeof error, NetworkError>>(true);
			const narrowed: Result<boolean, NetworkError> = result;

			assertEquals(
				narrowed.mapErr((e) => e.code).unwrapErr(),
				CODE,
				"the narrowed Err should keep its main methods on the NetworkError",
			);
		} else {
			unreachable("isErrAnd() should hold for an Err holding a NetworkError");
		}
	});

	await t.step("the else-branch is not narrowed", () => {
		// Given: a main Result holding an Error
		const result: Result<string, Error | NetworkError> = Err(new Error("x"));

		// When: the NetworkError guard fails
		if (result.isErrAnd(isNetworkError)) {
			unreachable("isErrAnd() should not hold for an Err holding an Error");
		} else {
			// Then: the result keeps its declared type
			assertType<IsExact<typeof result, Result<string, Error | NetworkError>>>(
				true,
			);
		}
	});
});

Deno.test("fallible's wrapper returns main Results that chain", () => {
	// Given: a main fallible wrapper
	/** Text that parses as a number. */
	const NUMERAL = "21";

	/** Text that does not parse as a number. */
	const NOT_A_NUMBER = "x";

	const parse = fallible({
		fn: (text: string) => {
			const parsed = Number(text);
			if (Number.isNaN(parsed)) throw new Error(`not a number: ${text}`);
			return parsed;
		},
		parseErr: ({ args: [text] }) => `bad: ${text}`,
	});

	// When: calling it and chaining on each outcome
	const ok = parse(NUMERAL);
	const err = parse(NOT_A_NUMBER);

	// Then: both are main Results whose methods chain
	assertInstanceOf(ok, Result, "a return should be a main Result");

	assertInstanceOf(err, Result, "a throw should be a main Result");

	assertEquals(
		ok.map((n) => n * 2).unwrapOr(0),
		Number(NUMERAL) * 2,
		"the Ok should chain main methods on the parsed number",
	);

	assertEquals(
		err.mapErr((e) => e.toUpperCase()).unwrapErr(),
		`BAD: ${NOT_A_NUMBER.toUpperCase()}`,
		"the Err should chain main methods on parseErr's value",
	);
	assertType<IsExact<typeof parse, (text: string) => Result<number, string>>>(
		true,
	);
});

Deno.test("fallibleAsync's wrapper resolves to main Results that chain", async () => {
	// Given: a main fallibleAsync wrapper
	/** The only id the loader finds. */
	const KNOWN_ID = 1;

	/** An id the loader does not find. */
	const UNKNOWN_ID = 2;

	/** The name the loader finds for {@linkcode KNOWN_ID}. */
	const NAME = "Ada";

	const load = fallibleAsync({
		fn: (id: number): Promise<string> => {
			if (id !== KNOWN_ID) return Promise.reject(new Error(`no user ${id}`));
			return Promise.resolve(NAME);
		},
		parseErr: ({ args: [id] }) => id,
	});

	// When: awaiting each outcome
	const found = await load(KNOWN_ID);
	const missing = await load(UNKNOWN_ID);

	// Then: both are main Results whose methods chain
	assertInstanceOf(found, Result, "a resolved value should be a main Result");

	assertInstanceOf(missing, Result, "a rejection should be a main Result");

	assertEquals(
		found.map((name) => name.length).unwrapOr(0),
		NAME.length,
		"the Ok should chain main methods on the loaded name",
	);

	assertEquals(
		missing.mapErr((id) => id * 10).unwrapErr(),
		UNKNOWN_ID * 10,
		"the Err should chain main methods on parseErr's value",
	);
	assertType<
		IsExact<typeof load, (id: number) => Promise<Result<string, number>>>
	>(true);
});

Deno.test("promiseResult resolves to a main Result that chains", async () => {
	// Given: an executor that resolves and one that rejects
	/** The value the first executor resolves with. */
	const VALUE = 21;

	/** The error the second executor rejects with. */
	const ERROR = "bad";

	const resolved = promiseResult<number, string>((resolve) => {
		resolve(VALUE);
	});
	const rejected = promiseResult<number, string>((_resolve, reject) => {
		reject(ERROR);
	});

	// When: awaiting each
	const ok = await resolved;
	const err = await rejected;

	// Then: both are main Results whose methods chain
	assertInstanceOf(ok, Result, "a resolve should settle as a main Result");

	assertInstanceOf(err, Result, "a reject should settle as a main Result");

	assertEquals(
		ok.map((n) => n * 2).unwrapOr(0),
		VALUE * 2,
		"the Ok should chain main methods on the resolved value",
	);

	assertEquals(
		err.mapErr((e) => e.toUpperCase()).unwrapErr(),
		ERROR.toUpperCase(),
		"the Err should chain main methods on the rejected error",
	);
	assertType<IsExact<typeof resolved, Promise<Result<number, string>>>>(true);
});

Deno.test("Result.transpose returns a main Option holding a main Result", () => {
	// Given: an Ok holding a Some, an Ok holding a None, and an Err
	/** The value inside the Some. */
	const VALUE = 5;

	/** The error the Err holds. */
	const ERROR = "bad";

	const okSome = Ok<Option<number>, string>(Some(VALUE));
	const okNone = Ok<Option<number>, string>(None());
	const err = Err<Option<number>, string>(ERROR);

	// When: transposing them and chaining through both layers
	const transposed = okSome.transpose();
	const inner = transposed.unwrap();

	// Then: the Option and the Result inside it are both main
	assertInstanceOf(
		transposed,
		Option,
		"transpose() should return a main Option",
	);

	assertInstanceOf(
		inner,
		Result,
		"the transposed Option should hold a main Result",
	);
	assertType<IsExact<typeof transposed, Option<Result<number, string>>>>(true);

	assertEquals(
		inner.map((n) => n * 2).unwrap(),
		VALUE * 2,
		"the inner Result should chain main methods on the Some's value",
	);

	assertEquals(
		okNone.transpose().isNone(),
		true,
		"transpose() should turn Ok(None) into None",
	);

	assertEquals(
		err.transpose().unwrap().unwrapErr(),
		ERROR,
		"transpose() should keep an Err's error inside a Some",
	);
});

Deno.test("Result.transpose exists only for a Result of an Option", () => {
	// Given: a Result of a number
	const plain = Ok<number, string>(1);

	// When: writing a transpose on it
	// @ts-expect-error: transpose's this is a Result of an Option
	const misuse = (): unknown => plain.transpose();

	// Then: it doesn't compile, so it is never called
	assertEquals(
		typeof misuse,
		"function",
		"the misuse should only be written, never called",
	);
});

Deno.test("Result.flatten returns a main Result", () => {
	// Given: an Ok holding an Ok, and an Ok holding an Err
	/** The value inside the inner Ok. */
	const VALUE = 3;

	/** The error inside the inner Err. */
	const ERROR = "bad";

	const okOk = Ok<Result<number, string>, string>(Ok(VALUE));
	const okErr = Ok<Result<number, string>, string>(Err(ERROR));

	// When: flattening them
	const flat = okOk.flatten();

	// Then: the result is a main Result<number, string> that chains
	assertInstanceOf(flat, Result, "flatten() should return a main Result");
	assertType<IsExact<typeof flat, Result<number, string>>>(true);

	assertEquals(
		flat.map((n) => n + 1).unwrap(),
		VALUE + 1,
		"the flattened Ok should chain main methods on the inner value",
	);

	assertEquals(
		okErr.flatten().unwrapErr(),
		ERROR,
		"flatten() should turn Ok(Err(e)) into Err(e)",
	);
});

Deno.test("Result.flatten exists only for a Result of a Result with the same error", () => {
	// Given: a Result of a number, and a Result of a Result whose errors differ
	const plain = Ok<number, string>(1);
	const mixed = Ok<Result<number, number>, string>(Ok(1));

	// When: writing a flatten on each
	// @ts-expect-error: flatten's this is a Result of a Result
	const onPlain = (): unknown => plain.flatten();
	// @ts-expect-error: both layers must share the error type
	const onMixed = (): unknown => mixed.flatten();

	// Then: neither compiles, so neither is called
	assertEquals(
		[typeof onPlain, typeof onMixed],
		["function", "function"],
		"the misuses should only be written, never called",
	);
});

/** A lookup's error: nothing has the id. */
class NotFound {
	/** The id looked up */
	readonly id = "a";
}

/** A lookup's error: the caller may not read it. */
class Denied {
	/** Who asked */
	readonly user = "b";
}

Deno.test("Result.or and Result.orElse take the value type from the one that has it", () => {
	// Given: an Err with no value type of its own, and a fallback
	/** The error the Err holds. */
	const ERROR = "bad";

	/** The value the fallback holds. */
	const FALLBACK = 1;

	const err = Err(ERROR);
	const fallback = Ok(FALLBACK);

	// When: recovering it
	const withOr = err.or(fallback);
	const withOrElse = err.orElse(() => fallback);

	// Then: each takes its value type from the fallback, and its error too
	assertType<IsExact<typeof withOr, Result<number, never>>>(true);
	assertType<IsExact<typeof withOrElse, Result<number, never>>>(true);

	assertEquals(
		[withOr.unwrap(), withOrElse.unwrap()],
		[FALLBACK, FALLBACK],
		"each recovery should hold the fallback's value",
	);

	// Then: mini infers the same types
	const miniOr = mini.or(mini.Err(ERROR), mini.Ok(FALLBACK));
	assertType<IsExact<typeof miniOr, mini.Result<number, never>>>(true);
});

Deno.test("Result.and and Result.andThen take the error from the step that has it", () => {
	// Given: an Ok that can't fail
	/** The value the next step holds. */
	const NEXT = "next";

	const ok = Ok(1);

	// When: following it with a step that can fail
	const withAnd = ok.and(Ok<string, NotFound>(NEXT));
	const withAndThen = ok.andThen((n) => {
		return n > 0 ? Ok(NEXT) : Err(new NotFound());
	});

	// Then: each takes its error from the step that can fail
	assertType<IsExact<typeof withAnd, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof withAndThen, Result<string, NotFound>>>(true);

	assertEquals(
		[withAnd.unwrap(), withAndThen.unwrap()],
		[NEXT, NEXT],
		"each should hold the next step's value",
	);

	// When: following a fallible receiver with a step that can't fail
	const thenOk = Ok<number, NotFound>(1).andThen(() => Ok(NEXT));

	// Then: the receiver's error stays
	assertType<IsExact<typeof thenOk, Result<string, NotFound>>>(true);

	assertEquals(
		thenOk.unwrap(),
		NEXT,
		"a step that can't fail should follow one that can",
	);
});

Deno.test("Result's combinators reject two unrelated errors, or two unrelated values", () => {
	// Given: a lookup that can miss, and steps with another error or value
	const found = Ok<number, NotFound>(1);
	const guarded = Err<number, Denied>(new Denied());
	const named = Ok<string, NotFound>("Ada");

	// When: writing each combinator with a mismatched step
	// @ts-expect-error: and's next step must fail with NotFound
	const withAnd = (): unknown => found.and(guarded);
	// @ts-expect-error: andThen's next step must fail with NotFound
	const withAndThen = (): unknown => found.andThen(() => guarded);
	// @ts-expect-error: or's fallback must hold a number
	const withOr = (): unknown => found.or(named);
	// @ts-expect-error: orElse's fallback must hold a number
	const withOrElse = (): unknown => found.orElse(() => named);

	// Then: none compiles, rather than widening to a union
	assertEquals(
		[withAnd, withAndThen, withOr, withOrElse].map((call) => typeof call),
		["function", "function", "function", "function"],
		"the mismatches should only be written, never called",
	);
});

Deno.test("Result's combinators take their one explicit type argument", () => {
	// Given: a lookup that can miss
	const found = Ok<number, NotFound>(1);

	// When: naming the next value, or the fallback's error
	const withAnd = found.and<string>(Ok("a"));
	const withAndThen = found.andThen<string>((n) => Ok(String(n)));
	const withOr = found.or<Denied>(Err(new Denied()));
	const withOrElse = found.orElse<Denied>(() => Err(new Denied()));

	// Then: the rest default to the receiver's
	assertType<IsExact<typeof withAnd, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof withAndThen, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof withOr, Result<number, Denied>>>(true);
	assertType<IsExact<typeof withOrElse, Result<number, Denied>>>(true);
});

Deno.test("a Result narrowed by isOk or isErr keeps its narrowed type in a chain", () => {
	// Given: a lookup that can miss
	const found: Result<number, NotFound> = Ok<number, NotFound>(1);

	// When: chaining it where it is known to be Ok
	if (found.isOk()) {
		const safe = found.andThen((n) => Ok(String(n)));
		const denied = found.andThen(() => Err(new Denied()));

		// Then: it has no error of its own, so the next step decides it
		assertType<IsExact<typeof safe, Result<string, never>>>(true);
		safe satisfies Result<string, NotFound>;
		assertType<IsExact<typeof denied, Result<never, Denied>>>(true);
	}

	// When: recovering one known to be an Err
	const missed: Result<number, NotFound> = Err<number, NotFound>(
		new NotFound(),
	);
	if (missed.isErr()) {
		const named = missed.orElse((error) => Ok(error.id));

		// Then: it has no value of its own, so the fallback decides it
		assertType<IsExact<typeof named, Result<string, never>>>(true);
	}
});

Deno.test("two string-literal errors join in main as they do in mini", () => {
	// Given: two steps that fail with a literal each
	const first = Ok<number, "missing">(1);
	const second = Ok<number, "denied">(2);

	// When: sequencing them in mini and in main
	const miniJoined = mini.and(first, second);
	const mainJoined = first.and(second);

	// Then: both forms join the two into a union
	assertType<
		IsExact<typeof miniJoined, mini.Result<number, "missing" | "denied">>
	>(true);
	assertType<IsExact<typeof mainJoined, Result<number, "missing" | "denied">>>(
		true,
	);

	assertEquals(mainJoined, Ok(2), "the second Ok should be the result");
});

Deno.test("a Result from a conditional's two arms chains as it does in mini", () => {
	// Given: an Ok and an Err from a helper with no return annotation
	/** The value the Ok holds. */
	const VALUE = 2;

	const arms = (ok: boolean) => (ok ? Ok(VALUE) : Err(new NotFound()));
	const miniArms = (ok: boolean) => {
		return ok ? mini.Ok(VALUE) : mini.Err(new NotFound());
	};

	// When: chaining and recovering either arm
	const same = arms(true).andThen((n) => Ok(n));
	const doubled = arms(true).andThen((n) => Ok(n * 2));
	const replaced = arms(true).and(Ok("a"));
	const defaulted = arms(false).or(Ok(0));
	const recovered = arms(false).orElse((error) => Ok(error.id.length));

	// Then: the chain takes what each arm supplies
	assertType<IsExact<typeof same, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof doubled, Result<number, NotFound>>>(true);
	assertType<IsExact<typeof replaced, Result<string, NotFound>>>(true);
	assertType<IsExact<typeof defaulted, Result<number, never>>>(true);
	assertType<IsExact<typeof recovered, Result<number, never>>>(true);

	// When: the Err arm holds a string
	const texts = (ok: boolean) => (ok ? Ok(VALUE) : Err("x"));
	const text = texts(true).andThen((n) => Ok(n));
	const textDoubled = texts(true).andThen((n) => Ok(n * 2));

	// Then: the string is the chain's error
	assertType<IsExact<typeof text, Result<number, string>>>(true);
	assertType<IsExact<typeof textDoubled, Result<number, string>>>(true);

	// Then: mini infers the same
	const miniDoubled = mini.andThen(miniArms(true), (n) => mini.Ok(n * 2));
	assertType<IsExact<typeof miniDoubled, mini.Result<number, NotFound>>>(true);

	assertEquals(
		doubled.unwrap(),
		VALUE * 2,
		"the Ok arm should run the next step",
	);
});

Deno.test("a union of Results takes a step that uses only what its arms agree on", () => {
	// Given: a Result with one of two values, and one with one of two errors
	const pickValue = (): Result<string, NotFound> | Result<number, NotFound> => {
		return Ok<number, NotFound>(1);
	};
	const pickError = (): Result<number, NotFound> | Result<number, Denied> => {
		return Err<number, Denied>(new Denied());
	};

	// When: following the values, and recovering the errors, with steps that
	// don't use what the arms disagree on
	const followed = pickValue().and(Ok(true));
	const defaulted = pickError().or(Ok(2));

	// Then: the arms' agreement and the step make the result
	assertType<IsExact<typeof followed, Result<boolean, NotFound>>>(true);
	assertType<IsExact<typeof defaulted, Result<number, never>>>(true);

	// When: writing a step that uses what the arms disagree on, as in mini
	const calls = [
		// @ts-expect-error: andThen's callback would be handed a string or a number
		(): unknown => pickValue().andThen((value) => Ok(value)),
		// @ts-expect-error: orElse's callback would be handed a NotFound or a Denied
		(): unknown => pickError().orElse((error) => Err(error)),
		// @ts-expect-error: and's error can't be both NotFound and Denied
		(): unknown => pickError().and(Ok("a")),
		// @ts-expect-error: or's value can't be both a string and a number
		(): unknown => pickValue().or(Ok("a")),
	];

	// Then: none compiles, and an annotation gives the receiver one type: a
	// covariant one is enough, since a Result is covariant in both
	const values: Result<string | number, NotFound> = pickValue();
	const errors: Result<number, NotFound | Denied> = pickError();
	const chained = values.andThen((value) => Ok(value));
	const recovered = errors.orElse((error) => Err(error));

	assertType<IsExact<typeof chained, Result<string | number, NotFound>>>(true);
	assertType<IsExact<typeof recovered, Result<number, NotFound | Denied>>>(
		true,
	);

	assertEquals(
		[followed, defaulted, chained, recovered, calls.length],
		[Ok(true), Ok(2), Ok(1), Err(new Denied()), 4],
		"the annotated calls should run, and the mismatches only be written",
	);
});

Deno.test("the wider of two error classes wins in main as it does in mini", () => {
	// Given: errors where Timeout has everything Missing has
	class Missing extends Error {}
	class Timeout extends Error {
		readonly ms = 1;
	}
	const missing = Err<number, Missing>(new Missing());
	const timeout = Err<number, Timeout>(new Timeout());

	// When: sequencing them in both orders, in mini and in main
	const miniNarrow = mini.and(missing, timeout);
	const miniWide = mini.and(timeout, missing);
	const mainNarrow = missing.and(timeout);
	const mainWide = timeout.and(missing);

	// Then: both forms take the wider class, whichever is the receiver
	assertType<IsExact<typeof miniNarrow, mini.Result<number, Missing>>>(true);
	assertType<IsExact<typeof miniWide, mini.Result<number, Missing>>>(true);
	assertType<IsExact<typeof mainNarrow, Result<number, Missing>>>(true);
	assertType<IsExact<typeof mainWide, Result<number, Missing>>>(true);

	assertEquals(
		mainWide.unwrapErr() instanceof Timeout,
		true,
		"the receiver's Err should be kept",
	);
});
