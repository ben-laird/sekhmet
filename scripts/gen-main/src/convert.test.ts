import { assert, assertEquals } from "@std/assert";
import {
	type ConvertContext,
	conversionKey,
	convertedBody,
	convertReturn,
} from "./convert.ts";
import type { TypeNode } from "./doc.ts";

const ref = (name: string, args: TypeNode[] = []): TypeNode => ({
	kind: "ref",
	name,
	args,
	resolution: { kind: "local" },
});

/** Enum's own `Enum`, as a mini module imports it. */
const enumRef = (args: TypeNode[]): TypeNode => ({
	kind: "ref",
	name: "Enum",
	args,
	resolution: {
		kind: "import",
		specifier: "@sekhmet/enum/core/mini",
		name: "Enum",
	},
});

const CONTEXT: ConvertContext = {
	record: () => undefined,
	render: (type) => (type.kind === "ref" ? `mini.${type.name}` : "?"),
	wrapTarget: (type) =>
		type.kind === "ref" && ["Option", "Result"].includes(type.name)
			? type.name
			: undefined,
	mappers: (target) => (target === "Result" ? ["map", "mapErr"] : ["map"]),
	views: (target) => target === "Option",
};

/** `Pair<A>`, an interface main re-declares, with an `Option<A>` field. */
const PAIR_CONTEXT: ConvertContext = {
	...CONTEXT,
	record: (type) => {
		if (type.kind !== "ref" || type.name !== "Pair") return undefined;

		return {
			text: "Pair<A>",
			fields: [
				{
					name: "option",
					optional: false,
					readonly: false,
					type: ref("Option", [ref("A")]),
				},
				{ name: "label", optional: false, readonly: false, type: ref("Label") },
			],
		};
	},
};

Deno.test("convertReturn converts a returned record's converting fields", () => {
	// Given: a function returning Pair<A>, whose option field is an Option
	const type = ref("Pair", [ref("A")]);

	// When: planning it and rendering the body of its wrapper
	const planned = convertReturn({ type, context: PAIR_CONTEXT });

	assert(planned.ok);
	const body = convertedBody({
		call: "mini.pair(a)",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "\t",
	});

	// Then: it keeps main's name and replaces only option on a spread of the mini value
	assertEquals(planned.value.text, "Pair<A>");

	assertEquals(
		body,
		"const $converted = mini.pair(a);\n\treturn { ...$converted, option: Option.fromMini($converted.option) };",
	);

	assertEquals(
		conversionKey(planned.value.conversion),
		"record:option:Option.fromMini(x)",
	);
});

Deno.test("convertReturn rejects a returned record's optional converting field", () => {
	// Given: a record whose Option field is optional
	const context: ConvertContext = {
		...CONTEXT,
		record: () => ({
			text: "Pair<A>",
			fields: [
				{
					name: "option",
					optional: true,
					readonly: false,
					type: ref("Option", [ref("A")]),
				},
			],
		}),
	};

	// When: planning a return of it
	const planned = convertReturn({ type: ref("Pair"), context });

	// Then: it fails, naming the field
	assert(!planned.ok);

	assertEquals(
		planned.error,
		"the returned interface's optional field `option` names a main class, which can't be converted; make it required",
	);
});

Deno.test("convertReturn leaves types without wrap targets alone", () => {
	// Given: a return type naming no wrap target
	const type = ref("Other");

	// When: planning it
	const planned = convertReturn({ type, context: CONTEXT });

	// Then: it keeps its mini spelling and needs no conversion
	assert(planned.ok);

	assertEquals(planned.value.text, "mini.Other");

	assertEquals(planned.value.conversion.kind, "none");
});

