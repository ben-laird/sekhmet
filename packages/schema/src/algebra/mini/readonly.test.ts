/**
 * How `readonly` freezes a schema's output: it freezes a shallow copy of a
 * plain object or array, never the caller's input, passes every other value
 * through, keeps failures and timing, and records a Readonly node.
 */

import { unionKinds } from "@sekhmet/enum/core/mini/exit";
import { Err, Ok, unwrap, unwrapErr } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { resume } from "@sekhmet/panic/outcome/mini";
import { wait } from "@sekhmet/vow/mini";
import {
	assertEquals,
	assertNotStrictEquals,
	assertStrictEquals,
} from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import {
	type ErrorOf,
	type Input,
	type Output,
	parse,
	parseSync,
	Schema,
} from "@/src/core/mini/schema.ts";
import { ReadonlyNode } from "@/src/node/mini/core.ts";
import { children, nodeOf } from "@/src/node/mini/walk.ts";
import { type ReadonlyOutput, readonly } from "./readonly.ts";

const panics = definePanicRuntime();

/** Passes its input through, typed as `T`: the caller's value is the output. */
function identity<T>(): Schema<T, T, never> {
	return new Schema({ parse: (input: T) => Ok(input) });
}

Deno.test("readonly freezes a copy of a plain object, never the input", () => {
	// Given: a schema that outputs its input object, made readonly
	const input = { name: "Ada" };
	const frozen = readonly(identity<{ name: string }>());

	// When: parsing the object
	const parsed = unwrap(parseSync(frozen, { input: input, panics }));

	// Then: the output is an equal, frozen copy, and the input is untouched
	assertEquals(parsed, input, "the output should equal the input object");

	assertNotStrictEquals(
		parsed,
		input,
		"the output should be a copy, not the caller's object",
	);

	assertEquals(
		Object.isFrozen(parsed),
		true,
		"the output copy should be frozen",
	);

	assertEquals(
		Object.isFrozen(input),
		false,
		"the caller's object should be left unfrozen",
	);
});

Deno.test("readonly freezes a copy of an array, never the input", () => {
	/** The items of the array the schema outputs. */
	const ITEMS = [1, 2];

	// Given: a schema that outputs its input array, made readonly
	const input = [...ITEMS];
	const frozen = readonly(identity<number[]>());

	// When: parsing the array
	const parsed = unwrap(parseSync(frozen, { input: input, panics }));

	// Then: the output is an equal, frozen array copy, and the input is untouched
	assertEquals(parsed, ITEMS, "the output should hold the input's items");

	assertEquals(
		Array.isArray(parsed),
		true,
		"the copy of an array should still be an array",
	);

	assertNotStrictEquals(
		parsed,
		input,
		"the output should be a copy, not the caller's array",
	);

	assertEquals(
		Object.isFrozen(parsed),
		true,
		"the output copy should be frozen",
	);

	assertEquals(
		Object.isFrozen(input),
		false,
		"the caller's array should be left unfrozen",
	);
});

Deno.test("readonly is shallow: nested objects are not frozen", () => {
	// Given: an object with a nested object
	const input = { inner: { n: 1 } };
	const frozen = readonly(identity<{ inner: { n: number } }>());

	// When: parsing it
	const parsed = unwrap(parseSync(frozen, { input: input, panics }));

	// Then: only the outer copy is frozen; the nested object is shared as is
	assertEquals(
		Object.isFrozen(parsed),
		true,
		"the outer copy should be frozen",
	);

	assertEquals(
		Object.isFrozen(parsed.inner),
		false,
		"a nested object should not be frozen: readonly is shallow",
	);

	assertStrictEquals(
		parsed.inner,
		input.inner,
		"a nested object should be shared with the input, not copied",
	);
});

Deno.test("readonly keeps a null prototype and symbol keys", () => {
	/** The value under the string key. */
	const STRING_KEYED = 1;

	/** The value under the symbol key. */
	const SYMBOL_KEYED = 2;

	// Given: a null-prototype object with a symbol key
	const key = Symbol("key");
	const input: Record<PropertyKey, unknown> = Object.assign(
		Object.create(null),
		{ a: STRING_KEYED, [key]: SYMBOL_KEYED },
	);
	const frozen = readonly(identity<Record<PropertyKey, unknown>>());

	// When: parsing it
	const parsed = unwrap(parseSync(frozen, { input: input, panics }));

	// Then: the copy has the same prototype and keys
	assertEquals(
		Object.getPrototypeOf(parsed),
		null,
		"the copy should keep the input's null prototype",
	);

	assertEquals(
		parsed.a,
		STRING_KEYED,
		"the copy should keep the string-keyed value",
	);

	assertEquals(
		parsed[key],
		SYMBOL_KEYED,
		"the copy should keep the symbol-keyed value",
	);
});

