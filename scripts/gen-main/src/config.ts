/**
 * The declarative description of each generated main entrypoint.
 *
 * @module
 */

/** Another feature's main class that a return type is converted to. */
export interface WrapTarget {
	/** The mini type's name (e.g. `Option`). */
	readonly type: string;
	/** The main module exporting the class, relative to the generated file. */
	readonly from: string;
	/**
	 * The main method mapping each of the type's type arguments, by position
	 * (e.g. `["map", "mapErr"]` for `Result<T, E>`); used to convert a wrap
	 * target nested in a type argument.
	 */
	readonly mappers?: readonly (string | undefined)[];
	/**
	 * Whether the class has a `fromMiniView` static (its feature sets
	 * {@linkcode ClassFeature.views}), so a returned intersection with a
	 * view (`Schema<I, O, E> & ObjectView<S>`) converts through it.
	 */
	readonly views?: boolean;
}

/** Names main's examples import from another feature's main entrypoint. */
export interface MainImport {
	/** The main entrypoint (e.g. `@sekhmet/nun/ending`); its mini is `…/mini`. */
	readonly entrypoint: string;
	/** The names to import from main (e.g. `Done`, `Closed`). */
	readonly names: readonly string[];
}

/**
 * A type that a type parameter's default names as its main class: main
 * hands out values whose type argument is the main class, so a default
 * written in main (`Signal<T>`) should mean it too.
 */
export interface MainDefault {
	/** The mini type's name, as the default names it (e.g. `Ending`). */
	readonly type: string;
	/** The module exporting the main class, as the generated file imports it. */
	readonly from: string;
}

/**
 * How a primary class carries views: own properties holding the children
 * a value was built from (`Schema<I, O, E> & ObjectView<S>`). With it, main
 * gets a `fromMiniView` static that copies a mini value's own properties
 * onto a main one, returned intersections naming the primary convert
 * through it, and two more receiver forms keep the receiver's exact type,
 * rendered `this`: `self: S & Primary<A, B, C>` with
 * `S extends Primary<A, B, C>`, and `self: S` with `S extends` the `any`
 * alias. An options type's extra type parameter constrained to
 * `Primary<A, B, C>` (what a field method's receiver fills) is `this` too.
 */
export interface Views {
	/** The mini alias every value of the primary is assignable to (`AnySchema`). */
	readonly any: string;
	/**
	 * The code of the issue `fromMiniView` panics with when it is given an
	 * instance of a subclass (`schema/SubclassView`)
	 */
	readonly subclassCode: string;
}

/** What every generated feature declares, with or without a primary class. */
export interface FeatureBase {
	/** The public entrypoint the main module backs (e.g. `@sekhmet/enum/option`). */
	readonly entrypoint: string;
	/** The mini barrel, relative to the repository root. */
	readonly mini: string;
	/** The generated main module, relative to the repository root. */
	readonly output: string;
	/** Other features' main classes that top-level return types convert to. */
	readonly wraps?: readonly WrapTarget[];
	/** Curried mini functions whose method takes the returned function's parameters. */
	readonly uncurry?: readonly string[];
	/** Mini exports left out of main (e.g. names that clash in a kitchen-sink barrel). */
	readonly omit?: readonly string[];
	/**
	 * Omitted mini exports whose main form another entrypoint exports, by
	 * name: main's examples import them from there (nun's `channel`, from
	 * `@sekhmet/nun/channel`).
	 */
	readonly relocate?: Readonly<Record<string, string>>;
	/**
	 * Names that main's examples import from another feature's main
	 * entrypoint instead of its mini one, so a main example is main
	 * throughout (nun's `Signal` examples import `Done` from
	 * `@sekhmet/nun/ending`). The other names stay on mini.
	 */
	readonly mainImports?: readonly MainImport[];
	/**
	 * Types that type parameter defaults name as their main class (nun's
	 * `Signal<T, R = Ending>` defaults to main `Ending` in main).
	 */
	readonly mainDefaults?: readonly MainDefault[];
	/** A runnable example for the module doc (doc-tested). */
	readonly example?: string;
	/**
	 * Mini functions of this feature that return their receiver (first
	 * argument) itself, retyped (`brand`). Main returns a value that is
	 * already main as is, so a subclass instance keeps its identity and
	 * members, and converts only a mini value.
	 */
	readonly identities?: readonly string[];
}

/**
 * A function of another feature's mini barrel that becomes a method of the
 * primary class (or of its namespace class; see {@linkcode Borrow.property}).
 * Without `field`, the function takes the receiver as its first parameter,
 * `self`, and the method takes the rest. With `field`, the function takes
 * one options object whose type passes the primary's type arguments first,
 * in order (`ArrayOptions<I, O, E>` for `Schema<I, O, E>`); the receiver
 * fills that field. The method then takes no arguments, or, with
 * `argument`, one: the value of that other field (`or({ left, right })`
 * is `.or(right)`), whose type parameters past the primary's become the
 * method's own.
 */
export interface BorrowedMethod {
	/** The function's name, which is also the method's. */
	readonly name: string;
	/** The field of the function's options object that the receiver fills. */
	readonly field?: string;
	/**
	 * The field of the function's options object that the method's single
	 * argument fills (only with `field`).
	 */
	readonly argument?: string;
	/**
	 * The method's own docs, in place of the function's: for when the
	 * function's prose or examples talk about parameters the method doesn't
	 * take (`array`'s `item` and length bounds for `.array()`). Required for
	 * a method of a namespace class, whose call sites the function's
	 * examples can't be rewritten to.
	 */
	readonly doc?: MethodDoc;
	/**
	 * Whether the function returns its receiver itself, retyped (`brand`):
	 * the method then returns a receiver that is already main as is (see
	 * {@linkcode FeatureBase.identities}).
	 */
	readonly identity?: boolean;
}

/** A borrowed method's own docs, written for the method form. */
export interface MethodDoc {
	/** The description. */
	readonly description: string;
	/** Each parameter's description (its `@param`), by name. */
	readonly params?: Readonly<Record<string, string>>;
	/** What the method returns (its `@returns`). */
	readonly returns: string;
	/** A runnable example in method form (its `@example`, doc-tested). */
	readonly example: string;
}

/**
 * A getter on the primary class that groups a borrow's methods on a
 * generated namespace class, rather than on the primary itself:
 * `schema.with.or(other)`. The class holds the receiver and is exported
 * from the generated module beside the primary.
 */
export interface NamespaceProperty {
	/** The getter's name on the primary class (e.g. `with`). */
	readonly name: string;
	/** The generated class the getter returns (e.g. `SchemaWith`). */
	readonly className: string;
	/** The getter's docs; the class's are built from them. */
	readonly doc: MethodDoc;
}

/**
 * A readonly field of the main class, set once as an instance is built:
 * the class declares `readonly <name>: <type> = <init>(this);`, so reading
 * it allocates nothing (nun's `meta`). The type and the function come from
 * a hand-written module, which may import the generated class back.
 */
export interface Field {
	/** The field's name (e.g. `meta`). */
	readonly name: string;
	/** The field's type, a name `from` exports, applied to no type arguments. */
	readonly type: string;
	/**
	 * The function `from` exports that builds the field's value, called once
	 * with the new instance, its params already set.
	 */
	readonly init: string;
	/** The module exporting `type` and `init`, relative to the generated file. */
	readonly from: string;
	/** The field's description, its doc comment. */
	readonly doc: string;
}

/**
 * A hand-written function that main's `fromMini` hands a mini instance to,
 * in place of rebuilding it from its params, and whose overloads and docs
 * it takes, the way a borrow reads a method's signature from its function
 * (nun's `Receiver`, whose view makes its ends main). `fromMini` keeps
 * returning a main instance as it is, and declares one static overload per
 * overload of the function, which takes the instance alone and returns the
 * main class. In the function's types, a name imported from the generated
 * module is the main class's own, one imported from the feature's mini
 * barrel is spelled `mini.X`, and the rest are imported by type, under the
 * function's own local names.
 */
export interface FromMiniConverter {
	/** The function's name, which the generated module imports. */
	readonly function: string;
	/** The module exporting it, relative to the repository root. */
	readonly module: string;
}

/**
 * Methods the primary class takes from another feature's mini barrel: a
 * function that belongs to that feature but reads best chained (a schema's
 * `.optional()`). The generated module imports the barrel as `namespace`.
 */
export interface Borrow {
	/** The other feature's public entrypoint (e.g. `@sekhmet/schema/composites`). */
	readonly entrypoint: string;
	/**
	 * The module the methods' functions come from, relative to the repository
	 * root: the other feature's mini barrel, or, with `specifier`, another
	 * module (a flat feature's, whose functions hand out main values).
	 */
	readonly mini: string;
	/**
	 * The entrypoint that exports {@linkcode Borrow.mini}, when it isn't
	 * `<entrypoint>/mini`.
	 */
	readonly specifier?: string;
	/** The name the generated module imports the barrel under. */
	readonly namespace: string;
	/** The barrel's functions that become methods. */
	readonly methods: readonly BorrowedMethod[];
	/**
	 * Puts the methods on a namespace class behind a getter instead of on
	 * the primary class.
	 */
	readonly property?: NamespaceProperty;
}