Deno.test("convertReturn maps wrap targets in each mapped type argument", () => {
	// Given: Result<Option<A>, Option<B>>
	const type = ref("Result", [
		ref("Option", [ref("A")]),
		ref("Option", [ref("B")]),
	]);

	// When: planning it and rendering its body
	const planned = convertReturn({ type, context: CONTEXT });

	assert(planned.ok);
	const body = convertedBody({
		call: "f()",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "",
	});

	// Then: both arguments convert through their own mapper
	assertEquals(planned.value.text, "Result<Option<mini.A>, Option<mini.B>>");

	assertEquals(
		body,
		"return Result.fromMini(f()).map(($value0) => { return Option.fromMini($value0); }).mapErr(($value0) => { return Option.fromMini($value0); });",
	);
});

Deno.test("convertReturn converts an Option's value through the option's map", () => {
	// Given: Option<Result<A, E>>, Option's one mapper being map
	const type = ref("Option", [ref("Result", [ref("A"), ref("E")])]);

	// When: planning it and rendering its body
	const planned = convertReturn({ type, context: CONTEXT });

	assert(planned.ok);
	const body = convertedBody({
		call: "f()",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "",
	});

	// Then: the option becomes main, and its result converts through its map
	assertEquals(planned.value.text, "Option<Result<mini.A, mini.E>>");

	assertEquals(
		body,
		"return Option.fromMini(f()).map(($value0) => { return Result.fromMini($value0); });",
	);
});

Deno.test("convertReturn leaves tuples with optional elements unconverted", () => {
	// Given: a tuple whose second element is optional
	const type: TypeNode = {
		kind: "tuple",
		elements: [ref("Option"), { kind: "optional", type: ref("Option") }],
	};

	// When: planning it
	const planned = convertReturn({ type, context: CONTEXT });

	// Then: it isn't converted, since destructuring would change its length
	assert(planned.ok);

	assertEquals(planned.value.conversion.kind, "none");
});

Deno.test("conversionKey tells conversions apart", () => {
	// Given: two value conversions that wrap differently
	const a = {
		kind: "value",
		apply: (e: string) => `A.fromMini(${e})`,
		named: false,
		target: "A",
	} as const;
	const b = {
		kind: "value",
		apply: (e: string) => `B.fromMini(${e})`,
		named: false,
		target: "B",
	} as const;

	// When: keying them, and a conversion like a that binds its value first
	const keys = [
		conversionKey(a),
		conversionKey(b),
		conversionKey({ kind: "none" }),
		conversionKey({ ...a, named: true }),
	];

	// Then: every key differs
	assertEquals(new Set(keys).size, 4);
});

const promise = (inner: TypeNode): TypeNode => ({
	kind: "ref",
	name: "Promise",
	args: [inner],
	resolution: { kind: "global" },
});

const fn = (
	returnType: TypeNode,
	typeParams: { name: string }[] = [],
): TypeNode => ({
	kind: "function",
	constructor: false,
	typeParams: typeParams.map(({ name }) => ({
		name,
		constraint: undefined,
		default: undefined,
	})),
	params: [{ kind: "rest", name: "args", type: ref("A") }],
	returnType,
});

/** CONTEXT, also rendering function and global types. */
const FUNCTION_CONTEXT: ConvertContext = {
	...CONTEXT,
	render: (type) => {
		if (type.kind === "function") {
			return `(...args: mini.A) => ${FUNCTION_CONTEXT.render(type.returnType)}`;
		}
		if (type.kind === "ref" && type.resolution.kind === "global") {
			const args = type.args.map(FUNCTION_CONTEXT.render);

			return args.length === 0 ? type.name : `${type.name}<${args.join(", ")}>`;
		}

		return CONTEXT.render(type);
	},
};

const bodyOf = (type: TypeNode): { text: string; body: string } => {
	const planned = convertReturn({ type, context: FUNCTION_CONTEXT });

	assert(planned.ok);

	return {
		text: planned.value.text,
		body: convertedBody({
			call: "f()",
			conversion: planned.value.conversion,
			isVoid: false,
			indent: "",
		}),
	};
};

