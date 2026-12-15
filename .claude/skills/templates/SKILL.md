---
name: templates
description: Copy-ready code templates for Sekhmet, covering a feature with mini and main exports, a BDD test file, an enum definition (mini core, predicates, accessors, unwraps, main), a Struct wrapper, sealed intrinsics, enum matching, a function ready for isolatedDeclarations, JSDoc comments and new package layouts. Use when adding a feature, enum, test file or package under packages/, to start from the project's own shape instead of a neighbor's.
---

# Templates

Starting points for new code in Sekhmet's packages, in
[reference.md](reference.md). The rules each template follows are in the
`patterns` skill (`.claude/skills/patterns/`).

## Contents

- [New Feature with Dual Exports](reference.md#new-feature-with-dual-exports)
  - [1. Create the mini implementation](reference.md#1-create-the-mini-implementation)
  - [2. Export from mini barrel](reference.md#2-export-from-mini-barrel)
  - [3. Generate the main module](reference.md#3-generate-the-main-module)
  - [4. Update package deno.json](reference.md#4-update-package-denojson)
- [BDD Test Template](reference.md#bdd-test-template)
- [Enum Definition](reference.md#enum-definition)
  - [Mini core](reference.md#mini-core)
  - [Predicates, accessors and unwraps](reference.md#predicates-accessors-and-unwraps)
  - [Main](reference.md#main)
- [Working with Struct](reference.md#working-with-struct)
  - [Creating a Struct wrapper](reference.md#creating-a-struct-wrapper)
- [Sealing intrinsics](reference.md#sealing-intrinsics)
- [Enum Pattern Matching](reference.md#enum-pattern-matching)
- [Function with isolatedDeclarations](reference.md#function-with-isolateddeclarations)
- [JSDoc Comments](reference.md#jsdoc-comments)
- [New Package Structure](reference.md#new-package-structure)
  - [Small package (single feature)](reference.md#small-package-single-feature)
  - [Medium package (multiple features)](reference.md#medium-package-multiple-features)
  - [Large package (dual exports)](reference.md#large-package-dual-exports)
