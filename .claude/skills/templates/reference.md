# Code Templates

Quick-reference templates for common Sekhmet patterns.

## New Feature with Dual Exports

### 1. Create the mini implementation

**File**: `packages/package-name/src/feature/mini/myFunction.ts`

```ts ignore
import { Struct, getStructParams } from "@sekhmet/primordials/struct";

/**
 * Brief description of what this function does
 * @param param1 Description of first parameter
 * @returns Description of return value
 */
export function myFunction<T>(param1: T): ReturnType {
	// Implementation
	return result;
}
```

### 2. Export from mini barrel

**File**: `packages/package-name/src/feature/mini/mod.ts`

```ts ignore
export * from "./myFunction.ts";
export * from "./otherFunction.ts";
```

### 3. Generate the main module

Add the feature to `FEATURES` in `scripts/gen-main/src/config.ts`, then run
`deno task gen:main`. It writes `packages/package-name/src/feature/main/mod.ts`;
commit it with the mini source.

### 4. Update package deno.json

**File**: `packages/package-name/deno.json`

```json
{
	"name": "@sekhmet/package-name",
	"version": "0.1.0",

	"exports": {
		".": "./mod.ts",
		"./feature": "./src/feature/main/mod.ts",
		"./feature/mini": "./src/feature/mini/mod.ts",
		"./feature/mini/myFunction": "./src/feature/mini/myFunction.ts"
	},

	"imports": {
		"@/": "./"
	}
}
```

## BDD Test Template

**File**: `feature.test.ts` (next to `feature.ts`)

Name each value the behavior depends on, and any value used twice, as a
doc-commented constant at the top of its test, with blank lines around it
(CONTRIBUTING.md, "Name magic values"). Every assertion passes a should-string
as its message, with a blank line before it; `assertThrows` and
`assertRejects` take it fourth, after the error class and the error-text
matcher (CONTRIBUTING.md, "Every assertion says what should hold").

Tests are exemplary (CONTRIBUTING.md, "Tests are exemplary"): the file opens
with a doc comment saying what it shows, incidental setup lives in helpers
named for their intent while the call under test stays inline, each Given
names one concept, and each Given/When/Then comment has a blank line before
it unless it opens its block.

```ts ignore
/** How `myFunction` maps its input, and what it does with invalid input. */

import { assertEquals, assertThrows } from "@std/assert";
import { assertType, type IsExact } from "@std/testing/types";
import * as TestSubject from "./feature.ts";

/** Input shaped the way callers build it; incidental to the tests below. */
function complexInput({ size, seed }: { size: number; seed: number }): Input {
	return buildInput({ size, seed });
}

Deno.test("function handles basic case", () => {
	// Given: setup test data and preconditions
	/** The input the behavior depends on. */
	const INPUT = "test value";

	/** What the function returns for {@linkcode INPUT}. */
	const EXPECTED = "expected result";

	// When: execute the behavior being tested
	const result = TestSubject.myFunction(INPUT);

	// Then: assert expected outcomes
	assertEquals(result, EXPECTED, "myFunction should map INPUT to EXPECTED");
});

Deno.test("function validates types correctly", async (t) => {
	// Given: complex input data
	const input = complexInput({ size: 3, seed: 0 });

	// When: the function runs on it
	const result = TestSubject.myFunction(input);

	// Then: the output has the expected type and value
	await t.step("validates output type", () => {
		assertType<IsExact<typeof result, ExpectedType>>(true);
	});

	await t.step("validates output value", () => {
		assertEquals(
			result,
			expectedValue,
			"the output should equal the expected value",
		);
	});
});

Deno.test("function throws on invalid input", () => {
	/** Text the thrown error's message includes. */
	const ERROR_TEXT = "Expected error message";

	// Given: an invalid input
	const invalidInput = null;

	// When/Then: the function throws
	assertThrows(
		() => TestSubject.myFunction(invalidInput),
		Error,
		ERROR_TEXT,
		"an invalid input should throw",
	);
});
```

## Enum Definition

Every enum has the shape of `Option` and `Result`, whether or not its package
has a main/mini split and whether or not it is exported (#110; the patterns skill,
"Every enum is structured like `Option` and `Result`").

### Mini core

**File**: `packages/package-name/src/my-enum/mini/core.ts`

```ts ignore
import { Enum, type Split } from "@sekhmet/enum/core/mini";

/** Constructs a MyEnum holding its value. */
export function Success(value: string): MyEnum {
	return new MyEnum("Success", value);
}

/** Constructs a MyEnum holding its error. */
export function Failed(error: Error): MyEnum {
	return new MyEnum("Failed", error);
}

/** Constructs a MyEnum that is still pending. */
export function Pending(): MyEnum {
	return new MyEnum("Pending");
}

type Variants = Split<{
	Success: [value: string];
	Failed: [error: Error];
	Pending: []; // No value variant
}>;

export type { Variants as MyEnumVariants };

/** What MyEnum represents. */
export class MyEnum extends Enum<Variants> {}
```

### Predicates, accessors and unwraps

**File**: `packages/package-name/src/my-enum/mini/predicates.ts`

```ts ignore
import { type Enum, type Isolate, isolate } from "@sekhmet/enum/core/mini";
import type { MyEnum, MyEnumVariants } from "./core.ts";

/** Whether the MyEnum is Success, narrowing it to that variant. */
export function isSuccess(
	self: MyEnum,
): self is Enum<Isolate<MyEnumVariants, "Success">> & MyEnum {
	return isolate(self, "Success");
}
```

Give it the `expect…`/`unwrap…` set too (`unwrap.ts`), with `…Or`/`…OrElse`
where they apply; leaving them out needs a reason in the package's decision
record.