Deno.test("convertReturn converts a promise's fulfilled value", () => {
	// Given: Promise<Result<A, E>>
	const type = promise(ref("Result", [ref("A"), ref("E")]));

	// When: planning it and rendering its body
	const { text, body } = bodyOf(type);

	// Then: the result converts once the promise fulfills
	assertEquals(text, "Promise<Result<mini.A, mini.E>>");

	assertEquals(
		body,
		"return f().then(($value0) => { return Result.fromMini($value0); });",
	);
});

/** A `Vow<inner>`, imported from vow as a mini module would import it. */
const vow = (inner: TypeNode): TypeNode => ({
	kind: "ref",
	name: "Vow",
	args: [inner],
	resolution: {
		kind: "import",
		specifier: "@sekhmet/vow/mini/core",
		name: "Vow",
	},
});

/** FUNCTION_CONTEXT, with `Vow` a wrap target mapped by its `map`. */
const VOW_CONTEXT: ConvertContext = {
	...FUNCTION_CONTEXT,
	wrapTarget: (type) => {
		if (type.kind === "ref" && type.name === "Vow") return "Vow";

		return FUNCTION_CONTEXT.wrapTarget(type);
	},
	mappers: (target) => {
		return target === "Vow" ? ["map"] : FUNCTION_CONTEXT.mappers(target);
	},
};

const vowBodyOf = (type: TypeNode): { text: string; body: string } => {
	const planned = convertReturn({ type, context: VOW_CONTEXT });

	assert(planned.ok);

	return {
		text: planned.value.text,
		body: convertedBody({
			call: "f()",
			conversion: planned.value.conversion,
			isVoid: false,
			indent: "",
		}),
	};
};

Deno.test("convertReturn converts a Vow and its value through the vow's map", () => {
	// Given: Vow<Result<A, E>>, Vow a wrap target
	const type = vow(ref("Result", [ref("A"), ref("E")]));

	// When: planning it and rendering its body
	const { text, body } = vowBodyOf(type);

	// Then: the vow becomes main, and its result converts through its map
	assertEquals(text, "Vow<Result<mini.A, mini.E>>");

	assertEquals(
		body,
		"return Vow.fromMini(f()).map(($value0) => { return Result.fromMini($value0); });",
	);
});

Deno.test("convertReturn converts a Vow nested in a wrap target", () => {
	// Given: Result<Vow<Option<A>>, E>
	const type = ref("Result", [vow(ref("Option", [ref("A")])), ref("E")]);

	// When: planning it and rendering its body
	const { body } = vowBodyOf(type);

	// Then: the result's value maps to a main vow, whose value converts in turn
	assertEquals(
		body,
		"return Result.fromMini(f()).map(($value0) => { return Vow.fromMini($value0).map(($value1) => { return Option.fromMini($value1); }); });",
	);
});

Deno.test("convertReturn converts a Vow of a plain value to the main Vow", () => {
	// Given: Vow<A>, whose value names no wrap target
	const type = vow(ref("A"));

	// When: planning it and rendering its body
	const { text, body } = vowBodyOf(type);

	// Then: the vow itself still becomes main
	assertEquals(text, "Vow<mini.A>");

	assertEquals(body, "return Vow.fromMini(f());");
});

Deno.test("convertReturn converts what a returned function returns", () => {
	// Given: (...args: A) => Result<A, E>
	const type = fn(ref("Result", [ref("A"), ref("E")]));

	// When: planning it and rendering its body
	const { text, body } = bodyOf(type);

	// Then: the mini call runs once, and each call of its function converts
	assertEquals(text, "(...args: mini.A) => Result<mini.A, mini.E>");

	assertEquals(
		body,
		"const $converted = f();\nreturn (...$args0) => { return Result.fromMini($converted(...$args0)); };",
	);
});

