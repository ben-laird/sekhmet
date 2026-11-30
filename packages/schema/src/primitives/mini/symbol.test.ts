/** How `symbol` accepts symbols and rejects every other value. */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { InvalidType } from "@/src/core/mini/issue.ts";
import { parseSync } from "@/src/core/mini/schema.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { symbol } from "./symbol.ts";

const panics = definePanicRuntime();

Deno.test("symbol accepts symbols", () => {
	for (const input of [Symbol("id"), Symbol.iterator]) {
		// Given: a symbol schema
		const schema = symbol();

		// When: parsing a symbol
		const result = parseSync(schema, { input, panics });

		// Then: it is accepted unchanged
		assertEquals(
			result,
			Ok(input),
			`symbol should accept ${String(input)} unchanged`,
		);
	}
});

Deno.test("symbol rejects every other value with InvalidType", () => {
	for (const input of ["id", 1, null, undefined, {}]) {
		// Given: a symbol schema
		const schema = symbol();

		// When: parsing a value of another type
		const result = parseSync(schema, { input, panics });

		// Then: it fails expecting symbol
		assertEquals(
			result,
			Err(ParseError(InvalidType({ input, expected: "symbol" }))),
			`symbol should reject ${String(input)} with an InvalidType issue expecting symbol`,
		);
	}
});
