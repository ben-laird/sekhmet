/** How `undefined_` accepts `undefined` and rejects every other value. */

import { Err, Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { parseSync } from "@/src/core/mini/schema.ts";
import { InvalidType } from "@/src/issue/mini/core.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { undefined_ } from "./undefined.ts";

const panics = definePanicRuntime();

Deno.test("undefined_ accepts only undefined", () => {
	for (const input of [undefined]) {
		// Given: an undefined_ schema
		const schema = undefined_();

		// When: parsing undefined
		const result = parseSync(schema, { input, panics });

		// Then: it is accepted unchanged
		assertEquals(
			result,
			Ok(input),
			"undefined_ should accept undefined unchanged",
		);
	}
});

Deno.test("undefined_ rejects every other value with InvalidType", () => {
	for (const input of [null, 0, "", false, {}]) {
		// Given: an undefined_ schema
		const schema = undefined_();

		// When: parsing a value of another type
		const result = parseSync(schema, { input, panics });

		// Then: it fails expecting undefined
		assertEquals(
			result,
			Err(ParseError(InvalidType({ input, expected: "undefined" }))),
			`undefined_ should reject ${String(input)} with an InvalidType issue expecting undefined`,
		);
	}
});
