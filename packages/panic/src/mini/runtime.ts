/**
 * The panic runtime: Rust's split between reporting a panic (the panic hook)
 * and recovering from one (`catch_unwind`), with no global state.
 *
 * Create a runtime with {@linkcode definePanicRuntime} and run your whole
 * program inside its {@linkcode PanicRuntime.catchUnwind}, which settles a
 * `Vow` of an `Outcome` whether the program is sync or async.
 *
 * @module
 */

import { None, type Option, Some } from "@sekhmet/enum/option/mini/core";
import { code, value } from "@sekhmet/issue/issue/mini/accessors";
import { type Issue, issue } from "@sekhmet/issue/issue/mini/core";
import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";
import { readIssue } from "@sekhmet/issue/issue/mini/read";
import { block } from "@sekhmet/primordials/scoping";
import type { Vow } from "@sekhmet/vow/mini/core";
import { resolved, vowWithResolver } from "@sekhmet/vow/mini/impl";
import { Ok, type Outcome, Panicked } from "@/src/outcome/mini/core.ts";
import { Panic } from "./core.ts";
import { describeThrown } from "./describe.ts";
import { asPanic } from "./foreign.ts";
import { framesOf, isObjectLike, stackOf, unshownCauseOf } from "./thrown.ts";

/**
 * What a {@linkcode PanicHook} receives about an unwind, like Rust's
 * `PanicHookInfo`.
 */
export interface PanicHookInfo {
	/**
	 * The {@linkcode Panic} the boundary caught. A foreign throw (of anything
	 * but a `Panic`) is wrapped in one, named `Panic (Foreign)`, whose `cause`
	 * is the thrown value. Narrow it with `instanceof Panic`.
	 */
	readonly payload: unknown;
	/**
	 * The payload's stack. A foreign throw's is the thrown value's own, under
	 * the wrapper's header, or the boundary's when the value has none.
	 */
	readonly stack: string | undefined;
}

/**
 * A reporting callback, like the closure given to Rust's
 * `std::panic::set_hook`. It observes an unwind and returns nothing; recovery
 * belongs to the boundary, never to the hook.
 *
 * A hook that throws is a panic while panicking: see
 * {@linkcode PanicRuntime.catchUnwind}.
 */
export type PanicHook = (info: PanicHookInfo) => void;

/**
 * What the issue holds that causes the {@linkcode Panic} a boundary throws
 * when its hook throws while reporting an unwind. The issue's code is
 * `panic/HookFailure`, so that Panic is named
 * `Panic (panic/HookFailure)`.
 */
export interface HookFailureInfo {
	/** The `Panic` the hook was reporting, a foreign throw's wrapper included. */
	readonly payload: unknown;
	/** What the hook threw, unchanged. */
	readonly thrown: unknown;
}

/**
 * A panic runtime: one hook slot plus the boundaries that report through it.
 * Every runtime is independent; a hook set on one never sees another's
 * unwinds.
 *
 * Reporting is per runtime: the innermost boundary of a runtime that catches
 * a panic reports it, and that runtime never reports it again. Each other
 * runtime the panic passes through reports it once through its own hook.
 * What was thrown is never mutated; the record lives in the runtime.
 *
 * A foreign throw, of anything that isn't `instanceof Panic`, is wrapped at the
 * first boundary that catches it: the payload is a new `Panic (Foreign)`
 * whose `cause` is the thrown value, a primitive included. The wrapper is
 * what travels from there, so it is reported once like any panic. The
 * runtime remembers a thrown object's (or function's) wrapper and reuses it
 * wherever one of its boundaries catches that object raw, so one failure seen
 * by several boundaries is reported once; a shared object thrown for a second
 * failure is the first one's panic too, with its id, timestamp, message and
 * stack. A primitive gets a fresh wrapper, and a report, each time.
 */
