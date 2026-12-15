---
paths:
  - "packages/**"
---

# Packages

How a package is structured, typed and extended. Claude Code loads this file
when it reads a file under `packages/`.

## Package Structure Pattern

Large features use a dual-export `main`/`mini` structure. Small features (one or
two files) use a flat structure with no split. See [the patterns skill](../skills/patterns/reference.md) for
the full decision guide.

**Large feature (main/mini split):**

```txt
package-name/
├── src/
│   ├── core/
│   │   ├── main/mod.ts    # Full-featured "kitchen sink" exports
│   │   └── mini/          # Tree-shakable individual exports
│   │       ├── mod.ts     # Collects all mini exports
│   │       └── feature.ts # Individual feature export
│   ├── feature1/
│   │   ├── main/mod.ts
│   │   └── mini/
│   └── feature2/
├── deno.json              # Package config with dual export paths
└── mod.ts                 # Top-level re-export
```

**Small feature (flat, no split):**

```txt
package-name/
├── src/
│   └── feature/
│       ├── mod.ts          # Single barrel re-export
│       └── feature.ts      # Implementation
├── deno.json
└── mod.ts
```

**Export path convention**:

- `@sekhmet/package` → full kitchen sink, only where features don't collide
  (enum and primordials have no root export; import a feature subpath)
- `@sekhmet/package/feature` → full feature exports (main/mini or flat)
- `@sekhmet/package/feature/mini` → tree-shakable feature exports (main/mini only)
- `@sekhmet/package/feature/mini/function` → individual functions (main/mini only)

## Key Primitives

Detail and examples: [the patterns skill](../skills/patterns/reference.md) ("Access tiers", struct
storage, enum narrowing) and [the templates skill](../skills/templates/reference.md).

- `Struct<T>` (`@sekhmet/primordials/struct`): tier-2 storage, one value's params
  under the registered struct key, read with `getStructParams`. Its params are
  subtle API, readable and writable by any code, so never the home of a
  package's intrinsics.
- `sealer<T>()` (`@sekhmet/primordials/seal`): tier 3. Each package keeps its
  sealers private; a value holds one `Sealed` box in its `sealed` slot, filled
  with `sealInto({ target, box })` (never `this[sealed] = …`: `readonly`
  doesn't stop a write), and an entry point unseals a caller's value before
  trusting it.
- `Panic<T>`, `panic()`, `panicWithoutCause()`: the throw for a broken
  invariant; import them from `@sekhmet/panic` unless the package sits below
  it.
- `Enum<T>` (`@sekhmet/enum`): built on `Struct`; variants are tuples,
  `[kind: K]` or `[kind: K, value: V]`, narrowed with `Isolate<T, K>`,
  `Eliminate<T, K>` and `Split<T>`.

## TypeScript Configuration

This codebase uses **maximum TypeScript strictness**:

```json
{
	"strict": true,
	"exactOptionalPropertyTypes": true,
	"useUnknownInCatchVariables": true,
	"noImplicitOverride": true,
	"noUncheckedIndexedAccess": true,
	"isolatedDeclarations": true
}
```

**Critical**: All code MUST compile with `isolatedDeclarations: true`. This
means:

- All exported functions need explicit return types
- All exported variables need explicit type annotations
- No inferred types on public API boundaries

## Adding New Features

When adding new functionality to a package, first decide the structure (see
[the patterns skill](../skills/patterns/reference.md) — "When to use main/mini split vs. flat structure").

**For features using a main/mini split:**

1. **Add to `mini/` first**: Create the individual export in
   `src/feature/mini/function.ts`
2. **Export from `mini/mod.ts`**: Re-export from the mini barrel file
3. **Regenerate main**: Run `deno task gen:main` (main is generated from mini;
   never edit a generated `main/mod.ts`) and commit it with the mini change
4. **Update package `deno.json`**: Add explicit export path if it's a new mini
   entry point
5. **Write tests**: Place `function.test.ts` next to `function.ts`
6. **Document**: Add JSDoc comments to all exported functions and types, and
   update the README, guides, glossary and decision record of every public
   surface you change in the same PR (CONTRIBUTING.md, "Documenting your
   change")

**For flat features (no main/mini split):**

1. **Create `src/feature/feature.ts`**: Implementation file at the feature root
2. **Create `src/feature/mod.ts`**: Barrel re-exporting from the implementation
3. **Update package `deno.json`**: Add `./feature` and `./feature/feature` export paths
4. **Write tests**: Place `feature.test.ts` next to `feature.ts`
5. **Document**: Add JSDoc comments to all exported functions and types, and
   update the README, guides, glossary and decision record of every public
   surface you change in the same PR (CONTRIBUTING.md, "Documenting your
   change")

## Working with Enums

`@sekhmet/enum` is central: see [the patterns skill](../skills/patterns/reference.md) for narrowing
(`isolate`, `eliminate`, `exit`, `assertIsolated`), matching and the
`Option`/`Result` shape every enum follows.

- An enum never changes; hold it in a slot (`OptionSlot`, `LatchSlot`) to
  replace it ([the patterns skill](../skills/patterns/reference.md), "Enums are immutable; slots change")
