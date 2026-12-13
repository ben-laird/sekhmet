/**
 * A sealer opens only the boxes it made. A box is frozen and has no own keys,
 * and nothing built from one, or made to look like one, opens: not a forged
 * object, a Proxy of a real box, another sealer's box, or a box built through
 * `box.constructor`.
 */

import { reach } from "@~/tests/support/reach.ts";
import {
	assert,
	assertEquals,
	assertFalse,
	assertStrictEquals,
	assertThrows,
} from "@std/assert";
// The query makes this a module instance of its own: a second copy
import * as otherCopy from "@/seal.ts?copy";
import { Sealed, sealed, sealer, sealInto } from "./seal.ts";

/** What a package keeps in a box: the state behind one of its values. */
interface KernelState {
	readonly count: number;
}

Deno.test("sealing then unsealing returns the same value", () => {
	// Given: a sealer and a value
	const kernel = sealer<KernelState>();
	const state: KernelState = { count: 1 };

	// When: the value is sealed, then unsealed by the same sealer
	const opened = kernel.unseal(kernel.seal(state));

	// Then: the sealer hands back the very value it sealed
	assertStrictEquals(
		opened,
		state,
		"unsealing a box should return the value that was sealed",
	);
});

/** An animal, for the variance of a box's type. */
interface Animal {
	readonly name: string;
}

/** An animal that is also a cat. */
interface Cat extends Animal {
	readonly purrs: true;
}

Deno.test("a box's type names what it holds, covariantly", () => {
	// Given: a sealer of animals, and a box holding a cat
	const animals = sealer<Animal>();
	const cat: Cat = { name: "Mau", purrs: true };
	const catBox: Sealed<Cat> = animals.seal(cat);

	// When: the cat's box is taken as an animal's box, and each is opened
	const animalBox: Sealed<Animal> = catBox;
	const openedCat: Cat | undefined = animals.unseal(catBox);
	const openedAnimal: Animal | undefined = animals.unseal(animalBox);

	// Then: both open to the cat
	assertStrictEquals(
		openedCat,
		cat,
		"unsealing a cat's box should give the cat, typed as one",
	);

	assertStrictEquals(
		openedAnimal,
		cat,
		"the same box, taken as an animal's, should still open to the cat",
	);
});

Deno.test("a box of an animal is no box of a cat", () => {
	// Given: a box holding an animal
	const animalBox: Sealed<Animal> = sealer<Animal>().seal({ name: "Apis" });

	// When: it is given where a cat's box is wanted
	// @ts-expect-error: a box holding an animal may not hold a cat
	const catBox: Sealed<Cat> = animalBox;

	// Then: the type checker refuses it; at run time nothing changes
	assertStrictEquals(
		catBox,
		animalBox,
		"a refused assignment should change nothing at run time",
	);
});

/** A kernel that delivers values of `T`, as a package keeps behind a view. */
interface Kernel<out T> {
	readonly deliver: (sink: (value: T) => void) => void;
}

/** A covariant view, whose slot names the kernel of its own `T`. */
class View<out T> {
	declare readonly [sealed]: Sealed<Kernel<T>>;

	constructor({ box }: { readonly box: Sealed<Kernel<T>> }) {
		sealInto({ target: this, box });
	}
}

Deno.test("a covariant view opens to its own kernel with no cast", () => {
	// Given: one sealer for every view's kernel, and a view of numbers
	const kernels = sealer<Kernel<unknown>>();
	const delivered: number[] = [];

	const view = new View<number>({
		box: kernels.seal<Kernel<number>>({ deliver: (sink) => sink(1) }),
	});

	// When: the view is widened, and its kernel is opened from its slot
	const widened: View<unknown> = view;
	const kernel: Kernel<number> | undefined = kernels.unseal(view[sealed]);
	kernel?.deliver((value) => delivered.push(value));

	// Then: the kernel keeps its type and works, and the widened view opens too
	assertEquals(delivered, [1], "the opened kernel should deliver a number");

	assert(
		kernels.unseal(widened[sealed]) !== undefined,
		"a widened view should still open to its kernel",
	);
});

Deno.test("an object literal is no box to the type checker", () => {
	// Given: an object with no box's private field
	const literal = {};

	// When: it is given where a box is wanted
	// @ts-expect-error: `Sealed` is nominal, so only a real box is one
	const claimed: Sealed<KernelState> = literal;

	// Then: had untyped code passed it anyway, the sealer refuses it at run time
	assertEquals(
		sealer<KernelState>().unseal(claimed),
		undefined,
		"an object literal should not open",
	);
});

