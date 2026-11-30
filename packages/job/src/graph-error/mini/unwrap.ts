/**
 * Getting what a graph error names out of it: for each variant,
 * `expect…` and `unwrap…` return what it names and panic otherwise, and
 * `unwrap…Or` and `unwrap…OrElse` take a fallback.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { panic } from "@sekhmet/panic/mini/core";
import type {
	CycleCause,
	DuplicateKeyCause,
	DuplicateNameCause,
	GraphError,
	UndeclaredGuardReadCause,
} from "./core.ts";

/**
 * Returns what the graph error names if it is `DuplicateName`, or panics with
 * `message` otherwise.
 *
 * @param self The graph error to unwrap
 * @param message The panic's message if it is not `DuplicateName`
 * @returns What it names
 * @throws {Panic} With `message`, and the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { DuplicateKey, DuplicateName, expectDuplicateName } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(expectDuplicateName(DuplicateName("build"), "must be DuplicateName"), { name: "build" });
 * assertThrows(() => expectDuplicateName(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }), "must be DuplicateName"), Error, "must be DuplicateName");
 * ```
 */
export function expectDuplicateName(
	self: GraphError,
	message: string,
): DuplicateNameCause {
	return match(self)({
		DuplicateName: (value) => value,
		DuplicateKey: () => panic({ message, cause: self }),
		UndeclaredGuardRead: () => panic({ message, cause: self }),
		Cycle: () => panic({ message, cause: self }),
	});
}

/**
 * Returns what the graph error names if it is `DuplicateName`, or panics otherwise.
 * Prefer {@linkcode expectDuplicateName}, whose message says why it should be
 * `DuplicateName`.
 *
 * @param self The graph error to unwrap
 * @returns What it names
 * @throws {Panic} GraphError unwrapDuplicateName failed!, with the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { DuplicateKey, DuplicateName, unwrapDuplicateName } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapDuplicateName(DuplicateName("build")), { name: "build" });
 * assertThrows(() => unwrapDuplicateName(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] })), Error, "GraphError unwrapDuplicateName failed!");
 * ```
 */
export function unwrapDuplicateName(self: GraphError): DuplicateNameCause {
	return expectDuplicateName(self, "GraphError unwrapDuplicateName failed!");
}

/**
 * Returns what the graph error names if it is `DuplicateName`, or `fallback`
 * otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback What to return if it is not `DuplicateName`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, DuplicateName, unwrapDuplicateNameOr } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapDuplicateNameOr(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }), { name: "none" }), { name: "none" });
 * ```
 */
export function unwrapDuplicateNameOr(
	self: GraphError,
	fallback: DuplicateNameCause,
): DuplicateNameCause {
	return match(self)({
		DuplicateName: (value) => value,
		DuplicateKey: () => fallback,
		UndeclaredGuardRead: () => fallback,
		Cycle: () => fallback,
	});
}

/**
 * Returns what the graph error names if it is `DuplicateName`, or computes it from
 * the graph error otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback Computes what to return from the graph error, if it is not `DuplicateName`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, DuplicateName, unwrapDuplicateNameOrElse } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapDuplicateNameOrElse(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }), () => ({ name: "none" })), { name: "none" });
 * ```
 */
export function unwrapDuplicateNameOrElse(
	self: GraphError,
	fallback: (other: GraphError) => DuplicateNameCause,
): DuplicateNameCause {
	return match(self)({
		DuplicateName: (value) => value,
		DuplicateKey: () => fallback(self),
		UndeclaredGuardRead: () => fallback(self),
		Cycle: () => fallback(self),
	});
}

/**
 * Returns what the graph error names if it is `DuplicateKey`, or panics with
 * `message` otherwise.
 *
 * @param self The graph error to unwrap
 * @param message The panic's message if it is not `DuplicateKey`
 * @returns What it names
 * @throws {Panic} With `message`, and the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { DuplicateKey, expectDuplicateKey, UndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(expectDuplicateKey(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }), "must be DuplicateKey"), { key: "linux", names: ["test linux", "test-linux"] });
 * assertThrows(() => expectDuplicateKey(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }), "must be DuplicateKey"), Error, "must be DuplicateKey");
 * ```
 */
export function expectDuplicateKey(
	self: GraphError,
	message: string,
): DuplicateKeyCause {
	return match(self)({
		DuplicateName: () => panic({ message, cause: self }),
		DuplicateKey: (value) => value,
		UndeclaredGuardRead: () => panic({ message, cause: self }),
		Cycle: () => panic({ message, cause: self }),
	});
}

