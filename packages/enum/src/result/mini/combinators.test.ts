import { assertEquals, assertFalse } from "@std/assert";
import * as optionCombinators from "@/src/option/mini/combinators.ts";
import { None, type Option, Some } from "@/src/option/mini/core.ts";
import * as TestSubject from "@/src/result/mini/combinators.ts";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";

/** A small table of Results used for law tests. */
const SAMPLES: Result<number, string>[] = [
	Ok(0),
	Ok(1),
	Ok(-5),
	Ok(1000),
	Err(""),
	Err("boom"),
];

Deno.test("ok() converts Ok to Some and Err to None", async (t) => {
	await t.step("Ok", () => {
		// Given: Ok(3)
		/** The value the Ok holds. */
		const VALUE = 3;

		const result = Ok(VALUE);

		// When: converting with ok()
		const subject = TestSubject.ok(result);

		// Then: Some(3)
		assertEquals(subject, Some(VALUE), "ok() should turn an Ok into a Some");
	});

	await t.step("Err", () => {
		// Given: an Err
		const result: Result<number, string> = Err("e");

		// When: converting with ok()
		const subject = TestSubject.ok(result);

		// Then: None
		assertEquals(subject, None(), "ok() should turn an Err into None");
	});
});

Deno.test("err() converts Err to Some and Ok to None", async (t) => {
	await t.step("Err", () => {
		// Given: Err("e")
		/** The error the Err holds. */
		const ERROR = "e";

		const result = Err(ERROR);

		// When: converting with err()
		const subject = TestSubject.err(result);

		// Then: Some("e")
		assertEquals(subject, Some(ERROR), "err() should turn an Err into a Some");
	});

	await t.step("Ok", () => {
		// Given: an Ok
		const result: Result<number, string> = Ok(1);

		// When: converting with err()
		const subject = TestSubject.err(result);

		// Then: None
		assertEquals(subject, None(), "err() should turn an Ok into None");
	});
});

Deno.test("iter() yields the Ok value once and nothing for Err", async (t) => {
	await t.step("Ok", () => {
		// Given: Ok(9)
		/** The value the Ok holds. */
		const VALUE = 9;

		const result = Ok(VALUE);

		// When: collecting iter()
		const subject = [...TestSubject.iter(result)];

		// Then: a single element
		assertEquals(subject, [VALUE], "iter() should yield an Ok's value once");
	});

	await t.step("Err", () => {
		// Given: an Err
		const result: Result<number, string> = Err("e");

		// When: collecting iter()
		const subject = [...TestSubject.iter(result)];

		// Then: empty
		assertEquals(subject, [], "iter() should yield nothing for an Err");
	});
});

Deno.test("and() returns the second Result only when the first is Ok", async (t) => {
	await t.step("Ok and Ok", () => {
		// Given: two Oks
		/** The second Ok's value. */
		const SECOND = "two";

		// When: combining with and()
		const subject = TestSubject.and(Ok(1), Ok(SECOND));

		// Then: the second
		assertEquals(
			subject,
			Ok(SECOND),
			"and() should return the second Ok when the first is Ok",
		);
	});

	await t.step("Ok and Err", () => {
		// Given: Ok then Err
		/** The second Result's error. */
		const SECOND_ERROR = "late";

		// When: combining with and()
		const subject = TestSubject.and(Ok(1), Err(SECOND_ERROR));

		// Then: the second (Err)
		assertEquals(
			subject,
			Err(SECOND_ERROR),
			"and() should return the second Err when the first is Ok",
		);
	});

	await t.step("Err and anything", () => {
		// Given: Err then Ok
		/** The first Result's error. */
		const FIRST_ERROR = "early";

		const first: Result<number, string> = Err(FIRST_ERROR);

		// When: combining with and()
		const subject = TestSubject.and(first, Ok("two"));

		// Then: the first error short-circuits
		assertEquals(
			subject,
			Err(FIRST_ERROR),
			"and() should return the first Err, ignoring the second Result",
		);
	});
});

Deno.test("andThen() chains on Ok and short-circuits on Err", async (t) => {
	await t.step("Ok", () => {
		// Given: Ok(4) and a fallible half
		/** An even value, which half() divides. */
		const EVEN = 4;

		const half = (n: number): Result<number, string> => {
			return n % 2 === 0 ? Ok(n / 2) : Err("odd");
		};

		// When: chaining
		const subject = TestSubject.andThen(Ok(EVEN), half);

		// Then: the chained Result
		assertEquals(
			subject,
			Ok(EVEN / 2),
			"andThen() should return the continuation's Result for an Ok",
		);
	});

	await t.step("Err never calls the continuation", () => {
		// Given: an Err and a tracking continuation
		/** The error the Err holds. */
		const ERROR = "e";

		let called = false;
		const first: Result<number, string> = Err(ERROR);

		// When: chaining
		const subject = TestSubject.andThen(first, (n) => {
			called = true;
			return Ok(n);
		});

		// Then: the Err passes through untouched
		assertEquals(
			subject,
			Err(ERROR),
			"an Err should pass through andThen() unchanged",
		);

		assertFalse(called, "andThen() should not call the continuation on an Err");
	});
});

