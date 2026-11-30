import { None, Some } from "@sekhmet/enum/option/mini";
import { Err, Ok } from "@sekhmet/enum/result/mini";
import * as outcome from "@sekhmet/panic/outcome/mini";
import { assertEquals, assertStrictEquals, assertThrows } from "@std/assert";
import {
	alreadyHandled,
	failed,
	handled,
	panicked,
	residue,
	toOutcome,
	toResult,
} from "./accessors.ts";
import {
	AlreadyHandled,
	type Attempt,
	Failed,
	Handled,
	Panicked,
} from "./core.ts";

Deno.test("residue() is Some for either handled variant, None for Failed", () => {
	// Given: one attempt of each variant
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(EARLIER),
		Handled(REPAIRED),
		Failed("offline"),
	];

	// When: reading each one's residue
	const residues = attempts.map(residue);

	// Then: the handled ones hold theirs
	assertEquals(
		residues,
		[Some(EARLIER), Some(REPAIRED), None()],
		"both handled variants should hold a residue, and Failed none",
	);
});

Deno.test("alreadyHandled() and handled() are Some for their own variant only", () => {
	// Given: one attempt of each variant
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(EARLIER),
		Handled(REPAIRED),
		Failed("offline"),
		Panicked("bad cache"),
	];

	// When: reading each one with both accessors
	const earlier = attempts.map(alreadyHandled);
	const repaired = attempts.map(handled);

	// Then: each accessor reads only its own variant's residue
	assertEquals(
		earlier,
		[Some(EARLIER), None(), None(), None()],
		"alreadyHandled should be Some only for AlreadyHandled",
	);

	assertEquals(
		repaired,
		[None(), Some(REPAIRED), None(), None()],
		"handled should be Some only for Handled",
	);
});

Deno.test("failed() is Some for Failed only", () => {
	// Given: one attempt of each variant
	/** The error the failed recovery reported. */
	const OFFLINE = "offline";

	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(1),
		Handled(2),
		Failed(OFFLINE),
	];

	// When: reading each one's error
	const errors = attempts.map(failed);

	// Then: only Failed holds one
	assertEquals(
		errors,
		[None(), None(), Some(OFFLINE)],
		"only a Failed attempt should hold an error",
	);
});

Deno.test("toResult() is Ok for either handled variant, Err for Failed", () => {
	// Given: one attempt of each variant
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	/** The error the failed recovery reported. */
	const OFFLINE = "offline";

	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(EARLIER),
		Handled(REPAIRED),
		Failed(OFFLINE),
	];

	// When: converting each to a Result
	const results = attempts.map(toResult);

	// Then: the residues are Ok and the error is Err
	assertEquals(
		results,
		[Ok(EARLIER), Ok(REPAIRED), Err(OFFLINE)],
		"handled residues should convert to Ok, and a failure's error to Err",
	);
});

Deno.test("a Panicked attempt has no residue or error, and panicked() reads its payload", () => {
	// Given: a panicked attempt and the other variants
	const bug = new Error("bad cache");
	const broken: Attempt<number, string> = Panicked(bug);
	const others: Attempt<number, string>[] = [
		AlreadyHandled(1),
		Handled(2),
		Failed("offline"),
	];

	// When: reading each one's residue, error and payload

	// Then: only Panicked holds a payload, and it holds nothing else
	assertEquals(
		residue(broken),
		None(),
		"a Panicked attempt should have no residue",
	);

	assertEquals(
		failed(broken),
		None(),
		"a Panicked attempt should have no error",
	);

	assertEquals(
		[...others, broken].map(panicked),
		[None(), None(), None(), Some(bug)],
		"only a Panicked attempt should hold a panic payload",
	);
});

Deno.test("toOutcome() keeps a panic, and toResult() resumes it", () => {
	// Given: one attempt of each variant
	/** The residue the issue already had. */
	const EARLIER = 1;

	/** The residue this attempt switched the issue to. */
	const REPAIRED = 2;

	/** The error the failed recovery reported. */
	const OFFLINE = "offline";

	const bug = new Error("bad cache");
	const broken: Attempt<number, string> = Panicked(bug);
	const attempts: Attempt<number, string>[] = [
		AlreadyHandled(EARLIER),
		Handled(REPAIRED),
		Failed(OFFLINE),
		broken,
	];

	// When: converting each
	const outcomes = attempts.map(toOutcome);

	// Then: Ok for both handled, Err for Failed, Panicked for Panicked; and
	// toResult throws the payload again
	assertEquals(
		outcomes,
		[
			outcome.Ok(EARLIER),
			outcome.Ok(REPAIRED),
			outcome.Err(OFFLINE),
			outcome.Panicked(bug),
		],
		"each attempt should convert to its Outcome, keeping a panic as Panicked",
	);

	const thrown = assertThrows(
		() => toResult(broken),
		"toResult should resume a Panicked attempt's panic",
	);

	assertStrictEquals(
		thrown,
		bug,
		"the resumed panic should throw the payload itself",
	);
});
