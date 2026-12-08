/**
 * How a mini return type becomes a main one: which positions name a wrap
 * target (a main class), how the type is spelled, and the runtime code that
 * converts a mini value into it.
 *
 * Converted positions:
 * - the return type itself (`Option<T>`)
 * - wrap-target type arguments of a wrap target (`Result<Option<T>, E>`),
 *   through the outer class's mapper for that argument (`.map`)
 * - the plain elements of a returned tuple (`[Option<T>, Option<U>]`)
 * - the required fields of a returned interface that main re-declares
 *   (`VowWithResolver<T>`, whose `vow` is a `Vow<T>`), by spreading the mini
 *   value and replacing each converted field
 * - the yielded type of a returned `Generator`/`IterableIterator` whose return
 *   type is `void`, by re-yielding lazily
 * - the yielded type of a returned `AsyncIterableIterator` whose return type
 *   is `void` or `undefined`, by wrapping the mini iterator eagerly, so it is
 *   made (and anything it starts, such as a subscription) when the method is
 *   called
 * - the one wrap target of a returned intersection with a view
 *   (`Schema<I, O, E> & ObjectView<S>`), through the target's `fromMiniView`,
 *   which keeps the view's own properties
 * - the one wrap target of a returned intersection that narrows it
 *   (`Enum<Eliminate<V, "Failed">> & JobEnd<T>`, the target having no
 *   views), through `fromMini` with the mini value's own properties
 *   assigned on; its type arguments keep their mini spelling, unless the
 *   function has a {@linkcode ReturnMapper}: then the one it names converts
 *   through the primary's mapper, and the narrowing is re-applied with
 *   `assertEliminated` (an `enum/ForbiddenVariant` panic otherwise), as
 *   mini built it
 * - the fulfilled value of a `Promise<X>` in any converted position, through
 *   `.then` (`Promise<Result<T, E>>`)
 * - the return value of a non-generic function type in any converted position
 *   (`(...args: A) => Result<U, E>`), by wrapping the function so that each
 *   call converts; a returned function is bound to a name first, at every
 *   level of a curried function, so each mini call still runs once
 *
 * - a returned union of one converted member and the `undefined` and/or
 *   `null` keywords (`Issue<unknown> | undefined`), by returning a nullish
 *   value unchanged and converting the rest; only at the top level of a
 *   return type
 *
 * Everything else (parameters, other unions, other generics) keeps its mini
 * type.
 *
 * @module
 */

import type { ReturnMapper } from "./config.ts";
import type { Property, TypeNode } from "./doc.ts";
import { renderTuple } from "./render.ts";
import { err, ok, type Result } from "./result.ts";

/**
 * The prefix of every local name generated code declares (`$converted`,
 * `$item`, `$element0`, `$value0`, `$args0`). Mini parameters can't use it,
 * so a generated name never collides with one.
 */
export const GENERATED_PREFIX = "$";

/** A local name for generated code, out of reach of mini's parameters. */
function local(name: string): string {
	return `${GENERATED_PREFIX}${name}`;
}

/** Turns the source of a mini value into the source of its main value. */
export type Apply = (expression: string) => string;

/** A keyword an optional return admits beside its one converted member. */
export type Nullish = "undefined" | "null";

/** Whether `type` is the `undefined` or `null` keyword, narrowing it. */
function nullishKeyword(type: TypeNode): Nullish | undefined {
	if (type.kind !== "keyword") return undefined;
	if (type.keyword === "undefined" || type.keyword === "null") {
		return type.keyword;
	}

	return undefined;
}