/**
 * A feature whose mini barrel exports a class: main extends it, with each
 * `self`-first function as a method.
 */
export interface ClassFeature extends FeatureBase {
	/** The mini class the main class extends; `self` parameters of this type become `this`. */
	readonly primary: string;
	/**
	 * How the primary class is rebuilt from a mini instance's struct params:
	 * `variant` spreads an Enum's variant tuple into the constructor, `params`
	 * passes a Struct's params through unchanged, and `executor` builds a
	 * class whose constructor takes an executor (`new Vow(executor)`) with
	 * one that does nothing. `variant` and `executor` then rebind the view
	 * to the mini instance's params.
	 */
	readonly construct: "variant" | "params" | "executor";
	/** The primary's mapper per type argument; see {@linkcode WrapTarget.mappers}. */
	readonly mappers?: readonly (string | undefined)[];
	/** Methods taken from other features' mini barrels. */
	readonly borrows?: readonly Borrow[];
	/**
	 * The function `fromMini` converts a mini instance with, and takes its
	 * overloads from (not with `payloads`); see {@linkcode FromMiniConverter}.
	 */
	readonly fromMini?: FromMiniConverter;
	/** How the primary carries views (only with `construct: "params"`). */
	readonly views?: Views;
	/**
	 * A method of the primary, called with no arguments, whose iterator the
	 * main class's `[Symbol.asyncIterator]` returns, overriding mini's, so
	 * `for await` over a main value gets what that method hands out (nun's
	 * `values`). Each of the method's parameters must be optional.
	 */
	readonly asyncIterator?: string;
	/**
	 * Readonly fields of the main class, each set once as an instance is
	 * built (only with `construct: "params"`, whose instance holds its params
	 * from the start).
	 */
	readonly fields?: readonly Field[];
	/** Variant payloads main spells as main records (only with `construct: "variant"`). */
	readonly payloads?: Payloads;
	/**
	 * Whether a method with a typed `this` passes its type arguments to mini
	 * explicitly, as one with `payloads` does. For a primary whose main
	 * class mini can't infer from: inferring through an enum held in it
	 * (nun's `Receiver` holds `Signal`s, whose `Next` and `Ended` both hold
	 * one payload) mixes the variants' payloads.
	 */
	readonly bindTypeArgs?: boolean;
	/**
	 * `self`-first functions of this feature emitted in the receiver-
	 * constrained form even though their receiver passes distinct, bare type
	 * parameters: the method keeps every type parameter as its own and
	 * declares the receiver as its `this` parameter, so a type argument the
	 * class would fix (`R` in `fail(…).or(…)`) is inferred from the
	 * receiver and the arguments together. Each name must be a `self`-first
	 * function of the feature's mini barrel, or generation fails.
	 */
	readonly constrained?: readonly string[];
	/**
	 * Methods that infer the receiver's type parameters from the receiver and
	 * the arguments together, as their mini function does
	 * (`None().or(Some(1))`); see {@linkcode JointMethod}.
	 */
	readonly joint?: readonly JointMethod[];
	/** Functions whose returned primary carries a wrap target they built themselves. */
	readonly returnMappers?: readonly ReturnMapper[];
	/** How listed functions convert a value of the primary's error parameter. */
	readonly errors?: ErrorConversion;
}

/**
 * A `self`-first function with a plain receiver (`self: Primary<A, B>`)
 * whose method is mini's own signature with `self` moved to a typed `this`,
 * so a call infers exactly
 * what the mini call does. Every type parameter the receiver passes becomes
 * the method's own, named `Self` and the class's name for it and defaulting
 * to the class's (to `unknown` where mini erases it, `Erased<A>`, since
 * nothing infers it). The method's own parameters come first, so explicit
 * type arguments still fit, then the listed ones, then the rest. Option's
 * `or`, joint in `T`, is
 * `or<SelfT = T>(this: mini.Option<SelfT>, optionB: mini.Option<SelfT>): Option<SelfT>`.
 *
 * List only parameters that both the receiver and an argument supply; one
 * no argument supplies fails generation, and so does a function of a
 * `mutation.ts` module: writing through the wider receiver would be unsound.
 */
export interface JointMethod {
	/** The function, its mini name. */
	readonly name: string;
	/**
	 * The type parameters the receiver and an argument both supply, their mini
	 * names: the method declares them first among those it takes over.
	 */
	readonly parameters: readonly string[];
}

/**
 * How main converts the values of a type parameter that a wrap target can't
 * name, deeply: schema's error parameter `E`, whose value may be a mini
 * `SchemaIssue` or `Issues` of them. In each listed function's return type,
 * a position where the parameter appears (reached through wrap targets'
 * mappers, as the `mapErr` of the `Result<O, E>` in an `Outcome`) is spelled
 * `type<E>` and its value is passed through `convert`. Both are imported from
 * `from`.
 */
export interface ErrorConversion {
	/** The type parameter's name in each listed function (`E`). */
	readonly parameter: string;
	/** The functions whose returned values convert (`parse`, `parseSync`). */
	readonly functions: readonly string[];
	/** The generic type spelling a converted value (`MainError`). */
	readonly type: string;
	/** The function converting a value (`toMainError`). */
	readonly convert: string;
	/** The module exporting both, relative to the generated file. */
	readonly from: string;
}

/**
 * A function whose mini form returns a narrowing of the primary
 * (`Enum<Eliminate<V<A>, "K">> & JobEnd<A>`) whose type argument `A` is a
 * wrap target it built itself (job's `catchFailure`: `Succeeded(Ok(value))`).
 * Main maps the returned primary through the target's `fromMini` with the
 * primary's `map` method (which only touches the variants holding `A`), then
 * re-applies the narrowing with enum's `assertEliminated`, as mini does; a
 * value the mapping moved out of it panics (`enum/ForbiddenVariant`). The
 * user's values inside `A` are left as they are.
 */
export interface ReturnMapper {
	/** The function, its mini name. */
	readonly name: string;
	/** The primary's main method mapping `A`, one of its `mappers` (`map`). */
	readonly map: string;
	/** The wrap target `A` is, one of the feature's `wraps` (`Result`). */
	readonly target: string;
}

/** One variant of a primary whose payload main converts. */
export interface PayloadVariant {
	/** The variant's kind (lifetime's `Phase`: `Ended`). */
	readonly kind: string;
	/** The payload's tuple label (`report`). */
	readonly label: string;
	/**
	 * The barrel interface the payload is, taking the primary's type
	 * parameters in order. Absent, the payload is bare (as `Phase`'s is): its
	 * type is read from the variants alias (`Split<{ … }>`), and must name
	 * a wrap target at its top level, spelled out rather than through an
	 * alias (`Result<C, EndFailure<C>>`, not `EndReport<C>`), since wrap
	 * targets are matched by name.
	 */
	readonly record?: string;
}

/**
 * How an Enum primary's variants carry payloads that are main classes (a
 * bare `Result`, as lifetime's `Phase` holds in `Ended`), or interfaces
 * whose fields hold them. Only the listed variants convert; the others
 * (`Phase`'s `Alive` and `Ending`) pass through unchanged. Main then:
 *
 * - re-declares each payload interface with its fields spelled as main
 *   classes, and the variants alias over them and a bare payload's main
 *   spelling, so `match` arms, accessors and unwraps see main values;
 * - declares the main class's struct params with those variants;
 * - converts the payload in `fromMini` (and so in every main constructor);
 * - spells a payload interface as main in return types and in the
 *   arguments a method's callback receives (through an adapter that
 *   converts them); other parameters keep the mini interface, so they
 *   accept mini values.
 */
export interface Payloads {
	/**
	 * The mini variants alias the barrel exports (`PhaseVariants`), taking
	 * the primary's type parameters in order.
	 */
	readonly variants: string;
	/**
	 * The variants whose payload converts, in order; each holds one payload
	 * interface or one bare payload. Unlisted variants pass through.
	 */
	readonly kinds: readonly PayloadVariant[];
}

/**
 * A feature with no class of its own, such as a set of constructors for
 * another feature's class: main re-declares each function whose return
 * names a wrap target so it returns the main class, and re-exports the rest.
 */