Deno.test("convertReturn converts a returned function's promise", () => {
	// Given: (...args: A) => Promise<Option<A>>
	const type = fn(promise(ref("Option", [ref("A")])));

	// When: planning it and rendering its body
	const { text, body } = bodyOf(type);

	// Then: each call's promise converts its value when it fulfills
	assertEquals(text, "(...args: mini.A) => Promise<Option<mini.A>>");

	assertEquals(
		body,
		"const $converted = f();\nreturn (...$args0) => { return $converted(...$args0).then(($value1) => { return Option.fromMini($value1); }); };",
	);
});

Deno.test("convertReturn converts functions and promises nested in a wrap target", () => {
	// Given: Result<() => Option<A>, Promise<Option<E>>>
	const type = ref("Result", [
		fn(ref("Option", [ref("A")])),
		promise(ref("Option", [ref("E")])),
	]);

	// When: planning it and rendering its body
	const { body } = bodyOf(type);

	// Then: each mapper converts its argument, reading the mapped value by name
	assertEquals(
		body,
		"return Result.fromMini(f()).map(($value0) => { return (...$args1) => { return Option.fromMini($value0(...$args1)); }; }).mapErr(($value0) => { return $value0.then(($value1) => { return Option.fromMini($value1); }); });",
	);
});

Deno.test("convertReturn leaves promises and functions of other types alone", () => {
	// Given: a promise and a function naming no wrap target
	const types = [promise(ref("Other")), fn(ref("Other"))];

	// When: planning each
	const kinds = types.map((type) => {
		const planned = convertReturn({ type, context: FUNCTION_CONTEXT });

		assert(planned.ok);
		return planned.value.conversion.kind;
	});

	// Then: neither needs a conversion
	assertEquals(kinds, ["none", "none"]);
});

Deno.test("convertReturn calls each level of a curried function once", () => {
	// Given: (...args: A) => (...args: A) => Result<A, E>
	const type = fn(fn(ref("Result", [ref("A"), ref("E")])));

	// When: planning it and rendering its body
	const { body } = bodyOf(type);

	// Then: each call binds its returned function before wrapping it, so the
	// outer call runs once per outer call, not once per inner call
	assertEquals(
		body,
		"const $converted = f();\nreturn (...$args0) => { const $converted0 = $converted(...$args0); return (...$args1) => { return Result.fromMini($converted0(...$args1)); }; };",
	);
});

Deno.test("convertReturn's curried wrapper runs each call once", () => {
	// Given: a curried mini function counting its outer and inner calls
	const calls = { outer: 0, inner: 0 };
	const curried = () => {
		calls.outer += 1;
		return () => {
			calls.inner += 1;
			return calls.inner;
		};
	};
	const { body } = bodyOf(fn(fn(ref("Result", [ref("A")]))));
	const Result = { fromMini: (value: number) => value };
	const wrap = new Function("f", "Result", body);

	// When: the wrapper's outer function is called once and its result twice
	const outer = wrap(() => curried, Result);
	const inner = outer();
	const results = [inner(), inner()];

	// Then: the outer mini call ran once, and each inner call ran once
	assertEquals(calls, { outer: 1, inner: 2 });

	assertEquals(results, [1, 2]);
});

Deno.test("convertReturn leaves generic function types alone", () => {
	// Given: <T>(...args: A) => Option<A>, whose wrapper couldn't stay generic
	const type = fn(ref("Option", [ref("A")]), [{ name: "T" }]);

	// When: planning it
	const planned = convertReturn({ type, context: FUNCTION_CONTEXT });

	// Then: it keeps its mini type
	assert(planned.ok);

	assertEquals(planned.value.conversion.kind, "none");
});

Deno.test("convertReturn converts an intersection's one wrap target through fromMiniView", () => {
	// Given: Option<A> & View<B>, Option's main class having fromMiniView
	const type: TypeNode = {
		kind: "intersection",
		types: [ref("Option", [ref("A")]), ref("View", [ref("B")])],
	};

	// When: planning it and rendering its body
	const planned = convertReturn({ type, context: CONTEXT });

	assert(planned.ok);
	const body = convertedBody({
		call: "f()",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "",
	});

	// Then: the target is spelled main, the view as it is, and the value
	// keeps its view's own properties
	assertEquals(planned.value.text, "Option<mini.A> & mini.View");

	assertEquals(body, "return Option.fromMiniView(f());");
});

