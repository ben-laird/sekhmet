/**
 * A reach walk: what a caller can get to from the values a package hands out,
 * by the routes {@linkcode reach} lists, which cover the usual ways a value
 * leaks but not every one (its blind spots are listed there too). A package's
 * test walks from its public values and asserts that none of its intrinsics
 * is among what was reached or handed to a probe (see `.claude/skills/patterns/reference.md`,
 * "Access tiers").
 *
 * It runs on every compat runtime: it uses only the language's own
 * reflection, never a runtime's inspector.
 *
 * @module
 */

// Read once, so a walked value that patches it can't skip a promise's handler.
const { then } = Promise.prototype;

/** What a reach walk found, each value with the first route that got to it. */
export interface Reach {
	/**
	 * Every object, function and symbol reached, the roots included, each with
	 * the route that first reached it (`receiver.[Symbol(…)].observe()`).
	 */
	readonly reached: ReadonlyMap<unknown, string>;
	/**
	 * Every argument a package handed to a probe, each with the route of the
	 * call (`sink.subscribe(probe).into.addSource#0`). Each is reached too.
	 */
	readonly handed: ReadonlyMap<unknown, string>;
	/**
	 * Whether the walk stopped at its budget with values left to visit. A
	 * test that relies on a walk asserts this is `false`.
	 */
	readonly exhausted: boolean;
}

/** Where a reach walk starts, and how far it goes. */
export interface ReachParams {
	/**
	 * Where the walk starts: each root named for the routes it begins, and
	 * made by a factory. The walk calls the factory again before every call it
	 * makes on that root's values, so a call that tears an instance down
	 * (`close`, `dispose`) hides nothing from the calls after it. A factory can
	 * record each instance's intrinsics for the test to check against.
	 */
	readonly roots: Readonly<Record<string, () => unknown>>;
	/**
	 * How many calls deep the walk goes: a value a function returned counts
	 * one call, and so does what that value's functions return. Defaults to 2.
	 */
	readonly calls?: number;
	/** How many values the walk visits before it stops. Defaults to 10,000. */
	readonly budget?: number;
	/** How many items the walk takes from each iterable. Defaults to 100. */
	readonly iterations?: number;
}

/** The default depth of calls, enough to reach a factory's product's methods. */
const DEFAULT_CALLS = 2;

/** The default number of values a walk visits. */
const DEFAULT_BUDGET = 10_000;

/** The default number of items taken from an iterable, enough for a test's. */
const DEFAULT_ITERATIONS = 100;

/** Keys a probe Proxy answers with `undefined`: it is no thenable or primitive. */
const INERT_KEYS: ReadonlySet<PropertyKey> = new Set<PropertyKey>([
	"then",
	Symbol.toPrimitive,
	Symbol.iterator,
	Symbol.asyncIterator,
	"toJSON",
]);

/**
 * Walks everything reachable from the roots, and reports every value reached
 * and every argument handed to a probe.
 *
 * From each object or function it follows:
 *
 * - every own key, `Reflect.ownKeys` (strings, symbols, non-enumerable ones):
 *   the key itself when it is a symbol, a data property's value, a getter's
 *   result (a call deeper) and a setter called with a probe. A struct's
 *   params sit under the struct key and an enum's variant tuple in them, so
 *   both are walked;
 * - its prototypes, up to but not including the language's built-in ones
 *   (`Object.prototype`, `Function.prototype`, `Error.prototype`, …);
 * - the items of an iterable, up to `iterations` of them: a `Map`'s entries,
 *   a `Set`'s values, an array's, a generator's, any `Symbol.iterator`'s;
 * - each function, called with no arguments, then once with each kind of
 *   probe as its first three arguments, and constructed with each of those
 *   argument lists, so a reachable constructor shows what it mints: a recording function, and a
 *   recording Proxy whose every property is another probe. A method is
 *   called on its holder, once per argument list and never again bare, and
 *   each call runs on a fresh instance: the walk rebuilds the holder from its
 *   root's factory along the route that reached it. What a call returns or
 *   throws is walked a call deeper.
 *
 * It never awaits: a promise is walked as an object and given a handler, so
 * no rejection it provokes goes unhandled, but what it settles with is
 * reached only by {@linkcode reachSettled}. Calling functions has their side
 * effects, so walk values made for the test.
 *
 * What it can't see, so a green walk doesn't prove:
 *
 * - a function that hands something out only for particular arguments
 *   (`get("kernel")`): it is called with no arguments and with probes only;
 * - anything more than `calls` calls deep;
 * - an async iterable's items, a `WeakMap`'s or `WeakSet`'s contents, and
 *   what sits in `#private` fields or closures (which is the point of them);
 * - what a promise settles with, except through {@linkcode reachSettled}.
 *
 * @param params The roots, and how far to walk
 * @returns What was reached and handed to probes
 *
 * @example
 * ```ts ignore
 * const walk = reach({
 * 	roots: { receiver: () => channel().receiver, sender: () => channel().sender },
 * });
 *
 * assertFalse(walk.exhausted, "the walk should finish within its budget");
 * assertFalse(walk.reached.has(kernel), "no route should reach the kernel");
 * assertFalse(walk.handed.has(kernel), "no probe should be handed the kernel");
 * ```
 */