/** The runtime conversion a return type needs. */
export type Conversion =
	| { readonly kind: "none" }
	| {
			readonly kind: "value";
			readonly apply: Apply;
			/** Whether the value must be bound to a name before `apply` reads it. */
			readonly named: boolean;
			/** The main class the value converts to, when it is a wrap target. */
			readonly target: string | undefined;
	  }
	| {
			readonly kind: "tuple";
			readonly elements: readonly {
				readonly rest: boolean;
				readonly apply: Apply | undefined;
			}[];
	  }
	| { readonly kind: "iterable"; readonly apply: Apply }
	| {
			readonly kind: "optional";
			/** Converts the value once it is known not to be nullish. */
			readonly apply: Apply;
			/** The nullish keywords the union admits, returned unchanged. */
			readonly nullish: readonly Nullish[];
	  }
	| {
			readonly kind: "narrowed";
			/** Converts the value, mapping its payload; the result is wider. */
			readonly apply: Apply;
			/** The function, named in the unreachable panic. */
			readonly name: string;
			/** The variant kind the narrowing eliminates, re-eliminated. */
			readonly eliminated: string;
	  }
	| {
			readonly kind: "record";
			/** The fields that convert; the others are spread on unchanged. */
			readonly fields: readonly {
				readonly name: string;
				readonly apply: Apply;
			}[];
	  }
	| { readonly kind: "asyncIterable"; readonly apply: Apply };
// {}

/**
 * A returned interface of the mini barrel that main re-declares because a
 * field names a main class (see `generate.ts`).
 */
export interface RecordPlan {
	/** The main spelling of the reference (`VowWithResolver<T>`). */
	readonly text: string;
	/** Its fields, as the interface declares them. */
	readonly fields: readonly Property[];
}

/** A return type spelled for main, with the conversion its value needs. */
export interface Converted {
	/** The main spelling of the type. */
	readonly text: string;
	/** How a mini value of the type becomes a main one. */
	readonly conversion: Conversion;
}

/** What conversion planning needs to know about the generated module. */
export interface ConvertContext {
	/** Renders a type with its mini spelling. */
	readonly render: (type: TypeNode) => string;
	/** The wrap target a type names at its top level, if any. */
	readonly wrapTarget: (type: TypeNode) => string | undefined;
	/** The main method mapping each type argument of a wrap target, if any. */
	readonly mappers: (target: string) => readonly (string | undefined)[];
	/** Whether a wrap target's main class has a `fromMiniView` static. */
	readonly views: (target: string) => boolean;
	/** The interface main re-declares that a type names at its top level, if any. */
	readonly record: (type: TypeNode) => RecordPlan | undefined;
	/**
	 * How a type parameter the function converts deeply is spelled and
	 * converted (see `ErrorConversion` in `config.ts`), if `type` is one.
	 */
	readonly parameter?: (
		type: TypeNode,
	) => { readonly text: string; readonly convert: string } | undefined;
}

const ITERABLES: ReadonlySet<string> = new Set([
	"Generator",
	"IterableIterator",
]);

interface Value {
	readonly text: string;
	readonly apply: Apply | undefined;
	/** The wrap target `apply` converts to, when there is one. */
	readonly target?: string;
	/**
	 * Whether `apply` evaluates its expression on every call of the function
	 * it builds, so the expression must be a name rather than a call.
	 */
	readonly named: boolean;
}

/** A value of `type` that keeps its mini spelling and needs no conversion. */
function unconverted({
	type,
	context,
}: {
	type: TypeNode;
	context: ConvertContext;
}): Value {
	return { text: context.render(type), apply: undefined, named: false };
}

/** Plans `Promise<X>`: its fulfilled value converts through `.then`. */
function planPromise({
	type,
	context,
	depth,
}: {
	type: Extract<TypeNode, { kind: "ref" }>;
	context: ConvertContext;
	depth: number;
}): Result<Value, string> {
	const [fulfilled] = type.args;
	if (fulfilled === undefined) return ok(unconverted({ type, context }));

	const planned = planValue({ type: fulfilled, context, depth: depth + 1 });
	if (!planned.ok) return planned;

	const { text, apply } = planned.value;
	if (apply === undefined) return ok(unconverted({ type, context }));

	const item = local(`value${depth}`);

	return ok({
		text: `Promise<${text}>`,
		apply: (expression) => {
			return `${expression}.then(${arrow({ params: item, body: apply(item) })})`;
		},
		named: false,
	});
}

