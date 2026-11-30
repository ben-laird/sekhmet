/** How `null_` accepts `null` and rejects every other value. */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { InvalidType } from "@/src/core/mini/issue.ts";
import { parseSync } from "@/src/core/mini/schema.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { null_ } from "./null.ts";

const panics = definePanicRuntime();

Deno.test("null_ accepts only null", () => {
	for (const input of [null]) {
		// Given: a null_ schema
		const schema = null_();

		// When: parsing null
		const result = parseSync(schema, { input, panics });

		// Then: it is accepted unchanged
		assertEquals(result, Ok(input), "null_ should accept null unchanged");
	}
});

Deno.test("null_ rejects every other value with InvalidType", () => {
	for (const input of [undefined, 0, "", false, Number.NaN, {}]) {
		// Given: a null_ schema
		const schema = null_();

		// When: parsing a value of another type
		const result = parseSync(schema, { input, panics });

		// Then: it fails expecting null
		assertEquals(
			result,
			Err(ParseError(InvalidType({ input, expected: "null" }))),
			`null_ should reject ${String(input)} with an InvalidType issue expecting null`,
		);
	}
});