export function reach(params: ReachParams): Reach {
	const walk = walker(params);
	walk.drain();
	return walk.report();
}

/**
 * {@linkcode reach}, then the values the promises it reached settle with: it
 * waits a macrotask after each walk, walks what settled meanwhile, and stops
 * when nothing more settles. A promise still pending then is not followed.
 *
 * @param params The roots, and how far to walk
 * @returns What was reached and handed to probes, settled values included
 */
export async function reachSettled(params: ReachParams): Promise<Reach> {
	const walk = walker(params);
	walk.drain();
	await nextMacrotask();
	while (walk.absorbSettled()) {
		walk.drain();
		await nextMacrotask();
	}
	return walk.report();
}

/** One walk in progress: drain its queue, take in what settled, report. */
interface Walker {
	/** Walks the queue until it is empty or the budget is spent. */
	readonly drain: () => void;
	/** Queues what promises settled with since the last call; whether any did. */
	readonly absorbSettled: () => boolean;
	/** What the walk has found so far. */
	readonly report: () => Reach;
}

/** Starts a walk from the roots, with nothing walked yet. */
function walker({
	roots,
	calls = DEFAULT_CALLS,
	budget = DEFAULT_BUDGET,
	iterations = DEFAULT_ITERATIONS,
}: ReachParams): Walker {
	const reached = new Map<unknown, string>();
	const handed = new Map<unknown, string>();
	const queue: Visit[] = [];
	const builtIns = builtInPrototypes();

	const enqueue = (visit: Visit): void => {
		if (!isReference(visit.value) || reached.has(visit.value)) {
			return;
		}
		if (visit.value === globalThis || builtIns.has(visit.value)) {
			return;
		}
		reached.set(visit.value, visit.route);
		// A symbol has nothing to walk; only an object or function is queued
		if (isObjectLike(visit.value)) {
			queue.push(visit);
			handleSettlement(visit);
		}
	};

	const settled: Visit[] = [];

	// Every promise reached gets a handler at once, so a rejection the walk
	// provoked is never unhandled, even one past the budget.
	const handleSettlement = ({ value, route, depth }: Visit): void => {
		attempt(() => {
			return Reflect.apply(then, value, [
				(result: unknown) => {
					settled.push({ value: result, route: `${route}<settled>`, depth });
				},
				(reason: unknown) => {
					settled.push({ value: reason, route: `${route}<rejected>`, depth });
				},
			]);
		});
	};

	const probes = (route: string, depth: number): readonly unknown[] => {
		const record = (args: readonly unknown[], at: string): undefined => {
			args.forEach((arg, index) => {
				const argRoute = `${at}#${index}`;
				if (!handed.has(arg)) {
					handed.set(arg, argRoute);
				}
				enqueue({ value: arg, route: argRoute, depth: depth + 1 });
			});
			return undefined;
		};
		const probeFunction = (at: string): ((...args: unknown[]) => undefined) => {
			return (...args) => {
				return record(args, at);
			};
		};
		const probeProxy = (at: string): unknown => {
			return new Proxy(probeFunction(at), {
				get: (_target, key) => {
					if (INERT_KEYS.has(key)) {
						return undefined;
					}
					return probeProxy(`${at}.${describeKey(key)}`);
				},
				apply: (_target, _self, args) => {
					return record(args, at);
				},
				construct: (target, args) => {
					record(args, `new ${at}`);
					return target;
				},
			});
		};
		return [probeFunction(`${route}(probe)`), probeProxy(`${route}(proxy)`)];
	};

	for (const [name, make] of Object.entries(roots)) {
		enqueue({ value: make(), route: name, depth: 0, rebuild: make });
	}

	// The queue grows at its end and is read from `next`, never shifted
	let next = 0;
	return {
		drain: () => {
			while (next < queue.length && next < budget) {
				const visit = queue[next];
				next += 1;
				if (visit !== undefined) {
					walkOne({ visit, enqueue, probes, builtIns, calls, iterations });
				}
			}
		},
		absorbSettled: () => {
			const arrived = settled.splice(0);
			for (const visit of arrived) {
				enqueue(visit);
			}
			return arrived.length > 0;
		},
		report: () => {
			return { reached, handed, exhausted: next < queue.length };
		},
	};
}