export interface PanicRuntime {
	/**
	 * Runs `fn` and catches every throw, like Rust's `catch_unwind`. The hook
	 * reports the payload first, unless it has already been reported. A
	 * `Panic` is its own payload; anything else thrown is wrapped in one, as
	 * its `cause`.
	 *
	 * It always returns a `Vow`, since a `Vow` means "sync or async, I don't
	 * know which". Sync work settles the vow before `catchUnwind` returns, so
	 * read it right after the call with `poll` from `@sekhmet/vow/mini` and
	 * `expectReady` from `@sekhmet/enum/poll/mini`. Async work settles it
	 * later, and the vow's dependents then run inside this boundary: one that
	 * throws is reported through the hook.
	 *
	 * Reporting is by identity, and no error is treated specially. A vow's
	 * `resolve` rethrows a single dependent's throw unchanged, so a dependent
	 * that rethrows a payload already reported (unwrapping a `Panicked`) is
	 * not reported again, through any chain of derived vows, and
	 * `panics.catchUnwind(() => resolve(x))` reports a single throwing waiter
	 * once. Two or more throws in one `resolve` come out as one
	 * `Panic (vow/DependentsThrew)` whose issue holds them all: it is reported
	 * once, as itself, and a panic it holds may have been reported before.
	 * An `AggregateError` of yours is one foreign throw like any other.
	 *
	 * Here the vow and the `Outcome` in it are the mini forms, from
	 * `@sekhmet/vow/mini` and `@sekhmet/panic/outcome/mini`. The root's
	 * `definePanicRuntime` (`@sekhmet/panic`) returns a runtime whose
	 * `catchUnwind` settles main ones, which every mini function accepts.
	 *
	 * A returned thenable is adopted, as `await` does: its value is the `Ok`,
	 * and its rejection, or a `then` that throws, is `Panicked`, matching
	 * "throw means panic". A thenable it fulfills with is followed in turn,
	 * and only the first callback of each counts. By design, its `then` is
	 * read once and called at once, inside `catchUnwind`, not on a microtask
	 * as `await` would: one that calls back synchronously settles the vow
	 * before `catchUnwind` returns, so sync stays sync. A sync function that returns a thenable as
	 * data is flattened too. To keep one as a value, box it
	 * (`() => ({ thenable })`). An expected failure is classified at the
	 * edge: return a `Result` (`promise.then(Ok, Err)`), and the boundary
	 * settles an `Outcome<Result<T, E>>`, the `Result` as its `Ok`.
	 *
	 * The payload is typed `unknown`, as Rust's is `Box<dyn Any>`, and is
	 * always a `Panic`: narrow it with `instanceof Panic` or `isPanickedAnd`,
	 * read a foreign throw's value from its `cause`, and turn it into an app
	 * error with `recover`. A boundary settles an `Outcome`, never a `Result`:
	 * it catches only throws, and an expected failure is the work's own `Result`.
	 *
	 * If the hook throws while reporting a payload of sync work, the
	 * boundary does not recover: it throws a `Panic (panic/HookFailure)`
	 * whose cause is an issue holding a {@linkcode HookFailureInfo}
	 * ({@linkcode hookFailureInfo} reads it). That mirrors Rust aborting on a
	 * panic while panicking, without killing the host; an outer boundary
	 * reports and catches it as a new unwind.
	 *
	 * Async work has no caller to throw to, and a `Vow` cannot reject. So
	 * when the hook throws while reporting a rejection, the vow settles as
	 * `Panicked` with the payload first, and only then does the
	 * `Panic (panic/HookFailure)` escape the settle callback, as an unhandled
	 * rejection, which crashes the process under the Deno and Node defaults.
	 * Its dependents see the `Panicked` either way. The same goes for a hook
	 * that throws while reporting a throwing dependent. Only the first
	 * `Panic (panic/HookFailure)` of an async double fault escapes: later hook
	 * failures are dropped, though their payloads were still passed to the
	 * hook. This order is the contract, and a change from the old
	 * `catchUnwindAsync`, which rejected its promise. The default hook never
	 * throws. A thenable that
	 * rejects inside its own `then` call, or a `then` that throws, has a
	 * caller: then the `Panic (panic/HookFailure)` escapes `catchUnwind` itself.
	 *
	 * @template T The value `fn` returns, or its thenable fulfills with
	 * @param fn The work to run, sync or async
	 * @returns A vow of `Ok` of the value, or `Panicked` of a `Panic`; settled
	 *   already when `fn` was sync
	 *
	 * @example
	 * ```ts
	 * import { definePanicRuntime, Panic } from "@sekhmet/panic/mini";
	 * import { expectReady } from "@sekhmet/enum/poll/mini";
	 * import { isPanicked, Ok, unwrapPanicked } from "@sekhmet/panic/outcome/mini";
	 * import { poll, wait } from "@sekhmet/vow/mini";
	 * import { assert, assertEquals, assertInstanceOf } from "@std/assert";
	 *
	 * const runtime = definePanicRuntime();
	 * runtime.setHook(() => {}); // keep the example quiet
	 *
	 * // Sync work: settled before catchUnwind returns
	 * const parsed = runtime.catchUnwind(() => JSON.parse("{ not json"));
	 * const result = expectReady(poll(parsed), "sync work settles at once");
	 * assert(isPanicked(result));
	 *
	 * // JSON.parse threw no Panic, so its error is the cause of one
	 * const payload = unwrapPanicked(result);
	 * assertInstanceOf(payload, Panic);
	 * assertInstanceOf(payload.cause, SyntaxError);
	 *
	 * // Async work: the returned promise is adopted
	 * assertEquals(await wait(runtime.catchUnwind(async () => 42)), Ok(42));
	 * ```
	 */
	readonly catchUnwind: <T>(fn: () => T | PromiseLike<T>) => Vow<Outcome<T>>;
	/**
	 * Throws `payload` without reporting it, like Rust's `resume_unwind`. Use
	 * it to pass a caught payload on to an outer boundary. No boundary of this
	 * runtime reports a payload it resumed; another runtime's boundary still
	 * reports it once. A `Panic` is thrown unchanged; anything else is thrown
	 * wrapped in one, as a boundary would wrap it.
	 *
	 * @param payload The payload to re-throw, usually a `Panicked` payload from a boundary
	 * @returns Never; it always throws
	 */
	readonly resumeUnwind: (payload: unknown) => never;
	/**
	 * Replaces this runtime's hook, like Rust's `set_hook`. To chain, take the
	 * previous hook with {@linkcode PanicRuntime.takeHook} and call it from the
	 * new one.
	 *
	 * @param hook The new hook
	 */
	readonly setHook: (hook: PanicHook) => void;
	/**
	 * Removes this runtime's hook and returns it, restoring
	 * {@linkcode defaultPanicHook}, like Rust's `take_hook`.
	 *
	 * @returns The hook that was installed
	 */
	readonly takeHook: () => PanicHook;
}