Deno.test("readonly passes primitives, Maps, Dates and class instances through", () => {
	// Given: a readonly identity, and values that are not arrays or plain objects
	class Point {
		constructor(readonly x: number) {}
	}
	const map = new Map([["a", 1]]);
	const date = new Date(0);
	const point = new Point(1);
	const frozen = readonly(identity<unknown>());

	// When: parsing each

	// Then: each comes back as the very same value, not frozen
	assertEquals(
		unwrap(parseSync(frozen, { input: "text", panics })),
		"text",
		"a string should pass through unchanged",
	);

	assertEquals(
		unwrap(parseSync(frozen, { input: null, panics })),
		null,
		"null should pass through unchanged",
	);

	assertStrictEquals(
		unwrap(parseSync(frozen, { input: map, panics })),
		map,
		"a Map should pass through as the very same Map",
	);

	assertStrictEquals(
		unwrap(parseSync(frozen, { input: date, panics })),
		date,
		"a Date should pass through as the very same Date",
	);

	assertStrictEquals(
		unwrap(parseSync(frozen, { input: point, panics })),
		point,
		"a class instance should pass through as the very same instance",
	);

	assertEquals(
		Object.isFrozen(map),
		false,
		"a Map passed through should not be frozen",
	);
});

Deno.test("readonly keeps failures and the parse's timing", async () => {
	/** The failure the inner schema reports. */
	const FAILURE = "nope";

	// Given: a readonly sync schema that fails, and a readonly async one
	const failing = readonly(new Schema({ parse: (_: unknown) => Err(FAILURE) }));
	const later = readonly(
		new Schema({ parse: (input: number[]) => Promise.resolve(Ok(input)) }),
	);

	// When: parsing with each
	const found = unwrapErr(
		resume(await wait(parse(failing, { input: 1, panics }))),
	);
	const parsed = unwrap(
		resume(await wait(parse(later, { input: [1], panics }))),
	);

	// Then: the failure is unchanged, and the async output is frozen too
	assertEquals(
		found,
		FAILURE,
		"a readonly schema should fail with its schema's own error",
	);

	assertEquals(
		unionKinds(parse(failing, { input: 1, panics })),
		"Resolved",
		"a readonly sync schema should resolve its parse at once",
	);

	assertEquals(
		unionKinds(parse(later, { input: [1], panics })),
		"Pending",
		"a readonly async schema should leave its parse pending",
	);

	assertEquals(
		Object.isFrozen(parsed),
		true,
		"an async schema's output should be frozen once it settles",
	);
});

Deno.test("readonly types: only the output changes", () => {
	// Given: a readonly schema of objects
	const frozen = readonly(
		new Schema({ parse: (input: string) => Ok({ name: input }) }),
	);

	// When: reading its types

	// Then: the input and error are kept, and the output is Readonly
	assertType<IsExact<Input<typeof frozen>, string>>(true);
	assertType<IsExact<Output<typeof frozen>, { readonly name: string }>>(true);
	assertType<IsExact<ErrorOf<typeof frozen>, never>>(true);
});

Deno.test("ReadonlyOutput maps each kind of output", () => {
	// Given: outputs of every kind

	// When: applying ReadonlyOutput

	// Then: containers become read-only, shallowly, and the rest is unchanged
	assertType<
		IsExact<ReadonlyOutput<{ a: { b: 1 } }>, { readonly a: { b: 1 } }>
	>(true);
	assertType<IsExact<ReadonlyOutput<string[]>, readonly string[]>>(true);
	assertType<
		IsExact<ReadonlyOutput<[number, string]>, readonly [number, string]>
	>(true);
	assertType<
		IsExact<ReadonlyOutput<Map<string, number>>, ReadonlyMap<string, number>>
	>(true);
	assertType<IsExact<ReadonlyOutput<Set<string>>, ReadonlySet<string>>>(true);
	assertType<IsExact<ReadonlyOutput<string>, string>>(true);
	assertType<IsExact<ReadonlyOutput<() => void>, () => void>>(true);
	assertType<
		IsExact<
			ReadonlyOutput<string[] | { a: number } | undefined>,
			readonly string[] | { readonly a: number } | undefined
		>
	>(true);
});

Deno.test("readonly records a Readonly node over its schema", () => {
	// Given: a schema
	const anything = new Schema({ parse: (input: unknown) => Ok(input) });

	// When: making it read-only
	const node = nodeOf(readonly(anything));

	// Then: the node wraps the schema itself, not a map of it
	assertEquals(
		node,
		ReadonlyNode({ inner: anything }),
		"readonly should record a Readonly node over its schema",
	);

	assertStrictEquals(
		children(node)[0],
		anything,
		"the Readonly node's one child should be the schema itself",
	);
});

Deno.test("readonly views the schema it freezes the output of", () => {
	// Given: a schema
	const items = identity<string[]>();

	// When: making it readonly
	const frozen = readonly(items);

	// Then: .inner is the schema itself
	assertStrictEquals(
		frozen.inner,
		items,
		"readonly's .inner view should be the schema it wraps",
	);
	assertType<IsExact<typeof frozen.inner, typeof items>>(true);
});
