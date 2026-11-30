import { assertEquals, assertFalse } from "@std/assert";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";
import * as TestSubject from "@/src/result/mini/transform.ts";

const SAMPLES: Result<number, string>[] = [
	Ok(0),
	Ok(7),
	Ok(-3),
	Err(""),
	Err("boom"),
];

Deno.test("map() transforms Ok and preserves Err", async (t) => {
	await t.step("Ok", () => {
		// Given: Ok(10)
		/** The value the Ok holds. */
		const VALUE = 10;

		// When: mapping with doubling
		const subject = TestSubject.map(Ok(VALUE), (n) => n * 2);

		// Then: Ok(20)
		assertEquals(
			subject,
			Ok(VALUE * 2),
			"map() should apply the mapping to an Ok's value",
		);
	});

	await t.step("Err never calls the mapping", () => {
		// Given: an Err and a tracking mapping
		/** The error the Err holds. */
		const ERROR = "e";

		const result: Result<number, string> = Err(ERROR);
		let called = false;

		// When: mapping
		const subject = TestSubject.map(result, (n) => {
			called = true;
			return n;
		});

		// Then: the Err passes through
		assertEquals(
			subject,
			Err(ERROR),
			"an Err should pass through map() unchanged",
		);

		assertFalse(called, "map() should not call the mapping on an Err");
	});
});

Deno.test("map() obeys the functor laws", async (t) => {
	const f = (n: number) => n + 1;
	const g = (n: number) => `${n}`;

	await t.step("identity: map(r, x => x) ≡ r", () => {
		for (const r of SAMPLES) {
			// Given: a Result r

			// When: mapping with identity
			const subject = TestSubject.map(r, (x) => x);

			// Then: r is unchanged
			assertEquals(
				subject,
				r,
				"map() with the identity should leave every sample unchanged",
			);
		}
	});

	await t.step("composition: map(map(r, f), g) ≡ map(r, x => g(f(x)))", () => {
		for (const r of SAMPLES) {
			// Given: a Result r

			// When: mapping in two steps versus once
			const twoSteps = TestSubject.map(TestSubject.map(r, f), g);
			const oneStep = TestSubject.map(r, (x) => g(f(x)));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				"mapping a sample in two steps should equal mapping it with the composition",
			);
		}
	});
});

Deno.test("mapErr() transforms Err and preserves Ok", async (t) => {
	await t.step("Err", () => {
		// Given: Err("abc")
		/** The error the Err holds. */
		const ERROR = "abc";

		// When: mapping the error to its length
		const subject = TestSubject.mapErr(Err(ERROR), (e) => e.length);

		// Then: Err(3)
		assertEquals(
			subject,
			Err(ERROR.length),
			"mapErr() should apply the mapping to an Err's error",
		);
	});

	await t.step("Ok never calls the mapping", () => {
		// Given: an Ok and a tracking mapping
		let called = false;

		// When: mapping the error
		const subject = TestSubject.mapErr(Ok(1), (e) => {
			called = true;
			return e;
		});

		// Then: the Ok passes through
		assertEquals(
			subject,
			Ok(1),
			"an Ok should pass through mapErr() unchanged",
		);

		assertFalse(called, "mapErr() should not call the mapping on an Ok");
	});
});

Deno.test("mapErr() obeys the functor laws on the error channel", async (t) => {
	const f = (e: string) => e.length;
	const g = (n: number) => n * 10;

	await t.step("identity", () => {
		for (const r of SAMPLES) {
			// Given: a Result r

			// When: mapping the error with identity
			const subject = TestSubject.mapErr(r, (e) => e);

			// Then: r is unchanged
			assertEquals(
				subject,
				r,
				"mapErr() with the identity should leave every sample unchanged",
			);
		}
	});

	await t.step("composition", () => {
		for (const r of SAMPLES) {
			// Given: a Result r

			// When: mapping the error in two steps versus once
			const twoSteps = TestSubject.mapErr(TestSubject.mapErr(r, f), g);
			const oneStep = TestSubject.mapErr(r, (e) => g(f(e)));

			// Then: both agree
			assertEquals(
				twoSteps,
				oneStep,
				"mapping a sample's error in two steps should equal mapping it with the composition",
			);
		}
	});
});