/** Plans a non-generic function type: each call's return value converts. */
function planFunction({
	type,
	context,
	depth,
}: {
	type: Extract<TypeNode, { kind: "function" }>;
	context: ConvertContext;
	depth: number;
}): Result<Value, string> {
	const planned = planValue({
		type: type.returnType,
		context,
		depth: depth + 1,
	});
	if (!planned.ok) return planned;

	const { text, apply, named } = planned.value;
	if (apply === undefined) return ok(unconverted({ type, context }));

	const args = local(`args${depth}`);
	const bound = local(`converted${depth}`);

	// A returned value that is itself `named` (a curried function) is bound
	// once per call, so the outer call isn't deferred into, and repeated by,
	// each inner call.
	return ok({
		text: context.render({ ...type, returnType: verbatim(text) }),
		apply: (expression) => {
			const call = `${expression}(...${args})`;
			if (named) {
				return arrow({
					params: `...${args}`,
					body: apply(bound),
					before: `const ${bound} = ${call};`,
				});
			}

			return arrow({ params: `...${args}`, body: apply(call) });
		},
		named: true,
	});
}

/**
 * Renders an arrow function with a braced body, so generated code stays
 * bracketed however Biome wraps it.
 */
function arrow({
	params,
	body,
	before,
}: {
	params: string;
	body: string;
	before?: string;
}): string {
	const statements = before === undefined ? "" : `${before} `;

	return `(${params}) => { ${statements}return ${body}; }`;
}

/** A type node that renders as `text` unchanged. */
function verbatim(text: string): TypeNode {
	return { kind: "ref", name: text, args: [], resolution: { kind: "global" } };
}

function planValue({
	type,
	context,
	depth,
}: {
	type: TypeNode;
	context: ConvertContext;
	depth: number;
}): Result<Value, string> {
	if (
		type.kind === "ref" &&
		type.resolution.kind === "global" &&
		type.name === "Promise" &&
		type.args.length === 1
	) {
		return planPromise({ type, context, depth });
	}
	if (
		type.kind === "function" &&
		!type.constructor &&
		type.typeParams.length === 0
	) {
		return planFunction({ type, context, depth });
	}

	const parameter = context.parameter?.(type);
	if (parameter !== undefined) {
		return ok({
			text: parameter.text,
			apply: (expression) => `${parameter.convert}(${expression})`,
			named: false,
		});
	}

	const target = context.wrapTarget(type);
	if (target === undefined || type.kind !== "ref") {
		return ok(unconverted({ type, context }));
	}

	const args: Value[] = [];
	for (const arg of type.args) {
		const planned = planValue({ type: arg, context, depth: depth + 1 });
		if (!planned.ok) return planned;
		args.push(planned.value);
	}

	const mappers = context.mappers(target);
	const maps: string[] = [];
	for (const [i, arg] of args.entries()) {
		if (arg.apply === undefined) continue;

		const mapper = mappers[i];
		if (mapper === undefined) {
			return err(
				`${target}'s type argument ${i} names a main class but ${target} has no mapper for it; add one to its \`mappers\``,
			);
		}
		const item = local(`value${depth}`);
		maps.push(`.${mapper}(${arrow({ params: item, body: arg.apply(item) })})`);
	}

	const text =
		args.length === 0
			? target
			: `${target}<${args.map((arg) => arg.text).join(", ")}>`;

	return ok({
		text,
		apply: (expression) => `${target}.fromMini(${expression})${maps.join("")}`,
		named: false,
		target,
	});
}

/**
 * Plans a top-level intersection naming one wrap target, a mini class with a
 * view (`Schema<I, O, E> & ObjectView<S>`): the target is spelled as its main
 * class, the other members as they are, and the value is converted with the
 * target's `fromMiniView`, which copies the view's own properties. An
 * intersection naming no wrap target needs no conversion.
 */
