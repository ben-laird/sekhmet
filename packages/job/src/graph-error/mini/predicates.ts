/**
 * Testing a graph error: an `isK` for each variant `K`, with an `…And` form that also
 * tests what it names.
 *
 * @module
 */

import {
	type Enum,
	type Isolate,
	isolate,
	isolateAnd,
} from "@sekhmet/enum/core/mini";
import type {
	CycleCause,
	DuplicateKeyCause,
	DuplicateNameCause,
	GraphError,
	GraphErrorVariants,
	UndeclaredGuardReadCause,
} from "./core.ts";

/**
 * Checks whether a graph error is `DuplicateName`: two different jobs share a name.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The graph error to check
 * @returns Whether it is `DuplicateName`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, DuplicateName, isDuplicateName } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isDuplicateName(DuplicateName("build")), true);
 * assertEquals(isDuplicateName(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] })), false);
 * ```
 */
export function isDuplicateName(
	self: GraphError,
): self is Enum<Isolate<GraphErrorVariants, "DuplicateName">> & GraphError {
	return isolate(self, "DuplicateName");
}

/**
 * Checks whether a graph error is `DuplicateName`, and what it names
 * satisfies a predicate.
 *
 * On a graph error already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `DuplicateName` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateName, isDuplicateNameAnd } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isDuplicateNameAnd(DuplicateName("build"), () => true), true);
 * assertEquals(isDuplicateNameAnd(DuplicateName("build"), () => false), false);
 * ```
 */
export function isDuplicateNameAnd(
	self: Enum<Isolate<GraphErrorVariants, "DuplicateName">> & GraphError,
	predicate: (duplicateName: DuplicateNameCause) => boolean,
): boolean;
/**
 * Checks whether a graph error is `DuplicateName`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * a graph error not yet narrowed to `DuplicateName`.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `DuplicateName` and the predicate holds
 */
export function isDuplicateNameAnd(
	self: GraphError,
	predicate: (duplicateName: DuplicateNameCause) => boolean,
): self is Enum<Isolate<GraphErrorVariants, "DuplicateName">> & GraphError;
export function isDuplicateNameAnd(
	self: GraphError,
	predicate: (duplicateName: DuplicateNameCause) => boolean,
): boolean {
	return isolateAnd(self, "DuplicateName", predicate);
}

/**
 * Checks whether a graph error is `DuplicateKey`: a `family` built two different jobs for one key.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The graph error to check
 * @returns Whether it is `DuplicateKey`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, isDuplicateKey, UndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isDuplicateKey(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] })), true);
 * assertEquals(isDuplicateKey(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" })), false);
 * ```
 */
export function isDuplicateKey(
	self: GraphError,
): self is Enum<Isolate<GraphErrorVariants, "DuplicateKey">> & GraphError {
	return isolate(self, "DuplicateKey");
}

/**
 * Checks whether a graph error is `DuplicateKey`, and what it names
 * satisfies a predicate.
 *
 * On a graph error already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `DuplicateKey` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, isDuplicateKeyAnd } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isDuplicateKeyAnd(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }), () => true), true);
 * assertEquals(isDuplicateKeyAnd(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }), () => false), false);
 * ```
 */
export function isDuplicateKeyAnd(
	self: Enum<Isolate<GraphErrorVariants, "DuplicateKey">> & GraphError,
	predicate: (duplicateKey: DuplicateKeyCause) => boolean,
): boolean;
/**
 * Checks whether a graph error is `DuplicateKey`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * a graph error not yet narrowed to `DuplicateKey`.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `DuplicateKey` and the predicate holds
 */
export function isDuplicateKeyAnd(
	self: GraphError,
	predicate: (duplicateKey: DuplicateKeyCause) => boolean,
): self is Enum<Isolate<GraphErrorVariants, "DuplicateKey">> & GraphError;
export function isDuplicateKeyAnd(
	self: GraphError,
	predicate: (duplicateKey: DuplicateKeyCause) => boolean,
): boolean {
	return isolateAnd(self, "DuplicateKey", predicate);
}