Deno.test("andThen() obeys the monad laws (Ok as unit)", async (t) => {
	const f = (n: number): Result<number, string> => {
		return n >= 0 ? Ok(n * 2) : Err("negative");
	};
	const g = (n: number): Result<number, string> => {
		return n < 100 ? Ok(n + 1) : Err("too big");
	};

	await t.step("left identity: andThen(Ok(a), f) ≡ f(a)", () => {
		for (const a of [0, 1, -5, 60, 1000]) {
			// Given: a plain value a

			// When: lifting it then chaining f
			const subject = TestSubject.andThen(Ok(a), f);

			// Then: it equals applying f directly
			assertEquals(
				subject,
				f(a),
				`chaining f on Ok(${a}) should equal applying f to ${a}`,
			);
		}
	});

	await t.step("right identity: andThen(m, Ok) ≡ m", () => {
		for (const m of SAMPLES) {
			// Given: a Result m

			// When: chaining with Ok
			const subject = TestSubject.andThen(m, Ok);

			// Then: m is unchanged
			assertEquals(
				subject,
				m,
				"chaining Ok on a sample should leave it unchanged",
			);
		}
	});

	await t.step("associativity", () => {
		for (const m of SAMPLES) {
			// Given: a Result m and continuations f, g

			// When: associating to the left versus the right
			const left = TestSubject.andThen(TestSubject.andThen(m, f), g);
			const right = TestSubject.andThen(m, (x) => TestSubject.andThen(f(x), g));

			// Then: both agree
			assertEquals(
				left,
				right,
				"chaining f then g on a sample should not depend on grouping",
			);
		}
	});
});

Deno.test("or() returns the first Ok, else the second Result", async (t) => {
	await t.step("Ok or anything", () => {
		// Given: Ok first
		/** The first Ok's value. */
		const FIRST = 1;

		// When: combining with or()
		const subject = TestSubject.or(Ok(FIRST), Ok(2));

		// Then: the first
		assertEquals(subject, Ok(FIRST), "or() should return the first Ok");
	});

	await t.step("Err or Ok", () => {
		// Given: Err then Ok
		/** The second Ok's value. */
		const SECOND = 2;

		const first: Result<number, string> = Err("e");

		// When: combining with or()
		const subject = TestSubject.or(first, Ok(SECOND));

		// Then: the second
		assertEquals(
			subject,
			Ok(SECOND),
			"or() should return the second Result when the first is Err",
		);
	});

	await t.step("Err or Err", () => {
		// Given: two Errs
		/** The second Err's error. */
		const SECOND_ERROR = "b";

		const first: Result<number, string> = Err("a");

		// When: combining with or()
		const subject = TestSubject.or(first, Err(SECOND_ERROR));

		// Then: the second error
		assertEquals(
			subject,
			Err(SECOND_ERROR),
			"or() should return the second Err when both are Err",
		);
	});
});

Deno.test("orElse() recovers on Err and short-circuits on Ok", async (t) => {
	await t.step("Err", () => {
		// Given: an Err and a recovery
		/** The error the recovery derives its value from. */
		const ERROR = "abc";

		const first: Result<number, string> = Err(ERROR);

		// When: recovering
		const subject = TestSubject.orElse(first, (e) => Ok(e.length));

		// Then: the recovered Result
		assertEquals(
			subject,
			Ok(ERROR.length),
			"orElse() should return the recovery's Result for an Err",
		);
	});

	await t.step("Ok never calls the recovery", () => {
		// Given: an Ok and a tracking recovery
		/** The value the Ok holds. */
		const VALUE = 1;

		let called = false;

		// When: recovering
		const subject = TestSubject.orElse(Ok(VALUE), () => {
			called = true;
			return Ok(0);
		});

		// Then: the Ok passes through
		assertEquals(
			subject,
			Ok(VALUE),
			"an Ok should pass through orElse() unchanged",
		);

		assertFalse(called, "orElse() should not call the recovery on an Ok");
	});
});