function planIntersection({
	type,
	context,
}: {
	type: Extract<TypeNode, { kind: "intersection" }>;
	context: ConvertContext;
}): Result<Value, string> {
	const targets = type.types.filter((member) => {
		return context.wrapTarget(member) !== undefined;
	});
	const [member, ...others] = targets;
	if (member === undefined) {
		const text = type.types.map(context.render).join(" & ");

		return ok({ text, apply: undefined, named: false });
	}
	const target = context.wrapTarget(member);
	if (others.length > 0 || target === undefined) {
		return err(
			"an intersection may name one wrap target, the class its view is on",
		);
	}
	if (!context.views(target)) {
		const narrows = type.types.every((part) => {
			return part === member || isEnum(part);
		});
		if (narrows) return ok(planNarrowing({ type, member, target, context }));

		return err(
			`${target} & … needs ${target}.fromMiniView; set \`views\` on ${target}'s feature or wrap target`,
		);
	}

	const nested = member.kind === "ref" ? member.args : [];
	const converts = nested.some((arg) => {
		const plannedArg = planValue({ type: arg, context, depth: 1 });
		return !plannedArg.ok || plannedArg.value.apply !== undefined;
	});
	const planned = planValue({ type: member, context, depth: 0 });
	if (!planned.ok) return planned;
	if (converts) {
		return err(
			`${target}'s type arguments name a main class, which an intersection with its view can't convert`,
		);
	}
	const text = type.types
		.map((part) => {
			if (part === member) return planned.value.text;

			return context.render(part);
		})
		.join(" & ");
	// {}

	return ok({
		text,
		apply: (expression) => `${target}.fromMiniView(${expression})`,
		named: false,
		target,
	});
}

/**
 * Plans a top-level intersection of one wrap target that has no views with
 * enum `Enum`s only: a narrowing of its variants
 * (`Enum<Eliminate<V, "Failed">> & JobEnd<T>`). The target is spelled as its main class with its type arguments as they are
 * (the narrowing names them in mini, so converting them would break it),
 * and the value converts through `fromMini`, with the mini value's own
 * properties assigned on, so the main value is typed as the narrowing too.
 */
function planNarrowing({
	type,
	member,
	target,
	context,
}: {
	type: Extract<TypeNode, { kind: "intersection" }>;
	member: TypeNode;
	target: string;
	context: ConvertContext;
}): Value {
	const args = member.kind === "ref" ? member.args.map(context.render) : [];
	const spelled = args.length === 0 ? target : `${target}<${args.join(", ")}>`;
	const text = type.types
		.map((part) => {
			if (part === member) return spelled;

			return context.render(part);
		})
		.join(" & ");
	// {}

	return {
		text,
		apply: (expression) => {
			return `Object.assign(${target}.fromMini(${expression}), ${expression})`;
		},
		named: true,
		target,
	};
}

/**
 * The entrypoints enum's `Enum` class is imported from: its core feature
 * and its mini paths (`@sekhmet/enum/core/mini`, `…/core/mini/core`).
 */
const ENUM_CORE = "@sekhmet/enum/core";

/**
 * Whether a type is enum's own `Enum` class, which a narrowing names: an
 * `Enum` imported from enum's core entrypoints, under any local name. Any
 * other type named `Enum` is foreign, so its intersection fails generation.
 */
function isEnum(type: TypeNode): boolean {
	if (type.kind !== "ref" || type.resolution.kind !== "import") return false;

	const { specifier, name } = type.resolution;
	const fromCore =
		specifier === ENUM_CORE || specifier.startsWith(`${ENUM_CORE}/`);
	return fromCore && name === "Enum";
}

/** Plans a top-level return type: an intersection with a view, or a value. */
function planTopLevel({
	type,
	context,
}: {
	type: TypeNode;
	context: ConvertContext;
}): Result<Value, string> {
	if (type.kind === "intersection") return planIntersection({ type, context });

	return planValue({ type, context, depth: 0 });
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * Plans a returned interface that main re-declares: each required field
 * whose type converts is replaced on a spread of the mini value. An
 * optional field can't convert (`exactOptionalPropertyTypes` forbids
 * writing it as `undefined`), so one that would fails generation.
 */
function planRecord({
	record,
	context,
}: {
	record: RecordPlan;
	context: ConvertContext;
}): Result<Converted, string> {
	const fields: { name: string; apply: Apply }[] = [];
	for (const field of record.fields) {
		if (field.type === undefined) continue;

		const planned = planValue({ type: field.type, context, depth: 0 });
		if (!planned.ok) return planned;
		const { apply } = planned.value;
		if (apply === undefined) continue;

		if (field.optional) {
			return err(
				`the returned interface's optional field \`${field.name}\` names a main class, which can't be converted; make it required`,
			);
		}
		if (!IDENTIFIER.test(field.name)) {
			return err(
				`the returned interface's field \`${field.name}\` names a main class but isn't an identifier`,
			);
		}
		fields.push({ name: field.name, apply });
	}

	if (fields.length === 0) {
		return ok({ text: record.text, conversion: { kind: "none" } });
	}

	return ok({ text: record.text, conversion: { kind: "record", fields } });
}

