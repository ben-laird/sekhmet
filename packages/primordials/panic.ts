/**
 * The {@linkcode Panic} class, and {@linkcode panic} and
 * {@linkcode panicWithoutCause}, which throw it. A panic means a broken
 * invariant.
 *
 * This is Rust's layering: `panic!` is in `core`, while catching a panic and
 * hooking its report are in `std::panic`. Code here can panic; a panic is
 * caught and reported by a panic runtime, in `@sekhmet/panic`, which
 * re-exports everything here. Import from `@sekhmet/panic` unless your package
 * sits below it.
 *
 * @example
 * ```ts
 * import { Panic, panic } from "@sekhmet/primordials/panic";
 * import { assertEquals, assertThrows } from "@std/assert";
 *
 * const thrown = assertThrows(
 *   () => panic({ name: "Ledger", message: "unbalanced", cause: { off: 1 } }),
 *   Panic,
 * );
 * assertEquals(thrown.name, "Panic (Ledger)");
 * assertEquals(thrown.cause, { off: 1 });
 * ```
 *
 * @module
 */

import { randomUuid } from "./uuid.ts";

/**
 * Base interface for panic sources without a typed cause.
 */
export interface PanicSourceBase {
	/** Optional name for categorizing the panic */
	name?: string | undefined;
	/** The error message describing what went wrong */
	message: string;
}

/**
 * Interface for panic sources with a typed cause.
 *
 * @template T The type of the underlying cause
 */
export interface PanicSource<T> extends PanicSourceBase {
	/** The underlying cause of the panic */
	cause: T;
}

interface PanicParams<T> {
	name?: string | undefined;
	cause: T;
	timestamp: Date;
	id: string;
}

/**
 * The panic mark: the key of the method every panic carries, which says whether
 * a value is a panic of its copy. It is registered (`Symbol.for`), so every
 * copy of this package finds it. It is not a secret: anyone can name it.
 *
 * The number is the version of the mark's contract, not this package's: what
 * one copy may assume of a panic another built, which is this method and an
 * `Error` with `id`, `timestamp`, `cause`, `name` and `check`. Bump it when a
 * copy that relies on that would get the wrong thing. Copies with different
 * numbers don't recognize each other's panics.
 */
const panicMark: unique symbol = /* @__PURE__ */ Symbol.for("@sekhmet/panic@1");

/** Whether `value` is an `Error` whose mark says it is a panic of its copy. */
function isMarked(value: object): boolean {
	try {
		const mark: unknown = Reflect.get(value, panicMark);
		if (typeof mark !== "function" || !(value instanceof Error)) return false;

		return Reflect.apply(mark, value, [value]) === true;
	} catch {
		// A Proxy trap, or a mark another program forged, threw
		return false;
	}
}

/**
 * Throws a Panic without a cause.
 *
 * @param source The panic source containing name and message
 * @returns Never - always throws
 *
 * @example
 * ```ts
 * import { Panic, panicWithoutCause } from "@sekhmet/primordials/panic";
 * import { assertThrows } from "@std/assert";
 *
 * const thrown = assertThrows(
 *   () => panicWithoutCause({ message: "Unexpected state reached" }),
 *   Panic,
 * );
 * thrown.cause; // null
 * ```
 */
export function panicWithoutCause(source: PanicSourceBase): never {
	throw new Panic({ ...source, cause: null });
}

/**
 * Throws a Panic with a typed cause.
 *
 * @template T The type of the underlying cause
 * @param source The panic source containing name, message, and cause
 * @returns Never - always throws
 *
 * @example
 * ```ts
 * import { Panic, panic } from "@sekhmet/primordials/panic";
 * import { assertEquals, assertThrows } from "@std/assert";
 *
 * const thrown = assertThrows(
 *   () =>
 *     panic({
 *       name: "ValidationError",
 *       message: "Invalid input provided",
 *       cause: { field: "email", reason: "invalid format" },
 *     }),
 *   Panic,
 * );
 * assertEquals(thrown.name, "Panic (ValidationError)");
 * ```
 */
export function panic<T>(source: PanicSource<T>): never {
	throw new Panic(source);
}