Deno.test("convertReturn converts a narrowing of a target without views through fromMini", () => {
	// Given: Enum<Narrowed<Option>> & Result<Option<A>, B>, Result having no views
	const type: TypeNode = {
		kind: "intersection",
		types: [
			enumRef([ref("Narrowed", [ref("Option")])]),
			ref("Result", [ref("Option", [ref("A")]), ref("B")]),
		],
	};

	// When: planning it and rendering its body
	const planned = convertReturn({ type, context: CONTEXT });

	assert(planned.ok);
	const body = convertedBody({
		call: "f()",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "",
	});

	// Then: the target is spelled main with its arguments as they are, so
	// the narrowing still names them, and the value keeps its own properties
	assertEquals(planned.value.text, "mini.Enum & Result<mini.Option, mini.B>");

	assertEquals(
		body,
		"const $converted = f();\nreturn Object.assign(Result.fromMini($converted), $converted);",
	);
});

Deno.test("convertReturn leaves an intersection without a wrap target alone", () => {
	// Given: A & B
	const type: TypeNode = { kind: "intersection", types: [ref("A"), ref("B")] };

	// When: planning it
	const planned = convertReturn({ type, context: CONTEXT });

	// Then: it needs no conversion
	assert(planned.ok);

	assertEquals(planned.value.text, "mini.A & mini.B");

	assertEquals(planned.value.conversion.kind, "none");
});

Deno.test("convertReturn rejects intersections it can't convert", async (t) => {
	const cases: { name: string; types: TypeNode[]; message: string }[] = [
		{
			name: "two wrap targets",
			types: [ref("Option"), ref("Result")],
			message:
				"an intersection may name one wrap target, the class its view is on",
		},
		{
			name: "a target whose type arguments convert",
			types: [ref("Option", [ref("Option")]), ref("View")],
			message:
				"Option's type arguments name a main class, which an intersection with its view can't convert",
		},
		{
			name: "a target without fromMiniView, beside a view",
			types: [ref("Result", [ref("A"), ref("B")]), ref("View")],
			message:
				"Result & … needs Result.fromMiniView; set `views` on Result's feature or wrap target",
		},
		{
			name: "a target without fromMiniView, beside a foreign Enum",
			types: [ref("Result", [ref("A"), ref("B")]), ref("Enum", [ref("A")])],
			message:
				"Result & … needs Result.fromMiniView; set `views` on Result's feature or wrap target",
		},
	];

	for (const { name, types, message } of cases) {
		await t.step(name, () => {
			// Given: the intersection
			const type: TypeNode = { kind: "intersection", types };

			// When: planning it
			const planned = convertReturn({ type, context: CONTEXT });

			// Then: it fails, saying why
			assert(!planned.ok);

			assertEquals(planned.error, message);
		});
	}
});

/** Renders a type with its arguments, a global (verbatim) name unprefixed. */
function renderDeep(type: TypeNode): string {
	if (type.kind === "literal") return type.text;
	if (type.kind !== "ref") return "?";

	const global = type.resolution.kind === "global";
	const name = global ? type.name : `mini.${type.name}`;
	if (type.args.length === 0) return name;

	return `${name}<${type.args.map(renderDeep).join(", ")}>`;
}

/** Box<A>, a primary mapped by `map`, beside the Option and Result targets. */
const BOX_CONTEXT: ConvertContext = {
	...CONTEXT,
	render: renderDeep,
	wrapTarget: (type) => {
		if (type.kind !== "ref") return undefined;

		if (!["Box", "Option", "Result"].includes(type.name)) return undefined;

		return type.name;
	},
	mappers: (target) => {
		if (target === "Box") return ["map"];

		return CONTEXT.mappers(target);
	},
	views: () => false,
};