/** An `Enum<Eliminate<V, "K">>`'s parts: the `Eliminate`, its variants and its kind. */
interface Elimination {
	readonly eliminate: Extract<TypeNode, { kind: "ref" }>;
	readonly variants: Extract<TypeNode, { kind: "ref" }>;
	readonly kind: string;
}

/** Reads `Enum<Eliminate<V, "K">>`, eliminating one string-literal kind. */
function eliminationOf(type: TypeNode): Elimination | undefined {
	if (type.kind !== "ref" || !isEnum(type)) return undefined;

	const [eliminate] = type.args;
	if (eliminate?.kind !== "ref" || eliminate.name !== "Eliminate") {
		return undefined;
	}
	const [variants, kind] = eliminate.args;
	if (variants?.kind !== "ref" || kind?.kind !== "literal") return undefined;
	if (!/^"[^"\\]*"$/.test(kind.text)) return undefined;

	return { eliminate, variants, kind: kind.text.slice(1, -1) };
}

/** `type` with its type argument at `index` spelled as `text`. */
function withArg({
	type,
	index,
	text,
}: {
	type: Extract<TypeNode, { kind: "ref" }>;
	index: number;
	text: string;
}): Extract<TypeNode, { kind: "ref" }> {
	const args = type.args.map((arg, i) => (i === index ? verbatim(text) : arg));

	return { ...type, args };
}

/**
 * Plans a return with a {@linkcode ReturnMapper}: a narrowing of the primary
 * (`Enum<Eliminate<V<A>, "K">> & P<A>`) whose type argument `A`, at the
 * position the mapper's method maps, is the wrap target the function built
 * itself. `A` is spelled as its main class in both members, the value
 * converts through `fromMini` and then the mapper, and the body re-applies
 * the narrowing the mapping widened.
 */
function planMapped({
	type,
	context,
	returnMapper,
}: {
	type: TypeNode;
	context: ConvertContext;
	returnMapper: ReturnMapper;
}): Result<Converted, string> {
	const { name, map, target } = returnMapper;
	const shape = `a return mapper needs a narrowing return, \`Enum<Eliminate<V, "Kind">> & Primary<…>\``;
	if (type.kind !== "intersection" || type.types.length !== 2) {
		return err(shape);
	}
	const member = type.types.find((part) => {
		return context.wrapTarget(part) !== undefined;
	});
	const primary = member === undefined ? undefined : context.wrapTarget(member);
	const narrowing = type.types.find((part) => part !== member);
	const elimination = narrowing && eliminationOf(narrowing);
	if (
		member?.kind !== "ref" ||
		primary === undefined ||
		narrowing?.kind !== "ref" ||
		elimination === undefined
	) {
		return err(shape);
	}

	const index = context.mappers(primary).indexOf(map);
	const arg = member.args[index];
	if (arg === undefined) {
		return err(
			`${primary} has no mapper \`${map}\` for a type argument; add it to its \`mappers\``,
		);
	}
	if (context.wrapTarget(arg) !== target) {
		return err(
			`${primary}'s type argument ${index} isn't \`${target}\`, the return mapper's target`,
		);
	}
	const { eliminate, variants, kind } = elimination;
	const variantArg = variants.args[index];
	if (
		variantArg === undefined ||
		// Compared as data: rendering would import a mini name main never spells.
		JSON.stringify(variantArg) !== JSON.stringify(arg)
	) {
		return err(
			`the narrowing's variants must take ${primary}'s type argument ${index} at the same position`,
		);
	}

	const planned = planValue({ type: arg, context, depth: 0 });
	if (!planned.ok) return planned;
	const { text: argText, apply: convertArg } = planned.value;
	if (convertArg === undefined) return err(`${target} has no main class`);

	const spelledVariants = withArg({ type: variants, index, text: argText });
	const spelledNarrowing: TypeNode = {
		...narrowing,
		args: [
			{
				...eliminate,
				args: eliminate.args.map((part) => {
					return part === variants ? spelledVariants : part;
				}),
			},
		],
	};
	const args = member.args.map((part, i) => {
		return i === index ? argText : context.render(part);
	});
	const spelled = `${primary}<${args.join(", ")}>`;
	const text = type.types
		.map((part) => {
			return part === member ? spelled : context.render(spelledNarrowing);
		})
		.join(" & ");
	// {}
	const item = local("value0");

	return ok({
		text,
		conversion: {
			kind: "narrowed",
			apply: (expression) => {
				return `${primary}.fromMini(${expression}).${map}(${arrow({ params: item, body: convertArg(item) })})`;
			},
			name,
			eliminated: kind,
		},
	});
}

