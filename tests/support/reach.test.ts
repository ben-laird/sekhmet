/**
 * A reach walk finds a capability a value leaks by any route: behind a symbol
 * key no one exports, inside struct params or an enum's payload, thrown, or
 * handed to a function the caller passed in. What sits in a sealed box it
 * doesn't reach. Exercises `@sekhmet/primordials` and `@sekhmet/enum`.
 */

import { Some } from "@sekhmet/enum/option";
import { sealed, sealer } from "@sekhmet/primordials/seal";
import { Struct } from "@sekhmet/primordials/struct";
import { assert, assertEquals, assertFalse } from "@std/assert";
import { reach, reachSettled } from "./reach.ts";

/** A stand-in for a package's intrinsic: something no caller should hold. */
function plantedCapability(): { readonly send: (value: unknown) => void } {
	return { send: () => {} };
}

Deno.test("a reach walk finds a capability behind a hidden symbol key", () => {
	// Given: a value keeping a capability under a symbol it never exports
	const capability = plantedCapability();
	const hidden = Symbol("hidden");
	const value = { [hidden]: capability };

	// When: the walk starts from the value
	const walk = reach({ roots: { value: () => value } });

	// Then: reflection on its keys reaches the capability, and the key
	assert(
		walk.reached.has(capability),
		"a capability under a hidden symbol key should be reached",
	);

	assert(walk.reached.has(hidden), "the hidden key itself should be reached");

	assertEquals(
		walk.reached.get(capability),
		"value.[Symbol(hidden)]",
		"the route should name the symbol key that reached it",
	);
});

Deno.test("a reach walk finds a capability in struct params and enum payloads", () => {
	// Given: a struct whose params hold one capability, and an Option of another
	const inParams = plantedCapability();
	const inPayload = plantedCapability();

	class Handle extends Struct<{ readonly kernel: unknown }> {}

	const handle = new Handle({ kernel: inParams });
	const option = Some(inPayload);

	// When: the walk starts from both
	const walk = reach({ roots: { handle: () => handle, option: () => option } });

	// Then: both are reached, the first through the struct key
	assert(
		walk.reached.has(inParams),
		"a capability in a struct's params should be reached",
	);

	assert(
		walk.reached.get(inParams)?.includes("@sekhmet/struct@1"),
		"the route should go through the struct key",
	);

	assert(
		walk.reached.has(inPayload),
		"a capability in an enum's payload should be reached",
	);
});

Deno.test("a reach walk finds a capability handed to a probe callback", () => {
	// Given: a view whose methods hand a capability to what the caller passes:
	// a callback, and a method looked up on an object
	const toCallback = plantedCapability();
	const toMethod = plantedCapability();

	const view = {
		subscribe: (callback: unknown) => {
			if (typeof callback === "function") {
				callback(toCallback);
			}
		},
		observe: (into: { addSource?: (source: unknown) => void } | undefined) => {
			into?.addSource?.(toMethod);
		},
	};

	// When: the walk calls each with its probes
	const walk = reach({ roots: { view: () => view } });

	// Then: both capabilities were handed to a probe, and the route says where
	assert(
		walk.handed.has(toCallback),
		"a capability passed to a callback should be recorded as handed",
	);

	assert(
		walk.handed.has(toMethod),
		"a capability passed to a method of a probe Proxy should be recorded",
	);

	assertEquals(
		walk.handed.get(toMethod),
		"view.observe(proxy).addSource#0",
		"the route should name the call and the argument's position",
	);
});

Deno.test("a reach walk finds a capability a getter returns or a call throws", () => {
	// Given: a value with a getter and a method that throws, each leaking one
	const fromGetter = plantedCapability();
	const thrown = plantedCapability();

	const value = {
		get kernel(): unknown {
			return fromGetter;
		},
		fail: (): never => {
			throw thrown;
		},
	};

	// When: the walk starts from it
	const walk = reach({ roots: { value: () => value } });

	// Then: both are reached
	assert(walk.reached.has(fromGetter), "a getter's result should be reached");

	assert(walk.reached.has(thrown), "a thrown value should be reached");
});

Deno.test("a reach walk does not open a sealed box", () => {
	// Given: a value holding its capability in a box from a private sealer
	const capability = plantedCapability();
	const kernel = sealer<typeof capability>();
	const value = { [sealed]: kernel.seal(capability) };

	// When: the walk starts from the value
	const walk = reach({ roots: { value: () => value } });

	// Then: it finishes, reaches the box, and never the capability
	assertFalse(walk.exhausted, "the walk should finish within its budget");

	assert(walk.reached.has(value[sealed]), "the box itself should be reached");

	assertFalse(
		walk.reached.has(capability) || walk.handed.has(capability),
		"a capability in a sealed box should be neither reached nor handed",
	);
});

Deno.test("a reach walk says when it stops at its budget", () => {
	// Given: more values than the walk's budget
	/** A budget smaller than the values to visit. */
	const BUDGET = 1;

	const roots = { first: () => ({}), second: () => ({}) };

	// When: the walk runs with that budget
	const walk = reach({ roots, budget: BUDGET });

	// Then: it reports that it stopped early
	assert(walk.exhausted, "a walk cut short by its budget should say so");
});