export interface FunctionFeature extends FeatureBase {
	/** Absent: the feature has no primary class. */
	readonly primary?: never;
	/** Absent: there is no primary class to rebuild. */
	readonly construct?: never;
	/** Absent: there is no primary class to map. */
	readonly mappers?: never;
	/** Absent: there is no primary class to take methods. */
	readonly borrows?: never;
	/** Absent: there is no primary class to convert. */
	readonly fromMini?: never;
	/** Absent: there is no primary class to carry views. */
	readonly views?: never;
	/** Absent: there is no primary class to iterate. */
	readonly asyncIterator?: never;
	/** Absent: there is no primary class to hold fields. */
	readonly fields?: never;
	/** Absent: there is no primary class whose variants carry payloads. */
	readonly payloads?: never;
	/** Absent: there is no primary class to constrain a receiver of. */
	readonly constrained?: never;
	/** Absent: there is no primary class to infer a receiver's parameters of. */
	readonly joint?: never;
	/** Absent: there is no primary class to map. */
	readonly returnMappers?: never;
}

/** One feature whose main entrypoint is generated from its mini barrel. */
export type Feature = ClassFeature | FunctionFeature;

/** Whether a feature has a primary class for main to extend. */
export function isClassFeature(feature: Feature): feature is ClassFeature {
	return feature.primary !== undefined;
}

const OPTION: WrapTarget = {
	type: "Option",
	from: "../../option/main/mod.ts",
	mappers: ["map"],
};
/** Enum's main `Either`, for features in the same package. */
const EITHER: WrapTarget = {
	type: "Either",
	from: "../../either/main/mod.ts",
	mappers: ["mapLeft", "mapRight"],
};
const RESULT: WrapTarget = {
	type: "Result",
	from: "../../result/main/mod.ts",
	mappers: ["map", "mapErr"],
};
/** Enum's main `Result`, imported from another package through its entrypoint. */
const ENUM_RESULT: WrapTarget = {
	type: "Result",
	from: "@sekhmet/enum/result",
	mappers: ["map", "mapErr"],
};
/** Nun's main `Ending`, the default end of its signals and statuses. */
const NUN_ENDING: MainDefault = {
	type: "Ending",
	from: "@sekhmet/nun/ending",
};
/** Nun's main `Ending` constructors, for main examples. */
const NUN_ENDING_IMPORTS: MainImport = {
	entrypoint: "@sekhmet/nun/ending",
	names: ["Closed", "Done", "Ending"],
};
/** Panic's main `Outcome` constructors, for main examples. */
const PANIC_OUTCOME_IMPORTS: MainImport = {
	entrypoint: "@sekhmet/panic/outcome",
	names: ["Ok", "Outcome", "Panicked"],
};
/** Enum's main `Result` constructors, for main examples. */
const ENUM_RESULT_IMPORTS: MainImport = {
	entrypoint: "@sekhmet/enum/result",
	names: ["Err", "Ok", "Result"],
};
/** Enum's main `Option` constructors, for main examples. */
const ENUM_OPTION_IMPORTS: MainImport = {
	entrypoint: "@sekhmet/enum/option",
	names: ["None", "Some"],
};
/** Enum's main `Option`, imported from another package through its entrypoint. */
const ENUM_OPTION: WrapTarget = {
	type: "Option",
	from: "@sekhmet/enum/option",
	mappers: ["map"],
};
/** Enum's main `Either`, imported from another package through its entrypoint. */
const ENUM_EITHER: WrapTarget = {
	type: "Either",
	from: "@sekhmet/enum/either",
	mappers: ["mapLeft", "mapRight"],
};
/** Enum's main `Poll`, imported from another package through its entrypoint. */
const ENUM_POLL: WrapTarget = {
	type: "Poll",
	from: "@sekhmet/enum/poll",
	mappers: ["map"],
};
/** Panic's main `Outcome`, imported from another package through its entrypoint. */
const PANIC_OUTCOME: WrapTarget = {
	type: "Outcome",
	from: "@sekhmet/panic/outcome",
	mappers: ["map", "mapPanicked"],
};
/** Vow's main `Vow`, imported from another package through its entrypoint. */
const VOW: WrapTarget = {
	type: "Vow",
	from: "@sekhmet/vow",
	mappers: ["map"],
};
/** Effect's main `FiberError`, for features in the same package. */
const FIBER_ERROR: WrapTarget = {
	type: "FiberError",
	from: "../../fiber-error/main/mod.ts",
};
/** Job's main `JobEnd`, for features in the same package. */
const JOB_END: WrapTarget = {
	type: "JobEnd",
	from: "../../end/main/mod.ts",
	mappers: ["map"],
};
const SCHEMA_MAPPERS: readonly (string | undefined)[] = [
	undefined,
	"map",
	"mapErr",
];

/** `Fiber.joinEffect()`'s docs, written for the receiver. */
const JOIN_EFFECT_METHOD_DOC: MethodDoc = {
	description: [
		"Returns an effect that completes when the fiber completes, propagating the",
		"fiber's result as the effect's result. It reads nothing of its input",
		"(`WaiterI`), so by default it fits where any input is supplied, whatever the",
		"fiber's was. It takes the same steps as mini's.",
	].join("\n"),
	returns:
		"An effect that resolves with the fiber's result, and fails with a main `FiberError`",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { Failure } from "@sekhmet/effect/effect";',
		'import { fork } from "@sekhmet/effect/fiber";',
		'import { Runtime } from "@sekhmet/effect/runtime";',
		'import { Scheduler, sync } from "@sekhmet/effect/scheduler";',
		'import { Ok } from "@sekhmet/enum/result";',
		"",
		"const runtime = new Runtime({",
		"\tinput: undefined,",
		"\tconfig: { scheduler: new Scheduler({ schedule: sync() }) },",
		"});",
		'const fiber = fork(runtime, Failure("offline"));',
		"// An effect that waits for the fiber and reads the main FiberError",
		"const reason = fiber.joinEffect().mapOrElse({",
		'\tOk: () => "fine",',
		'\tErr: (error) => error.unwrapFailedOr("a bug"),',
		"});",
		"",
		"const results: unknown[] = [];",
		"fork(runtime, reason).join((result) => results.push(result));",
		'assertEquals(results, [Ok("offline")]);',
	].join("\n"),
};

/** `Schema.array()`'s docs: composites' `array` documents `item` and its bounds. */
const ARRAY_METHOD_DOC: MethodDoc = {
	description: [
		"A schema for arrays whose every element this schema accepts. Every",
		"element is parsed, and every failing element is reported at its index;",
		"a non-array fails with an `InvalidType` issue at the root. For length",
		"bounds, use `array({ item, minItems, maxItems })`.",
	].join("\n"),
	returns: "A schema for arrays of this schema's values",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { unwrap } from "@sekhmet/enum/result/mini";',
		'import { string } from "@sekhmet/schema/primitives";',
		'import { definePanicRuntime } from "@sekhmet/panic";',
		"",
		"const panics = definePanicRuntime();",
		"",
		"const tags = string().array();",
		"",
		'assertEquals(unwrap(tags.parseSync({ input: ["a", "b"], panics })), ["a", "b"]);',
	].join("\n"),
};

/** `Schema.optional()`'s docs, written for the receiver. */
const OPTIONAL_METHOD_DOC: MethodDoc = {
	description: [
		"A schema whose value is optional: it also accepts `undefined`, passing",
		"it through without parsing it with this schema. It does not make an",
		"`object` key optional: the key must still be present; declare an",
		'optional key with a field entry, `{ schema, key: "optional" }`.',
	].join("\n"),
	returns: "A schema for this schema's values or `undefined`",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { isErr, unwrap } from "@sekhmet/enum/result/mini";',
		'import { object } from "@sekhmet/schema/composites";',
		'import { string } from "@sekhmet/schema/primitives";',
		'import { definePanicRuntime } from "@sekhmet/panic";',
		"",
		"const panics = definePanicRuntime();",
		"",
		"const user = object({ shape: { middle: string().optional() } });",
		"",
		"assertEquals(unwrap(user.parseSync({ input: { middle: undefined }, panics })), { middle: undefined });",
		"assertEquals(isErr(user.parseSync({ input: {}, panics })), true);",
	].join("\n"),
};

/** `Schema.nullable()`'s docs, written for the receiver. */
const NULLABLE_METHOD_DOC: MethodDoc = {
	description: [
		"A schema that also accepts `null`, passing it through without parsing",
		"it with this schema.",
	].join("\n"),
	returns: "A schema for this schema's values or `null`",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { unwrap } from "@sekhmet/enum/result/mini";',
		'import { string } from "@sekhmet/schema/primitives";',
		'import { definePanicRuntime } from "@sekhmet/panic";',
		"",
		"const panics = definePanicRuntime();",
		"",
		"assertEquals(unwrap(string().nullable().parseSync({ input: null, panics })), null);",
	].join("\n"),
};

/** `Schema.with`'s docs: the getter of the algebra namespace. */
const WITH_DOC: MethodDoc = {
	description: [
		"The schema algebra for this schema: `.with.or(other)`,",
		'`.with.brand("Name")` and `.with.readonly()`, each returning a main',
		"`Schema`, so calls keep chaining.",
	].join("\n"),
	returns: "This schema's algebra methods",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { unwrap } from "@sekhmet/enum/result/mini";',
		'import { number, string } from "@sekhmet/schema/primitives";',
		'import { definePanicRuntime } from "@sekhmet/panic";',
		"",
		"const panics = definePanicRuntime();",
		"",
		"const id = string().with.or(number()).map(String);",
		"",
		'assertEquals(unwrap(id.parseSync({ input: 7, panics })), "7");',
	].join("\n"),
};