/**
 * Plans how a value of an interface main re-declares converts: each
 * required field naming a main class is replaced on a spread of the mini
 * value (a variant payload, as `fromMini` converts it).
 *
 * @param options.record - The interface's main spelling and fields
 * @param options.context - The generated module's wrap targets and renderer
 * @returns The main spelling and the record conversion, or why a field
 *   can't be converted
 */
export function convertRecord({
	record,
	context,
}: {
	record: RecordPlan;
	context: ConvertContext;
}): Result<Converted, string> {
	return planRecord({ record, context });
}

/**
 * Plans how a type in a converted position outside a return type (a field
 * of an interface main re-declares) is spelled in main.
 *
 * @param options.type - The mini type
 * @param options.context - The generated module's wrap targets and renderer
 * @returns The main spelling and, when a value of it converts, how, or why
 *   a wrap target can't be converted
 */
export function convertValue({
	type,
	context,
}: {
	type: TypeNode;
	context: ConvertContext;
}): Result<
	{ readonly text: string; readonly apply: Apply | undefined },
	string
> {
	const planned = planValue({ type, context, depth: 0 });
	if (!planned.ok) return planned;

	return ok({ text: planned.value.text, apply: planned.value.apply });
}

function isVoidLike(type: TypeNode | undefined): boolean {
	return (
		type === undefined ||
		(type.kind === "keyword" &&
			(type.keyword === "void" || type.keyword === "undefined"))
	);
}

/**
 * Plans a returned union of one member that converts and the `undefined`
 * and/or `null` keywords (`Issue<unknown> | undefined`): the member is
 * spelled as main, and a nullish value is returned unchanged before the rest
 * converts. Any other union, or one whose member needs no conversion, is
 * left to the caller (`undefined`), which keeps it mini.
 */
function planOptional({
	type,
	context,
}: {
	type: Extract<TypeNode, { kind: "union" }>;
	context: ConvertContext;
}): Result<Converted, string> | undefined {
	const nullish: Nullish[] = [];
	const members: TypeNode[] = [];
	for (const member of type.types) {
		const keyword = nullishKeyword(member);
		if (keyword === undefined) {
			members.push(member);
		} else if (!nullish.includes(keyword)) {
			nullish.push(keyword);
		}
	}

	const [member, ...others] = members;
	if (member === undefined || others.length > 0 || nullish.length === 0) {
		return undefined;
	}

	const planned = planTopLevel({ type: member, context });
	if (!planned.ok) return planned;

	const { apply } = planned.value;
	if (apply === undefined) return undefined;

	const text = type.types
		.map((part) => {
			return part === member ? planned.value.text : context.render(part);
		})
		.join(" | ");
	// {}

	return ok({ text, conversion: { kind: "optional", apply, nullish } });
}

/**
 * Plans how a mini return type is spelled and converted in main.
 *
 * @param options.type - The mini return type
 * @param options.context - The generated module's wrap targets and renderer
 * @param options.returnMapper - The function's return mapper, if it has one
 * @returns The plan, or why a wrap target can't be converted
 */