/**
 * Checks whether a graph error is `UndeclaredGuardRead`: a guard reads a need that isn't an unconditional need of its plan.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The graph error to check
 * @returns Whether it is `UndeclaredGuardRead`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, isUndeclaredGuardRead, UndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isUndeclaredGuardRead(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" })), true);
 * assertEquals(isUndeclaredGuardRead(Cycle(["a", "b", "a"])), false);
 * ```
 */
export function isUndeclaredGuardRead(
	self: GraphError,
): self is Enum<Isolate<GraphErrorVariants, "UndeclaredGuardRead">> &
	GraphError {
	return isolate(self, "UndeclaredGuardRead");
}

/**
 * Checks whether a graph error is `UndeclaredGuardRead`, and what it names
 * satisfies a predicate.
 *
 * On a graph error already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `UndeclaredGuardRead` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isUndeclaredGuardReadAnd, UndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isUndeclaredGuardReadAnd(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }), () => true), true);
 * assertEquals(isUndeclaredGuardReadAnd(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }), () => false), false);
 * ```
 */
export function isUndeclaredGuardReadAnd(
	self: Enum<Isolate<GraphErrorVariants, "UndeclaredGuardRead">> & GraphError,
	predicate: (undeclaredGuardRead: UndeclaredGuardReadCause) => boolean,
): boolean;
/**
 * Checks whether a graph error is `UndeclaredGuardRead`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * a graph error not yet narrowed to `UndeclaredGuardRead`.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `UndeclaredGuardRead` and the predicate holds
 */
export function isUndeclaredGuardReadAnd(
	self: GraphError,
	predicate: (undeclaredGuardRead: UndeclaredGuardReadCause) => boolean,
): self is Enum<Isolate<GraphErrorVariants, "UndeclaredGuardRead">> &
	GraphError;
export function isUndeclaredGuardReadAnd(
	self: GraphError,
	predicate: (undeclaredGuardRead: UndeclaredGuardReadCause) => boolean,
): boolean {
	return isolateAnd(self, "UndeclaredGuardRead", predicate);
}

/**
 * Checks whether a graph error is `Cycle`: these jobs need each other.
 *
 * Narrows the variant, so what it names can be read directly.
 *
 * @param self The graph error to check
 * @returns Whether it is `Cycle`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, DuplicateName, isCycle } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isCycle(Cycle(["a", "b", "a"])), true);
 * assertEquals(isCycle(DuplicateName("build")), false);
 * ```
 */
export function isCycle(
	self: GraphError,
): self is Enum<Isolate<GraphErrorVariants, "Cycle">> & GraphError {
	return isolate(self, "Cycle");
}

/**
 * Checks whether a graph error is `Cycle`, and what it names
 * satisfies a predicate.
 *
 * On a graph error already narrowed to that variant, it returns a
 * plain boolean, so a failing predicate leaves it as it was instead of
 * collapsing it to `never` in the false branch; otherwise it narrows the
 * variant, as the guard below does.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `Cycle` and the predicate holds
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, isCycleAnd } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isCycleAnd(Cycle(["a", "b", "a"]), () => true), true);
 * assertEquals(isCycleAnd(Cycle(["a", "b", "a"]), () => false), false);
 * ```
 */
export function isCycleAnd(
	self: Enum<Isolate<GraphErrorVariants, "Cycle">> & GraphError,
	predicate: (cycle: CycleCause) => boolean,
): boolean;
/**
 * Checks whether a graph error is `Cycle`, and what it names
 * satisfies a predicate, narrowing the variant when it is: the form for
 * a graph error not yet narrowed to `Cycle`.
 *
 * @param self The graph error to check
 * @param predicate Tests what it names
 * @returns Whether it is `Cycle` and the predicate holds
 */
export function isCycleAnd(
	self: GraphError,
	predicate: (cycle: CycleCause) => boolean,
): self is Enum<Isolate<GraphErrorVariants, "Cycle">> & GraphError;
export function isCycleAnd(
	self: GraphError,
	predicate: (cycle: CycleCause) => boolean,
): boolean {
	return isolateAnd(self, "Cycle", predicate);
}
