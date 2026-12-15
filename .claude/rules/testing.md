---
paths:
  - "**/*.test.ts"
  - "tests/**"
---

# Testing

How Sekhmet's tests are written. Claude Code loads this file when it reads a
`*.test.ts` file or anything under the root `tests/`.

## Testing Guidelines

The rules in full, with examples: CONTRIBUTING.md, "Testing Guidelines" (and
"Tests are exemplary", "Every assertion says what should hold", "A leaking
test fails", "Integration tests").

- **Co-locate unit tests**: `feature.ts` → `feature.test.ts`, importing source
  through `@/`, asserting with `@std/assert`.
- **Integration tests** between a package's own modules go in its `tests/`,
  importing it through its public `@sekhmet/<pkg>/…` specifiers, not `@/`;
  cross-package ones go in the root `tests/` (an unnamed workspace member),
  importing only `@sekhmet/*` and `@std/*`. Keep helpers in `*.test.ts` files
  for now (readiness reads other files there as package source).
- **Given/When/Then comments in every test** (`deno task ci` enforces them on
  every `Deno.test` and `t.step`; a marker covers its block and nested steps),
  each with a blank line before it unless it opens its block.
- **Tests are exemplary**: incidental setup in helpers named for their intent,
  the call under test inline, a `/** … */` file doc comment before the
  imports.
- **A should-string message on every assertion**, with a blank line before
  it; `assertThrows` and `assertRejects` take it fourth (the third is the
  error-text matcher).
- **Name magic values**: a literal the behavior depends on, or one used more
  than once in a test, is a doc-commented `SCREAMING_SNAKE_CASE` constant at
  the top of that test.
- **Tests use their package's forms**: a mini test mini values, imports,
  `@sekhmet/matrix/mini` and `@sekhmet/panic/mini`; a main test (and an
  unsplit package, and the root `tests/`) main ones; only a namespace import
  of the other form (readiness `test-forms`).
- **Sanitizers are on**: a test that leaks a timer or an open file fails; fix
  the leak at its cause.

```ts ignore
Deno.test("feature does something", () => {
	// Given: initial state or setup
	const input = createInput();

	// When: action being tested
	const result = feature(input);

	// Then: expected outcome
	assertEquals(result, expected, "feature should return the expected value");
});
```