### Main

Only an exported enum gets a main; an unexported one stops at the mini core,
since nothing outside its package can reach it.

Collect the mini files in a barrel, `src/my-enum/mini/mod.ts`:

```ts ignore
/**
 * The `MyEnum` enum and its functions, tree-shakable.
 *
 * @module
 */

export * from "./core.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
```

Then add the enum to `FEATURES` in `scripts/gen-main/src/config.ts` (the
optional fields are in the patterns skill, "Main is generated from mini"):

```ts ignore
{
	entrypoint: "@sekhmet/package-name/my-enum", // the public main entrypoint
	mini: "packages/package-name/src/my-enum/mini/mod.ts", // the mini barrel
	output: "packages/package-name/src/my-enum/main/mod.ts", // the generated file
	primary: "MyEnum", // the mini class main extends
	construct: "variant",
}
```

Run `deno task gen:main`. It writes
`packages/package-name/src/my-enum/main/mod.ts`: a `MyEnum` extending the mini
one, with a method per `self`-first function, `fromMini`, and the constructors
returning it.

## Working with Struct

### Creating a Struct wrapper

```ts ignore
import { Struct, getStructParams } from "@sekhmet/primordials/struct";

// Define the internal structure
interface MyData {
	field1: string;
	field2: number;
}

// Create a class that extends Struct
class MyWrapper extends Struct<MyData> {
	constructor(field1: string, field2: number) {
		super({ field1, field2 });
	}
}

// Usage
const wrapper = new MyWrapper("hello", 42);

// Subtle API (tier 2): any code can read and write the params
const data = getStructParams(wrapper);
console.log(data.field1); // "hello"
```

## Sealing intrinsics

`Subtle`/`useSubtle` are slated for retirement (#357); don't use them. For
state no caller may reach, keep a box from a private sealer (the patterns skill,
"Access tiers"):

```ts ignore
import {
	sealed,
	sealer,
	sealInto,
	type Sealed,
} from "@sekhmet/primordials/seal";

interface Controller {
	readonly stop: () => void;
}

// At module load, in a module the package's export map doesn't list
const controllers = sealer<Controller>();

class Session {
	declare readonly [sealed]: Sealed<Controller>;

	constructor(stop: () => void) {
		// Not `this[sealed] = …`: `readonly` doesn't stop a holder swapping it
		sealInto({ target: this, box: controllers.seal({ stop }) });
	}
}

/** Ends a caller's session, refusing one this package didn't build. */
function end(session: Session): void {
	const controller = controllers.unseal(session[sealed]);
	if (controller === undefined) {
		return raiseToPanic(foreignSession(session)); // `<pkg>/ForeignSession`
	}
	controller.stop();
}
```

## Enum Pattern Matching

```ts ignore
import { match, unionKinds } from "@sekhmet/enum/core/mini";
import { Ok, type Result } from "@sekhmet/enum/result/mini";

const result: Result<number, string> = Ok(42);

// Pattern matching with match()
const message = match(result)({
	Ok: (value) => `Success: ${value}`,
	Err: (error) => `Failed: ${error}`,
});

// Or check kinds directly
const kind = unionKinds(result); // "Ok" | "Err"
```

## Function with isolatedDeclarations

**All exported functions need explicit return types**:

```ts ignore
// ✅ Good - explicit return type
export function myFunction<T>(input: T): string {
	return input.toString();
}

// ✅ Good - explicit complex return type
export function processData<T extends SomeVariant>(
	data: Enum<T>,
): { kind: Kinds<T>; value: Values<T> } {
	return {
		kind: unionKinds(data),
		value: union(data),
	};
}

// ❌ Bad - inferred return type
export function myFunction<T>(input: T) {
	return input.toString();
}
```

## JSDoc Comments

````ts ignore
/**
 * Brief one-line description of what this does
 *
 * Longer description if needed, explaining behavior, edge cases, or usage
 * patterns. This can span multiple lines.
 *
 * @param self - The enum to check
 * @param kind - The variant kind to isolate
 * @returns Type predicate indicating if the enum matches the kind
 *
 * @example
 * ```ts
 * import { isolate } from "@sekhmet/enum/core/mini";
 * import { Ok, type Result } from "@sekhmet/enum/result/mini";
 *
 * const result: Result<number, string> = Ok(42);
 * if (isolate(result, "Ok")) {
 *   // result is narrowed to Enum<Isolate<ResultVariants<number, string>, "Ok">>
 * }
 * ```
 */
export function isolate<T extends SomeVariant, const K extends T[0]>(
	self: Enum<T>,
	kind: K,
): self is Enum<Isolate<T, K>> {
	return unionKinds(self) === kind;
}
````

## New Package Structure

### Small package (single feature)

```txt
package-name/
├── mod.ts           # Main exports
├── mod.test.ts      # Tests
├── deno.json        # Package config
└── README.md
```

### Medium package (multiple features)

```txt
package-name/
├── src/
│   ├── feature1/
│   │   ├── mod.ts
│   │   └── mod.test.ts
│   └── feature2/
│       ├── mod.ts
│       └── mod.test.ts
├── mod.ts           # Top-level re-exports
├── deno.json
└── README.md
```

### Large package (dual exports)

```txt
package-name/
├── src/
│   ├── core/
│   │   ├── main/mod.ts
│   │   └── mini/
│   │       ├── mod.ts
│   │       ├── feature1.ts
│   │       ├── feature1.test.ts
│   │       ├── feature2.ts
│   │       └── feature2.test.ts
│   └── other-feature/
│       ├── main/mod.ts
│       └── mini/
├── mod.ts
├── deno.json
└── README.md
```
