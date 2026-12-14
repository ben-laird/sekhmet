/**
 * Internal: refuses a thenable where atum runs a synchronous callback, an
 * effect's body (P35) or a store update's recipe (S19).
 *
 * @module
 */

const { apply: reflectApply, get: reflectGet } = Reflect;
const promiseThen = Promise.prototype.then;

/**
 * Panics through `refuse` when `value` is a thenable, first handling a
 * native promise's rejection so none is reported unhandled. Calls no
 * method of `value`: `then` is read once, and a throwing getter is no
 * thenable.
 *
 * @param options What the callback returned, and the panic to raise
 */
export function refuseThenable({
	value,
	refuse,
}: {
	readonly value: unknown;
	readonly refuse: () => never;
}): void {
	if (!isThenable(value)) return;
	quiet(value);
	refuse();
}

/** Whether a value has a callable `then`; a throwing getter is no. */
function isThenable(value: unknown): value is object {
	if (
		(typeof value !== "object" || value === null) &&
		typeof value !== "function"
	) {
		return false;
	}
	try {
		return typeof reflectGet(value, "then") === "function";
	} catch {
		return false;
	}
}

/**
 * Handles a refused promise's rejection. The captured `then` brand-checks:
 * a thenable that isn't a native promise is left alone, and none of its
 * methods is called.
 */
function quiet(thenable: object): void {
	try {
		reflectApply(promiseThen, thenable, [undefined, ignore]);
	} catch {
		// Not a native promise: no rejection to track
	}
}

/** Drops a refused promise's settlement. */
function ignore(): void {}