/** `Schema.with.or()`'s docs, written for the receiver. */
const OR_METHOD_DOC: MethodDoc = {
	description: [
		"A schema that accepts what this schema or `right` accepts: this schema",
		"is tried first, and `right` only when it fails; when both fail, it fails",
		"with one `InvalidUnion` issue at the root. Chains flatten:",
		"`a.with.or(b).with.or(c)` is `union([a, b, c])`, as is",
		"`union([a, b]).with.or(c)`; a union with annotations stays one branch.",
	].join("\n"),
	params: { right: "The schema to try when this one fails" },
	returns: "A schema for what either accepts",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { unwrap } from "@sekhmet/enum/result/mini";',
		'import { boolean, number, string } from "@sekhmet/schema/primitives";',
		'import { definePanicRuntime } from "@sekhmet/panic";',
		"",
		"const panics = definePanicRuntime();",
		"",
		"const scalar = string().with.or(number()).with.or(boolean());",
		"",
		"assertEquals(unwrap(scalar.parseSync({ input: true, panics })), true);",
	].join("\n"),
};

/** `Schema.with.brand()`'s docs, written for the receiver. */
const BRAND_METHOD_DOC: MethodDoc = {
	description: [
		"This schema with its output branded `name`, a type-only brand: parsing",
		"is the branded type's smart constructor. The output passes through",
		"unchanged at runtime, and the schema is returned itself, so its view",
		"(`.shape`, `.inner`, …) stays on the result.",
	].join("\n"),
	params: { name: "The brand's name" },
	returns:
		"A schema whose output is branded `name`, keeping this schema's view: this schema itself when it is already main",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { unwrap } from "@sekhmet/enum/result/mini";',
		'import type { Branded } from "@sekhmet/schema/algebra";',
		'import { string } from "@sekhmet/schema/primitives";',
		'import { definePanicRuntime } from "@sekhmet/panic";',
		"",
		"const panics = definePanicRuntime();",
		"",
		'const userId = string({ minLength: 1 }).with.brand("UserId");',
		'const id: Branded<string, "UserId"> = unwrap(userId.parseSync({ input: "u1", panics }));',
		"",
		'assertEquals(id, "u1");',
	].join("\n"),
};

/** `Schema.with.readonly()`'s docs, written for the receiver. */
const READONLY_METHOD_DOC: MethodDoc = {
	description: [
		"This schema with its array and plain object outputs replaced by frozen",
		"shallow copies (never the value it produced, which may be the input).",
		"Other values pass through unchanged.",
	].join("\n"),
	returns: "A schema whose array and plain object outputs are frozen copies",
	example: [
		'import { assertEquals } from "@std/assert";',
		'import { unwrap } from "@sekhmet/enum/result/mini";',
		'import { string } from "@sekhmet/schema/primitives";',
		'import { definePanicRuntime } from "@sekhmet/panic";',
		"",
		"const panics = definePanicRuntime();",
		"",
		'const tags = unwrap(string().array().with.readonly().parseSync({ input: ["a"], panics }));',
		"",
		"assertEquals(Object.isFrozen(tags), true);",
	].join("\n"),
};