/**
 * A structured error type for unrecoverable errors.
 *
 * Panic extends Error and provides additional metadata including a unique ID,
 * timestamp, and typed cause. Use Panic for broken invariants, not expected
 * failures (return a `Result` for those). Recover from one only at a panic
 * runtime's boundary (`@sekhmet/panic`).
 *
 * An app can load two copies of this package, and `instanceof Panic` recognizes
 * the panics of both. Each copy must be 0.1.2 or later; an older one builds
 * panics without the mark it looks for.
 *
 * @template T The type of the underlying cause
 *
 * @example
 * ```ts
 * import { Panic } from "@sekhmet/primordials/panic";
 * import { assertEquals, assertInstanceOf } from "@std/assert";
 *
 * const subject = new Panic({
 *   name: "DatabaseError",
 *   message: "Connection lost",
 *   cause: { host: "localhost", port: 5432 },
 * });
 *
 * assertInstanceOf(subject, Error);
 * assertEquals(subject.name, "Panic (DatabaseError)");
 * assertEquals(subject.cause, { host: "localhost", port: 5432 });
 * subject.id; // a v4 UUID
 * subject.timestamp; // when it was constructed
 * ```
 */
export class Panic<T> extends Error {
	/**
	 * Creates a new Panic instance.
	 * @param source The panic source containing name, message, and cause
	 */
	constructor(source: PanicSource<T>) {
		super(source.message);
		// Not at class scope: a side effect there stops tree-shaking
		if (!Object.hasOwn(Panic.prototype, panicMark)) Panic.#installMark();

		this.#params = {
			name: source.name,
			id: randomUuid(),
			timestamp: new Date(),
			cause: source.cause,
		};
	}

	#params: PanicParams<T>;

	/**
	 * What `instanceof Panic` asks: whether a `Panic` class built `value`, this
	 * copy's or that of another copy of the package that shares the mark. A
	 * Proxy of a panic and an object that only has `Panic`'s prototype are not
	 * panics, and no value makes it throw. A subclass inherits this, and keeps
	 * the ordinary prototype check.
	 *
	 * It returns a plain `boolean`, so `instanceof` narrows as for any class.
	 *
	 * @param value Any value
	 * @returns Whether `value` is an instance
	 */
	static override [Symbol.hasInstance](value: unknown): boolean {
		// biome-ignore lint/complexity/noThisInStatic: `this` is the class on the right of `instanceof`, which may be a subclass
		if (this !== Panic) return super[Symbol.hasInstance](value);
		if (typeof value !== "object" || value === null) return false;

		return #params in value || isMarked(value);
	}

	/** Puts the mark on the prototype; a frozen one is left as it is. */
	static #installMark(): void {
		Reflect.defineProperty(Panic.prototype, panicMark, {
			value: (value: object): boolean => #params in value,
		});
	}

	/**
	 * Unique identifier for this panic instance.
	 */
	get id(): string {
		return this.#params.id;
	}

	/**
	 * Timestamp when this panic was created.
	 */
	get timestamp(): Date {
		return this.#params.timestamp;
	}

	/**
	 * The underlying cause of this panic.
	 */
	override get cause(): T {
		return this.#params.cause;
	}

	/**
	 * The name of this panic, including any custom name.
	 */
	override get name(): string {
		const innerName = this.#params.name;

		return `Panic${innerName ? ` (${innerName})` : ""}`;
	}

	/**
	 * Type guard to check if the cause matches a predicate.
	 *
	 * @template S A narrowed type that T can be refined to
	 * @param predicate A type guard function for the cause
	 * @returns True if the predicate matches, narrowing the Panic type
	 *
	 * @example
	 * ```ts
	 * import { Panic } from "@sekhmet/primordials/panic";
	 * import { assert, assertEquals } from "@std/assert";
	 *
	 * type Cause = { type: "network"; code: number } | { type: "disk" };
	 * const isNetwork = (c: Cause): c is { type: "network"; code: number } =>
	 *   c.type === "network";
	 *
	 * const subject = new Panic<Cause>({
	 *   message: "Error",
	 *   cause: { type: "network", code: 500 },
	 * });
	 *
	 * assert(subject.check(isNetwork));
	 * assertEquals(subject.cause.code, 500);
	 * ```
	 */
	check<S extends T>(predicate: (cause: T) => cause is S): this is Panic<S> {
		return predicate(this.cause);
	}
}