export function convertReturn({
	type,
	context,
	returnMapper,
}: {
	type: TypeNode;
	context: ConvertContext;
	returnMapper?: ReturnMapper | undefined;
}): Result<Converted, string> {
	if (returnMapper !== undefined) {
		return planMapped({ type, context, returnMapper });
	}

	if (type.kind === "tuple") {
		const elements: { rest: boolean; apply: Apply | undefined }[] = [];
		const texts = new Map<TypeNode, string>();
		for (const element of type.elements) {
			if (element.kind === "optional" || element.kind === "rest") {
				elements.push({ rest: element.kind === "rest", apply: undefined });
				continue;
			}
			const planned = planValue({ type: element, context, depth: 0 });
			if (!planned.ok) return planned;
			texts.set(element, planned.value.text);
			elements.push({ rest: false, apply: planned.value.apply });
		}

		const hasOptional = type.elements.some((e) => e.kind === "optional");
		if (hasOptional || elements.every((e) => e.apply === undefined)) {
			return ok({ text: context.render(type), conversion: { kind: "none" } });
		}

		const text = renderTuple({
			tuple: type,
			render: (element) => texts.get(element) ?? context.render(element),
		});

		return ok({ text, conversion: { kind: "tuple", elements } });
	}

	if (
		type.kind === "ref" &&
		type.resolution.kind === "global" &&
		ITERABLES.has(type.name)
	) {
		const [yielded, returned, ...rest] = type.args;
		if (yielded !== undefined && isVoidLike(returned)) {
			const planned = planValue({ type: yielded, context, depth: 0 });
			if (!planned.ok) return planned;

			const { apply } = planned.value;
			if (apply !== undefined) {
				const others = [returned, ...rest]
					.filter((arg) => arg !== undefined)
					.map(context.render);
				const text = `${type.name}<${[planned.value.text, ...others].join(", ")}>`;

				return ok({ text, conversion: { kind: "iterable", apply } });
			}
		}
	}

	if (
		type.kind === "ref" &&
		type.resolution.kind === "global" &&
		type.name === "AsyncIterableIterator"
	) {
		const [yielded, returned, ...rest] = type.args;
		if (yielded !== undefined && isVoidLike(returned) && rest.length === 0) {
			const planned = planValue({ type: yielded, context, depth: 0 });
			if (!planned.ok) return planned;

			const { apply } = planned.value;
			if (apply !== undefined) {
				const others = returned === undefined ? [] : [context.render(returned)];
				const text = `${type.name}<${[planned.value.text, ...others].join(", ")}>`;

				return ok({ text, conversion: { kind: "asyncIterable", apply } });
			}
		}
	}

	if (type.kind === "union") {
		const optional = planOptional({ type, context });
		if (optional !== undefined) return optional;
	}

	const record = context.record(type);
	if (record !== undefined) return planRecord({ record, context });

	const planned = planTopLevel({ type, context });
	if (!planned.ok) return planned;

	const { text, apply, named, target } = planned.value;
	if (apply === undefined) return ok({ text, conversion: { kind: "none" } });

	return ok({ text, conversion: { kind: "value", apply, named, target } });
}

/**
 * Renders the statements that return a converted mini call.
 *
 * @param options.call - The mini call expression
 * @param options.conversion - How its value is converted
 * @param options.isVoid - Whether the return type is `void` (no `return`)
 * @param options.indent - The indentation of each statement
 * @returns The body statements
 */
