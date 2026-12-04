/**
 * The {@linkcode GraphError} class, what each of its variants names, and
 * its `DuplicateName`, `DuplicateKey`, `UndeclaredGuardRead` and `Cycle`
 * constructors.
 *
 * @module
 */

import { Enum, type Split } from "@sekhmet/enum/core/mini";

/**
 * The variants of a {@linkcode GraphError}, for type-level work on them.
 */
type Variants = Split<{
	/** Two different jobs share a name. */
	DuplicateName: [duplicateName: DuplicateNameCause];
	/** A `family` built two different jobs for one key. */
	DuplicateKey: [duplicateKey: DuplicateKeyCause];
	/** A guard reads a need that isn't an unconditional need of its plan. */
	UndeclaredGuardRead: [undeclaredGuardRead: UndeclaredGuardReadCause];
	/** These jobs need each other. */
	Cycle: [cycle: CycleCause];
}>;

export type { Variants as GraphErrorVariants };

/**
 * Why the jobs reachable from a run's roots don't form a graph. It is an
 * `Err`, never a throw and never a hang.
 *
 * - `DuplicateName`: two different jobs (two identities) share this name.
 * - `DuplicateKey`: a `family` built two different jobs (two names) for one
 *   key, so the key doesn't identify them; the runner would otherwise run
 *   only the first.
 * - `UndeclaredGuardRead`: a `needsIf` guard reads a need that isn't an
 *   unconditional need of the same plan (one left out of the plan, or one
 *   that is itself guarded), as GitHub Actions' `if:` sees only `needs:`.
 * - `Cycle`: these jobs need each other; the path starts and ends with the
 *   same job.
 *
 * Every plan is called before any job starts, so each is found before
 * anything runs.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { match } from "@sekhmet/enum/core/mini";
 * import { Cycle, type GraphError } from "@sekhmet/job/graph-error/mini";
 *
 * const error: GraphError = Cycle(["a", "b", "a"]);
 * const line = match(error)({
 * 	DuplicateName: ({ name }) => `two jobs named ${name}`,
 * 	DuplicateKey: ({ key }) => `two jobs for key ${key}`,
 * 	UndeclaredGuardRead: ({ job, read }) => `${job} reads ${read}`,
 * 	Cycle: ({ path }) => `cycle: ${path.join(" -> ")}`,
 * });
 *
 * assertEquals(line, "cycle: a -> b -> a");
 * ```
 */
export class GraphError extends Enum<Variants> {}

/**
 * What a `DuplicateName` error names.
 */
export interface DuplicateNameCause {
	/** The name two different jobs share */
	readonly name: string;
}

/**
 * Two different jobs share `name`.
 *
 * @param name The shared name
 * @returns The `DuplicateName` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateName, isDuplicateName } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isDuplicateName(DuplicateName("build")), true);
 * ```
 */
export function DuplicateName(name: string): GraphError {
	return new GraphError("DuplicateName", { name });
}

/**
 * What a `DuplicateKey` error names.
 */
export interface DuplicateKeyCause {
	/** The family key both jobs were built for */
	readonly key: string;
	/** The two jobs' names: the one planned first, then the other */
	readonly names: readonly [first: string, second: string];
}

/**
 * A `family` built two different jobs, named `names`, for one `key`.
 *
 * @param duplicate The key, and the two jobs' names
 * @returns The `DuplicateKey` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { DuplicateKey, isDuplicateKey } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isDuplicateKey(DuplicateKey({ key: "linux", names: ["test linux", "test-linux"] })), true);
 * ```
 */
export function DuplicateKey(duplicate: DuplicateKeyCause): GraphError {
	return new GraphError("DuplicateKey", duplicate);
}

/**
 * What an `UndeclaredGuardRead` error (or the `job/UndeclaredGuardRead` issue a
 * guard that reads outside its declared `reads` at run time panics with) names.
 */
export interface UndeclaredGuardReadCause {
	/** The job whose plan holds the guard */
	readonly job: string;
	/** The guard, as it describes itself (`version succeeded`) */
	readonly guard: string;
	/** The name of the job the guard reads, which the plan doesn't need unconditionally */
	readonly read: string;
}

/**
 * A `needsIf` guard in `job`'s plan reads `read`, which isn't one of that
 * plan's unconditional needs.
 *
 * @param read The job, the guard, and the undeclared read
 * @returns The `UndeclaredGuardRead` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { isUndeclaredGuardRead, UndeclaredGuardRead } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isUndeclaredGuardRead(UndeclaredGuardRead({ job: "publish", guard: "version succeeded", read: "version" })), true);
 * ```
 */
export function UndeclaredGuardRead(
	read: UndeclaredGuardReadCause,
): GraphError {
	return new GraphError("UndeclaredGuardRead", read);
}

/**
 * What a `Cycle` error names.
 */
export interface CycleCause {
	/** The cycle, starting and ending with the same job */
	readonly path: readonly string[];
}

/**
 * The jobs along `path` need each other.
 *
 * @param path The cycle, starting and ending with the same job
 * @returns The `Cycle` error
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Cycle, isCycle } from "@sekhmet/job/graph-error/mini";
 *
 * assertEquals(isCycle(Cycle(["a", "b", "a"])), true);
 * ```
 */
export function Cycle(path: readonly string[]): GraphError {
	return new GraphError("Cycle", { path });
}
