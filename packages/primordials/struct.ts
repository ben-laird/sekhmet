/**
 * {@linkcode Struct}: a base class that keeps its data behind a symbol, read
 * with {@linkcode getStructParams}. Sekhmet's enums, effects and fibers are
 * built on it.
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
 * A construct that keeps a variable off its public surface, read with
 * {@linkcode getStructParams}. Useful for mimicking Rust's structs and for
 * facilitating common access patterns used throughout Sekhmet.
 *
 * This is a convention, not protection: the key is public, so any code can
 * reach the variable.
 */
export interface Struct<T> {
	/**
	 * The field that stores the encapsulated value.
	 * Access via {@linkcode getStructParams} instead of directly.
	 */
	[struct]: T;
}
/**
 * A construct that keeps a variable off its public surface, read with
 * {@linkcode getStructParams}. Useful for mimicking Rust's structs and for
 * facilitating common access patterns used throughout Sekhmet.
 *
 * This is a convention, not protection: the key is public, so any code can
 * reach the variable.
 */
// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: hacky workaround for --isolatedDeclarations for now. See https://github.com/microsoft/TypeScript/issues/61892#issuecomment-2989433469
export class Struct<T> {
	/**
	 * Creates a new Struct wrapping the given parameters.
	 * @param params The value to encapsulate within this Struct
	 */
	constructor(params: T) {
		this[struct] = params;
	}
}

/**
 * Provides access to the variable encapsulated by the given {@linkcode Struct},
 * which may come from another copy of this package with the same layout.
 * @param self The struct to extract from
 * @returns The extracted variable
 */
export function getStructParams<T>(self: Struct<T>): T {
	return self[struct];
}
