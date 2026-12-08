import { assertEquals } from "@std/assert";
import {
	assertionCalls,
	checkAssertionMessages,
	MESSAGE_ARGUMENTS,
	messageIndex,
} from "./assertion-messages.ts";
import { sourceViews } from "./source.ts";

/** The import every fixture opens with. */
const IMPORT =
	'import { assert, assertAlmostEquals, assertEquals, assertRejects, assertThrows } from "@std/assert";\n';

function check(body: string): string[] {
	const text = IMPORT + body;
	return checkAssertionMessages({
		path: "packages/a/a.test.ts",
		text,
		views: sourceViews(text),
	}).map(({ line, message }) => `${line}: ${message}`);
}

Deno.test("checkAssertionMessages passes assertions that end on a should-string", () => {
	// Given: assertions with string, template and concatenated messages
	const body = [
		'assert(ok, "ok should hold");',
		`assertEquals(1 + 1, 2, \`1 + 1 should equal \${two}\`);`,
		'assertEquals(a, b, "a" + " should equal b");',
		'assertAlmostEquals(0.1 + 0.2, 0.3, undefined, "sums should be close");',
	].join("\n");

	// When: checking them
	const findings = check(body);

	// Then: there is nothing to report
	assertEquals(findings, [], "every assertion should pass");
});

Deno.test("checkAssertionMessages reports a missing message at its signature's position", () => {
	// Given: assertions with no message, one with its tolerance but no message
	const body = [
		"assert(ok);",
		"assertEquals(a, b);",
		"assertAlmostEquals(a, b, 1e-9);",
	].join("\n");

	// When: checking them
	const findings = check(body);

	// Then: each is reported on its line, naming the position to fill
	assertEquals(
		findings,
		[
			'2: assert has no message; pass a should-string ("… should …") as its 2nd argument',
			'3: assertEquals has no message; pass a should-string ("… should …") as its 3rd argument',
			'4: assertAlmostEquals has no message; pass a should-string ("… should …") as its 4th argument',
		],
		"each bare assertion should be reported",
	);
});

Deno.test("checkAssertionMessages reports a message that is not a string", () => {
	// Given: an assertion whose message is a variable
	const body = "assertEquals(a, b, input);";

	// When: checking it
	const findings = check(body);

	// Then: the message is reported as not a string
	assertEquals(
		findings,
		[
			'2: assertEquals\'s 3rd argument, its message, is not a string; pass a should-string ("… should …")',
		],
		"a variable message should be reported",
	);
});

Deno.test("checkAssertionMessages reads assertThrows' and assertRejects' overloads off their second argument", () => {
	// Given: each overload, with and without its message
	const body = [
		'assertThrows(fn, "fn should throw");',
		'assertThrows(fn, TypeError, "bad", "fn should throw a TypeError");',
		'await assertRejects(fn, Error, undefined, "fn should reject");',
		"assertThrows(fn);",
		'assertThrows(fn, TypeError, "fn should throw a TypeError");',
	].join("\n");

	// When: checking them
	const findings = check(body);

	// Then: a string second argument is the message; after an error class the
	// third is msgIncludes, so only the fourth is a message
	assertEquals(
		findings,
		[
			'5: assertThrows has no message; pass a should-string ("… should …") as its 4th argument',
			'6: assertThrows has no message; pass a should-string ("… should …") as its 4th argument',
		],
		"only the calls without a message should be reported",
	);
});

Deno.test("checkAssertionMessages reports a call that spreads its arguments", () => {
	// Given: an assertion called with a spread
	const body = "assertEquals(...pair);";

	// When: checking it
	const findings = check(body);

	// Then: it is reported, since its message can't be seen
	assertEquals(
		findings,
		[
			"2: assertEquals spreads its arguments, so its message can't be checked; pass them, and a should-string, explicitly",
		],
		"a spread call should be reported",
	);
});

Deno.test("assertionCalls finds renamed and namespaced assertions, and only @std/assert's", () => {
	// Given: a renamed assertion, a namespace import, a local assert-like
	// helper, a method named like an assertion, and a type-only import
	const text = [
		'import { assertEquals as eq } from "jsr:@std/assert@1.0.16/equals";',
		'import * as asserts from "@std/assert";',
		'import type { assert } from "@std/assert";',
		'import { fail } from "./job.ts";',
		"eq(a, b);",
		"asserts.assertStrictEquals(a, b);",
		"asserts.equal(a, b);",
		"fail(job);",
		"assert(x);",
		"result.assertEquals(a, b);",
	].join("\n");

	// When: finding the assertion calls
	const calls = assertionCalls(sourceViews(text)).map(
		({ assertion, args }) => `${assertion}(${args.join(", ")})`,
	);

	// Then: only the renamed and the namespaced assertion are calls
	assertEquals(
		calls,
		["assertEquals(a, b)", "assertStrictEquals(a, b)"],
		"only @std/assert's value imports should be found",
	);
});

Deno.test("assertionCalls splits arguments at top-level commas only", () => {
	// Given: arguments holding commas in brackets, strings, templates and
	// generics, a comparison, a trailing comma, and a generic call
	const text = [
		'import { assertEquals } from "@std/assert";',
		"assertEquals<Map<string, number>>(",
		'\tf(a, [b, c], { d, e }, "f, g"),',
		`\tnew Map<string, number>([[\`\${h}, i\`, 1]]),`,
		'\ta < b && c > d, "should hold",',
		");",
	].join("\n");

	// When: finding the call
	const calls = assertionCalls(sourceViews(text));

	// Then: it has exactly its four arguments
	assertEquals(
		calls.map(({ args }) => args),
		[
			[
				'f(a, [b, c], { d, e }, "f, g")',
				`new Map<string, number>([[\`\${h}, i\`, 1]])`,
				"a < b && c > d",
				'"should hold"',
			],
		],
		"nested commas should not split arguments",
	);
});

Deno.test("messageIndex follows every assertion's signature", () => {
	// Given: a call of each assertion with two non-string arguments
	const positions = Object.entries(MESSAGE_ARGUMENTS).map(
		([assertion, messageArgument]) => {
			const index = messageIndex({
				assertion,
				messageArgument,
				index: 0,
				args: ["a", "b"],
			});
			return `${assertion}: ${index}`;
		},
	);

	// When/Then: each takes its message where @std/assert 1.0.16 puts it
	assertEquals(
		positions,
		[
			"assert: 1",
			"assertFalse: 1",
			"assertExists: 1",
			"assertEquals: 2",
			"assertNotEquals: 2",
			"assertStrictEquals: 2",
			"assertNotStrictEquals: 2",
			"assertArrayIncludes: 2",
			"assertStringIncludes: 2",
			"assertObjectMatch: 2",
			"assertMatch: 2",
			"assertNotMatch: 2",
			"assertGreater: 2",
			"assertGreaterOrEqual: 2",
			"assertLess: 2",
			"assertLessOrEqual: 2",
			"assertInstanceOf: 2",
			"assertNotInstanceOf: 2",
			"assertAlmostEquals: 3",
			"assertIsError: 3",
			"fail: 0",
			"unreachable: 0",
			"unimplemented: 0",
			"assertThrows: 3",
			"assertRejects: 3",
		],
		"every message position should match the signature",
	);
});