/** `Enum<Eliminate<BoxVariants<arg>, kind>> & Box<arg>`, catchFailure's shape. */
const narrowedBox = ({
	arg,
	kind = '"Failed"',
}: {
	arg: TypeNode;
	kind?: string;
}): TypeNode => ({
	kind: "intersection",
	types: [
		enumRef([
			ref("Eliminate", [
				ref("BoxVariants", [arg]),
				{ kind: "literal", text: kind },
			]),
		]),
		ref("Box", [arg]),
	],
});

const CATCH_FAILURE = { name: "catchFailure", map: "map", target: "Result" };

Deno.test("convertReturn maps a return mapper's target and re-applies the narrowing", () => {
	// Given: a narrowed Box<Result<A, E>> and a return mapper for its Result
	const type = narrowedBox({ arg: ref("Result", [ref("A"), ref("E")]) });

	// When: planning it with the mapper and rendering its body
	const planned = convertReturn({
		type,
		context: BOX_CONTEXT,
		returnMapper: CATCH_FAILURE,
	});

	assert(planned.ok);
	const body = convertedBody({
		call: "f()",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "",
	});

	// Then: Result is main in both members, the Box maps it to main, and the
	// narrowing is re-applied, an escaped Failed panicking as unreachable
	assertEquals(
		planned.value.text,
		'mini.Enum<mini.Eliminate<mini.BoxVariants<Result<mini.A, mini.E>>, "Failed">> & Box<Result<mini.A, mini.E>>',
	);

	assertEquals(
		body,
		[
			"const $mapped = Box.fromMini(f()).map(($value0) => { return Result.fromMini($value0); });",
			'if (eliminate($mapped, "Failed")) return $mapped;',
			"",
			'return panicWithoutCause({ name: "Unreachable", message: "catchFailure produced a Failed variant" });',
		].join("\n"),
	);
});

Deno.test("convertReturn rejects a return mapper it can't apply", async (t) => {
	const result = ref("Result", [ref("A"), ref("E")]);
	const cases: {
		name: string;
		type: TypeNode;
		mapper?: { name: string; map: string; target: string };
		message: string;
	}[] = [
		{
			name: "a return that isn't a narrowing",
			type: ref("Box", [result]),
			message:
				'a return mapper needs a narrowing return, `Enum<Eliminate<V, "Kind">> & Primary<…>`',
		},
		{
			name: "a narrowing eliminating a union of kinds",
			type: narrowedBox({ arg: result, kind: '"A" | "B"' }),
			message:
				'a return mapper needs a narrowing return, `Enum<Eliminate<V, "Kind">> & Primary<…>`',
		},
		{
			name: "a mapper the primary doesn't have",
			type: narrowedBox({ arg: result }),
			mapper: { ...CATCH_FAILURE, map: "mapErr" },
			message:
				"Box has no mapper `mapErr` for a type argument; add it to its `mappers`",
		},
		{
			name: "a type argument that isn't the target",
			type: narrowedBox({ arg: ref("Option", [ref("A")]) }),
			message:
				"Box's type argument 0 isn't `Result`, the return mapper's target",
		},
		{
			name: "variants that take another type argument",
			type: {
				kind: "intersection",
				types: [
					enumRef([
						ref("Eliminate", [
							ref("BoxVariants", [ref("A")]),
							{ kind: "literal", text: '"Failed"' },
						]),
					]),
					ref("Box", [result]),
				],
			},
			message:
				"the narrowing's variants must take Box's type argument 0 at the same position",
		},
	];

	for (const { name, type, mapper = CATCH_FAILURE, message } of cases) {
		await t.step(name, () => {
			// Given: the return type and the mapper above

			// When: planning it
			const planned = convertReturn({
				type,
				context: BOX_CONTEXT,
				returnMapper: mapper,
			});

			// Then: it fails, saying why
			assert(!planned.ok);

			assertEquals(planned.error, message);
		});
	}
});

