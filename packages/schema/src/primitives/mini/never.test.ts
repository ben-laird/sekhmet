/** How `never` rejects every input, and why its output type is `never`. */

import { Err } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic/mini";
import { assertEquals } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import { InvalidType } from "@/src/core/mini/issue.ts";
import { type Output, parseSync } from "@/src/core/mini/schema.ts";
import { ParseError } from "@/src/parse-sync-error/mini/core.ts";
import { never } from "./never.ts";

const panics = definePanicRuntime();

Deno.test("never rejects every value with InvalidType", () => {
	for (const input of [undefined, null, 0, "", {}, []]) {
		// Given: a never schema
		const schema = never();

		// When: parsing any value
		const result = parseSync(schema, { input, panics });

		// Then: it fails expecting never
		assertEquals(
			result,
			Err(ParseError(InvalidType({ input, expected: "never" }))),
			`never should reject ${String(input)} with an InvalidType issue expecting never`,
		);
	}
});

Deno.test("never's output type is never", () => {
	// Given: a never schema
	const schema = never();

	// When: reading its output type

	// Then: it is never
	assertType<IsExact<Output<typeof schema>, never>>(true);
});
