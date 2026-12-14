import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { None, type Option, Some } from "@/src/option/mini/core.ts";
import { Err, Ok, type Result } from "@/src/result/mini/core.ts";
import { Enum, type Split } from "./core.ts";
import type { OneFamily } from "./exit.ts";
import * as TestSubject from "./exit.ts";

interface BirthdayGreeting {
	name: string;
	age: number;
}

type GreetingKinds = Split<{
	Formal: [name: string];
	Informal: [name: string];
	HappyBirthday: [greeting: BirthdayGreeting];
}>;

class Greeting extends Enum<GreetingKinds> {}

Deno.test("unionKinds() returns first parameter of Variant tuple", () => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = (): Greeting => new Greeting("Formal", NAME);

	// When: taking its kind
	const subject = TestSubject.unionKinds(greeting());

	// Then: it is the variant's kind, typed as the union of kinds
	type GreetingKinds = "Formal" | "Informal" | "HappyBirthday";

	assertEquals<GreetingKinds>(
		subject,
		"Formal",
		"unionKinds should give the kind of the variant the enum holds",
	);
});

Deno.test("union() returns second parameter of Variant tuple", () => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = (): Greeting => new Greeting("Formal", NAME);

	// When: taking its value
	const subject = TestSubject.union(greeting());

	// Then: it is the variant's value, typed as the union of values
	assertEquals<string | BirthdayGreeting>(
		subject,
		NAME,
		"union should give the value of the variant the enum holds",
	);
});

Deno.test("match() returns result of calling specified arm", () => {
	// Given: a Formal greeting
	/** The name the greeting addresses. */
	const NAME = "Cady";

	const greeting = (): Greeting => new Greeting("Formal", NAME);

	// When: matching it against an arm per variant
	const res = TestSubject.match(greeting())({
		Formal: (name) => `Hello, ${name}.`,
		Informal: (name) => `Hey ${name}! How are you?`,
		HappyBirthday: ({ name, age }) => {
			return `Happy birthday ${name}! You're ${age} years old now!`;
		},
	});

	// Then: the Formal arm's result is returned
	assertEquals<string>(
		res,
		`Hello, ${NAME}.`,
		"match should return what the held variant's arm returns",
	);
});

/** A lookup's failure when the record is missing. */
interface NotFound {
	readonly kind: "NotFound";
	readonly id: number;
}

/** A lookup's failure when the caller may not read the record. */
interface Denied {
	readonly kind: "Denied";
	readonly role: string;
}

/**
 * Looks a name up in one of two stores whose failures differ, so the result
 * is a union of two `Result`s, as a ternary over them gives.
 */
function lookup({
	id,
	role,
}: {
	id: number;
	role: string;
}): Result<string, NotFound> | Result<string, Denied> {
	if (role !== "admin") return Err<string, Denied>({ kind: "Denied", role });

	return id > 0
		? Ok<string, NotFound>("Ada")
		: Err<string, NotFound>({ kind: "NotFound", id });
}

Deno.test("match() takes a union of Results that disagree on their error, with the errors unioned in Err", () => {
	// Given: a lookup denied to a guest
	/** The role the lookup was denied to. */
	const GUEST = "guest";

	const looked = lookup({ id: 1, role: GUEST });

	// When: matching it with one arm per kind
	const said = TestSubject.match(looked)({
		Ok: (name) => {
			assertType<IsExact<typeof name, string>>(true);
			return name;
		},
		Err: (error) => {
			assertType<IsExact<typeof error, NotFound | Denied>>(true);
			return error.kind === "Denied" ? error.role : String(error.id);
		},
	});

	// Then: the Err arm ran with the Denied error
	assertEquals(said, GUEST, "the Err arm should get the Denied error");
});

Deno.test("match() reads a ternary of Ok and Err that disagree on their types as one Result", () => {
	// Given: an Ok of one Result type or an Err of another
	/** The error the Err holds. */
	const FAILED = "b";

	const pick = (ok: boolean): Result<number, "a"> | Result<number, "b"> => {
		return ok ? Ok<number, "a">(1) : Err<number, "b">(FAILED);
	};

	// When: matching the Err
	const said = TestSubject.match(pick(false))({
		Ok: (n) => String(n),
		Err: (error) => {
			assertType<IsExact<typeof error, "a" | "b">>(true);
			return error;
		},
	});

	// Then: its arm returned its error
	assertEquals(said, FAILED, "the Err arm should get the Err's error");
});

