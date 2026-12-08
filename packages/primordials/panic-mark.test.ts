/**
 * Recognizing a panic: what `instanceof Panic` accepts, across two copies of
 * this package loaded together, and what it refuses. A subclass keeps the
 * ordinary check.
 */
import { assert, assertEquals, assertFalse } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { Panic, type PanicSource } from "@/panic.ts";
// The query makes this a module instance of its own: a second copy
import * as otherCopy from "@/panic.ts?copy";

/** The key of mark 1, as every copy of the package with that mark names it. */
const MARK_1_KEY: unique symbol = Symbol.for("@sekhmet/panic@1");

/** Whether the two copies are one: a bundler, as compat's, merges them. */
const ONE_COPY: boolean = Object.is(Panic, otherCopy.Panic);

/** A copy's class as the mark's contract has it, standing in for a real one. */
class StandInPanic extends Error {
	#built = true;

	static built(value: object): boolean {
		return #built in value && value.#built;
	}
}

Object.defineProperty(StandInPanic.prototype, MARK_1_KEY, {
	value: StandInPanic.built,
});

/** Builds a panic of this copy. */
function ourPanic(): Panic<null> {
	return new Panic({ message: "invariant broken", cause: null });
}

/** Builds a panic of the other copy. */
function theirPanic(): otherCopy.Panic<null> {
	return new otherCopy.Panic({ message: "invariant broken", cause: null });
}

/** A `Panic` class of a program's own. */
class ConfigPanic extends Panic<string> {
	constructor(source: PanicSource<string>) {
		super(source);
	}
}

/** The same program's class, on the other copy. */
class TheirConfigPanic extends otherCopy.Panic<string> {
	constructor(source: otherCopy.PanicSource<string>) {
		super(source);
	}
}

Deno.test({
	name: "The other copy is a second module instance",
	ignore: typeof Deno.Command !== "function",
	fn: () => {
		// Given: this copy's class and the other's

		// When: comparing them
		const isOneClass = Object.is(Panic, otherCopy.Panic);

		// Then: they differ, so the tests below cross two copies on Deno
		assertFalse(
			isOneClass,
			"the copies should be two classes, or these tests show nothing",
		);
	},
});

Deno.test({
	name: "Two copies of the package recognize each other's panics",
	ignore: ONE_COPY,
	fn: () => {
		// Given: two module instances, each with a class of its own

		// When: each copy's class is asked about the other's panic
		const recognized = [
			theirPanic() instanceof Panic,
			ourPanic() instanceof otherCopy.Panic,
		];

		// Then: both are recognized
		assertEquals(
			recognized,
			[true, true],
			"instanceof should recognize a panic of either copy, both ways",
		);
	},
});

Deno.test({
	name: "A panic from another copy reads like this copy's own",
	ignore: ONE_COPY,
	fn: () => {
		/** The source's name, message and cause, each readable on the panic. */
		const SOURCE: PanicSource<{ port: number }> = {
			name: "Config",
			message: "bad port",
			cause: { port: 0 },
		};

		// Given: a panic another copy built
		const caught: unknown = new otherCopy.Panic(SOURCE);

		// When: narrowing it with this copy's class
		assert(
			caught instanceof Panic,
			"a panic of another copy should narrow with instanceof",
		);

		// Then: every member of the class is there to read
		assertEquals(
			[caught.name, caught.message, caught.cause],
			[`Panic (${SOURCE.name})`, SOURCE.message, SOURCE.cause],
			"its name, message and cause should be its source's",
		);

		assertEquals(
			[caught.id.length, caught.timestamp instanceof Date],
			["00000000-0000-4000-8000-000000000000".length, true],
			"it should have an id and a timestamp",
		);

		assert(
			caught.check((cause): cause is unknown => cause === SOURCE.cause),
			"check should run its guard on the cause",
		);
	},
});

Deno.test("A subclass is a Panic of either copy, and no panic but its own is one", () => {
	// Given: a subclass on each copy, and an instance of each
	const ours = new ConfigPanic({ message: "bad port", cause: "port" });
	const theirs = new TheirConfigPanic({ message: "bad port", cause: "port" });

	// When: asking each Panic class about both
	const arePanics = [
		ours instanceof Panic,
		ours instanceof otherCopy.Panic,
		theirs instanceof Panic,
		theirs instanceof otherCopy.Panic,
	];

	// Then: a subclass's instance is a panic everywhere
	assertEquals(
		arePanics,
		[true, true, true, true],
		"a subclass's instance should be a Panic of both copies",
	);

	// When: asking the subclass about its own, and about every other panic
	const areConfigPanics = [ours, theirs, ourPanic(), theirPanic()].map(
		(panic) => panic instanceof ConfigPanic,
	);
	// {}

	// Then: it keeps the ordinary check
	assertEquals(
		areConfigPanics,
		[true, false, false, false],
		"only a panic with the subclass's prototype should be an instance of it",
	);
});

