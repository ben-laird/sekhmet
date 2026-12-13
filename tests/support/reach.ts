/**
 * A reach walk: everything a caller can get to from the values a package
 * hands out, by any route reflection allows. A package's test walks from its
 * public values and asserts that none of its intrinsics is among what was
 * reached or handed to a probe (see `.claude/patterns.md`, "Access tiers").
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
	/** The values to start from, each named for the routes it begins. */
	readonly roots: Readonly<Record<string, unknown>>;
	/**
	 * How many calls deep the walk goes: a value a function returned counts
	 * one call, and so does what that value's functions return. Defaults to 2.
	 */
	readonly calls?: number;
	/** How many values the walk visits before it stops. Defaults to 10,000. */
	readonly budget?: number;
}

/** The default depth of calls, enough to reach a factory's product's methods. */
const DEFAULT_CALLS = 2;

/** The default number of values a walk visits. */
const DEFAULT_BUDGET = 10_000;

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
 *   (`Object.prototype`, `Function.prototype`, …);
 * - each function, called on its holder with no arguments, then once with
 *   each kind of probe as its first three arguments: a recording function,
 *   and a recording Proxy whose every property is another probe. What it
 *   returns or throws is walked a call deeper.
 *
 * It never awaits: a promise is walked as an object and given a handler, so
 * no rejection it provokes goes unhandled, but what it settles with is
 * reached only by {@linkcode reachSettled}. Calling functions has their side
 * effects, so walk values made for the test.
 *
 * @param params The roots, and how far to walk
 * @returns What was reached and handed to probes
 *
 * @example
 * ```ts ignore
 * const walk = reach({ roots: { receiver, sender } });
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
		queue.push(visit);
		handleSettlement(visit);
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

	for (const [name, value] of Object.entries(roots)) {
		enqueue({ value, route: name, depth: 0 });
	}

	let visited = 0;
	return {
		drain: () => {
			while (queue.length > 0 && visited < budget) {
				const visit = queue.shift();
				if (visit === undefined || typeof visit.value === "symbol") {
					continue;
				}
				visited += 1;
				walkOne({ visit, enqueue, probes, builtIns, calls });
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
			return { reached, handed, exhausted: queue.length > 0 };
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
}

/** Walks one value's keys, prototypes and, while calls remain, its calls. */
function walkOne({
	visit,
	enqueue,
	probes,
	builtIns,
	calls,
}: {
	readonly visit: Visit;
	readonly enqueue: (visit: Visit) => void;
	readonly probes: (route: string, depth: number) => readonly unknown[];
	readonly builtIns: ReadonlySet<unknown>;
	readonly calls: number;
}): void {
	const { value, route, depth } = visit;
	if (!isObjectLike(value)) {
		return;
	}

	let holder: object | null = value;
	let holderRoute = route;
	while (holder !== null && !builtIns.has(holder)) {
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
				enqueue({ value: descriptor.value, route: keyRoute, depth });
				if (typeof descriptor.value === "function" && depth < calls) {
					const method = descriptor.value;
					callWith({
						call: (args) => Reflect.apply(method, value, args),
						route: keyRoute,
						depth,
						enqueue,
						probes,
					});
				}
				continue;
			}
			if (descriptor.get !== undefined) {
				const getter = descriptor.get;
				enqueue({ value: getter, route: `${keyRoute}<get>`, depth });
				if (depth < calls) {
					settle({
						run: () => Reflect.apply(getter, value, []),
						route: keyRoute,
						depth: depth + 1,
						enqueue,
					});
				}
			}
			if (descriptor.set !== undefined && depth < calls) {
				const setter = descriptor.set;
				enqueue({ value: setter, route: `${keyRoute}<set>`, depth });
				for (const probe of probes(`${keyRoute}<set>`, depth)) {
					settle({
						run: () => Reflect.apply(setter, value, [probe]),
						route: `${keyRoute}<set>`,
						depth,
						enqueue,
					});
				}
			}
		}
		holder = attempt(() => Reflect.getPrototypeOf(holder ?? {})) ?? null;
		holderRoute = `${holderRoute}.<prototype>`;
		if (holder !== null && !builtIns.has(holder)) {
			enqueue({ value: holder, route: holderRoute, depth });
		}
	}

	if (typeof value === "function" && depth < calls) {
		const fn = value;
		callWith({
			call: (args) => Reflect.apply(fn, undefined, args),
			route,
			depth,
			enqueue,
			probes,
		});
	}
}

/**
 * Calls a function with no arguments, then once with each kind of probe in
 * its first three places, walking what each call gives.
 */
function callWith({
	call,
	route,
	depth,
	enqueue,
	probes,
}: {
	readonly call: (args: readonly unknown[]) => unknown;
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
		enqueue({ value: run(), route, depth });
	} catch (thrown: unknown) {
		// A throw can carry a capability as surely as a return can.
		enqueue({ value: thrown, route: `${route}<threw>`, depth });
	}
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
	return new Set<unknown>([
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