/**
 * The part of a {@linkcode PanicRuntime} that code running user callbacks
 * needs: catching a panic ({@linkcode PanicRuntime.catchUnwind}) and passing
 * a caught payload on ({@linkcode PanicRuntime.resumeUnwind}). It is the
 * runtime itself, narrowed: pass the runtime as is (`{ panics: runtime }`).
 * It is least privilege, since code under a boundary can catch, report
 * through the app's hook and resume, but never replace the hook.
 *
 * The panic protocol: a panic propagates, unless your code runs on a stack
 * nobody's waiting on. Then the API takes a `PanicBoundary`, which catches
 * the panic, reports it once and hands back a `Vow<Outcome>`. From there it is
 * a `Panicked` value that combinators pass through untouched.
 *
 * 1. Propagate by default: code that runs a callback synchronously, inside
 *    its caller's own call, lets a panic propagate and takes no boundary.
 * 2. Catch only where no caller is waiting: an API that runs user code later
 *    (from a timer or scheduler, from another party's call, inside a promise
 *    callback) takes `panics: PanicBoundary`.
 * 3. Never catch without reporting: code without a boundary never catches a
 *    panic into an `Outcome`, since an unreported `Panicked` that is dropped
 *    vanishes silently.
 * 4. The boundary that catches a panic reports it, exactly once, and hands
 *    back a `Vow<Outcome<T>>`. Once is per boundary, by
 *    identity: a vow's single throw keeps its identity, but a panic that is
 *    one of several thrown in the same `resolve` may be reported again,
 *    inside vow's `Panic (vow/DependentsThrew)`.
 * 5. After that, a panic is a value: `Outcome`'s `Panicked(payload)`, or a
 *    variant named `Panicked` with an `unknown` payload in an enum with its
 *    own terminal for it.
 * 6. Combinators pass `Panicked` through untouched: they never convert it to
 *    an error, swallow it, or report it again.
 * 7. Unwrapping a `Panicked` rethrows the same payload (`resumeUnwind`), so
 *    it isn't reported twice.
 * 8. No ambient or global runtime.
 *
 * @example
 * ```ts
 * import { definePanicRuntime, type PanicBoundary } from "@sekhmet/panic/mini";
 *
 * const runtime = definePanicRuntime();
 * const panics: PanicBoundary = runtime;
 * ```
 */