Deno.test("orElse() obeys the monad laws on the error channel (Err as unit)", async (t) => {
	const f = (e: string): Result<number, string> => {
		return e === "" ? Ok(0) : Err(`${e}!`);
	};
	const g = (e: string): Result<number, string> => {
		return e.length > 3 ? Ok(e.length) : Err(e.toUpperCase());
	};

	await t.step("left identity: orElse(Err(e), f) ≡ f(e)", () => {
		for (const e of ["", "a", "boom"]) {
			// Given: an error value e

			// When: lifting it then recovering with f
			const subject = TestSubject.orElse(Err(e), f);

			// Then: it equals applying f directly
			assertEquals(
				subject,
				f(e),
				`recovering Err("${e}") with f should equal applying f to "${e}"`,
			);
		}
	});

	await t.step("right identity: orElse(m, Err) ≡ m", () => {
		for (const m of SAMPLES) {
			// Given: a Result m

			// When: recovering with Err
			const subject = TestSubject.orElse(m, Err);

			// Then: m is unchanged
			assertEquals(
				subject,
				m,
				"recovering a sample with Err should leave it unchanged",
			);
		}
	});

	await t.step("associativity", () => {
		for (const m of SAMPLES) {
			// Given: a Result m and recoveries f, g

			// When: associating to the left versus the right
			const left = TestSubject.orElse(TestSubject.orElse(m, f), g);
			const right = TestSubject.orElse(m, (e) => TestSubject.orElse(f(e), g));

			// Then: both agree
			assertEquals(
				left,
				right,
				"recovering a sample with f then g should not depend on grouping",
			);
		}
	});
});

Deno.test("transpose() turns a Result of an Option inside out", async (t) => {
	await t.step("Ok(Some(x)) becomes Some(Ok(x))", () => {
		// Given: an Ok holding a Some
		/** The value inside the Some. */
		const VALUE = 5;

		const result: Result<Option<number>, string> = Ok(Some(VALUE));

		// When: transposing it
		const subject = TestSubject.transpose(result);

		// Then: the Option is outside, holding an Ok
		assertEquals(
			subject,
			Some(Ok(VALUE)),
			"transpose() should turn Ok(Some(x)) into Some(Ok(x))",
		);
	});

	await t.step("Ok(None) becomes None", () => {
		// Given: an Ok holding a None
		const result: Result<Option<number>, string> = Ok(None());

		// When: transposing it
		const subject = TestSubject.transpose(result);

		// Then: there is no value, so the whole is None
		assertEquals(subject, None(), "transpose() should turn Ok(None) into None");
	});

	await t.step("Err(e) becomes Some(Err(e))", () => {
		// Given: an Err
		/** The error the Err holds. */
		const ERROR = "bad";

		const result: Result<Option<number>, string> = Err(ERROR);

		// When: transposing it
		const subject = TestSubject.transpose(result);

		// Then: the error is kept inside a Some
		assertEquals(
			subject,
			Some(Err(ERROR)),
			"transpose() should turn Err(e) into Some(Err(e))",
		);
	});

	await t.step("it inverts Option's transpose", () => {
		const samples: Result<Option<number>, string>[] = [
			Ok(Some(1)),
			Ok(None()),
			Err("e"),
		];
		for (const sample of samples) {
			// Given: a Result of an Option

			// When: transposing it there and back
			const subject = optionCombinators.transpose(
				TestSubject.transpose(sample),
			);

			// Then: it is unchanged
			assertEquals(
				subject,
				sample,
				"Option's transpose should undo Result's transpose",
			);
		}
	});
});

Deno.test("flatten() removes one layer of a nested Result", async (t) => {
	await t.step("Ok(Ok(x)) becomes Ok(x)", () => {
		// Given: an Ok holding an Ok
		/** The value inside the inner Ok. */
		const VALUE = 6;

		const nested: Result<Result<number, string>, string> = Ok(Ok(VALUE));

		// When: flattening it
		const subject = TestSubject.flatten(nested);

		// Then: the inner Ok remains
		assertEquals(
			subject,
			Ok(VALUE),
			"flatten() should turn Ok(Ok(x)) into Ok(x)",
		);
	});

	await t.step("Ok(Err(e)) and Err(e) both become Err(e)", () => {
		// Given: an Ok holding an Err, and an outer Err
		/** The inner Err's error. */
		const INNER_ERROR = "in";

		/** The outer Err's error. */
		const OUTER_ERROR = "out";

		const innerErr: Result<Result<number, string>, string> = Ok(
			Err(INNER_ERROR),
		);
		const outerErr: Result<Result<number, string>, string> = Err(OUTER_ERROR);

		// When: flattening each
		const subjects = [innerErr, outerErr].map(TestSubject.flatten);

		// Then: each keeps its error
		assertEquals(
			subjects,
			[Err(INNER_ERROR), Err(OUTER_ERROR)],
			"flatten() should keep the error of an inner or an outer Err",
		);
	});

	await t.step("it undoes wrapping in Ok: flatten(Ok(r)) ≡ r", () => {
		for (const r of SAMPLES) {
			// Given: a Result r

			// When: wrapping it in Ok, then flattening
			const subject = TestSubject.flatten(Ok(r));

			// Then: r comes back
			assertEquals(
				subject,
				r,
				"flattening a sample wrapped in Ok should give the sample back",
			);
		}
	});
});