/**
 * Returns what the graph error names if it is `DuplicateKey`, or panics otherwise.
 * Prefer {@linkcode expectDuplicateKey}, whose message says why it should be
 * `DuplicateKey`.
 *
 * @param self The graph error to unwrap
 * @returns What it names
 * @throws {Panic} GraphError unwrapDuplicateKey failed!, with the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { DuplicateKey, UndeclaredGuardRead, unwrapDuplicateKey } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapDuplicateKey(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] })), { key: "linux", names: ["test linux", "test-linux"] });
 * assertThrows(() => unwrapDuplicateKey(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" })), Error, "GraphError unwrapDuplicateKey failed!");
 * ```
 */
export function unwrapDuplicateKey(self: GraphError): DuplicateKeyCause {
	return expectDuplicateKey(self, "GraphError unwrapDuplicateKey failed!");
}

/**
 * Returns what the graph error names if it is `DuplicateKey`, or `fallback`
 * otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback What to return if it is not `DuplicateKey`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, UndeclaredGuardRead, unwrapDuplicateKeyOr } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapDuplicateKeyOr(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }), { key: "none", names: ["a", "b"] }), { key: "none", names: ["a", "b"] });
 * ```
 */
export function unwrapDuplicateKeyOr(
	self: GraphError,
	fallback: DuplicateKeyCause,
): DuplicateKeyCause {
	return match(self)({
		DuplicateName: () => fallback,
		DuplicateKey: (value) => value,
		UndeclaredGuardRead: () => fallback,
		Cycle: () => fallback,
	});
}

/**
 * Returns what the graph error names if it is `DuplicateKey`, or computes it from
 * the graph error otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback Computes what to return from the graph error, if it is not `DuplicateKey`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, UndeclaredGuardRead, unwrapDuplicateKeyOrElse } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapDuplicateKeyOrElse(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }), () => ({ key: "none", names: ["a", "b"] })), { key: "none", names: ["a", "b"] });
 * ```
 */
export function unwrapDuplicateKeyOrElse(
	self: GraphError,
	fallback: (other: GraphError) => DuplicateKeyCause,
): DuplicateKeyCause {
	return match(self)({
		DuplicateName: () => fallback(self),
		DuplicateKey: (value) => value,
		UndeclaredGuardRead: () => fallback(self),
		Cycle: () => fallback(self),
	});
}

/**
 * Returns what the graph error names if it is `UndeclaredGuardRead`, or panics with
 * `message` otherwise.
 *
 * @param self The graph error to unwrap
 * @param message The panic's message if it is not `UndeclaredGuardRead`
 * @returns What it names
 * @throws {Panic} With `message`, and the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Cycle, expectUndeclaredGuardRead, UndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(expectUndeclaredGuardRead(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }), "must be UndeclaredGuardRead"), { job: "publish", guard: "version succeeded", read: "version" });
 * assertThrows(() => expectUndeclaredGuardRead(Cycle(["a", "b", "a"]), "must be UndeclaredGuardRead"), Error, "must be UndeclaredGuardRead");
 * ```
 */
export function expectUndeclaredGuardRead(
	self: GraphError,
	message: string,
): UndeclaredGuardReadCause {
	return match(self)({
		DuplicateName: () => panic({ message, cause: self }),
		DuplicateKey: () => panic({ message, cause: self }),
		UndeclaredGuardRead: (value) => value,
		Cycle: () => panic({ message, cause: self }),
	});
}

/**
 * Returns what the graph error names if it is `UndeclaredGuardRead`, or panics otherwise.
 * Prefer {@linkcode expectUndeclaredGuardRead}, whose message says why it should be
 * `UndeclaredGuardRead`.
 *
 * @param self The graph error to unwrap
 * @returns What it names
 * @throws {Panic} GraphError unwrapUndeclaredGuardRead failed!, with the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Cycle, UndeclaredGuardRead, unwrapUndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapUndeclaredGuardRead(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" })), { job: "publish", guard: "version succeeded", read: "version" });
 * assertThrows(() => unwrapUndeclaredGuardRead(Cycle(["a", "b", "a"])), Error, "GraphError unwrapUndeclaredGuardRead failed!");
 * ```
 */
export function unwrapUndeclaredGuardRead(
	self: GraphError,
): UndeclaredGuardReadCause {
	return expectUndeclaredGuardRead(
		self,
		"GraphError unwrapUndeclaredGuardRead failed!",
	);
}

/**
 * Returns what the graph error names if it is `UndeclaredGuardRead`, or `fallback`
 * otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback What to return if it is not `UndeclaredGuardRead`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, UndeclaredGuardRead, unwrapUndeclaredGuardReadOr } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapUndeclaredGuardReadOr(Cycle(["a", "b", "a"]), { job: "none", guard: "none", read: "none" }), { job: "none", guard: "none", read: "none" });
 * ```
 */