/** Every generated main entrypoint. */
export const FEATURES: readonly Feature[] = [
	{
		entrypoint: "@sekhmet/enum/core",
		mini: "packages/enum/src/core/mini/mod.ts",
		output: "packages/enum/src/core/main/mod.ts",
		primary: "Enum",
		construct: "variant",
		uncurry: ["match"],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Enum, type Split } from "@sekhmet/enum/core";',
			"",
			"type Shape = Split<{ Circle: [radius: number]; Square: [side: number] }>;",
			"",
			'const shape = new Enum<Shape>("Square", 3);',
			"const area = shape.match({",
			"\tCircle: (radius) => Math.PI * radius ** 2,",
			"\tSquare: (side) => side ** 2,",
			"});",
			"",
			"assertEquals(area, 9);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/either",
		mini: "packages/enum/src/either/mini/mod.ts",
		output: "packages/enum/src/either/main/mod.ts",
		primary: "Either",
		construct: "variant",
		mappers: ["mapLeft", "mapRight"],
		wraps: [OPTION, RESULT],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { type Either, Left, Right } from "@sekhmet/enum/either";',
			"",
			"const lookup = (key: string): Either<number, string> =>",
			'\tkey === "port" ? Left(8080) : Right(key);',
			"",
			'const port = lookup("port")',
			"\t.mapLeft((n) => n + 1)",
			"\t.left() // a main Option",
			"\t.unwrapOr(0);",
			"",
			"assertEquals(port, 8081);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/failure-mode",
		mini: "packages/enum/src/failure-mode/mini/mod.ts",
		output: "packages/enum/src/failure-mode/main/mod.ts",
		primary: "FailureMode",
		construct: "variant",
		mappers: ["mapFailedOpen", "mapFailedClosed"],
		wraps: [EITHER, OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { type FailureMode, FailedClosed, FailedOpen } from "@sekhmet/enum/failure-mode";',
			"",
			"const onOutage = (critical: boolean): FailureMode<string, number> =>",
			'\tcritical ? FailedClosed(503) : FailedOpen("stale cache");',
			"",
			"const status = onOutage(true)",
			"\t.mapFailedClosed((code) => code + 1)",
			"\t.toEither() // a main Either",
			"\t.rightOr(0);",
			"",
			"assertEquals(status, 504);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/option",
		mini: "packages/enum/src/option/mini/mod.ts",
		output: "packages/enum/src/option/main/mod.ts",
		primary: "Option",
		construct: "variant",
		mappers: ["map"],
		wraps: [RESULT],
		joint: [
			{ name: "or", parameters: ["T"] },
			{ name: "orElse", parameters: ["T"] },
		],
		example: [
			'import { Some } from "@sekhmet/enum/option";',
			"",
			"const label = Some(21)",
			"\t.map((n) => n * 2)",
			"\t.filter((n) => n > 40)",
			'\t.mapOr("none", (n) => "got " + n);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/option-slot",
		mini: "packages/enum/src/option-slot/mini/mod.ts",
		output: "packages/enum/src/option-slot/main/mod.ts",
		primary: "OptionSlot",
		construct: "params",
		wraps: [OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { None, Some } from "@sekhmet/enum/option";',
			'import { optionSlot } from "@sekhmet/enum/option-slot";',
			"",
			"const cache = optionSlot<number>(None());",
			"",
			"assertEquals(cache.getOrInsertWith(() => 42), 42);",
			"assertEquals(cache.take(), Some(42));",
			"assertEquals(cache.state(), None());",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/result",
		mini: "packages/enum/src/result/mini/mod.ts",
		output: "packages/enum/src/result/main/mod.ts",
		primary: "Result",
		construct: "variant",
		mappers: ["map", "mapErr"],
		wraps: [OPTION],
		joint: [
			{ name: "and", parameters: ["E"] },
			{ name: "andThen", parameters: ["E"] },
			{ name: "or", parameters: ["T"] },
			{ name: "orElse", parameters: ["T"] },
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Err, Ok, type Result } from "@sekhmet/enum/result";',
			"",
			"const parse = (text: string): Result<number, string> =>",
			'\tNumber.isNaN(Number(text)) ? Err("not a number") : Ok(Number(text));',
			"",
			'const doubled = parse("21")',
			"\t.map((n) => n * 2)",
			"\t.ok() // a main Option",
			"\t.unwrapOr(0);",
			"",
			"assertEquals(doubled, 42);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/ordering",
		mini: "packages/enum/src/ordering/mini/mod.ts",
		output: "packages/enum/src/ordering/main/mod.ts",
		primary: "Ordering",
		construct: "variant",
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { compareNumbers, compareStrings } from "@sekhmet/enum/ordering";',
			"",
			"const people = [",
			'\t{ name: "Bea", age: 30 },',
			'\t{ name: "Al", age: 30 },',
			'\t{ name: "Cy", age: 25 },',
			"];",
			"people.sort((a, b) =>",
			"\tcompareNumbers(a.age, b.age)",
			"\t\t.andThen(compareStrings(a.name, b.name))",
			"\t\t.toNumber(),",
			");",
			"",
			'assertEquals(people.map((p) => p.name), ["Cy", "Al", "Bea"]);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/latch",
		mini: "packages/enum/src/latch/mini/mod.ts",
		output: "packages/enum/src/latch/main/mod.ts",
		primary: "Latch",
		construct: "variant",
		mappers: ["map", "mapInactive"],
		wraps: [OPTION, RESULT],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Inactive, type Latch } from "@sekhmet/enum/latch";',
			"",
			'const connection: Latch<string, string> = Inactive("closed by peer");',
			"",
			"assertEquals(connection.isActive(), false);",
			"assertEquals(connection.mapInactive((i) => i.length).unwrapInactive(), 14);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/latch-slot",
		mini: "packages/enum/src/latch-slot/mini/mod.ts",
		output: "packages/enum/src/latch-slot/main/mod.ts",
		primary: "LatchSlot",
		construct: "params",
		wraps: [
			{
				type: "Latch",
				from: "../../latch/main/mod.ts",
				mappers: ["map", "mapInactive"],
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Active, Inactive } from "@sekhmet/enum/latch";',
			'import { latchSlot } from "@sekhmet/enum/latch-slot";',
			"",
			'const connection = latchSlot<string, string>(Active("socket"));',
			'connection.deactivate("closed by peer");',
			"",
			"assertEquals(connection.isActive(), false);",
			'assertEquals(connection.state(), Inactive("closed by peer"));',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/poll",
		mini: "packages/enum/src/poll/mini/mod.ts",
		output: "packages/enum/src/poll/main/mod.ts",
		primary: "Poll",
		construct: "variant",
		mappers: ["map"],
		wraps: [OPTION, RESULT],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Pending, Ready } from "@sekhmet/enum/poll";',
			"",
			"assertEquals(Ready(2).map((n) => n + 1).isReady(), true);",
			"assertEquals(Pending<number>().map((n) => n + 1).isReady(), false);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/enum/control-flow",
		mini: "packages/enum/src/control-flow/mini/mod.ts",
		output: "packages/enum/src/control-flow/main/mod.ts",
		primary: "ControlFlow",
		construct: "variant",
		mappers: ["mapBreak", "mapContinue"],
		wraps: [OPTION, RESULT],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Break, Continue, type ControlFlow } from "@sekhmet/enum/control-flow";',
			"",
			"const check = (n: number): ControlFlow<string, number> => {",
			'\tif (n < 0) return Break("negative");',
			"\treturn Continue(n);",
			"};",
			"",
			"const reason = check(-1)",
			"\t.mapBreak((s) => s.toUpperCase())",
			"\t.breakValue() // a main Option",
			'\t.unwrapOr("ok");',
			"// {}",
			"",
			'assertEquals(reason, "NEGATIVE");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/panic/outcome",
		mini: "packages/panic/src/outcome/mini/mod.ts",
		output: "packages/panic/src/outcome/main/mod.ts",
		primary: "Outcome",
		construct: "variant",
		mappers: ["map", "mapPanicked"],
		wraps: [ENUM_OPTION, ENUM_RESULT, ENUM_EITHER],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Err, type Result } from "@sekhmet/enum/result";',
			'import { Ok, type Outcome, Panicked } from "@sekhmet/panic/outcome";',
			"",
			'const failed: Outcome<Result<number, string>> = Ok(Err("not found"));',
			'const bug: Outcome<Result<number, string>> = Panicked("boom");',
			"",
			"assertEquals(Ok(20).map((n) => n + 1).unwrap(), 21);",
			"// An expected error lives in the Result: fall back on it there",
			"assertEquals(failed.unwrap().unwrapOr(0), 0);",
			"// A panic is never an expected error: map passes it through",
			"assertEquals(bug.map((r) => r.mapErr((e) => e.length)).isPanicked(), true);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/vow",
		mini: "packages/vow/src/mini/mod.ts",
		output: "packages/vow/src/main/mod.ts",
		primary: "Vow",
		construct: "executor",
		mappers: ["map"],
		wraps: [ENUM_OPTION, ENUM_POLL],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { vowWithResolver } from "@sekhmet/vow";',
			"",
			"const { vow: price, resolve: setPrice } = vowWithResolver<number>();",
			"const seen: number[] = [];",
			"const total = price",
			"\t.zipWith(vowWithResolver<number>().vow, (p, q) => p * q)",
			"\t.map((n) => n + 1);",
			"price.map((p) => seen.push(p));",
			"",
			"setPrice(5);",
			"assertEquals(seen, [5]); // ran synchronously inside setPrice",
			"assertEquals(total.isPending(), true); // the quantity never arrived",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/effect/effect",
		mini: "packages/effect/src/effect/mini/mod.ts",
		output: "packages/effect/src/effect/main/mod.ts",
		primary: "Effect",
		construct: "params",
		mappers: [undefined, "map", "mapError"],
		joint: [
			{ name: "and", parameters: ["E"] },
			{ name: "andThen", parameters: ["I", "E"] },
			{ name: "mapInput", parameters: ["I"] },
			{ name: "or", parameters: ["T"] },
			{ name: "orElse", parameters: ["I", "T"] },
			{ name: "provide", parameters: ["I"] },
		],
		example: [
			'import { Success } from "@sekhmet/effect/effect";',
			"",
			"const effect = Success(5)",
			"\t.map((x) => x * 2)",
			'\t.inspect((x) => console.log("value:", x))',
			'\t.mapError((e) => "error: " + e);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/effect/fiber",
		mini: "packages/effect/src/fiber/mini/mod.ts",
		output: "packages/effect/src/fiber/main/mod.ts",
		primary: "Fiber",
		construct: "params",
		wraps: [ENUM_RESULT, FIBER_ERROR],
		// Mapping mini's return would add an operator's two steps, so the method
		// is the hand-written main function. It returns an alias (`JoinedEffect`):
		// spelled out, main's types would be imported under mini's local names
		// (a second `Effect`, and `FiberError` as `MiniFiberError`).
		omit: ["joinEffect"],
		borrows: [
			{
				entrypoint: "@sekhmet/effect/concurrency",
				mini: "packages/effect/src/concurrency/mod.ts",
				specifier: "@sekhmet/effect/concurrency",
				namespace: "concurrency",
				methods: [{ name: "joinEffect", doc: JOIN_EFFECT_METHOD_DOC }],
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Success } from "@sekhmet/effect/effect";',
			'import { fork } from "@sekhmet/effect/fiber";',
			'import { Runtime } from "@sekhmet/effect/runtime";',
			'import { Scheduler, sync } from "@sekhmet/effect/scheduler";',
			'import { Ok } from "@sekhmet/enum/result";',
			"",
			"const runtime = new Runtime({",
			"\tinput: undefined,",
			"\tconfig: { scheduler: new Scheduler({ schedule: sync() }) },",
			"});",
			"",
			"const results: unknown[] = [];",
			"fork(runtime, Success(21).map((n) => n * 2)).join((result) =>",
			"\tresults.push(result),",
			");",
			"",
			"assertEquals(results, [Ok(42)]);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/effect/continuation",
		mini: "packages/effect/src/continuation/mini/mod.ts",
		output: "packages/effect/src/continuation/main/mod.ts",
		primary: "Continuation",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Deferred, Ready } from "@sekhmet/effect/continuation";',
			"",
			"const step = Deferred(() => Ready(42));",
			"",
			"assertEquals(step.isDeferred(), true);",
			"assertEquals(Ready(42).unwrapReady(), 42);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/effect/effect-error",
		mini: "packages/effect/src/effect-error/mini/mod.ts",
		output: "packages/effect/src/effect-error/main/mod.ts",
		primary: "EffectError",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { ExceptionOccurred, Failed } from "@sekhmet/effect/effect-error";',
			"",
			'const error = Failed("not found");',
			"",
			'assertEquals(error.isFailedAnd((cause) => cause === "not found"), true);',
			'assertEquals(ExceptionOccurred(new Error("boom")).isFailed(), false);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/effect/fiber-error",
		mini: "packages/effect/src/fiber-error/mini/mod.ts",
		output: "packages/effect/src/fiber-error/main/mod.ts",
		primary: "FiberError",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Canceled, Failed } from "@sekhmet/effect/fiber-error";',
			"",
			'const error = Failed("not found");',
			"",
			'assertEquals(error.unwrapFailed(), "not found");',
			"assertEquals(Canceled().isCanceled(), true);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/effect/fiber-state",
		mini: "packages/effect/src/fiber-state/mini/mod.ts",
		output: "packages/effect/src/fiber-state/main/mod.ts",
		primary: "FiberState",
		construct: "variant",
		wraps: [ENUM_OPTION, ENUM_RESULT, FIBER_ERROR],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Ok } from "@sekhmet/enum/result";',
			'import { Complete } from "@sekhmet/effect/fiber-state";',
			"",
			"const state = Complete(Ok(42));",
			"",
			"assertEquals(state.isComplete(), true);",
			"assertEquals(state.unwrapComplete(), Ok(42));",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/effect/scheduler-state",
		mini: "packages/effect/src/scheduler-state/mini/mod.ts",
		output: "packages/effect/src/scheduler-state/main/mod.ts",
		primary: "SchedulerState",
		construct: "variant",
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Idle } from "@sekhmet/effect/scheduler-state";',
			"",
			"const state = Idle();",
			"",
			"assertEquals(state.isIdle(), true);",
			"assertEquals(state.isRunning(), false);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/core",
		mini: "packages/schema/src/core/mini/mod.ts",
		output: "packages/schema/src/core/main/mod.ts",
		primary: "Schema",
		construct: "params",
		mappers: SCHEMA_MAPPERS,
		views: { any: "AnySchema", subclassCode: "schema/SubclassView" },
		wraps: [
			ENUM_OPTION,
			ENUM_RESULT,
			PANIC_OUTCOME,
			VOW,
			{
				type: "ParseSyncError",
				from: "../../parse-sync-error/main/mod.ts",
				mappers: ["mapParseError"],
			},
		],
		// A parse's error holds issues deeply, in `Issues` and union branches.
		errors: {
			parameter: "E",
			functions: ["parse", "parseSync"],
			type: "MainError",
			convert: "toMainError",
			from: "../../issue/main/error.ts",
		},
		// The shape modifiers belong to composites but read best chained.
		borrows: [
			{
				entrypoint: "@sekhmet/schema/composites",
				mini: "packages/schema/src/composites/mini/mod.ts",
				namespace: "composites",
				methods: [
					{ name: "array", field: "item", doc: ARRAY_METHOD_DOC },
					{ name: "optional", doc: OPTIONAL_METHOD_DOC },
					{ name: "nullable", doc: NULLABLE_METHOD_DOC },
				],
			},
			// The algebra reads best chained too, but on a namespace of its own.
			{
				entrypoint: "@sekhmet/schema/algebra",
				mini: "packages/schema/src/algebra/mini/mod.ts",
				namespace: "algebra",
				property: { name: "with", className: "SchemaWith", doc: WITH_DOC },
				methods: [
					{
						name: "or",
						field: "left",
						argument: "right",
						doc: OR_METHOD_DOC,
					},
					{ name: "brand", doc: BRAND_METHOD_DOC, identity: true },
					{ name: "readonly", doc: READONLY_METHOD_DOC },
				],
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Err, Ok, unwrap } from "@sekhmet/enum/result/mini";',
			'import { Schema } from "@sekhmet/schema/core";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			"",
			"const panics = definePanicRuntime();",
			"",
			"const digits = new Schema({",
			"\tparse: (input: string) => {",
			'\t\treturn /^\\d+$/.test(input) ? Ok(input) : Err("not digits");',
			"\t},",
			"});",
			"const doubled = digits.map(Number).map((n) => n * 2);",
			"",
			'assertEquals(unwrap(doubled.parseSync({ input: "21", panics })), 42);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/primitives",
		mini: "packages/schema/src/primitives/mini/mod.ts",
		output: "packages/schema/src/primitives/main/mod.ts",
		wraps: [
			{
				type: "Schema",
				from: "../../core/main/mod.ts",
				mappers: SCHEMA_MAPPERS,
				views: true,
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { unwrap } from "@sekhmet/enum/result/mini";',
			'import { string } from "@sekhmet/schema/primitives";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			"",
			"const panics = definePanicRuntime();",
			"",
			"const length = string().map((text) => text.length);",
			"",
			'assertEquals(unwrap(length.parseSync({ input: "four", panics })), 4);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/standard",
		mini: "packages/schema/src/standard/mini/mod.ts",
		output: "packages/schema/src/standard/main/mod.ts",
		wraps: [
			{
				type: "Schema",
				from: "../../core/main/mod.ts",
				mappers: SCHEMA_MAPPERS,
				views: true,
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Err, Ok, unwrap } from "@sekhmet/enum/result/mini";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			'import { Schema } from "@sekhmet/schema/core/mini";',
			'import { InvalidType } from "@sekhmet/schema/issue/mini";',
			'import { fromStandard, toStandard } from "@sekhmet/schema/standard";',
			"",
			"const text = new Schema({",
			"\tparse: (input: unknown) => {",
			'\t\tif (typeof input === "string") return Ok(input);',
			"",
			'\t\treturn Err(InvalidType({ input, expected: "string" }));',
			"\t},",
			"});",
			"const panics = definePanicRuntime();",
			"const length = fromStandard(toStandard({ schema: text, panics })).map(",
			"\t(s) => s.length,",
			");",
			"",
			'assertEquals(unwrap(length.parseSync({ input: "four", panics })), 4);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/composites",
		mini: "packages/schema/src/composites/mini/mod.ts",
		output: "packages/schema/src/composites/main/mod.ts",
		wraps: [
			{
				type: "Schema",
				from: "../../core/main/mod.ts",
				mappers: SCHEMA_MAPPERS,
				views: true,
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { unwrap } from "@sekhmet/enum/result/mini";',
			'import { object } from "@sekhmet/schema/composites";',
			'import { number, string } from "@sekhmet/schema/primitives";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			"",
			"const panics = definePanicRuntime();",
			"",
			"const user = object({",
			"\tshape: {",
			"\t\tname: string({ minLength: 1 }),",
			'\t\tage: { schema: number({ int: true, min: 0 }), key: "optional" },',
			"\t\tnickname: string().optional(),",
			"\t\ttags: string().array(),",
			"\t},",
			'\tunknownKeys: "strict",',
			"});",
			"",
			'const input = { name: "Ada", nickname: undefined, tags: [] };',
			"assertEquals(unwrap(user.parseSync({ input: input, panics })), input);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/algebra",
		mini: "packages/schema/src/algebra/mini/mod.ts",
		output: "packages/schema/src/algebra/main/mod.ts",
		identities: ["brand"],
		wraps: [
			{
				type: "Schema",
				from: "../../core/main/mod.ts",
				mappers: SCHEMA_MAPPERS,
				views: true,
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { unwrap } from "@sekhmet/enum/result/mini";',
			'import { or } from "@sekhmet/schema/algebra";',
			'import { number, string } from "@sekhmet/schema/primitives";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			"",
			"const panics = definePanicRuntime();",
			"",
			"const id = or({ left: string(), right: number() }).map(String);",
			"",
			'assertEquals(unwrap(id.parseSync({ input: 7, panics })), "7");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/lifetime/adoption",
		mini: "packages/lifetime/src/adoption/mini/mod.ts",
		output: "packages/lifetime/src/adoption/main/mod.ts",
		primary: "Adoption",
		construct: "variant",
		example: [
			'import { assert } from "@std/assert";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			'import { Lifetime } from "@sekhmet/lifetime";',
			"",
			"const panics = definePanicRuntime();",
			'const parent = new Lifetime<string, string>({ value: "parent", panics });',
			'const child = new Lifetime<string, string>({ value: "child", panics });',
			"",
			"assert(parent.adopt({ child }).isAdopted());",
			"assert(parent.adopt({ child }).isAlreadyOwned());",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/lifetime/phase",
		mini: "packages/lifetime/src/phase/mini/mod.ts",
		output: "packages/lifetime/src/phase/main/mod.ts",
		primary: "Phase",
		construct: "variant",
		wraps: [ENUM_OPTION, ENUM_RESULT],
		payloads: {
			variants: "PhaseVariants",
			kinds: [{ kind: "Ended", label: "report" }],
		},
		example: [
			'import { assert, assertInstanceOf } from "@std/assert";',
			'import { Result } from "@sekhmet/enum/result";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			'import { Lifetime } from "@sekhmet/lifetime";',
			"",
			"const lifetime = new Lifetime<number, string>({",
			"\tvalue: 5432,",
			"\tpanics: definePanicRuntime(),",
			"});",
			'lifetime.end("done");',
			"",
			"const phase = lifetime.phase();",
			"assert(phase.isEnded());",
			"assertInstanceOf(phase.unwrapEnded(), Result);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/lifetime/registration",
		mini: "packages/lifetime/src/registration/mini/mod.ts",
		output: "packages/lifetime/src/registration/main/mod.ts",
		primary: "Registration",
		construct: "variant",
		wraps: [ENUM_OPTION, VOW, ENUM_RESULT],
		payloads: {
			variants: "RegistrationVariants",
			kinds: [{ kind: "AfterEnd", label: "ran" }],
		},
		example: [
			'import { assert, assertInstanceOf } from "@std/assert";',
			'import { Result } from "@sekhmet/enum/result";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			'import { Lifetime } from "@sekhmet/lifetime";',
			"",
			"const lifetime = new Lifetime<undefined, string>({",
			"\tvalue: undefined,",
			"\tpanics: definePanicRuntime(),",
			"});",
			'lifetime.end("done");',
			"",
			"const late = lifetime.defer(() => {});",
			"assert(late.isAfterEnd());",
			"assertInstanceOf(late.unwrapAfterEnd().value().unwrap(), Result);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/lifetime/setup-end",
		mini: "packages/lifetime/src/setup-end/mini/mod.ts",
		output: "packages/lifetime/src/setup-end/main/mod.ts",
		primary: "SetupEnd",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Ended } from "@sekhmet/lifetime/setup-end";',
			"",
			'const end = Ended("done");',
			"",
			'assertEquals(end.isEndedAnd((cause) => cause === "done"), true);',
			'assertEquals(end.ended().unwrap(), "done");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/job/end",
		mini: "packages/job/src/end/mini/mod.ts",
		output: "packages/job/src/end/main/mod.ts",
		primary: "JobEnd",
		construct: "variant",
		mappers: ["map"],
		wraps: [ENUM_OPTION, ENUM_RESULT],
		// catchFailure builds the Result its Succeeded holds.
		returnMappers: [{ name: "catchFailure", map: "map", target: "Result" }],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Blocked, Succeeded } from "@sekhmet/job/end";',
			"",
			"assertEquals(Succeeded(2).map((n) => n * 10).succeeded().unwrap(), 20);",
			'assertEquals(Blocked(["lint"]).toResult().isErr(), true);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/job/event",
		mini: "packages/job/src/event/mini/mod.ts",
		output: "packages/job/src/event/main/mod.ts",
		primary: "JobEvent",
		construct: "variant",
		wraps: [ENUM_OPTION, JOB_END],
		payloads: {
			variants: "JobEventVariants",
			kinds: [{ kind: "Finished", label: "finished", record: "FinishedEvent" }],
		},
		example: [
			'import { assertEquals, assertInstanceOf } from "@std/assert";',
			'import * as end from "@sekhmet/job/end/mini";',
			'import { JobEnd } from "@sekhmet/job/end";',
			'import { Finished, StepFailed } from "@sekhmet/job/event";',
			"",
			'const event = StepFailed({ job: "build", step: "compile", error: "exit 1" });',
			"",
			'assertEquals(event.job(), "build");',
			'assertEquals(event.stepFailed().map(({ step }) => step).unwrap(), "compile");',
			'assertInstanceOf(Finished({ job: "build", outcome: end.Succeeded(0) }).unwrapFinished().outcome, JobEnd);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/job/graph-error",
		mini: "packages/job/src/graph-error/mini/mod.ts",
		output: "packages/job/src/graph-error/main/mod.ts",
		primary: "GraphError",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Cycle, DuplicateName } from "@sekhmet/job/graph-error";',
			"",
			'assertEquals(Cycle(["a", "b", "a"]).isCycleAnd(({ path }) => path.length === 3), true);',
			'assertEquals(DuplicateName("build").duplicateName().unwrap().name, "build");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/breaker/recovery",
		mini: "packages/breaker/src/recovery/mini/mod.ts",
		output: "packages/breaker/src/recovery/main/mod.ts",
		primary: "Recovery",
		construct: "params",
		mappers: [undefined, "map", "mapErr"],
		// The residue widens from the receiver and the built recovery together
		constrained: ["orElse"],
		wraps: [PANIC_OUTCOME, VOW, ENUM_RESULT],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { fail, succeed } from "@sekhmet/breaker/recovery";',
			"",
			'const recovery = fail("no backup")',
			"\t.or(succeed(8080))",
			"\t.map((port) => ({ port }));",
			"// {}",
			"",
			'const result = await recovery.run("app.json").wait();',
			"assertEquals(result.unwrap().unwrap(), { port: 8080 });",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/issue/issue",
		mini: "packages/issue/src/issue/mini/mod.ts",
		output: "packages/issue/src/issue/main/mod.ts",
		primary: "Issue",
		construct: "params",
		example: [
			'import { assertEquals, assertStrictEquals } from "@std/assert";',
			'import { issue } from "@sekhmet/issue/issue";',
			"",
			"const notFound = issue({",
			'\tvalue: { path: "app.json" },',
			'\tcode: "config/NotFound",',
			'\tmessage: "No config file at `app.json`.",',
			"});",
			'const loadFailed = notFound.wrap({ code: "config/LoadFailed", message: "Couldn\'t load the config." });',
			"",
			"assertStrictEquals(loadFailed.value().cause, notFound);",
			"assertEquals(loadFailed.render(), [",
			'\t"config/LoadFailed: Couldn\'t load the config.",',
			'\t"caused by config/NotFound: No config file at `app.json`.",',
			'].join("\\n"));',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/issue",
		mini: "packages/schema/src/issue/mini/mod.ts",
		output: "packages/schema/src/issue/main/mod.ts",
		primary: "SchemaIssue",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { formatIssue, TooSmall } from "@sekhmet/schema/issue";',
			"",
			'const issue = TooSmall({ input: "ab", origin: "string", minimum: 3, inclusive: true });',
			"",
			'assertEquals(issue.isTooSmallAnd(({ minimum }) => minimum === 3), true, "the issue should hold its minimum");',
			'assertEquals(formatIssue(issue), "Too small: expected string to have >= 3 characters", "it should render a default message");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/node",
		mini: "packages/schema/src/node/mini/mod.ts",
		output: "packages/schema/src/node/main/mod.ts",
		primary: "SchemaNode",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { string } from "@sekhmet/schema/primitives";',
			'import { nodeOf } from "@sekhmet/schema/node";',
			"",
			"const node = nodeOf(string({ minLength: 1 }));",
			"",
			'assertEquals(node.isLeafNodeAnd((details) => details.type === "string"), true, "a string schema should record a LeafNode");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/schema/parse-sync-error",
		mini: "packages/schema/src/parse-sync-error/mini/mod.ts",
		output: "packages/schema/src/parse-sync-error/main/mod.ts",
		primary: "ParseSyncError",
		construct: "variant",
		mappers: ["mapParseError"],
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { ParseError, UnexpectedAsyncParse } from "@sekhmet/schema/parse-sync-error";',
			"",
			'const rejected = ParseError("odd");',
			"",
			'assertEquals(rejected.isParseErrorAnd((error) => error === "odd"), true, "a rejection should hold its error");',
			'assertEquals(UnexpectedAsyncParse().isUnexpectedAsyncParse(), true, "an async parse should be unexpected");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/atum/effect-end",
		mini: "packages/atum/src/effect-end/mini/mod.ts",
		output: "packages/atum/src/effect-end/main/mod.ts",
		primary: "EffectEnd",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Disposed, Panicked } from "@sekhmet/atum/effect-end";',
			"",
			'assertEquals(Disposed().isDisposed(), true, "Disposed() should be Disposed");',
			"",
			"assertEquals(",
			'\tPanicked("boom").panicked().unwrap(),',
			'\t"boom",',
			'\t"Panicked should hold its payload",',
			");",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/machine/rejection",
		mini: "packages/machine/src/rejection/mini/mod.ts",
		output: "packages/machine/src/rejection/main/mod.ts",
		primary: "Rejection",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";',
			'import type { Spec } from "@sekhmet/machine";',
			'import { Refused } from "@sekhmet/machine/rejection";',
			"",
			"type Lamp = Spec<",
			"\tSplit<{ On: []; Off: [] }>,",
			"\tSplit<{ toggle: [] }>,",
			'\t{ On: "toggle"; Off: "toggle" },',
			'\t"burnt out"',
			">;",
			"",
			'const rejection = Refused<Lamp>({ state: new Enum("Off"), event: new Enum("toggle"), refusal: "burnt out" });',
			"",
			'assertEquals(rejection.isRefusedAnd(({ refusal }) => refusal === "burnt out"), true);',
			'assertEquals(unionKinds(rejection.rejectedState()), "Off");',
			'assertEquals(rejection.refused().unwrap().refusal, "burnt out");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/breaker/event",
		mini: "packages/breaker/src/event/mini/mod.ts",
		output: "packages/breaker/src/event/main/mod.ts",
		primary: "BreakerEvent",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Failure, Success } from "@sekhmet/breaker/event";',
			"",
			'const event = Success({ through: "trial", generation: 5 });',
			"",
			'assertEquals(event.isSuccessAnd(({ through }) => through === "trial"), true);',
			'assertEquals(Failure({ through: "closed", generation: 0 }).isSuccess(), false);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/breaker/guard-error",
		mini: "packages/breaker/src/guard-error/mini/mod.ts",
		output: "packages/breaker/src/guard-error/main/mod.ts",
		primary: "GuardError",
		construct: "variant",
		mappers: ["mapFailed", "mapBlocked"],
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Blocked, Failed, type GuardError } from "@sekhmet/breaker/guard-error";',
			"",
			'const failed: GuardError<string, never> = Failed("timeout");',
			"",
			'assertEquals(failed.isFailedAnd((error) => error === "timeout"), true);',
			'assertEquals(Blocked("open").isBlocked(), true);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/breaker/state",
		mini: "packages/breaker/src/state/mini/mod.ts",
		output: "packages/breaker/src/state/main/mod.ts",
		primary: "BreakerState",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { union } from "@sekhmet/enum/core/mini";',
			'import { Closed, Open } from "@sekhmet/breaker/state";',
			"",
			"const state = Closed({ failures: 2, era: 0 });",
			"",
			"assertEquals(state.isClosedAnd(({ failures }) => failures > 1), true);",
			"if (state.isClosed()) assertEquals(union(state).era, 0);",
			"assertEquals(Open(1_000).isOpen(), true);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/nun/ending",
		mini: "packages/nun/src/ending/mini/mod.ts",
		output: "packages/nun/src/ending/main/mod.ts",
		primary: "Ending",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Closed, Done } from "@sekhmet/nun/ending";',
			"",
			"assertEquals(Done().isDone(), true);",
			'assertEquals(Closed({ by: "sender" }).unwrapClosed().by, "sender");',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/nun/presence",
		mini: "packages/nun/src/presence/mini/mod.ts",
		output: "packages/nun/src/presence/main/mod.ts",
		primary: "Presence",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Joined, Left } from "@sekhmet/nun/presence";',
			"",
			"assertEquals(Joined({ count: 2 }).count(), 2);",
			"assertEquals(Left({ count: 0 }).isLeftAnd(({ count }) => count === 0), true);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/nun/listener",
		mini: "packages/nun/src/listener/mini/mod.ts",
		output: "packages/nun/src/listener/main/mod.ts",
		primary: "Listener",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Subscriber } from "@sekhmet/nun/listener";',
			"",
			"assertEquals(Subscriber().isSubscriber(), true);",
			"assertEquals(Subscriber().operator().isNone(), true);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/nun/trace-record",
		mini: "packages/nun/src/trace-record/mini/mod.ts",
		output: "packages/nun/src/trace-record/main/mod.ts",
		primary: "NunRecord",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Sent } from "@sekhmet/nun/trace-record";',
			"",
			'const sent = Sent({ node: 1, signal: "Next" });',
			"assertEquals(sent.isSent(), true);",
			'assertEquals(sent.toJSON(), { kind: "Sent", node: 1, signal: "Next" });',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/thoth/record",
		mini: "packages/thoth/src/record/mini/mod.ts",
		output: "packages/thoth/src/record/main/mod.ts",
		primary: "ThothRecord",
		construct: "variant",
		wraps: [ENUM_OPTION],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Mark } from "@sekhmet/thoth/record";',
			"",
			'const mark = Mark({ label: "act" });',
			"assertEquals(mark.isMark(), true);",
			'assertEquals(mark.toJSON(), { kind: "Mark", label: "act" });',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/seshat/rollback-reason",
		mini: "packages/seshat/src/rollback-reason/mini/mod.ts",
		output: "packages/seshat/src/rollback-reason/main/mod.ts",
		primary: "RollbackReason",
		construct: "variant",
		wraps: [ENUM_OPTION],
		mainImports: [ENUM_OPTION_IMPORTS],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Aborted, Panicked } from "@sekhmet/seshat/rollback-reason";',
			"",
			'assertEquals(Aborted("overdrawn").aborted().unwrap(), "overdrawn");',
			'assertEquals(Panicked("boom").isPanickedAnd((payload) => payload === "boom"), true);',
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/nun/signal",
		mini: "packages/nun/src/signal/mini/mod.ts",
		output: "packages/nun/src/signal/main/mod.ts",
		primary: "Signal",
		construct: "variant",
		mappers: ["map", undefined],
		wraps: [ENUM_OPTION, PANIC_OUTCOME],
		mainDefaults: [NUN_ENDING],
		mainImports: [NUN_ENDING_IMPORTS, PANIC_OUTCOME_IMPORTS],
		payloads: {
			variants: "SignalVariants",
			kinds: [{ kind: "Ended", label: "outcome" }],
		},
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Done } from "@sekhmet/nun/ending";',
			'import { Ended, Next } from "@sekhmet/nun/signal";',
			'import { Ok } from "@sekhmet/panic/outcome";',
			"",
			"assertEquals(Next(21).map((n) => n * 2).unwrap(), 42);",
			"assertEquals(Ended(Ok(Done())).unwrapEnded().isOk(), true);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/nun/status",
		mini: "packages/nun/src/status/mini/mod.ts",
		output: "packages/nun/src/status/main/mod.ts",
		primary: "SubscriptionStatus",
		construct: "variant",
		wraps: [ENUM_OPTION, PANIC_OUTCOME],
		mainDefaults: [NUN_ENDING],
		mainImports: [NUN_ENDING_IMPORTS, PANIC_OUTCOME_IMPORTS],
		payloads: {
			variants: "SubscriptionStatusVariants",
			kinds: [{ kind: "Ended", label: "outcome" }],
		},
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { Done } from "@sekhmet/nun/ending";',
			'import { Ended, Unsubscribed } from "@sekhmet/nun/status";',
			'import { Ok } from "@sekhmet/panic/outcome";',
			"",
			"assertEquals(Ended(Ok(Done())).ended().isSome(), true);",
			"assertEquals(Unsubscribed().isActive(), false);",
		].join("\n"),
	},
	{
		entrypoint: "@sekhmet/nun/receiver",
		mini: "packages/nun/src/receiver/mini/mod.ts",
		output: "packages/nun/src/receiver/main/receiver.ts",
		primary: "Receiver",
		construct: "params",
		mappers: ["map", undefined],
		// The main `channel` (`@sekhmet/nun/channel`) hands out a main Receiver,
		// and `subscribe`, `values`, `failFast` and `stamp` are hand-written
		// beside it (./receiver.ts is generated; ./mod.ts is the barrel), as is
		// `firstWhere`, which settles a main Vow of a main Outcome of a main
		// Result: the observer hears main Signals holding main ends, its
		// `values` ends with a main Vow of a main Outcome, its `failFast` ends
		// with a main Result, and its `stamp`'s generic combinator returns a
		// main Receiver. Its `operator` hands its observer main Signals and
		// returns a main Receiver, and its sink's `meta`, like the receiver's
		// own `meta` field, a main audience. A main receiver's ends are main
		// values. Mini's `audience` reads any view, so main leaves it out.
		bindTypeArgs: true,
		asyncIterator: "values",
		mainDefaults: [NUN_ENDING],
		mainImports: [
			NUN_ENDING_IMPORTS,
			PANIC_OUTCOME_IMPORTS,
			ENUM_RESULT_IMPORTS,
		],
		omit: [
			"channel",
			"Channel",
			"failFast",
			"firstWhere",
			"stamp",
			"subscribe",
			"values",
			"Values",
			"operator",
			"OperatorHandlers",
			"OperatorSink",
			"OperatorStart",
			"SameEndOperator",
			"NewEndOperator",
			"audience",
			"graphNode",
		],
		relocate: {
			channel: "@sekhmet/nun/channel",
			Channel: "@sekhmet/nun/channel",
			stamp: "@sekhmet/nun/receiver",
		},
		// A mini receiver's view hands out main ends: `fromMini` makes each end
		// main as it passes (a mini Ending, a mini Result and its Ok's Ending).
		fromMini: {
			function: "withMainEnds",
			module: "packages/nun/src/receiver/main/main-ends.ts",
		},
		borrows: [
			{
				entrypoint: "@sekhmet/nun/receiver",
				mini: "packages/nun/src/receiver/main/core.ts",
				specifier: "@sekhmet/nun/receiver",
				namespace: "core",
				methods: [{ name: "subscribe" }, { name: "values" }],
			},
			{
				entrypoint: "@sekhmet/nun/receiver",
				mini: "packages/nun/src/receiver/main/fail-fast.ts",
				specifier: "@sekhmet/nun/receiver",
				namespace: "failure",
				methods: [{ name: "failFast" }],
			},
			{
				entrypoint: "@sekhmet/nun/receiver",
				mini: "packages/nun/src/receiver/main/first-where.ts",
				specifier: "@sekhmet/nun/receiver",
				namespace: "waiting",
				methods: [{ name: "firstWhere" }],
			},
		],
		fields: [
			{
				name: "meta",
				type: "NodeMeta",
				init: "receiverMeta",
				from: "./meta.ts",
				doc: "What you read about the receiver, never what you do to it: `audience()`, who's listening to its node, a main audience built once, whose presence stream is a main receiver of main `Presence`s; and `node()`, its node in the event graph, a read-only handle that is a representation of the node, never a way in. Set once as the receiver is built, so reading it allocates nothing.",
			},
		],
		example: [
			'import { assertEquals } from "@std/assert";',
			'import { definePanicRuntime } from "@sekhmet/panic";',
			'import { channel } from "@sekhmet/nun/channel";',
			"",
			"const { sender, receiver } = channel<number>({ panics: definePanicRuntime() });",
			"const heard: number[] = [];",
			"receiver",
			"\t.map((n) => n * 10)",
			"\t.filter((n) => n > 10)",
			"\t.subscribe((signal) => {",
			"\t\tsignal.inspect((n) => void heard.push(n));",
			"\t});",
			"",
			"for (const n of [1, 2, 3]) sender.send(n);",
			"assertEquals(heard, [20, 30]);",
		].join("\n"),
	},
];