Deno.test("a box is frozen, has no own keys, and is a Sealed", () => {
	// Given: a box
	const box = sealer<KernelState>().seal({ count: 1 });

	// When: it is inspected by reflection
	const keys = Reflect.ownKeys(box);

	// Then: it shows nothing, can't be changed, and its prototype can't either
	assertEquals(keys, [], "a box should have no own keys");

	assert(Object.isFrozen(box), "a box should be frozen");

	assert(
		Object.isFrozen(Object.getPrototypeOf(box)),
		"a box's prototype should be frozen",
	);

	assert(box instanceof Sealed, "a box should be an instance of Sealed");
});

Deno.test("another sealer's box does not open", () => {
	// Given: two sealers of the same type, as two packages or two copies make
	const mine = sealer<KernelState>();
	const theirs = sealer<KernelState>();

	// When: each opens a box the other sealed
	const fromTheirs = mine.unseal(theirs.seal({ count: 1 }));
	const fromMine = theirs.unseal(mine.seal({ count: 1 }));

	// Then: neither opens
	assertEquals(
		[fromTheirs, fromMine],
		[undefined, undefined],
		"a sealer should not open another sealer's box",
	);
});

Deno.test("a forged box does not open", () => {
	// Given: a sealer, a real box, and objects made to look like one
	const kernel = sealer<KernelState>();
	const real = kernel.seal({ count: 1 });

	const forgeries: readonly unknown[] = [
		{},
		Object.create(Object.getPrototypeOf(real)),
		Object.freeze(Object.create(Sealed.prototype)),
		{ [sealed]: real },
		null,
		undefined,
		"box",
	];

	// When: the sealer opens each, as untyped code can ask it to
	const opened = forgeries.map((forgery) => {
		// @ts-expect-error: only a box type-checks; untyped code can pass anything
		return kernel.unseal(forgery);
	});

	// Then: none opens
	assertEquals(
		opened,
		forgeries.map(() => undefined),
		"a sealer should not open an object it didn't seal",
	);
});

Deno.test("a Proxy of a real box does not open", () => {
	// Given: a real box, and a Proxy that forwards everything to it
	const kernel = sealer<KernelState>();
	const real = kernel.seal({ count: 1 });
	const proxy = new Proxy(real, {});

	// When: the sealer opens the Proxy
	const opened = kernel.unseal(proxy);

	// Then: it doesn't, though the real box still does
	assertEquals(opened, undefined, "a Proxy of a box should not open");

	assertEquals(
		kernel.unseal(real)?.count,
		1,
		"the box behind the Proxy should still open",
	);
});

Deno.test("a box built through box.constructor does not open", () => {
	// Given: a real box, and the constructor it names
	const kernel = sealer<KernelState>();
	const real = kernel.seal({ count: 1 });
	const named = real.constructor;

	// When: a new box is built through it, with and without arguments
	const built = [
		Reflect.construct(named, []),
		Reflect.construct(named, [real, { count: 2 }]),
	];

	// Then: the constructor is the empty base, and nothing built opens
	assertStrictEquals(
		named,
		Sealed,
		"a box should name Sealed as its constructor, not its sealer's class",
	);

	assertEquals(
		built.map((box) => kernel.unseal(box)),
		[undefined, undefined],
		"a box built through box.constructor should not open",
	);
});

Deno.test("a sealer is frozen", () => {
	// Given: a sealer
	const kernel = sealer<KernelState>();

	// When: it is inspected
	const frozen = Object.isFrozen(kernel);

	// Then: its functions can't be replaced
	assert(frozen, "a sealer should be frozen");
});

Deno.test("the sealed key is registered", () => {
	// Given: the name the key is registered under
	/** The registered name of the key a value holds its box under. */
	const SEALED_KEY_NAME = "@sekhmet/sealed@1";

	// When: any code names it
	const named = Symbol.for(SEALED_KEY_NAME);

	// Then: it is the same key this module exports
	assertStrictEquals(
		named,
		sealed,
		"the sealed key should be the registered symbol of its name",
	);
});

/**
 * Runs `body` while `Object.freeze` and `Object.defineProperty` record what
 * they're called with and freeze nothing, as code that patches built-ins after
 * this module loads does, then puts them back.
 */
function withPatchedBuiltIns<T>(body: () => T): {
	readonly result: T;
	readonly seen: readonly unknown[];
} {
	const seen: unknown[] = [];
	const { freeze, defineProperty } = Object;
	Object.freeze = <U>(value: U): Readonly<U> => {
		seen.push(value);
		return value;
	};
	Object.defineProperty = <U>(
		value: U,
		key: PropertyKey,
		descriptor: PropertyDescriptor & ThisType<unknown>,
	): U => {
		seen.push(value);
		return Reflect.apply(defineProperty, Object, [value, key, descriptor]);
	};
	try {
		return { result: body(), seen };
	} finally {
		Object.freeze = freeze;
		Object.defineProperty = defineProperty;
	}
}