Deno.test("Any class that keeps the mark's contract is recognized", () => {
	// Given: a class with the registered mark, which no bundler can merge
	const panic = new StandInPanic("invariant broken");

	// When: asking about its instance, a Proxy of it and its bare prototype
	const recognized = [
		panic,
		new Proxy(panic, {}),
		Object.create(StandInPanic.prototype),
	].map((value) => value instanceof Panic);
	// {}

	// Then: only what it built is a Panic
	assertEquals(
		recognized,
		[true, false, false],
		"instanceof should accept what the mark's copy says it built, and no more",
	);

	assertFalse(
		panic instanceof ConfigPanic,
		"a subclass should not ask the mark",
	);
});

Deno.test("instanceof Panic refuses what no Panic class built", async (t) => {
	const panic = ourPanic();
	const marked = new Error("marked");
	Object.defineProperty(marked, MARK_1_KEY, { value: true });
	const revoked = Proxy.revocable({}, {});
	revoked.revoke();
	const fail = (): never => {
		throw new Error("trap");
	};
	const impostors: [kind: string, value: unknown][] = [
		["undefined", undefined],
		["null", null],
		["a string", "panic"],
		["a function", () => {}],
		["a plain object", { id: "1", cause: null, name: "Panic" }],
		["an Error", new Error("boom")],
		["Panic's prototype", Panic.prototype],
		["an object with Panic's prototype", Object.create(Panic.prototype)],
		["an object whose prototype is a panic", Object.create(panic)],
		["a spread panic", { ...panic }],
		["a Proxy of a panic", new Proxy(panic, {})],
		[
			"a Proxy that reads a panic's getters on its target",
			new Proxy(panic, { get: (target, key) => Reflect.get(target, key) }),
		],
		[
			"a Proxy that answers every read with true",
			new Proxy(new Error("boom"), { get: () => true }),
		],
		["a Proxy that traps every read", new Proxy({}, { get: fail })],
		["a Proxy that traps has", new Proxy(panic, { has: fail })],
		["a revoked Proxy", revoked.proxy],
		[
			"a mark that throws",
			Object.defineProperty(new Error("boom"), MARK_1_KEY, { value: fail }),
		],
		["an Error with a mark that isn't the method", marked],
		["a marked object that is no Error", { [MARK_1_KEY]: () => true }],
		["a panic revived from JSON", JSON.parse(JSON.stringify(panic))],
		["a structured clone of a panic", structuredClone(panic)],
	];

	for (const [kind, value] of impostors) {
		await t.step(kind, () => {
			// Given: a value that is no panic

			// When: asking both copies' classes
			const recognized = [
				value instanceof Panic,
				value instanceof otherCopy.Panic,
			];

			// Then: neither takes it for one, or throws
			assertEquals(
				recognized,
				[false, false],
				"a value no Panic class built should not be a Panic",
			);
		});
	}
});

Deno.test("The mark is one hidden method on the prototype", () => {
	// Given: a panic
	const panic = ourPanic();

	// When: looking for the registered key on it and on its class's prototype
	const own = Reflect.ownKeys(panic).includes(MARK_1_KEY);
	const descriptor = Object.getOwnPropertyDescriptor(
		Panic.prototype,
		MARK_1_KEY,
	);

	// Then: the panic has no property of its own, so nothing prints or compares it
	assertFalse(own, "a panic should hold no mark of its own");

	assertEquals(
		[typeof descriptor?.value, descriptor?.enumerable, descriptor?.writable],
		["function", false, false],
		"the prototype should hold the mark under its registered key, hidden",
	);
});

Deno.test("instanceof Panic narrows as for any class", () => {
	// Given: values of types a catch or a union gives
	const caught: unknown = ourPanic();
	const union = panicOrText();
	const failure: Error = ourPanic();

	// When: narrowing each

	// Then: an unknown narrows to a Panic, whose cause is any (its prototype type)
	if (caught instanceof Panic) {
		assertType<IsExact<typeof caught, (typeof Panic)["prototype"]>>(true);
	}

	// Then: a union narrows to its Panic, and to the rest without it
	if (union instanceof Panic) {
		assertType<IsExact<typeof union, Panic<string>>>(true);
	} else {
		assertType<IsExact<typeof union, string>>(true);
	}

	// Then: a subclass narrows to itself, not to Panic, and its miss excludes nothing
	if (failure instanceof ConfigPanic) {
		assertType<IsExact<typeof failure, ConfigPanic>>(true);
	} else {
		assertType<IsExact<typeof failure, Error>>(true);
	}

	assert(caught instanceof Panic, "the caught value should be a Panic");
});

/** A panic or text, typed as the union of the two. */
function panicOrText(): Panic<string> | string {
	return new ConfigPanic({ message: "bad port", cause: "port" });
}