export type PanicBoundary = Pick<PanicRuntime, "catchUnwind" | "resumeUnwind">;

/**
 * The hook every runtime starts with, like Rust's default hook: it writes a
 * `panicked: …` report to `console.error`.
 *
 * For an `Error` payload (a {@linkcode Panic} included) the report is
 * `panicked: <name>: <message>` (`panicked: <name>` when the message is
 * empty), then the stack frames on the lines below. A foreign throw's wrapper
 * reads `panicked: Panic (Foreign): TypeError: …` over the thrown error's own
 * frames. A panic's cause that is an issue (from any copy of
 * `@sekhmet/issue`, recognized by its shape) is rendered with issue's
 * `render` right under the header, before the frames, so the report says
 * what went wrong before where: its `code: message`, hint, docs and chain of
 * causes, read once. The `code: message` line is left out when the
 * panic's message already starts with the issue's, as a panic raised with no
 * message of its own does. Any other cause that is an object with no stack of its own
 * (a typed cause, or a thrown object) is handed to the console after the
 * report. The header comes from the
 * payload itself, so it reads the same on every engine: V8 and Bun open a
 * stack with a header line of their own, which is dropped, while Firefox and
 * WebKit stacks hold only frames. Any other object is handed to the console
 * to format, and a primitive is printed as a string.
 *
 * @param info The unwind to report
 */
export const defaultPanicHook: PanicHook = ({ payload, stack }) => {
	if (stack !== undefined) {
		const unshown = unshownCauseOf(payload);
		const issue = unshown?.kind === "Issue" ? unshown.text : undefined;
		const report = `panicked: ${errorReport({ payload, stack, issue })}`;
		if (unshown === undefined || unshown.kind === "Issue") {
			console.error(report);
			return;
		}
		try {
			console.error(report, unshown.cause);
		} catch {
			// The console can't inspect a hostile object
			console.error(report);
		}
	} else if (isObjectLike(payload)) {
		console.error("panicked:", payload);
	} else {
		console.error(`panicked: ${String(payload)}`);
	}
};

/** An `Error` payload's header, read so that a Proxy trap cannot throw. */
function headerOf(
	payload: unknown,
): { header: string; message: string } | undefined {
	try {
		if (!(payload instanceof Error)) return undefined;
		const { name, message } = payload;
		return { header: message === "" ? name : `${name}: ${message}`, message };
	} catch {
		return undefined;
	}
}

/**
 * The `Error` report: the payload's own header, then its issue cause
 * rendered (the what before the where), then the stack frames. A payload
 * whose header can't be read keeps its stack whole, the issue after it.
 */
