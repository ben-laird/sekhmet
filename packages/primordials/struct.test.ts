/**
 * A `Struct` holds one value, its params, read with `getStructParams`. The key
 * it is stored under is registered, so another copy of this package reads the
 * same params.
 */

import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { getStructParams, Struct, struct } from "./struct.ts";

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

/** The key of layout 1, as every copy of the package with that layout names it. */
const LAYOUT_1_KEY: unique symbol = Symbol.for("@sekhmet/struct@1");

/** The `Struct` of another copy of this package: its own class, same layout. */
class OtherCopysStruct<T> {
	[LAYOUT_1_KEY]: T;

	constructor(params: T) {
		this[LAYOUT_1_KEY] = params;
	}
}

/** Views a value as this copy's struct, as untyped code passing one does. */
function viewedAsStruct(value: unknown): Struct<unknown> {
	assertIsStruct(value);

	return value;
}

function assertIsStruct(_value: unknown): asserts _value is Struct<unknown> {}

Deno.test("The struct key is registered under its layout's name", () => {
	// Given: the key every copy with layout 1 registers
	const expected: symbol = LAYOUT_1_KEY;

	// When: reading the key this copy stores params under
	const actual: symbol = struct;

	// Then: they are one symbol, so changing it is a deliberate layout bump
	assertStrictEquals(
		actual,
		expected,
		"the struct key should be the registered symbol of layout 1",
	);
});

Deno.test("A struct stores its params as given, in one reassignable own property", () => {
	// Given: params, and a struct built from them
	const params = { count: 0 };
	const subject = new Struct(params);

	// When: reading what the struct stores, which is the layout other copies read
	const descriptor = Object.getOwnPropertyDescriptor(subject, LAYOUT_1_KEY);

	// Then: it is the params object itself, and a view can be given other params

	assertStrictEquals(
		descriptor?.value,
		params,
		"the key should hold the very params the struct was given",
	);

	assertEquals(
		[descriptor?.writable, Reflect.ownKeys(subject)],
		[true, [LAYOUT_1_KEY]],
		"the params should be a struct's only property, and reassignable",
	);
});

Deno.test("A setter planted on Object.prototype never sees a struct's params", () => {
	// Given: a setter for the struct key on Object.prototype, planted after the
	// module loaded, as code that wants to watch structs being built would
	const seen: unknown[] = [];

	Object.defineProperty(Object.prototype, struct, {
		set(value: unknown) {
			seen.push(value);
		},
		configurable: true,
	});

	try {
		// When: a struct is built while the setter is in place
		const params = { count: 0 };
		const subject = new Struct(params);

		// Then: the setter is never called, and the struct still holds its params
		// in a reassignable own property
		assertEquals(seen, [], "the planted setter should never be called");

		assertStrictEquals(
			getStructParams(subject),
			params,
			"the struct should hold the params it was given",
		);

		assertEquals(
			Object.getOwnPropertyDescriptor(subject, struct),
			{ value: params, writable: true, enumerable: true, configurable: true },
			"the params should be a writable, configurable own data property",
		);
	} finally {
		Reflect.deleteProperty(Object.prototype, struct);
	}
});

Deno.test("Two copies of the package read each other's structs", () => {
	// Given: one params object, held by a struct of each copy
	const params = { count: 1 };
	const ours = new Struct(params);
	const theirs = new OtherCopysStruct(params);

	// When: each copy reads the other's, theirs through this copy's function
	const readHere = getStructParams(viewedAsStruct(theirs));
	const readThere: unknown = Reflect.get(ours, LAYOUT_1_KEY);

	// Then: both find the same params object

	assertStrictEquals(
		readHere,
		params,
		"getStructParams should read a struct from another copy",
	);

	assertStrictEquals(
		readThere,
		params,
		"another copy should read a struct from this one",
	);

	// Then: the classes are still each copy's own
	assert(
		!(theirs instanceof Struct),
		"instanceof should still know one copy's class only",
	);
});
