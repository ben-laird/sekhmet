import { assertEquals } from "@std/assert";
import { Enum, type Split } from "./core.ts";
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
