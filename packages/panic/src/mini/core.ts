/**
 * The `Panic` type and the `panic` functions that throw it. A panic means a
 * broken invariant; recover from one at a panic runtime's boundary.
 *
 * They are `@sekhmet/primordials/panic`'s, re-exported: code can panic
 * without depending on this package, which handles panics.
 *
 * @module
 */

export {
	Panic,
	type PanicSource,
	type PanicSourceBase,
	panic,
	panicWithoutCause,
} from "@sekhmet/primordials/panic";