Deno.test("a patch to built-ins after the module loads sees nothing", () => {
	// Given: Object.freeze and Object.defineProperty patched to record their
	// arguments and to freeze nothing

	// When: a sealer is made and seals a value while the patch is in place
	const { result, seen } = withPatchedBuiltIns(() => {
		const kernel = sealer<KernelState>();
		return { kernel, box: kernel.seal({ count: 1 }) };
	});

	// Then: the patch saw neither the sealer, its class nor the box, and the
	// box is still frozen and still opens
	assertEquals(seen, [], "a later patch should be handed nothing");

	assert(Object.isFrozen(result.box), "the box should still be frozen");

	assert(Object.isFrozen(result.kernel), "the sealer should still be frozen");

	assertEquals(
		result.kernel.unseal(result.box)?.count,
		1,
		"the box should open with its own sealer",
	);
});

/** A value whose box sits in its slot, put there by `sealInto`. */
class Account {
	declare readonly [sealed]: Sealed<KernelState>;

	constructor({ box }: { readonly box: Sealed<KernelState> }) {
		sealInto({ target: this, box });
	}
}

Deno.test("a slot filled by sealInto can't be written, redefined or deleted", () => {
	// Given: a value shared with many holders, and a box of a holder's own
	const kernel = sealer<KernelState>();
	const shared = new Account({ box: kernel.seal({ count: 1 }) });
	const theirs = kernel.seal({ count: 2 });

	// When: a holder tries every way to swap the shared value's box
	const written = Reflect.set(shared, sealed, theirs);
	const redefined = Reflect.defineProperty(shared, sealed, { value: theirs });
	const deleted = Reflect.deleteProperty(shared, sealed);

	// Then: each is refused, and the value still opens to its own state
	assertFalse(written, "the slot should not be writable");

	assertFalse(redefined, "the slot should not be redefinable");

	assertFalse(deleted, "the slot should not be deletable");

	assertEquals(
		kernel.unseal(shared[sealed])?.count,
		1,
		"the value should keep the box it was built with",
	);

	assertEquals(
		Object.getOwnPropertyDescriptor(shared, sealed),
		{
			value: shared[sealed],
			writable: false,
			enumerable: true,
			configurable: false,
		},
		"the slot should be a non-writable, non-configurable data property",
	);
});

Deno.test("filling a slot twice throws", () => {
	// Given: a value whose slot is already filled
	const kernel = sealer<KernelState>();
	const account = new Account({ box: kernel.seal({ count: 1 }) });

	// When / Then: filling it again is a bug in the caller, and throws
	assertThrows(
		() => sealInto({ target: account, box: kernel.seal({ count: 2 }) }),
		TypeError,
		undefined,
		"a second sealInto on one value should throw",
	);
});

Deno.test("nothing a walk reaches or builds from a box opens", () => {
	// Given: a sealer, and a factory of boxes that records each one it makes
	const kernel = sealer<KernelState>();
	const made = new Set<unknown>();

	const box = (): Sealed<KernelState> => {
		const fresh = kernel.seal({ count: 1 });
		made.add(fresh);
		return fresh;
	};

	// When: a reach walk starts from a box and from Sealed, and calls and
	// constructs every function it reaches
	const walk = reach({ roots: { box, Sealed: () => Sealed } });

	// Then: every value it reached or handed out, but the boxes the sealer
	// made, opens to undefined
	const opened = [...walk.reached.keys(), ...walk.handed.keys()].filter(
		(value) => {
			// @ts-expect-error: a walk reaches values of every type, boxes or not
			return !made.has(value) && kernel.unseal(value) !== undefined;
		},
	);

	assertFalse(walk.exhausted, "the walk should finish within its budget");

	assertEquals(
		opened,
		[],
		"nothing built from what a box reaches should open with its sealer",
	);
});

Deno.test("a box from another copy of the package does not open", () => {
	// Given: a sealer from this copy and one from another, sharing the key
	const ours = sealer<KernelState>();
	const theirs = otherCopy.sealer<KernelState>();

	// When: each opens a box the other sealed. Each copy's `Sealed` is a type of
	// its own, so only untyped code makes these calls
	// @ts-expect-error: another copy's box isn't this copy's `Sealed`
	const fromTheirs = ours.unseal(theirs.seal({ count: 1 }));
	// @ts-expect-error: the same holds the other way around
	const fromOurs = theirs.unseal(ours.seal({ count: 1 }));

	// Then: neither opens, though both name the same registered key; a bundler
	// that merges the copies leaves two sealers, which still refuse each other
	assertEquals(
		[fromTheirs, fromOurs],
		[undefined, undefined],
		"a sealer should not open another copy's box",
	);

	assertStrictEquals(
		otherCopy.sealed,
		sealed,
		"every copy should name the same sealed key",
	);
});