/** A keyword type, as `deno doc` reports `undefined`, `null` or `string`. */
const keyword = (name: string): TypeNode => ({
	kind: "keyword",
	keyword: name,
});

/** {@linkcode CONTEXT}, rendering keywords by name too. */
const KEYWORD_CONTEXT: ConvertContext = {
	...CONTEXT,
	render: (type) => {
		if (type.kind === "keyword") return type.keyword;

		return CONTEXT.render(type);
	},
};

Deno.test("convertReturn converts a wrap target or undefined, returning undefined as is", () => {
	// Given: a function returning Option<A> | undefined
	const type: TypeNode = {
		kind: "union",
		types: [ref("Option", [ref("A")]), keyword("undefined")],
	};

	// When: planning it and rendering the body of its wrapper
	const planned = convertReturn({ type, context: KEYWORD_CONTEXT });

	assert(planned.ok, "an optional wrap target should be planned");

	const body = convertedBody({
		call: "mini.find(a)",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "\t",
	});

	// Then: main spells the member as its class, returns undefined before
	// converting, in braced statements, and keys the conversion by its keywords
	assertEquals(
		planned.value.text,
		"Option<mini.A> | undefined",
		"the member should be spelled as main and the keyword kept",
	);

	assertEquals(
		body,
		"const $converted = mini.find(a);\n\tif ($converted === undefined) {\n\t\treturn $converted;\n\t}\n\n\treturn Option.fromMini($converted);",
		"undefined should be returned as is, and anything else converted",
	);

	assertEquals(
		conversionKey(planned.value.conversion),
		"optional:undefined:Option.fromMini(x)",
		"the key should name the keywords and the conversion",
	);
});

Deno.test("convertReturn checks each nullish keyword an optional return admits", () => {
	// Given: a function returning null | Result<A, E> | undefined
	const type: TypeNode = {
		kind: "union",
		types: [
			keyword("null"),
			ref("Result", [ref("A"), ref("E")]),
			keyword("undefined"),
		],
	};

	// When: planning it and rendering the body of its wrapper
	const planned = convertReturn({ type, context: KEYWORD_CONTEXT });

	assert(planned.ok, "an optional wrap target should be planned");

	const body = convertedBody({
		call: "mini.find(a)",
		conversion: planned.value.conversion,
		isVoid: false,
		indent: "",
	});

	// Then: the spelling keeps the union's order, and both keywords are checked
	assertEquals(
		planned.value.text,
		"null | Result<mini.A, mini.E> | undefined",
		"the union should keep its order with the member spelled as main",
	);

	assertEquals(
		body.split("\n")[1],
		"if ($converted === null || $converted === undefined) {",
		"each admitted keyword should be checked",
	);
});

Deno.test("convertReturn leaves other unions mini", () => {
	// Given: unions of two wrap targets, of a wrap target and a keyword that
	// isn't nullish, of a plain type and undefined, and of a wrap target and
	// a literal
	const types: TypeNode[] = [
		{ kind: "union", types: [ref("Option", [ref("A")]), ref("Result")] },
		{ kind: "union", types: [ref("Option", [ref("A")]), keyword("string")] },
		{ kind: "union", types: [ref("Label"), keyword("undefined")] },
		{
			kind: "union",
			types: [ref("Option", [ref("A")]), { kind: "literal", text: "0" }],
		},
	];

	// When: planning each
	const kinds = types.map((type) => {
		const planned = convertReturn({ type, context: KEYWORD_CONTEXT });
		return planned.ok ? planned.value.conversion.kind : "failed";
	});

	// Then: none converts
	assertEquals(
		kinds,
		types.map(() => "none"),
		"only one converting member beside nullish keywords should convert",
	);
});