Deno.test("match() takes a union of Options of different types, with the values unioned in Some", () => {
	// Given: an Option of a number or an Option of a string
	/** The value the Some holds. */
	const VALUE = "x";

	const pick = (some: boolean): Option<number> | Option<string> => {
		return some ? Some<string>(VALUE) : None<number>();
	};

	// When: matching a Some and a None
	const found = TestSubject.match(pick(true))({
		Some: (value) => {
			assertType<IsExact<typeof value, number | string>>(true);
			return String(value);
		},
		None: () => "none",
	});
	const missing = TestSubject.match(pick(false))({
		Some: String,
		None: () => "none",
	});

	// Then: each ran its own arm
	assertEquals(found, VALUE, "a Some should run the Some arm");

	assertEquals(missing, "none", "a None should run the None arm");
});

Deno.test("match() still checks a union's arms for exhaustiveness", () => {
	// Given: a union of two Result types
	const looked = lookup({ id: 1, role: "admin" });

	// When: a match misses an arm, and another names a kind there isn't
	const missing = (): string => {
		// @ts-expect-error: the Err arm is missing
		return TestSubject.match(looked)({ Ok: (name) => name });
	};
	const extra = (): string => {
		return TestSubject.match(looked)({
			Ok: (name) => name,
			Err: (error) => error.kind,
			// @ts-expect-error: a Result has no Pending kind
			Pending: () => "pending",
		});
	};

	// Then: both are type errors, so they are only type-checked, never run
	assertEquals(
		[typeof missing, typeof extra],
		["function", "function"],
		"the rejected matches should only be type-checked",
	);
});

Deno.test("match() still rejects a union of two enum families", () => {
	// Given: a Result or an Option, two families with different kinds
	const pick = (ok: boolean): Result<number, string> | Option<number> => {
		return ok ? Ok<number, string>(1) : None<number>();
	};

	// When: matching it
	const mixed = (): unknown => {
		// @ts-expect-error: a Result and an Option are two families
		return TestSubject.match(pick(true));
	};

	// Then: it is a type error, so it is only type-checked, never run
	assertEquals(
		typeof mixed,
		"function",
		"the rejected match should only be type-checked",
	);
});

Deno.test("match() keeps the single-enum form for one enum and in generic code", () => {
	// Given: one Result, a constrained generic receiver and a generic union
	/** The value every Ok holds. */
	const VALUE = 2;

	const one: Result<number, string> = Ok(VALUE);

	const constrained = <S extends Result<number, string>>(self: S): number => {
		return TestSubject.match(self)({ Ok: (n) => n, Err: (e) => e.length });
	};

	const generic = <T, E>(
		self: Result<T, E> | Result<T, "missing">,
	): T | E | "missing" => {
		return TestSubject.match(self)<T | E | "missing">({
			Ok: (value) => value,
			Err: (error) => error,
		});
	};

	// When: matching each
	const fromOne = TestSubject.match(one)({ Ok: (n) => n, Err: () => 0 });
	const fromConstrained = constrained(one);
	const fromGeneric = generic<number, string>(one);

	// Then: each read the Ok's value, typed as the enum it was given
	assertType<IsExact<typeof fromOne, number>>(true);

	assertEquals(fromOne, VALUE, "one Result should match as before");

	assertEquals(
		fromConstrained,
		VALUE,
		"a constrained generic receiver should match as before",
	);

	assertEquals(fromGeneric, VALUE, "a generic union should match");
});

Deno.test("OneFamily keeps one enum or a union of one family, and rejects two", () => {
	// Given: one enum, unions of one family, and a union of two
	type Errors = Result<string, NotFound> | Result<string, Denied>;
	type Values = Option<number> | Option<string>;
	type Mixed = Result<string, NotFound> | Option<string>;

	// When: reading each through OneFamily
	type OneGreeting = OneFamily<Greeting>;
	type OneErrors = OneFamily<Errors>;
	type OneValues = OneFamily<Values>;
	type OneMixed = OneFamily<Mixed>;

	// Then: one family is kept as it is; two are never
	assertType<IsExact<OneGreeting, Greeting>>(true);

	assertType<IsExact<OneErrors, Errors>>(true);

	assertType<IsExact<OneValues, Values>>(true);

	assertType<IsExact<OneMixed, never>>(true);
});