/** Resolves after the next macrotask, once settled promises' handlers ran. */
function nextMacrotask(): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(resolve, 0);
	});
}

/** One value waiting to be walked, with its route and how many calls made it. */
interface Visit {
	readonly value: unknown;
	readonly route: string;
	readonly depth: number;
	/**
	 * Makes the value afresh from its root's factory, along its route; absent
	 * for a value no route rebuilds (one handed to a probe), which is reused.
	 */
	readonly rebuild?: () => unknown;
	/** Whether it is a method, called on its holder rather than bare. */
	readonly asMethod?: boolean;
}

/** The value `levels` prototypes up from `value`, or `undefined`. */
function up(value: unknown, levels: number): object | undefined {
	let current: unknown = value;
	for (let level = 0; level < levels; level += 1) {
		current = isObjectLike(current)
			? attempt(() => Reflect.getPrototypeOf(current ?? {}))
			: undefined;
	}
	return isObjectLike(current) ? current : undefined;
}

/** An own property's descriptor, or `undefined` for a missing holder or key. */
function describe(
	holder: object | undefined,
	key: PropertyKey,
): PropertyDescriptor | undefined {
	if (holder === undefined) {
		return undefined;
	}
	return attempt(() => Reflect.getOwnPropertyDescriptor(holder, key));
}

/** Calls a function, if it is one; a rebuilt route may not lead to one. */
function invoke({
	fn,
	self,
	args,
}: {
	readonly fn: unknown;
	readonly self: unknown;
	readonly args: readonly unknown[];
}): unknown {
	return typeof fn === "function" ? Reflect.apply(fn, self, args) : undefined;
}

