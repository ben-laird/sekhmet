/**
 * {@linkcode Struct}: a base class that keeps its data behind a symbol, read
 * with {@linkcode getStructParams}. Sekhmet's enums, effects and fibers are
 * built on it.
 *
 * A struct's params are subtle API (tier 2): public, documented and versioned
 * like any other API, but lower-level, and any code can read and write them.
 * Keep a package's intrinsics (tier 3) in `#private` fields, closures or a box
 * from `@sekhmet/primordials/seal` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { getStructParams, Struct } from "@sekhmet/primordials/struct";
 *
 * class Point extends Struct<{ x: number; y: number }> {}
 *
 * const point = new Point({ x: 1, y: 2 });
 * assertEquals(getStructParams(point).x, 1);
 * ```
 *
 * @module
 */

/**
 * The version of a struct's layout, which is what a {@linkcode Struct} stores:
 * its params, exactly as given, in one own property that can be reassigned.
 * It is not this package's version.
 *
 * Bump it when a copy that reads that property the old way would get the wrong
 * thing: the params wrapped, copied or frozen, held somewhere else, or split
 * over several properties. New methods, types or exports leave it alone, and so
 * does the shape of the params, which is each struct's own.
 */
const STRUCT_LAYOUT = 1;

// Read once as the module evaluates, so a patch to `Object` made later can't
// watch a struct's params being installed.
const { defineProperty } = Object;

/**
 * The struct key: the symbol a {@linkcode Struct} stores its params under, and
 * {@linkcode getStructParams} reads them from.
 *
 * It is registered (`Symbol.for`) under a name that ends in the layout's
 * version, so copies of this package with the same layout read each other's
 * structs, whichever versions and realms they come from. It is not a secret:
 * anyone can name it. Version 0.1.0 had a key of its own per copy.
 */
export const struct: unique symbol = Symbol.for(
	`@sekhmet/struct@${STRUCT_LAYOUT}`,
);

/**
 * A construct that keeps a variable, its params, off its public surface, read
 * with {@linkcode getStructParams}. Useful for mimicking Rust's structs and
 * for sharing params between the main and mini views of one value.
 *
 * A struct's params are subtle API (tier 2): the key is public, so any code
 * can read and write them. This is storage, not protection.
 */
export interface Struct<T> {
	/**
	 * The field that stores the encapsulated value.
	 * Access via {@linkcode getStructParams} instead of directly.
	 */
	[struct]: T;
}
/**
 * A construct that keeps a variable, its params, off its public surface, read
 * with {@linkcode getStructParams}. Useful for mimicking Rust's structs and
 * for sharing params between the main and mini views of one value.
 *
 * A struct's params are subtle API (tier 2): the key is public, so any code
 * can read and write them. This is storage, not protection.
 */
// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: hacky workaround for --isolatedDeclarations for now. See https://github.com/microsoft/TypeScript/issues/61892#issuecomment-2989433469
export class Struct<T> {
	/**
	 * Creates a new Struct wrapping the given parameters.
	 * @param params The value to encapsulate within this Struct
	 */
	constructor(params: T) {
		// Defined, not assigned: `this[struct] = params` would run a setter
		// planted on `Object.prototype` for the key, handing it the params
		defineProperty(this, struct, {
			value: params,
			writable: true,
			enumerable: true,
			configurable: true,
		});
	}
}

/**
 * Reads the params of the given {@linkcode Struct}, which may come from
 * another copy of this package with the same layout. This is subtle API
 * (tier 2): the params it returns can be read and written.
 * @param self The struct to extract from
 * @returns The extracted variable
 */
export function getStructParams<T>(self: Struct<T>): T {
	return self[struct];
}