/** Resolves after the next macrotask, when a lost rejection is reported. */
function nextMacrotask(): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, 0);
	});
}

Deno.test("a reach walk leaves no rejection it provokes unhandled", async () => {
	// Given: a value whose async method rejects when called
	const reason = plantedCapability();

	const value = {
		fail: (): Promise<never> => Promise.reject(reason),
	};

	// When: the walk calls it, and a macrotask passes
	const walk = reach({ roots: { value: () => value } });
	await nextMacrotask();

	// Then: no unhandled rejection failed the test, and the sync walk didn't
	// follow the promise to its reason
	assertFalse(
		walk.reached.has(reason),
		"a sync walk should not reach what a promise settles with",
	);
});

Deno.test("reachSettled follows promises to what they settle with", async () => {
	// Given: a value whose methods resolve with one capability and reject with
	// another
	const resolved = plantedCapability();
	const rejected = plantedCapability();

	const value = {
		load: (): Promise<unknown> => Promise.resolve(resolved),
		fail: (): Promise<never> => Promise.reject(rejected),
	};

	// When: the walk runs, waiting for the promises it reaches
	const walk = await reachSettled({ roots: { value: () => value } });

	// Then: both settled values are reached, each by its route
	assertEquals(
		walk.reached.get(resolved),
		"value.load()<settled>",
		"a resolved value should be reached through the promise",
	);

	assertEquals(
		walk.reached.get(rejected),
		"value.fail()<rejected>",
		"a rejection reason should be reached through the promise",
	);
});

/** A channel whose `close` stops `subscribe` from handing out its kernel. */
function closableChannel({ kernel }: { readonly kernel: unknown }): {
	readonly close: () => void;
	readonly subscribe: (sink: unknown) => void;
} {
	let open = true;
	return {
		close: () => {
			open = false;
		},
		subscribe: (sink) => {
			if (open && typeof sink === "function") {
				sink(kernel);
			}
		},
	};
}

Deno.test("a reach walk calls each method on a fresh instance", () => {
	// Given: a channel whose first method, close, would hide the kernel from
	// subscribe if both ran on one instance
	const kernel = plantedCapability();

	// When: the walk starts from a factory of channels
	const walk = reach({
		roots: { channel: () => closableChannel({ kernel }) },
	});

	// Then: subscribe ran on an open channel, and handed out the kernel
	assert(
		walk.handed.has(kernel),
		"a method that tears an instance down should hide nothing from the next",
	);
});

Deno.test("a reach walk calls a method once per argument list, never bare", () => {
	// Given: a method that counts its calls
	/** No arguments, then each of the two kinds of probe. */
	const ARGUMENT_LISTS = 3;

	let count = 0;
	const value = {
		touch: (): void => {
			count += 1;
		},
	};

	// When: the walk starts from it
	reach({ roots: { value: () => value } });

	// Then: the method ran once per argument list, as a method only
	assertEquals(
		count,
		ARGUMENT_LISTS,
		"a method should be called once per argument list, and not again bare",
	);
});

Deno.test("a reach walk finds what a Map, a Set or an iterable holds", () => {
	// Given: capabilities held as a Map's value, a Set's member and an item a
	// generator yields
	const inMap = plantedCapability();
	const inSet = plantedCapability();
	const yielded = plantedCapability();

	const roots = {
		map: () => new Map([["kernel", inMap]]),
		set: () => new Set([inSet]),
		iterable: () => ({
			*[Symbol.iterator](): Generator<unknown> {
				yield yielded;
			},
		}),
	};

	// When: the walk starts from them
	const walk = reach({ roots });

	// Then: each is reached through the iteration
	assert(walk.reached.has(inMap), "a Map's values should be reached");

	assert(walk.reached.has(inSet), "a Set's members should be reached");

	assertEquals(
		walk.reached.get(yielded),
		"iterable<item 0>",
		"an iterable's items should be reached, each by its position",
	);
});

Deno.test("a finished reach walk is not exhausted", () => {
	// Given: one small value
	const roots = { value: () => ({ nested: {} }) };

	// When: the walk runs with room to spare
	const walk = reach({ roots });

	// Then: it reports that it finished
	assertFalse(walk.exhausted, "a walk that visited everything should say so");
});

Deno.test("a reach walk constructs the constructors it reaches", () => {
	// Given: an instance whose class, reached through its prototype, hands a
	// capability to whatever its constructor is given
	const minted = plantedCapability();

	class Minter {
		constructor(sink?: unknown) {
			if (typeof sink === "function") {
				sink(minted);
			}
		}
	}

	// When: the walk starts from an instance built with nothing
	const walk = reach({ roots: { instance: () => new Minter() } });

	// Then: constructing the class with a probe handed out the capability
	assertEquals(
		walk.handed.get(minted),
		"new instance.<prototype>.constructor(probe)#0",
		"a constructor reached should be constructed with probes",
	);
});