/** Walks one value's keys, prototypes and, while calls remain, its calls. */
function walkOne({
	visit,
	enqueue,
	probes,
	builtIns,
	calls,
	iterations,
}: {
	readonly visit: Visit;
	readonly enqueue: (visit: Visit) => void;
	readonly probes: (route: string, depth: number) => readonly unknown[];
	readonly builtIns: ReadonlySet<unknown>;
	readonly calls: number;
	readonly iterations: number;
}): void {
	const { value, route, depth } = visit;
	if (!isObjectLike(value)) {
		return;
	}
	const rebuild = visit.rebuild ?? (() => value);

	let holder: object | null = value;
	let holderRoute = route;
	let level = 0;
	while (holder !== null && !builtIns.has(holder)) {
		const at = level;
		// The holder `at` prototypes up, rebuilt from a fresh instance
		const freshHolder = (): { self: unknown; holder: object | undefined } => {
			const self = rebuild();
			return { self, holder: up(self, at) };
		};
		for (const key of attempt(() => Reflect.ownKeys(holder ?? {})) ?? []) {
			const keyRoute = `${holderRoute}.${describeKey(key)}`;
			enqueue({ value: key, route: `${keyRoute}<key>`, depth });
			const descriptor = attempt(() => {
				return Reflect.getOwnPropertyDescriptor(holder ?? {}, key);
			});
			if (descriptor === undefined) {
				continue;
			}
			if ("value" in descriptor) {
				const isMethod = typeof descriptor.value === "function";
				enqueue({
					value: descriptor.value,
					route: keyRoute,
					depth,
					rebuild: () => describe(freshHolder().holder, key)?.value,
					asMethod: isMethod,
				});
				if (isMethod && depth < calls) {
					callWith({
						call: (args) => {
							const fresh = freshHolder();
							const fn = describe(fresh.holder, key)?.value;
							return invoke({ fn, self: fresh.self, args });
						},
						construct: (args) => {
							const fn = describe(freshHolder().holder, key)?.value;
							return build({ fn, args });
						},
						route: keyRoute,
						depth,
						enqueue,
						probes,
					});
				}
				continue;
			}
			if (descriptor.get !== undefined) {
				enqueue({ value: descriptor.get, route: `${keyRoute}<get>`, depth });
				if (depth < calls) {
					settle({
						run: () => {
							const fresh = freshHolder();
							const fn = describe(fresh.holder, key)?.get;
							return invoke({ fn, self: fresh.self, args: [] });
						},
						route: keyRoute,
						depth: depth + 1,
						enqueue,
					});
				}
			}
			if (descriptor.set !== undefined && depth < calls) {
				enqueue({ value: descriptor.set, route: `${keyRoute}<set>`, depth });
				for (const probe of probes(`${keyRoute}<set>`, depth)) {
					settle({
						run: () => {
							const fresh = freshHolder();
							const fn = describe(fresh.holder, key)?.set;
							return invoke({ fn, self: fresh.self, args: [probe] });
						},
						route: `${keyRoute}<set>`,
						depth,
						enqueue,
					});
				}
			}
		}
		holder = attempt(() => Reflect.getPrototypeOf(holder ?? {})) ?? null;
		holderRoute = `${holderRoute}.<prototype>`;
		level += 1;
		if (holder !== null && !builtIns.has(holder)) {
			const next = level;
			enqueue({
				value: holder,
				route: holderRoute,
				depth,
				rebuild: () => up(rebuild(), next),
			});
		}
	}

	iterate({ iterable: value, limit: iterations }).forEach((item, index) => {
		enqueue({ value: item, route: `${route}<item ${index}>`, depth });
	});

	// A method was called on its holder already; only a bare function is
	// called here
	if (typeof value === "function" && visit.asMethod !== true && depth < calls) {
		callWith({
			call: (args) => invoke({ fn: rebuild(), self: undefined, args }),
			construct: (args) => build({ fn: rebuild(), args }),
			route,
			depth,
			enqueue,
			probes,
		});
	}
}

/**
 * Calls a function with no arguments, then once with each kind of probe in
 * its first three places, and constructs it with each of those argument lists
 * too, walking what each gives: a constructor reached is a way to mint a
 * value, which a package's test must see.
 */
function callWith({
	call,
	construct,
	route,
	depth,
	enqueue,
	probes,
}: {
	readonly call: (args: readonly unknown[]) => unknown;
	readonly construct: (args: readonly unknown[]) => unknown;
	readonly route: string;
	readonly depth: number;
	readonly enqueue: (visit: Visit) => void;
	readonly probes: (route: string, depth: number) => readonly unknown[];
}): void {
	settle({
		run: () => call([]),
		route: `${route}()`,
		depth: depth + 1,
		enqueue,
	});
	for (const probe of probes(route, depth)) {
		settle({
			run: () => call([probe, probe, probe]),
			route: `${route}(probes)`,
			depth: depth + 1,
			enqueue,
		});
	}
	settle({
		run: () => construct([]),
		route: `new ${route}()`,
		depth: depth + 1,
		enqueue,
	});
	for (const probe of probes(`new ${route}`, depth)) {
		settle({
			run: () => construct([probe, probe, probe]),
			route: `new ${route}(probes)`,
			depth: depth + 1,
			enqueue,
		});
	}
}

/**
 * Constructs a function, if it is one; the engine throws for one that isn't
 * a constructor (an arrow function, a method), which the caller walks.
 */
function build({
	fn,
	args,
}: {
	readonly fn: unknown;
	readonly args: readonly unknown[];
}): unknown {
	return typeof fn === "function" ? Reflect.construct(fn, args) : undefined;
}

/** Runs one call, walking what it returns or, if it throws, what it threw. */
function settle({
	run,
	route,
	depth,
	enqueue,
}: {
	readonly run: () => unknown;
	readonly route: string;
	readonly depth: number;
	readonly enqueue: (visit: Visit) => void;
}): void {
	try {
		enqueue({ value: run(), route, depth, rebuild: run });
	} catch (thrown: unknown) {
		// A throw can carry a capability as surely as a return can.
		enqueue({
			value: thrown,
			route: `${route}<threw>`,
			depth,
			rebuild: () => {
				try {
					run();
					return undefined;
				} catch (again: unknown) {
					return again;
				}
			},
		});
	}
}

