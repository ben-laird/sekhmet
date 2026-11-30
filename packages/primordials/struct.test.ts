import { assertEquals } from "@std/assert";
import { getStructParams, Struct } from "./struct.ts";

Deno.test("Struct usage", () => {
	// Given

	/** The person's name, which the greeting addresses. */
	const NAME = "Alice";

	/** The person's age, whose ordinal takes the "th" suffix. */
	const AGE = 20;

	interface BirthdayPersonParams {
		name: string;
		age: number;
	}

	// Struct enables the clean specification & usage of parameters
	class BirthdayPerson extends Struct<BirthdayPersonParams> {
		greet(): string {
			const { name, age } = getStructParams(this);

			const enOrdinalRules = new Intl.PluralRules("en-US", { type: "ordinal" });

			const enOrdinalSuffixes = new Map<Intl.LDMLPluralRule, string>([
				["one", "st"],
				["two", "nd"],
				["few", "rd"],
				["other", "th"],
			]);

			const suffix = enOrdinalSuffixes.get(enOrdinalRules.select(age)) ?? "";

			return `Happy ${age}${suffix} birthday, ${name}!`;
		}
	}

	// When

	const person = new BirthdayPerson({ name: NAME, age: AGE });

	const greeting = person.greet();

	// Then

	assertEquals(
		greeting,
		`Happy ${AGE}th birthday, ${NAME}!`,
		"a method should read the params its Struct was built with",
	);
});