function errorReport({
	payload,
	stack,
	issue,
}: {
	readonly payload: unknown;
	readonly stack: string;
	readonly issue: string | undefined;
}): string {
	const header = headerOf(payload);
	const parts = block(() => {
		if (header === undefined) return [stack, issue];
		const frames = framesOf({ stack, message: header.message }).trimEnd();
		return [header.header, issue, frames];
	});

	return parts.filter((part) => part !== undefined && part !== "").join("\n");
}

/**
 * Creates an independent panic runtime. Create one at your program's entry
 * point and run the whole program inside it; the package keeps no global or
 * module-level state, so there is no default runtime.
 *
 * @returns A runtime whose hook starts as {@linkcode defaultPanicHook}
 *
 * @example
 * ```ts
 * import { definePanicRuntime, Panic, panic } from "@sekhmet/panic/mini";
 * import { Err, type Result } from "@sekhmet/enum/result/mini/core";
 * import { expectReady } from "@sekhmet/enum/poll/mini";
 * import { recover } from "@sekhmet/panic/outcome/mini";
 * import { poll } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const runtime = definePanicRuntime();
 * const log: string[] = [];
 * runtime.setHook(() => log.push("reported")); // stands in for a real reporter
 *
 * // Chain: take the previous hook and call it from the new one
 * const previous = runtime.takeHook();
 * let panics = 0;
 * runtime.setHook((info) => {
 *   panics++;
 *   previous(info);
 * });
 *
 * const main = (): Result<number, string> => panic({ message: "no port", cause: null });
 * const exit = expectReady(poll(runtime.catchUnwind(main)), "main is sync");
 * // The handler turns the panic into the app's own error
 * const result = recover(exit, (payload) => {
 *   return Err(payload instanceof Panic ? payload.message : "unknown failure");
 * });
 *
 * assertEquals(result, Err("no port"));
 * assertEquals([panics, log], [1, ["reported"]]);
 * ```
 */
export function definePanicRuntime(): PanicRuntime {
	let hook: PanicHook = defaultPanicHook;
	// The panics this runtime has reported or resumed
	const reported = new WeakSet<Panic<unknown>>();
	// Each foreign object's wrapper; a WeakMap entry keeps neither alive
	const wrappers = new WeakMap<object, Panic<unknown>>();

	const toPanic = (thrown: unknown): Panic<unknown> => {
		if (!isObjectLike(thrown)) return asPanic({ thrown });
		const known = wrappers.get(thrown);
		if (known !== undefined) return known;
		const panic = asPanic({ thrown });
		if (panic === thrown) return panic;
		// Reading `thrown` may run a getter that threw it to this runtime
		const wrapper = wrappers.get(thrown) ?? panic;
		wrappers.set(thrown, wrapper);

		return wrapper;
	};

	const report = (payload: Panic<unknown>): void => {
		if (reported.has(payload)) return;
		reported.add(payload);

		const info: PanicHookInfo = { payload, stack: stackOf(payload) };
		try {
			hook(info);
		} catch (thrown: unknown) {
			raiseHookFailure({ payload, thrown });
		}
	};

	return {
		catchUnwind: <T>(fn: () => T | PromiseLike<T>): Vow<Outcome<T>> => {
			let then: Then<T>;
			try {
				// Reading `then` runs user code too (a getter, a Proxy trap)
				const returned = classify(fn());
				if (returned.kind === "Value") return resolved(Ok(returned.value));
				then = returned.then;
			} catch (thrown: unknown) {
				const payload = toPanic(thrown);
				report(payload);
				return resolved(Panicked(payload));
			}

			const { vow, resolve } = vowWithResolver<Outcome<T>>();
			adopt({
				then,
				toPanic,
				report,
				// A dependent that throws is a panic with no caller: report it
				settle: (outcome) => {
					try {
						resolve(outcome);
					} catch (thrown: unknown) {
						report(toPanic(thrown));
					}
				},
			});
			return vow;
		},
		resumeUnwind: (payload: unknown): never => {
			const resumed = toPanic(payload);
			reported.add(resumed);
			throw resumed;
		},
		setHook: (next: PanicHook): void => {
			hook = next;
		},
		takeHook: (): PanicHook => {
			const taken = hook;
			hook = defaultPanicHook;
			return taken;
		},
	};
}

