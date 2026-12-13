/**
 * {@linkcode sealer}: a pair of functions, `seal` and `unseal`, that put a
 * value in an opaque box only the same sealer opens. It is how a package keeps
 * its intrinsics (tier 3) out of reach of every value it hands out: each
 * package makes its own sealer and keeps it private, so exporting the
 * mechanism exports no instance of it.
 *
 * A box is frozen and has no own properties. `unseal` returns `undefined` for
 * anything its sealer didn't make: a forged object, a Proxy of a real box,
 * another sealer's box, another copy's, or one built through `box.constructor`.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { sealer } from "@sekhmet/primordials/seal";
 *
 * const kernel = sealer<{ count: number }>();
 * const box = kernel.seal({ count: 1 });
 *
 * assertEquals(
 * 	kernel.unseal(box),
 * 	{ count: 1 },
 * 	"a sealer should open its own box",
 * );
 *
 * assertEquals(
 * 	sealer<{ count: number }>().unseal(box),
 * 	undefined,
 * 	"another sealer should not open the box",
 * );
 * ```
 *
 * @module
 */

// The built-ins this module calls, read once as it evaluates, so a patch made
// later can't watch a sealer being made or leave a box unfrozen.
const { freeze, defineProperty } = Object;

/**
 * The key a value holds its one sealed box under. It is registered
 * (`Symbol.for`), so public types can name it and every copy names the same
 * key; it guards nothing itself, since only the sealer that made a box opens
 * it.
 */
export const sealed: unique symbol = Symbol.for("@sekhmet/sealed@1");

/**
 * An opaque box made by a {@linkcode Sealer}'s `seal`: frozen, with no own
 * properties. Only the sealer that made it opens it; to everything else it is
 * an empty object.
 */
export class Sealed {
	/** Only a sealer builds a box; this class is its common, empty base. */
	protected constructor() {}
}

freeze(Sealed.prototype);
freeze(Sealed);

/**
 * A pair of functions over one private brand: `seal` puts a value in a box,
 * and `unseal` takes it out again, but only of a box this sealer made.
 *
 * Keep a sealer private to the package that made it: whoever holds its
 * `unseal` opens every box it sealed.
 */
export interface Sealer<T> {
	/**
	 * Puts a value in a new box that only this sealer opens.
	 *
	 * @param value The value to seal
	 * @returns A frozen box with no own properties
	 */
	readonly seal: (value: T) => Sealed;
	/**
	 * Opens a box this sealer made. Since `undefined` means "not mine", seal
	 * values that are never `undefined` themselves.
	 *
	 * @param box Any value
	 * @returns The sealed value, or `undefined` for anything this sealer didn't
	 * make: a forged object, a Proxy of a real box, another sealer's box,
	 * another copy's, or one built through `box.constructor`
	 */
	readonly unseal: (box: unknown) => T | undefined;
}

/**
 * Makes a new {@linkcode Sealer}, with a private brand of its own: no other
 * sealer, in this copy of the package or another, opens its boxes, nor it
 * theirs. A sealer holds no collection of the boxes it made, so a module-level
 * `const kernel = sealer()` holds no mutable state.
 *
 * Make a package's sealers at module load, in a module its export map doesn't
 * list. The built-ins this module calls are read once, as it evaluates, so a
 * patch to `Object` made after that can't watch a sealer being made or leave a
 * box unfrozen.
 *
 * @returns The sealer and its functions, frozen
 *
 * @example
 * ```ts
 * import { assert, assertEquals } from "@std/assert";
 * import { sealed, sealer, type Sealed } from "@sekhmet/primordials/seal";
 *
 * // A value hands out its box under `sealed`; its secrets stay inside.
 * const secrets = sealer<{ token: string }>();
 *
 * class Account {
 * 	readonly [sealed]: Sealed;
 *
 * 	constructor(token: string) {
 * 		this[sealed] = secrets.seal({ token });
 * 	}
 * }
 *
 * const account = new Account("t-1");
 *
 * assertEquals(
 * 	Reflect.ownKeys(account[sealed]),
 * 	[],
 * 	"a box should have no own keys",
 * );
 *
 * assert(Object.isFrozen(account[sealed]), "a box should be frozen");
 *
 * assertEquals(
 * 	secrets.unseal(account[sealed])?.token,
 * 	"t-1",
 * 	"the package's sealer should open the box",
 * );
 * ```
 */
export function sealer<T>(): Sealer<T> {
	/** The token only `seal` holds; a box built without it opens to nothing. */
	const mint = freeze({});

	class Box extends Sealed {
		readonly #value: T;
		readonly #minted: boolean;

		constructor(token: unknown, value: T) {
			super();
			this.#value = value;
			this.#minted = token === mint;
			freeze(this);
		}

		static open(box: unknown): T | undefined {
			if (typeof box !== "object" || box === null || !(#minted in box)) {
				return undefined;
			}
			return box.#minted ? box.#value : undefined;
		}
	}

	// A box's prototype names `Sealed` as its constructor, so no box leads back
	// to `Box`; the token check stops a constructor reached any other way.
	defineProperty(Box.prototype, "constructor", { value: Sealed });
	freeze(Box.prototype);
	freeze(Box);

	return freeze({
		seal: freeze((value: T): Sealed => {
			return new Box(mint, value);
		}),
		unseal: freeze((box: unknown): T | undefined => {
			return Box.open(box);
		}),
	});
}
