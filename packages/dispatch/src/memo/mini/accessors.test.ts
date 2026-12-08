/**
 * How a memo is read as an `Option`: `value` is `Some` for `Value` alone,
 * and `poisoned` for `Poisoned` alone.
 */

import { isNone, unwrap } from "@sekhmet/enum/option/mini";
import { assert, assertEquals } from "@std/assert";
import { poisoned, value } from "./accessors.ts";
import { type Memo, Poisoned, Unset, Value } from "./core.ts";

Deno.test("value is Some for Value only", () => {
	// Given: a memo holding a value, an unset one and a poisoned one
	/** What the computation returned. */
	const VALUE = 42;

	const held: Memo<number> = Value(VALUE);
	const others: Memo<number>[] = [Unset(), Poisoned("bug")];

	// When: each is read for its value
	const some = value(held);
	const nones = others.map(value);

	// Then: only the Value memo has it
	assertEquals(unwrap(some), VALUE, "a Value memo should give its value");

	assert(nones.every(isNone), "an unset or poisoned memo should have no value");
});

Deno.test("poisoned is Some for Poisoned only", () => {
	// Given: a poisoned memo, an unset one and one holding a value
	/** What the computation threw. */
	const PAYLOAD = "mapping bug";

	const memo: Memo<number> = Poisoned(PAYLOAD);
	const others: Memo<number>[] = [Unset(), Value(1)];

	// When: each is read for what poisoned it
	const some = poisoned(memo);
	const nones = others.map(poisoned);

	// Then: only the Poisoned memo has it
	assertEquals(
		unwrap(some),
		PAYLOAD,
		"a Poisoned memo should give what the computation threw",
	);

	assert(
		nones.every(isNone),
		"an unset memo or one holding a value should have no payload",
	);
});