/** The code of the issue that causes a hook failure's panic. */
const HOOK_FAILURE_CODE = "panic/HookFailure";

/**
 * The {@linkcode HookFailureInfo} of the `Panic (panic/HookFailure)` a
 * boundary throws when its hook throws: `Some` of it when `thrown` is that
 * panic, and `None` for anything else. Use it to read what the hook was
 * reporting and what it threw, without a cast.
 *
 * It recognizes the panic by its cause: a `Panic` (from any copy of the
 * class) whose cause is an issue (from any copy of `@sekhmet/issue`) with the
 * code `panic/HookFailure` and a value holding `payload` and `thrown`.
 * So a hook failure thrown by another copy of this package is one, and so is
 * a `Panic` built by hand that way. It reads the cause once, and never
 * throws: a cause whose reads throw makes it `None`.
 *
 * Mini hands out a mini `Option`; the root's `hookFailureInfo` the main one.
 *
 * @param thrown Any caught value
 * @returns `Some` of the hook failure's info if `thrown` is a panic caused by
 *   a hook failure, otherwise `None`
 *
 * @example
 * ```ts
 * import { definePanicRuntime, hookFailureInfo, panic } from "@sekhmet/panic/mini";
 * import { expect } from "@sekhmet/enum/option/mini";
 * import { expectReady } from "@sekhmet/enum/poll/mini";
 * import { unwrapPanicked } from "@sekhmet/panic/outcome/mini";
 * import { poll } from "@sekhmet/vow/mini";
 * import { assertEquals } from "@std/assert";
 *
 * const outer = definePanicRuntime();
 * outer.setHook(() => {}); // keep the example quiet
 * const inner = definePanicRuntime();
 * inner.setHook(() => {
 *   throw new Error("reporter offline");
 * });
 *
 * // The inner hook throws, so the inner boundary throws a hook failure
 * const caught = outer.catchUnwind(() => {
 *   return inner.catchUnwind(() => panic({ message: "bad state", cause: null }));
 * });
 * const payload = unwrapPanicked(expectReady(poll(caught), "sync work"));
 * const info = expect(hookFailureInfo(payload), "a hook failure");
 *
 * assertEquals(String(info.thrown), "Error: reporter offline");
 * ```
 */
export function hookFailureInfo(thrown: unknown): Option<HookFailureInfo> {
	// `instanceof Panic` never throws, and accepts every copy's panics
	if (!(thrown instanceof Panic)) return None();

	try {
		const cause = readIssue(thrown.cause);
		if (cause === undefined || code(cause) !== HOOK_FAILURE_CODE) {
			return None();
		}
		const failure = value(cause);

		return isHookFailureInfo(failure) ? Some(failure) : None();
	} catch {
		// The `cause` getter, or a Proxy's `has` trap, threw
		return None();
	}
}

/** Whether `value` holds `payload` and `thrown`; a Proxy's `has` trap may throw. */
function isHookFailureInfo(value: unknown): value is HookFailureInfo {
	return isObjectLike(value) && "payload" in value && "thrown" in value;
}

/**
 * Throws the panic a boundary throws when its hook throws. The issue's
 * message is stable wording; the panic's names both values, so a report
 * shows them, and `describeThrown` never throws, whatever either is.
 */
function raiseHookFailure(failure: HookFailureInfo): never {
	const thrown = describeThrown(failure.thrown);
	const payload = describeThrown(failure.payload);
	const hookFailure: Issue<HookFailureInfo> = issue({
		value: failure,
		code: HOOK_FAILURE_CODE,
		message: "The panic hook threw while reporting a panic.",
	});

	return raiseToPanic(hookFailure, {
		message: `The panic hook threw ${thrown} while reporting ${payload}.`,
	});
}