/**
 * The first `limit` items of an iterable, through its own `Symbol.iterator`;
 * none for anything that isn't one, or whose iteration throws.
 */
function iterate({
	iterable,
	limit,
}: {
	readonly iterable: object;
	readonly limit: number;
}): readonly unknown[] {
	const items: unknown[] = [];
	const method = attempt(() => Reflect.get(iterable, Symbol.iterator));
	if (typeof method !== "function") {
		return items;
	}
	const iterator: unknown = attempt(() => Reflect.apply(method, iterable, []));
	if (!isObjectLike(iterator)) {
		return items;
	}
	const step = attempt(() => Reflect.get(iterator, "next"));
	while (typeof step === "function" && items.length < limit) {
		const result: unknown = attempt(() => Reflect.apply(step, iterator, []));
		if (!isObjectLike(result) || Reflect.get(result, "done") === true) {
			break;
		}
		items.push(Reflect.get(result, "value"));
	}
	return items;
}

/** Runs a reflective step that a Proxy may refuse, as `undefined` if it does. */
function attempt<T>(step: () => T): T | undefined {
	try {
		return step();
	} catch {
		return undefined;
	}
}

/** Whether a value has an identity: an object, a function or a symbol. */
function isReference(value: unknown): boolean {
	return isObjectLike(value) || typeof value === "symbol";
}

/** Whether a value is an object or a function. */
function isObjectLike(value: unknown): value is object {
	return (
		(typeof value === "object" && value !== null) || typeof value === "function"
	);
}

/** A key as a route segment: a string as is, a symbol as `[Symbol(name)]`. */
function describeKey(key: PropertyKey): string {
	return typeof key === "symbol" ? `[${key.toString()}]` : String(key);
}

/** The language's built-in prototypes, where a walk up a prototype stops. */
function builtInPrototypes(): ReadonlySet<unknown> {
	const generator = function* () {};
	const asyncGenerator = async function* () {};
	const asyncFunction = async () => {};
	const arrayIterator = Reflect.getPrototypeOf([][Symbol.iterator]());
	const typedArray = Reflect.getPrototypeOf(Int8Array.prototype);
	// Built-ins a runtime may lack are looked up on globalThis, not named
	const optional = [
		"AggregateError",
		"WeakRef",
		"FinalizationRegistry",
		"SharedArrayBuffer",
		"BigInt64Array",
		"BigUint64Array",
		"Float16Array",
	].map((name) =>
		attempt(() => Reflect.get(Reflect.get(globalThis, name), "prototype")),
	);
	return new Set<unknown>([
		...optional,
		TypeError.prototype,
		RangeError.prototype,
		SyntaxError.prototype,
		ReferenceError.prototype,
		EvalError.prototype,
		URIError.prototype,
		ArrayBuffer.prototype,
		DataView.prototype,
		typedArray,
		Int8Array.prototype,
		Uint8Array.prototype,
		Uint8ClampedArray.prototype,
		Int16Array.prototype,
		Uint16Array.prototype,
		Int32Array.prototype,
		Uint32Array.prototype,
		Float32Array.prototype,
		Float64Array.prototype,
		Reflect.getPrototypeOf(new Map().entries()),
		Reflect.getPrototypeOf(new Set().values()),
		Reflect.getPrototypeOf(""[Symbol.iterator]()),
		Object.prototype,
		Function.prototype,
		Array.prototype,
		Error.prototype,
		Promise.prototype,
		Map.prototype,
		Set.prototype,
		WeakMap.prototype,
		WeakSet.prototype,
		Date.prototype,
		RegExp.prototype,
		String.prototype,
		Number.prototype,
		Boolean.prototype,
		Symbol.prototype,
		Reflect.getPrototypeOf(asyncFunction),
		Reflect.getPrototypeOf(generator),
		Reflect.getPrototypeOf(asyncGenerator),
		Reflect.getPrototypeOf(generator.prototype),
		arrayIterator,
		arrayIterator === null ? null : Reflect.getPrototypeOf(arrayIterator),
	]);
}