export function unwrapUndeclaredGuardReadOr(
	self: GraphError,
	fallback: UndeclaredGuardReadCause,
): UndeclaredGuardReadCause {
	return match(self)({
		DuplicateName: () => fallback,
		DuplicateKey: () => fallback,
		UndeclaredGuardRead: (value) => value,
		Cycle: () => fallback,
	});
}

/**
 * Returns what the graph error names if it is `UndeclaredGuardRead`, or computes it from
 * the graph error otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback Computes what to return from the graph error, if it is not `UndeclaredGuardRead`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, UndeclaredGuardRead, unwrapUndeclaredGuardReadOrElse } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapUndeclaredGuardReadOrElse(Cycle(["a", "b", "a"]), () => ({ job: "none", guard: "none", read: "none" })), { job: "none", guard: "none", read: "none" });
 * ```
 */
export function unwrapUndeclaredGuardReadOrElse(
	self: GraphError,
	fallback: (other: GraphError) => UndeclaredGuardReadCause,
): UndeclaredGuardReadCause {
	return match(self)({
		DuplicateName: () => fallback(self),
		DuplicateKey: () => fallback(self),
		UndeclaredGuardRead: (value) => value,
		Cycle: () => fallback(self),
	});
}

/**
 * Returns what the graph error names if it is `Cycle`, or panics with
 * `message` otherwise.
 *
 * @param self The graph error to unwrap
 * @param message The panic's message if it is not `Cycle`
 * @returns What it names
 * @throws {Panic} With `message`, and the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Cycle, DuplicateName, expectCycle } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(expectCycle(Cycle(["a", "b", "a"]), "must be Cycle"), { path: ["a", "b", "a"] });
 * assertThrows(() => expectCycle(DuplicateName("build"), "must be Cycle"), Error, "must be Cycle");
 * ```
 */
export function expectCycle(self: GraphError, message: string): CycleCause {
	return match(self)({
		DuplicateName: () => panic({ message, cause: self }),
		DuplicateKey: () => panic({ message, cause: self }),
		UndeclaredGuardRead: () => panic({ message, cause: self }),
		Cycle: (value) => value,
	});
}

/**
 * Returns what the graph error names if it is `Cycle`, or panics otherwise.
 * Prefer {@linkcode expectCycle}, whose message says why it should be
 * `Cycle`.
 *
 * @param self The graph error to unwrap
 * @returns What it names
 * @throws {Panic} GraphError unwrapCycle failed!, with the graph error as its cause, otherwise
 *
 * @example
 * ```ts
 * import { assertEquals, assertThrows } from "@std/assert";
 * import { Cycle, DuplicateName, unwrapCycle } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapCycle(Cycle(["a", "b", "a"])), { path: ["a", "b", "a"] });
 * assertThrows(() => unwrapCycle(DuplicateName("build")), Error, "GraphError unwrapCycle failed!");
 * ```
 */
export function unwrapCycle(self: GraphError): CycleCause {
	return expectCycle(self, "GraphError unwrapCycle failed!");
}

/**
 * Returns what the graph error names if it is `Cycle`, or `fallback`
 * otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback What to return if it is not `Cycle`
 * @returns What it names, or `fallback`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, DuplicateName, unwrapCycleOr } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapCycleOr(DuplicateName("build"), { path: [] }), { path: [] });
 * ```
 */
export function unwrapCycleOr(
	self: GraphError,
	fallback: CycleCause,
): CycleCause {
	return match(self)({
		DuplicateName: () => fallback,
		DuplicateKey: () => fallback,
		UndeclaredGuardRead: () => fallback,
		Cycle: (value) => value,
	});
}

/**
 * Returns what the graph error names if it is `Cycle`, or computes it from
 * the graph error otherwise.
 *
 * @param self The graph error to unwrap
 * @param fallback Computes what to return from the graph error, if it is not `Cycle`
 * @returns What it names, or `fallback`'s
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, DuplicateName, unwrapCycleOrElse } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(unwrapCycleOrElse(DuplicateName("build"), () => ({ path: [] })), { path: [] });
 * ```
 */
export function unwrapCycleOrElse(
	self: GraphError,
	fallback: (other: GraphError) => CycleCause,
): CycleCause {
	return match(self)({
		DuplicateName: () => fallback(self),
		DuplicateKey: () => fallback(self),
		UndeclaredGuardRead: () => fallback(self),
		Cycle: (value) => value,
	});
}