/**
 * Adopts `thenable` as `await` does: it calls `then` once, follows a
 * thenable it fulfills with, and heeds only the first callback of each. A
 * rejection, or a `then` that throws, is wrapped if it is foreign, reported,
 * and settled as `Panicked`. If the hook throws, the vow still settles, then the `Panic (panic/HookFailure)`
 * escapes the callback, as an unhandled rejection in a promise's. When the
 * callback ran inside `then` itself (a thenable that rejects at once, or a
 * `then` that throws), it escapes `catchUnwind`, as sync work's does.
 */
function adopt<T>({
	then,
	settle,
	toPanic,
	report,
}: {
	readonly then: Then<T>;
	readonly settle: (outcome: Outcome<T>) => void;
	readonly toPanic: (thrown: unknown) => Panic<unknown>;
	readonly report: (payload: Panic<unknown>) => void;
}): void {
	const fail = (reason: unknown): void => {
		const payload = toPanic(reason);
		let doubleFault: { readonly thrown: unknown } | undefined;
		try {
			report(payload);
		} catch (thrown: unknown) {
			doubleFault = { thrown };
		}
		// The payload's own failure came first, so it wins over a dependent's
		try {
			settle(Panicked(payload));
		} catch (later: unknown) {
			doubleFault ??= { thrown: later };
		}
		if (doubleFault !== undefined) throw doubleFault.thrown;
	};
	const follow = (next: Then<T>): void => {
		let called = false;
		const fulfill = (value: T): void => {
			if (called) return;
			called = true;
			let nested: Returned<T>;
			try {
				nested = classify(value);
			} catch (payload: unknown) {
				fail(payload);
				return;
			}
			if (nested.kind === "Value") {
				settle(Ok(nested.value));
			} else {
				follow(nested.then);
			}
		};
		const reject = (payload: unknown): void => {
			if (called) return;
			called = true;
			fail(payload);
		};
		// A throw out of our own callbacks (a double fault) is never `then`'s
		let escaped: { readonly thrown: unknown } | undefined;
		const own = <A>(callback: (arg: A) => void): ((arg: A) => void) => {
			return (arg) => {
				try {
					callback(arg);
				} catch (thrown: unknown) {
					escaped ??= { thrown };
					throw thrown;
				}
			};
		};
		try {
			next(own(fulfill), own(reject));
		} catch (payload: unknown) {
			if (escaped !== undefined) throw escaped.thrown;
			reject(payload);
		}
	};
	follow(then);
}

/** A thenable's `then`, read once and bound to it. */
type Then<T> = (
	onFulfilled: (value: T) => void,
	onRejected: (reason: unknown) => void,
) => void;

/** What work returned: a plain value, or a thenable to adopt. */
type Returned<T> =
	| { readonly kind: "Value"; readonly value: T }
	| { readonly kind: "Thenable"; readonly then: Then<T> };
// {}

/**
 * Tells a thenable from a plain value as `await` does: it reads `then` once
 * and, if it is callable, keeps it bound to the value, so adopting the
 * thenable never reads it again.
 */
function classify<T>(value: T | PromiseLike<T>): Returned<T> {
	let then: Then<T> = () => {};
	const isThenable = (
		candidate: T | PromiseLike<T>,
	): candidate is PromiseLike<T> => {
		if (!isObjectLike(candidate)) return false;
		const read: unknown = Reflect.get(candidate, "then");
		if (typeof read !== "function") return false;
		then = (onFulfilled, onRejected) => {
			Reflect.apply(read, candidate, [onFulfilled, onRejected]);
		};
		return true;
	};
	if (!isThenable(value)) return { kind: "Value", value };
	return { kind: "Thenable", then };
}
