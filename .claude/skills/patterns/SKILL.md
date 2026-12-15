---
name: patterns
description: Sekhmet's implementation patterns, the rules behind enum narrowing and matching, access tiers and sealing, Struct storage, main/mini exports and gen-main, what a package hands out, the one sanctioned `as`, test patterns, panics, error handling, composition and imports. Use before writing or changing code in packages/ or tests/, or when a rule, review or decision record cites a pattern by name ("What a package hands out", "Access tiers").
---

# Patterns

The recurring implementation patterns of Sekhmet's packages, in
[reference.md](reference.md). It is long, so read the sections the task
touches rather than the whole file. CONTRIBUTING.md and the decision records
in `docs/decisions/` cite these sections by heading.

## Contents

- [Enum Narrowing Patterns](reference.md#enum-narrowing-patterns)
  - [Type guard pattern (isolate)](reference.md#type-guard-pattern-isolate)
  - [Assertion pattern (assertIsolated)](reference.md#assertion-pattern-assertisolated)
  - [Elimination pattern (eliminate)](reference.md#elimination-pattern-eliminate)
  - [Inspection pattern (inspectIsolated)](reference.md#inspection-pattern-inspectisolated)
  - [Iteration pattern (iterIsolated)](reference.md#iteration-pattern-iterisolated)
- [Pattern Matching](reference.md#pattern-matching)
  - [Exhaustive matching with match()](reference.md#exhaustive-matching-with-match)
  - [Manual pattern matching](reference.md#manual-pattern-matching)
- [Access tiers: ordinary, subtle, intrinsic](reference.md#access-tiers-ordinary-subtle-intrinsic)
  - [The rules](reference.md#the-rules)
  - [Sealing a package's intrinsics](reference.md#sealing-a-packages-intrinsics)
  - [Testing a tier](reference.md#testing-a-tier)
- [Struct Pattern (tier-2 storage)](reference.md#struct-pattern-tier-2-storage)
  - [Params with methods over them](reference.md#params-with-methods-over-them)
  - [Immutable wrapper pattern](reference.md#immutable-wrapper-pattern)
- [Export Organization Pattern](reference.md#export-organization-pattern)
  - [When to use main/mini split vs. flat structure](reference.md#when-to-use-mainmini-split-vs-flat-structure)
  - [What a package hands out: main values (#109)](reference.md#what-a-package-hands-out-main-values-109)
  - [A view's `meta`: what you read, not what you do](reference.md#a-views-meta-what-you-read-not-what-you-do)
  - [Every enum is structured like `Option` and `Result`](reference.md#every-enum-is-structured-like-option-and-result)
  - [Enums are immutable; slots change](reference.md#enums-are-immutable-slots-change)
  - [Granular exports in deno.json](reference.md#granular-exports-in-denojson)
  - [Re-export pattern](reference.md#re-export-pattern)
  - [Main is generated from mini](reference.md#main-is-generated-from-mini)
  - [What the generator produces](reference.md#what-the-generator-produces)
  - [Writing mini so main generates cleanly](reference.md#writing-mini-so-main-generates-cleanly)
  - [Parameters: one object, except the receiver](reference.md#parameters-one-object-except-the-receiver)
- [Type Utility Patterns](reference.md#type-utility-patterns)
  - [The one sanctioned `as`](reference.md#the-one-sanctioned-as)
  - [Extracting variant information](reference.md#extracting-variant-information)
  - [Inferring enum type from instance](reference.md#inferring-enum-type-from-instance)
  - [Split helper for ergonomic variants](reference.md#split-helper-for-ergonomic-variants)
- [Testing Patterns](reference.md#testing-patterns)
  - [Setup helper pattern](reference.md#setup-helper-pattern)
  - [Type assertion pattern](reference.md#type-assertion-pattern)
  - [Exact, rejection and variance type tests](reference.md#exact-rejection-and-variance-type-tests)
  - [Nested step pattern for complex tests](reference.md#nested-step-pattern-for-complex-tests)
- [Panics](reference.md#panics)
  - [Raising a panic: an issue as the cause](reference.md#raising-a-panic-an-issue-as-the-cause)
  - [Taking and using a boundary](reference.md#taking-and-using-a-boundary)
- [Error Handling Pattern](reference.md#error-handling-pattern)
  - [Using enums for result types](reference.md#using-enums-for-result-types)
- [Composition Patterns](reference.md#composition-patterns)
  - [Enum covariance](reference.md#enum-covariance)
  - [Chaining operations](reference.md#chaining-operations)
- [Import Patterns](reference.md#import-patterns)
  - [Using path aliases](reference.md#using-path-aliases)
  - [Importing for tree-shaking](reference.md#importing-for-tree-shaking)
