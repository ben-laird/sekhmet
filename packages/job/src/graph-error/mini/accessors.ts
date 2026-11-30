/**
 * Reading a graph error: `duplicateName`, `duplicateKey`,
 * `undeclaredGuardRead` and `cycle`, each variant's whole payload as an
 * `Option`.
 *
 * @module
 */

import { match } from "@sekhmet/enum/core/mini";
import { None, type Option, Some } from "@sekhmet/enum/option/mini";
import type {
	CycleCause,
	DuplicateKeyCause,
	DuplicateNameCause,
	GraphError,
	UndeclaredGuardReadCause,
} from "./core.ts";

/**
 * What the graph error names, if it is `DuplicateName` (two different jobs share a name).
 *
 * @param self The graph error to read
 * @returns `Some(duplicateName)` for `DuplicateName`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, DuplicateName, duplicateName } from "@sekhmet/job/graph-error/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(duplicateName(DuplicateName("build"))), { name: "build" });
 * assertEquals(isNone(duplicateName(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }))), true);
 * ```
 */
export function duplicateName(self: GraphError): Option<DuplicateNameCause> {
	return match(self)({
		DuplicateName: (value) => Some(value),
		DuplicateKey: () => None<DuplicateNameCause>(),
		UndeclaredGuardRead: () => None<DuplicateNameCause>(),
		Cycle: () => None<DuplicateNameCause>(),
	});
}

/**
 * What the graph error names, if it is `DuplicateKey` (a `family` built two different jobs for one key).
 *
 * @param self The graph error to read
 * @returns `Some(duplicateKey)` for `DuplicateKey`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, duplicateKey, UndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(duplicateKey(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] }))), { key: "linux", names: ["test linux", "test-linux"] });
 * assertEquals(isNone(duplicateKey(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }))), true);
 * ```
 */
export function duplicateKey(self: GraphError): Option<DuplicateKeyCause> {
	return match(self)({
		DuplicateName: () => None<DuplicateKeyCause>(),
		DuplicateKey: (value) => Some(value),
		UndeclaredGuardRead: () => None<DuplicateKeyCause>(),
		Cycle: () => None<DuplicateKeyCause>(),
	});
}

/**
 * What the graph error names, if it is `UndeclaredGuardRead` (a guard reads a need that isn't an unconditional need of its plan).
 *
 * @param self The graph error to read
 * @returns `Some(undeclaredGuardRead)` for `UndeclaredGuardRead`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, UndeclaredGuardRead, undeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(undeclaredGuardRead(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" }))), { job: "publish", guard: "version succeeded", read: "version" });
 * assertEquals(isNone(undeclaredGuardRead(Cycle(["a", "b", "a"]))), true);
 * ```
 */
export function undeclaredGuardRead(
	self: GraphError,
): Option<UndeclaredGuardReadCause> {
	return match(self)({
		DuplicateName: () => None<UndeclaredGuardReadCause>(),
		DuplicateKey: () => None<UndeclaredGuardReadCause>(),
		UndeclaredGuardRead: (value) => Some(value),
		Cycle: () => None<UndeclaredGuardReadCause>(),
	});
}

/**
 * What the graph error names, if it is `Cycle` (these jobs need each other).
 *
 * @param self The graph error to read
 * @returns `Some(cycle)` for `Cycle`, else `None`
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, cycle, DuplicateName } from "@sekhmet/job/graph-error/mini";
 * import { isNone, unwrap } from "@sekhmet/enum/option/mini";
 *
 * assertEquals(unwrap(cycle(Cycle(["a", "b", "a"]))), { path: ["a", "b", "a"] });
 * assertEquals(isNone(cycle(DuplicateName("build"))), true);
 * ```
 */
export function cycle(self: GraphError): Option<CycleCause> {
	return match(self)({
		DuplicateName: () => None<CycleCause>(),
		DuplicateKey: () => None<CycleCause>(),
		UndeclaredGuardRead: () => None<CycleCause>(),
		Cycle: (value) => Some(value),
	});
}
