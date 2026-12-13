/**
 * A sealer opens only the boxes it made. A box is frozen and has no own keys,
 * and nothing built from one, or made to look like one, opens: not a forged
 * object, a Proxy of a real box, another sealer's box, or a box built through
 * `box.constructor`.
 */

import { assert, assertEquals, assertStrictEquals } from "@std/assert";
import { Sealed, sealed, sealer } from "./seal.ts";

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

	// When: the sealer opens each
	const opened = forgeries.map((forgery) => kernel.unseal(forgery));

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