export function convertedBody({
	call,
	conversion,
	isVoid,
	indent,
	identity = false,
}: {
	call: string;
	conversion: Conversion;
	isVoid: boolean;
	indent: string;
	identity?: boolean;
}): string {
	switch (conversion.kind) {
		case "none":
			return isVoid ? `${call};` : `return ${call};`;
		case "value": {
			const { target } = conversion;
			if (identity && target !== undefined) {
				return identityBody({ call, target, apply: conversion.apply, indent });
			}
			if (conversion.named) {
				const converted = local("converted");

				return `const ${converted} = ${call};\n${indent}return ${conversion.apply(converted)};`;
			}

			return `return ${conversion.apply(call)};`;
		}
		case "narrowed": {
			const mapped = local("mapped");
			const message = `${conversion.name} produced a ${conversion.eliminated} variant`;

			return `const ${mapped} = ${conversion.apply(call)};\n${indent}assertEliminated(${mapped}, "${conversion.eliminated}", "${message}");\n\n${indent}return ${mapped};`;
		}
		case "optional": {
			const converted = local("converted");
			const checks = conversion.nullish.map((keyword) => {
				return `${converted} === ${keyword}`;
			});

			return `const ${converted} = ${call};\n${indent}if (${checks.join(" || ")}) {\n${indent}\treturn ${converted};\n${indent}}\n\n${indent}return ${conversion.apply(converted)};`;
		}
		case "iterable": {
			const item = local("item");

			return `for (const ${item} of ${call}) {\n${indent}\tyield ${conversion.apply(item)};\n${indent}}`;
		}
		case "asyncIterable":
			return asyncIterableBody({ call, apply: conversion.apply, indent });
		case "tuple": {
			const names = conversion.elements.map(({ rest }, i) => {
				return `${rest ? "..." : ""}${local(`element${i}`)}`;
			});
			const values = conversion.elements.map(({ rest, apply }, i) => {
				const name = local(`element${i}`);
				if (rest) return `...${name}`;
				if (apply === undefined) return name;

				return apply(name);
			});

			return `const [${names.join(", ")}] = ${call};\n${indent}return [${values.join(", ")}];`;
		}
		case "record": {
			const converted = local("converted");
			const fields = conversion.fields.map(({ name, apply }) => {
				return `${name}: ${apply(`${converted}.${name}`)}`;
			});

			return `const ${converted} = ${call};\n${indent}return { ...${converted}, ${fields.join(", ")} };`;
		}
	}
}

/**
 * The body that wraps a mini async iterator so each yielded value converts:
 * the mini iterator is made at once, `next` converts what it yields, and
 * `return` forwards to it.
 */
function asyncIterableBody({
	call,
	apply,
	indent,
}: {
	call: string;
	apply: Apply;
	indent: string;
}): string {
	const iterator = local("iterator");
	const mapped = local("mapped");
	const step = local("step");
	const i1 = `${indent}\t`;
	const i2 = `${indent}\t\t`;
	const i3 = `${indent}\t\t\t`;

	return [
		`const ${iterator} = ${call};`,
		`${indent}const ${mapped} = {`,
		`${i1}next: async () => {`,
		`${i2}const ${step} = await ${iterator}.next();`,
		`${i2}if (${step}.done === true) {`,
		`${i3}return ${step};`,
		`${i2}}`,
		`${i2}return { done: false as const, value: ${apply(`${step}.value`)} };`,
		`${i1}},`,
		`${i1}return: async () => {`,
		`${i2}await ${iterator}.return?.();`,
		`${i2}return { done: true as const, value: undefined };`,
		`${i1}},`,
		`${i1}[Symbol.asyncIterator]() {`,
		`${i2}return this;`,
		`${i1}},`,
		`${indent}};`,
		`${indent}return ${mapped};`,
	].join("\n");
}

/**
 * The body of a function that returns its receiver itself (`brand`): a
 * value that is already the main class (a subclass included) is returned
 * as is, so its identity and members survive; only a mini value is
 * converted.
 */
function identityBody({
	call,
	target,
	apply,
	indent,
}: {
	call: string;
	target: string;
	apply: Apply;
	indent: string;
}): string {
	const value = local("value");
	const check = `const ${value} = ${call};\n${indent}if (${value} instanceof ${target}) return ${value};`;

	return `${check}\n\n${indent}return ${apply(value)};`;
}

/**
 * A key identifying a conversion's runtime behaviour, so overloads can be
 * checked to agree on it.
 *
 * @param conversion - The conversion
 * @returns A string equal for conversions that convert the same way
 */
export function conversionKey(conversion: Conversion): string {
	switch (conversion.kind) {
		case "none":
			return "none";
		case "value":
			return `value:${conversion.named}:${conversion.apply("x")}`;
		case "narrowed":
			return `narrowed:${conversion.eliminated}:${conversion.apply("x")}`;
		case "iterable":
			return `iterable:${conversion.apply("x")}`;
		case "asyncIterable":
			return `asyncIterable:${conversion.apply("x")}`;
		case "optional":
			return `optional:${conversion.nullish.join("|")}:${conversion.apply("x")}`;
		case "tuple":
			return `tuple:${conversion.elements.map((e) => `${e.rest}:${e.apply?.("x") ?? ""}`).join(",")}`;
		case "record":
			return `record:${conversion.fields.map((f) => `${f.name}:${f.apply("x")}`).join(",")}`;
	}
}
