/**
 * Installs `Symbol.dispose` on a view's prototype, only in runtimes that
 * have the symbol, so `using` works where it can and nothing breaks where
 * it can't.
 *
 * @module
 */

/**
 * Defines `dispose` under `Symbol.dispose` on `target`, when the runtime
 * has that symbol; a no-op otherwise.
 *
 * @param options The prototype, and the method (a `function` reading
 *   `this`) to install on it
 */
export function installDispose({
	target,
	dispose,
}: {
	readonly target: object;
	readonly dispose: unknown;
}): void {
	const key: unknown = Symbol.dispose;
	if (typeof key === "symbol") {
		Object.defineProperty(target, key, {
			value: dispose,
			writable: true,
			configurable: true,
		});
	}
}