Deno.test("mapOr() maps Ok or falls back to the default", async (t) => {
	await t.step("Ok", () => {
		// Given: Ok(4)
		/** The value the Ok holds. */
		const VALUE = 4;

		// When: mapping with a default
		const subject = TestSubject.mapOr(Ok(VALUE), 0, (n) => n * n);

		// Then: the mapped value
		assertEquals(
			subject,
			VALUE * VALUE,
			"mapOr() should return the mapped Ok value, not the default",
		);
	});

	await t.step("Err", () => {
		// Given: an Err and a tracking mapping
		/** The default mapOr() falls back to. */
		const DEFAULT = -1;

		const result: Result<number, string> = Err("e");
		let called = false;

		// When: mapping with a default
		const subject = TestSubject.mapOr(result, DEFAULT, (n) => {
			called = true;
			return n;
		});

		// Then: the default, and the mapping never ran
		assertEquals(
			subject,
			DEFAULT,
			"mapOr() should return the default for an Err",
		);

		assertFalse(called, "mapOr() should not call the mapping on an Err");
	});
});

Deno.test("mapOrElse() folds each variant with its own mapping", async (t) => {
	const describe = (r: Result<number, string>) => {
		return TestSubject.mapOrElse(
			r,
			(n) => `ok:${n}`,
			(e) => `err:${e}`,
		);
	};

	await t.step("Ok", () => {
		// Given: Ok(7)
		/** The value the Ok holds. */
		const VALUE = 7;

		// When: folding to a description
		const subject = describe(Ok(VALUE));

		// Then: the Ok arm was used
		assertEquals(
			subject,
			`ok:${VALUE}`,
			"mapOrElse() should fold an Ok with the Ok mapping",
		);
	});

	await t.step("Err", () => {
		// Given: Err("boom")
		/** The error the Err holds. */
		const ERROR = "boom";

		// When: folding to a description
		const subject = describe(Err(ERROR));

		// Then: the Err arm was used
		assertEquals(
			subject,
			`err:${ERROR}`,
			"mapOrElse() should fold an Err with the error mapping",
		);
	});
});

Deno.test("mapOrElse() equals mapOr when the error mapping is constant", () => {
	for (const r of SAMPLES) {
		// Given: a Result r and a default
		/** The default both folds fall back to. */
		const FALLBACK = 99;

		// When: comparing mapOrElse with a constant error arm to mapOr
		const viaElse = TestSubject.mapOrElse(
			r,
			(n) => n + 1,
			() => FALLBACK,
		);
		const viaOr = TestSubject.mapOr(r, FALLBACK, (n) => n + 1);

		// Then: both agree
		assertEquals(
			viaElse,
			viaOr,
			"mapOrElse() with a constant error mapping should equal mapOr() on every sample",
		);
	}
});

Deno.test("inspect() observes only Ok values", async (t) => {
	await t.step("Ok", () => {
		// Given: Ok(5) and a recorder
		/** The value the Ok holds. */
		const VALUE = 5;

		const seen: number[] = [];

		// When: inspecting
		const subject = TestSubject.inspect(Ok(VALUE), (n) => seen.push(n));

		// Then: the value was observed once and nothing is returned
		assertEquals(seen, [VALUE], "inspect() should observe an Ok's value once");

		assertEquals(subject, undefined, "inspect() should return nothing");
	});

	await t.step("Err", () => {
		// Given: an Err and a recorder
		const seen: number[] = [];
		const result: Result<number, string> = Err("e");

		// When: inspecting
		TestSubject.inspect(result, (n) => seen.push(n));

		// Then: nothing was observed
		assertEquals(seen, [], "inspect() should observe nothing on an Err");
	});
});

Deno.test("inspectErr() observes only Err values", async (t) => {
	await t.step("Err", () => {
		// Given: Err("e") and a recorder
		/** The error the Err holds. */
		const ERROR = "e";

		const seen: string[] = [];

		// When: inspecting the error
		TestSubject.inspectErr(Err(ERROR), (e) => seen.push(e));

		// Then: the error was observed once
		assertEquals(
			seen,
			[ERROR],
			"inspectErr() should observe an Err's error once",
		);
	});

	await t.step("Ok", () => {
		// Given: an Ok and a recorder
		const seen: string[] = [];
		const result: Result<number, string> = Ok(1);

		// When: inspecting the error
		TestSubject.inspectErr(result, (e) => seen.push(e));

		// Then: nothing was observed
		assertEquals(seen, [], "inspectErr() should observe nothing on an Ok");
	});
});
