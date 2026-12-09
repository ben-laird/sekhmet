import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type { Borrow, Feature, Field, JointMethod } from "./config.ts";
import { moduleScopeValueUses } from "./cycle.ts";
import type {
	DocSymbol,
	FunctionDeclaration,
	JsDoc,
	Param,
	SplitVariant,
	TypeNode,
	TypeParam,
} from "./doc.ts";
import {
	GENERATED_HEADER,
	type GenerateInput,
	generateMain,
} from "./generate.ts";
import { err, ok } from "./result.ts";

const MINI_DIR = "file:///repo/pkg/src/box/mini/";
const CORE = `${MINI_DIR}core.ts`;
const OPS = `${MINI_DIR}ops.ts`;
const MINI_URL = `${MINI_DIR}mod.ts`;
const OUTPUT_URL = "file:///repo/pkg/src/box/main/mod.ts";

const FEATURE: Feature = {
	entrypoint: "@pkg/box",
	mini: "pkg/src/box/mini/mod.ts",
	output: "pkg/src/box/main/mod.ts",
	primary: "Box",
	construct: "variant",
};

const typeParam = (name: string): TypeNode => ({
	kind: "ref",
	name,
	args: [],
	resolution: { kind: "typeParam" },
});

const named = (name: string, args: TypeNode[] = []): TypeNode => ({
	kind: "ref",
	name,
	args,
	resolution: { kind: "import", specifier: "./core.ts", name },
});

const keyword = (name: string): TypeNode => ({
	kind: "keyword",
	keyword: name,
});

const param = (name: string, type: TypeNode): Param => ({
	kind: "identifier",
	name,
	optional: false,
	type,
});

const declare = (name: string): TypeParam => ({
	name,
	constraint: undefined,
	default: undefined,
});

function signature({
	typeParams = [],
	params,
	returnType,
	jsDoc,
}: {
	typeParams?: string[];
	params: Param[];
	returnType: TypeNode | undefined;
	jsDoc?: JsDoc;
}): FunctionDeclaration {
	return {
		kind: "function",
		location: { filename: OPS, byteIndex: 0 },
		jsDoc,
		typeParams: typeParams.map(declare),
		params,
		returnType,
		hasBody: false,
	};
}

const fn = (
	name: string,
	...declarations: FunctionDeclaration[]
): DocSymbol => ({
	name,
	declarations,
});

const BOX_CLASS: DocSymbol = {
	name: "Box",
	declarations: [
		{
			kind: "class",
			location: { filename: CORE, byteIndex: 0 },
			jsDoc: { doc: "A box.", tags: [] },
			typeParams: [declare("T")],
		},
	],
};

const SOURCES: ReadonlyMap<string, string> = new Map([
	[CORE, "export class Box<out T> extends Enum<V<T>> {}"],
	[OPS, "export function f() {}"],
]);

function generate(
	symbols: DocSymbol[],
	feature: Feature = FEATURE,
): ReturnType<typeof generateMain> {
	return generateMain({
		feature,
		symbols: [BOX_CLASS, ...symbols],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
	});
}

function source(symbols: DocSymbol[], feature: Feature = FEATURE): string {
	const result = generate(symbols, feature);
	if (!result.ok) throw new Error(result.error.message);
	return result.value;
}

const selfBox = (arg = "A"): Param =>
	param("self", named("Box", [typeParam(arg)]));

Deno.test("generateMain emits the header, mini import and class extending mini", () => {
	// Given: a mini barrel exporting only the primary class
	const symbols: DocSymbol[] = [];

	// When: generating its main module
	const output = source(symbols);

	// Then: the file is marked generated and the class extends mini, keeping variance
	assert(output.startsWith(`${GENERATED_HEADER}\n`));

	assertStringIncludes(output, 'import * as mini from "../mini/mod.ts";');

	assertStringIncludes(output, "export class Box<out T> extends mini.Box<T> {");

	assertStringIncludes(
		output,
		"static fromMini<T>(self: mini.Box<T>): Box<T> {",
	);

	assertStringIncludes(
		output,
		"const view = new Box<T>(...params.variant);\n\t\tview[struct] = params;",
	);
});

Deno.test("generateMain rebuilds executor classes with an executor that does nothing", () => {
	// Given: a feature whose primary's constructor takes an executor, like Vow
	const feature: Feature = { ...FEATURE, construct: "executor" };

	// When: generating its main module
	const output = source([], feature);

	// Then: fromMini builds a view that never resolves itself and rebinds it to self's params
	assertStringIncludes(
		output,
		'import { getStructParams, struct } from "@sekhmet/primordials/struct";',
	);

	assertStringIncludes(
		output,
		"const view = new Box<T>(() => {});\n\t\tview[struct] = getStructParams(self);\n\n\t\treturn view;",
	);
});

/** `interface Pair<T> { box: Box<T>; readonly label: string }`, with docs. */
const PAIR_INTERFACE: DocSymbol = {
	name: "Pair",
	declarations: [
		{
			kind: "other",
			typeOnly: true,
			properties: ["box", "label"],
			shape: {
				location: { filename: OPS, byteIndex: 0 },
				jsDoc: { doc: "A box and its label.", tags: [] },
				typeParams: [declare("T")],
				fields: [
					{
						name: "box",
						optional: false,
						readonly: false,
						type: named("Box", [typeParam("T")]),
						doc: "The box.",
					},
					{
						name: "label",
						optional: false,
						readonly: true,
						type: keyword("string"),
						doc: "",
					},
				],
			},
		},
	],
};

Deno.test("generateMain re-declares a returned interface whose field holds the primary", () => {
	// Given: the Pair interface and a constructor returning one
	const pair = fn(
		"pair",
		signature({
			typeParams: ["T"],
			params: [param("value", typeParam("T"))],
			returnType: named("Pair", [typeParam("T")]),
		}),
	);

	// When: generating main
	const output = source([PAIR_INTERFACE, pair]);

	// Then: Pair is declared with a main Box, and pair converts only that field
	assertStringIncludes(output, "export interface Pair<T> {");

	assertStringIncludes(output, "\t/**\n\t * The box.\n\t */\n\tbox: Box<T>;\n");

	assertStringIncludes(output, "\treadonly label: string;\n");

	assertStringIncludes(output, "a mini {@linkcode mini.Pair}");

	assertStringIncludes(output, "export function pair<T>(value: T): Pair<T> {");

	assertStringIncludes(output, "const $converted = mini.pair<T>(value);");

	assertStringIncludes(
		output,
		"return { ...$converted, box: Box.fromMini($converted.box) };",
	);

	assert(!output.includes("export type { Pair }"));
});

Deno.test("generateMain passes type arguments to a record's mini call, whose return alone names them", () => {
	// Given: a constructor generic only in its return, `pairOf<T>(): Pair<T>`
	const pairOf = fn(
		"pairOf",
		signature({
			typeParams: ["T"],
			params: [],
			returnType: named("Pair", [typeParam("T")]),
		}),
	);

	// When: generating main, which binds the mini call to convert its fields
	const output = source([PAIR_INTERFACE, pairOf]);

	// Then: the call names T, so it isn't inferred as unknown
	assertStringIncludes(output, "const $converted = mini.pairOf<T>();");
});

Deno.test("generateMain re-exports an interface no function returns, or one a function takes", () => {
	// Given: the Pair interface, first returned by nothing, then also taken as a parameter
	const unpair = fn(
		"unpair",
		signature({
			typeParams: ["T"],
			params: [param("pair", named("Pair", [typeParam("T")]))],
			returnType: named("Pair", [typeParam("T")]),
		}),
	);

	// When: generating main for each
	const unreturned = source([PAIR_INTERFACE]);
	const taken = source([PAIR_INTERFACE, unpair]);

	// Then: both keep mini's Pair, so parameters still accept mini values
	for (const output of [unreturned, taken]) {
		assertStringIncludes(output, 'export type { Pair } from "../mini/mod.ts";');

		assert(!output.includes("export interface Pair"));
	}
});

Deno.test("generateMain re-exports an interface named anywhere inside a parameter's type", () => {
	// Given: a constructor returning Pair and a function taking `readonly Pair<T>[] | undefined`
	const pair = fn(
		"pair",
		signature({
			typeParams: ["T"],
			params: [param("value", typeParam("T"))],
			returnType: named("Pair", [typeParam("T")]),
		}),
	);
	const useAll = fn(
		"useAll",
		signature({
			typeParams: ["T"],
			params: [
				param("pairs", {
					kind: "union",
					types: [
						{
							kind: "typeOperator",
							operator: "readonly",
							type: {
								kind: "array",
								element: named("Pair", [typeParam("T")]),
							},
						},
						keyword("undefined"),
					],
				}),
			],
			returnType: keyword("void"),
		}),
	);

	// When: generating main
	const output = source([PAIR_INTERFACE, pair, useAll]);

	// Then: Pair keeps its mini form, so useAll still accepts mini values
	assertStringIncludes(output, 'export type { Pair } from "../mini/mod.ts";');

	assert(!output.includes("export interface Pair"));
});

Deno.test("generateMain passes type arguments to a method's mini call that returns a record", () => {
	// Given: a self-first function `pairUp<A>(self: Box<A>): Pair<A>`
	const pairUp = fn(
		"pairUp",
		signature({
			typeParams: ["A"],
			params: [selfBox("A")],
			returnType: named("Pair", [typeParam("A")]),
		}),
	);

	// When: generating main
	const output = source([PAIR_INTERFACE, pairUp]);

	// Then: the method passes the class's T to the bound mini call
	assertStringIncludes(output, "pairUp(): Pair<T> {");

	assertStringIncludes(output, "const $converted = mini.pairUp<T>(this);");

	assertStringIncludes(
		output,
		"return { ...$converted, box: Box.fromMini($converted.box) };",
	);
});

Deno.test("generateMain re-exports an interface whose fields hold no main class", () => {
	// Given: an interface of plain properties naming no wrap target
	const plain: DocSymbol = {
		name: "Plain",
		declarations: [
			{
				kind: "other",
				typeOnly: true,
				properties: ["label"],
				shape: {
					location: { filename: OPS, byteIndex: 0 },
					jsDoc: undefined,
					typeParams: [],
					fields: [
						{
							name: "label",
							optional: false,
							readonly: false,
							type: keyword("string"),
							doc: "",
						},
					],
				},
			},
		],
	};

	// When: generating main with a function returning it
	const plainOf = fn(
		"plainOf",
		signature({ params: [], returnType: named("Plain") }),
	);
	const output = source([plain, plainOf]);

	// Then: it is re-exported from mini, not re-declared
	assertStringIncludes(output, 'export type { Plain } from "../mini/mod.ts";');

	assert(!output.includes("export interface Plain"));
});

/** `interface Slot<T> { readonly bag: Bag<T>; readonly label: string }`. */
const SLOT_INTERFACE: DocSymbol = {
	name: "Slot",
	declarations: [
		{
			kind: "other",
			typeOnly: true,
			properties: ["bag", "label"],
			shape: {
				location: { filename: CORE, byteIndex: 0 },
				jsDoc: { doc: "Where a box points.", tags: [] },
				typeParams: [declare("T")],
				fields: [
					{
						name: "bag",
						optional: false,
						readonly: true,
						type: named("Bag", [typeParam("T")]),
						doc: "The bag.",
					},
					{
						name: "label",
						optional: false,
						readonly: true,
						type: keyword("string"),
						doc: "",
					},
				],
			},
		},
	],
};

/** The variants alias the payload feature names. */
const BOX_VARIANTS: DocSymbol = {
	name: "BoxVariants",
	declarations: [{ kind: "other", typeOnly: true }],
};

/** A `Box` whose `Full` and `Empty` variants each hold a `Slot`. */
const PAYLOAD_FEATURE: Feature = {
	...FEATURE,
	wraps: [{ type: "Bag", from: "../../bag/main/mod.ts" }],
	payloads: {
		variants: "BoxVariants",
		kinds: [
			{ kind: "Full", label: "full", record: "Slot" },
			{ kind: "Empty", label: "empty", record: "Slot" },
		],
	},
};

/** `slot(self)` returns the payload; `fill(self, fallback)` also takes one. */
const PAYLOAD_FUNCTIONS: DocSymbol[] = [
	fn(
		"slot",
		signature({
			typeParams: ["A"],
			params: [selfBox()],
			returnType: named("Slot", [typeParam("A")]),
		}),
	),
	fn(
		"fill",
		signature({
			typeParams: ["A"],
			params: [selfBox(), param("fallback", named("Slot", [typeParam("A")]))],
			returnType: named("Slot", [typeParam("A")]),
		}),
	),
];

Deno.test("generateMain re-declares variant payloads as main interfaces", () => {
	// Given: a Box whose variants hold a Slot, which holds a Bag
	const symbols = [SLOT_INTERFACE, BOX_VARIANTS, ...PAYLOAD_FUNCTIONS];

	// When: generating main
	const output = source(symbols, PAYLOAD_FEATURE);

	// Then: Slot and the variants alias are main's, and the class's params use them
	assertStringIncludes(output, "export interface Slot<out T> {");

	assertStringIncludes(output, "\treadonly bag: Bag<T>;\n");

	assertStringIncludes(
		output,
		'export type BoxVariants<T> =\n\t| Split<{ Full: [full: Slot<T>]; Empty: [empty: Slot<T>] }>\n\t| Eliminate<mini.BoxVariants<T>, "Full" | "Empty">;',
	);

	assertStringIncludes(
		output,
		"export interface Box<out T> {\n\t/** The struct params, whose variant holds main payloads. */\n\t[struct]: RawEnum<BoxVariants<T>>;\n}",
	);

	assertStringIncludes(
		output,
		"// biome-ignore lint/suspicious/noUnsafeDeclarationMerging",
	);

	assert(!output.includes("export type { BoxVariants"));

	assert(!output.includes("Slot } from"));
});

Deno.test("generateMain converts variant payloads in fromMini, sharing the params", () => {
	// Given: a Box whose variants hold a Slot
	const symbols = [SLOT_INTERFACE, BOX_VARIANTS, ...PAYLOAD_FUNCTIONS];

	// When: generating main
	const output = source(symbols, PAYLOAD_FEATURE);

	// Then: each payload converts its Bag, and the source's params are rebound to it
	assertStringIncludes(
		output,
		'if ($variant[0] === "Full") {\n\t\t\t\tconst full = $variant[1];\n\t\t\t\treturn ["Full", { ...full, bag: Bag.fromMini(full.bag) }];',
	);

	assertStringIncludes(
		output,
		"const view = new Box<T>(...variant);\n\t\tview[struct] = Object.assign(params, { variant });",
	);
});

Deno.test("generateMain spells a payload as main in returns and mini in parameters", () => {
	// Given: one function returning a Slot and one also taking one
	const symbols = [SLOT_INTERFACE, BOX_VARIANTS, ...PAYLOAD_FUNCTIONS];

	// When: generating main
	const output = source(symbols, PAYLOAD_FEATURE);

	// Then: returns are main Slots, converted; the parameter keeps mini's
	assertStringIncludes(output, "slot(): Slot<T> {");

	assertStringIncludes(
		output,
		"return { ...$converted, bag: Bag.fromMini($converted.bag) };",
	);

	assertStringIncludes(output, "fill(fallback: mini.Slot<T>): Slot<T> {");
});

Deno.test("generateMain leaves a primary without payloads as it was", () => {
	// Given: the same barrel, with no payloads configured
	const symbols = [SLOT_INTERFACE, BOX_VARIANTS, ...PAYLOAD_FUNCTIONS];
	const { payloads: _payloads, ...feature } = PAYLOAD_FEATURE;

	// When: generating main
	const output = source(symbols, feature);

	// Then: the variant is spread and the payload types stay mini
	assertStringIncludes(output, "view[struct] = params;");

	assertStringIncludes(output, "slot(): mini.Slot<T> {");

	assert(!output.includes("$variant"));
});

/** A variant of a `Split<{ … }>` spec, holding the given tuple. */
const variantOf = (kind: string, elements: TypeNode[]): SplitVariant => ({
	kind,
	type: ok({ kind: "tuple", elements }),
});

/**
 * `type BoxVariants<…> = Split<{ … }>`, decoded with its definition, over
 * the given type parameters; with no variants, an alias that isn't a
 * `Split`.
 */
const variantsAlias = ({
	variants,
	typeParams = ["T"],
}: {
	variants: SplitVariant[] | undefined;
	typeParams?: string[];
}): DocSymbol => ({
	name: "BoxVariants",
	declarations: [
		{
			kind: "other",
			typeOnly: true,
			aliased: {
				location: { filename: CORE, byteIndex: 0 },
				typeParams: typeParams.map(declare),
				...(variants === undefined ? {} : { split: variants }),
			},
		},
	],
});

/** A variant of a `Split<{ … }>` spec whose type doesn't decode. */
const undecodedVariant = (kind: string): SplitVariant => ({
	kind,
	type: err({
		kind: "decode",
		path: "$.def.tsType",
		message: "unsupported type kind conditional",
	}),
});

/** `Split<{ Full: [bag: Bag<T>]; Empty: [] }>`: `Full`'s payload is a bare Bag. */
const BARE_VARIANTS: DocSymbol = variantsAlias({
	variants: [
		variantOf("Full", [named("Bag", [typeParam("T")])]),
		variantOf("Empty", []),
	],
});

/** A `Box` whose `Full` variant holds a bare `Bag`, and whose `Empty` holds nothing. */
const BARE_FEATURE: Feature = {
	...FEATURE,
	wraps: [{ type: "Bag", from: "../../bag/main/mod.ts" }],
	payloads: {
		variants: "BoxVariants",
		kinds: [{ kind: "Full", label: "bag" }],
	},
};

Deno.test("generateMain spells a bare payload as main and passes other variants through", () => {
	// Given: a Box whose Full variant holds a bare Bag, and an unlisted Empty
	const symbols = [BARE_VARIANTS];

	// When: generating main
	const output = source(symbols, BARE_FEATURE);

	// Then: Full holds a main Bag, and every other variant is mini's
	assertStringIncludes(
		output,
		'export type BoxVariants<T> =\n\t| Split<{ Full: [bag: Bag<T>] }>\n\t| Eliminate<mini.BoxVariants<T>, "Full">;',
	);

	assertStringIncludes(output, "\t[struct]: RawEnum<BoxVariants<T>>;\n");
});

Deno.test("generateMain converts a bare payload in fromMini and keeps the rest", () => {
	// Given: a Box whose Full variant holds a bare Bag, and an unlisted Empty
	const symbols = [BARE_VARIANTS];

	// When: generating main
	const output = source(symbols, BARE_FEATURE);

	// Then: Full's Bag converts through its fromMini, and Empty is returned as it is
	assertStringIncludes(
		output,
		'if ($variant[0] === "Full") {\n\t\t\t\tconst bag = $variant[1];\n\t\t\t\treturn ["Full", Bag.fromMini(bag)];\n\t\t\t}',
	);

	assertStringIncludes(output, "\n\t\t\treturn $variant;\n\t\t})();");

	assertStringIncludes(
		output,
		"view[struct] = Object.assign(params, { variant });",
	);
});

Deno.test("generateMain passes a payload primary's type arguments to its mini calls", () => {
	// Given: a Box whose Full payload converts, with a reader and a type guard
	const symbols = [
		BARE_VARIANTS,
		fn(
			"size",
			signature({
				typeParams: ["A"],
				params: [selfBox()],
				returnType: keyword("number"),
			}),
		),
		fn(
			"isFull",
			signature({
				typeParams: ["A"],
				params: [selfBox()],
				returnType: {
					kind: "predicate",
					asserts: false,
					subject: "self",
					type: named("Box", [typeParam("A")]),
				},
			}),
		),
	];

	// When: generating main
	const output = source(symbols, BARE_FEATURE);

	// Then: each call names the class's type argument, which `this` can't infer
	// back through main's variants
	assertStringIncludes(output, "return mini.size<T>(this);");

	assertStringIncludes(output, "return mini.isFull<T>(this);");
});

Deno.test("generateMain reads only the listed variants of the variants alias", () => {
	// Given: a bare Bag in Full, and an unlisted Odd whose type doesn't decode
	const symbols = [
		variantsAlias({
			variants: [
				variantOf("Full", [named("Bag", [typeParam("T")])]),
				undecodedVariant("Odd"),
			],
		}),
	];

	// When: generating main
	const output = source(symbols, BARE_FEATURE);

	// Then: Full converts, and Odd is left to mini's alias
	assertStringIncludes(
		output,
		'export type BoxVariants<T> =\n\t| Split<{ Full: [bag: Bag<T>] }>\n\t| Eliminate<mini.BoxVariants<T>, "Full">;',
	);

	assertStringIncludes(output, 'return ["Full", Bag.fromMini(bag)];');
});

Deno.test("generateMain converts a wrap target nested in a bare payload", () => {
	// Given: a bare payload `Bag<Bag<T>>`, whose Bag maps with `map`
	const symbols = [
		variantsAlias({
			variants: [
				variantOf("Full", [named("Bag", [named("Bag", [typeParam("T")])])]),
			],
		}),
	];
	const feature: Feature = {
		...BARE_FEATURE,
		wraps: [{ type: "Bag", from: "../../bag/main/mod.ts", mappers: ["map"] }],
	};

	// When: generating main
	const output = source(symbols, feature);

	// Then: the outer Bag converts, then maps its inner one
	assertStringIncludes(output, "Full: [bag: Bag<Bag<T>>]");

	assertStringIncludes(
		output,
		'return ["Full", Bag.fromMini(bag).map(($value0) => { return Bag.fromMini($value0); })];',
	);
});

Deno.test("generateMain converts record and bare payloads listed together", () => {
	// Given: a Box whose Full variant holds a Slot record and whose Loose holds a bare Bag
	const symbols = [
		SLOT_INTERFACE,
		variantsAlias({
			variants: [
				variantOf("Full", [named("Slot", [typeParam("T")])]),
				variantOf("Loose", [named("Bag", [typeParam("T")])]),
			],
		}),
	];
	const feature: Feature = {
		...BARE_FEATURE,
		payloads: {
			variants: "BoxVariants",
			kinds: [
				{ kind: "Full", label: "full", record: "Slot" },
				{ kind: "Loose", label: "bag" },
			],
		},
	};

	// When: generating main
	const output = source(symbols, feature);

	// Then: both are spelled as main, and each converts in fromMini
	assertStringIncludes(
		output,
		'export type BoxVariants<T> =\n\t| Split<{ Full: [full: Slot<T>]; Loose: [bag: Bag<T>] }>\n\t| Eliminate<mini.BoxVariants<T>, "Full" | "Loose">;',
	);

	assertStringIncludes(
		output,
		'return ["Full", { ...full, bag: Bag.fromMini(full.bag) }];',
	);

	assertStringIncludes(output, 'return ["Loose", Bag.fromMini(bag)];');
});

Deno.test("generateMain rejects bare payloads it can't convert", async (t) => {
	// Given: each way a bare payload can't be read or converted, and what the error says
	const cases: {
		name: string;
		symbols: DocSymbol[];
		feature?: Feature;
		message: string;
	}[] = [
		{
			name: "a variants alias that doesn't decode",
			symbols: [BOX_VARIANTS],
			message: "needs the variants alias to be a type alias",
		},
		{
			name: "a variants alias that isn't a Split",
			symbols: [variantsAlias({ variants: undefined })],
			message: "needs the variants alias to be `Split<{ … }>`",
		},
		{
			name: "a listed variant that doesn't decode",
			symbols: [variantsAlias({ variants: [undecodedVariant("Full")] })],
			message:
				"the variant `Full` of `BoxVariants` doesn't decode: unsupported type kind conditional (at $.def.tsType)",
		},
		{
			name: "a variants alias over other type parameters",
			symbols: [
				variantsAlias({
					variants: [variantOf("Full", [named("Bag", [typeParam("U")])])],
					typeParams: ["U"],
				}),
			],
			message: "must take the primary's type parameters in order (T)",
		},
		{
			name: "a listed variant that holds no value",
			symbols: [
				variantsAlias({
					variants: [variantOf("Full", []), variantOf("Empty", [])],
				}),
			],
			message: "the variant `Full` must hold exactly one value",
		},
		{
			name: "a listed variant that holds two values",
			symbols: [
				variantsAlias({
					variants: [
						variantOf("Full", [
							named("Bag", [typeParam("T")]),
							keyword("string"),
						]),
					],
				}),
			],
			message: "the variant `Full` must hold exactly one value",
		},
		{
			name: "a payload that names an alias, not a wrap target",
			symbols: [
				variantsAlias({
					variants: [variantOf("Full", [named("Report", [typeParam("T")])])],
				}),
			],
			message: "the bare payload of `Full` names no wrap target",
		},
		{
			name: "a listed kind the variants alias doesn't have",
			symbols: [BARE_VARIANTS],
			feature: {
				...BARE_FEATURE,
				payloads: {
					variants: "BoxVariants",
					kinds: [{ kind: "Ful", label: "bag" }],
				},
			},
			message: "the variants alias `BoxVariants` has no variant `Ful`",
		},
		{
			name: "a kind listed twice",
			symbols: [BARE_VARIANTS],
			feature: {
				...BARE_FEATURE,
				payloads: {
					variants: "BoxVariants",
					kinds: [
						{ kind: "Full", label: "bag" },
						{ kind: "Full", label: "other" },
					],
				},
			},
			message: "`payloads` lists the variant `Full` more than once",
		},
	];
	for (const { name, symbols, feature = BARE_FEATURE, message } of cases) {
		await t.step(name, () => {
			// When: generating main
			const result = generate(symbols, feature);

			// Then: generation fails for that reason, naming the payload feature
			assert(!result.ok);

			assertEquals(result.error.entrypoint, "@pkg/box");

			assertStringIncludes(result.error.message, message);
		});
	}
});

Deno.test("generateMain rejects a variants alias that swaps the primary's type parameters", () => {
	// Given: a primary `Box<T, C>` whose variants alias is `BoxVariants<C, T>`
	const box: DocSymbol = {
		name: "Box",
		declarations: [
			{
				kind: "class",
				location: { filename: CORE, byteIndex: 0 },
				jsDoc: { doc: "A box.", tags: [] },
				typeParams: [declare("T"), declare("C")],
			},
		],
	};
	const variants = variantsAlias({
		variants: [variantOf("Full", [named("Bag", [typeParam("T")])])],
		typeParams: ["C", "T"],
	});

	// When: generating main
	const result = generateMain({
		feature: BARE_FEATURE,
		symbols: [box, variants],
		sources: new Map([
			[CORE, "export class Box<out T, out C> extends Enum<V<T, C>> {}"],
		]),
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
	});

	// Then: generation fails, naming the order the alias must take
	assert(!result.ok);

	assertStringIncludes(
		result.error.message,
		"must take the primary's type parameters in order (T, C)",
	);
});

/** A callback type `(…params) => returnType` with no type parameters. */
const callbackOf = (params: Param[], returnType: TypeNode): TypeNode => ({
	kind: "function",
	constructor: false,
	typeParams: [],
	params,
	returnType,
});

/** A self-first method of Box taking one callback parameter. */
const withCallback = ({
	name,
	callback,
	optional = false,
}: {
	name: string;
	callback: TypeNode;
	optional?: boolean;
}): DocSymbol => {
	return fn(
		name,
		signature({
			typeParams: ["A"],
			params: [
				selfBox(),
				{ kind: "identifier", name: "callback", optional, type: callback },
			],
			returnType: typeParam("A"),
		}),
	);
};

Deno.test("generateMain hands a callback main values through an adapter", () => {
	// Given: an …OrElse-style method whose callback takes a Box
	const orElse = withCallback({
		name: "orElse",
		callback: callbackOf(
			[param("other", named("Box", [typeParam("A")]))],
			typeParam("A"),
		),
	});

	// When: generating main
	const output = source([orElse]);

	// Then: the callback takes a main Box, and an adapter converts the mini one
	assertStringIncludes(output, "orElse(callback: (other: Box<T>) => T): T {");

	assertStringIncludes(
		output,
		"return mini.orElse(this, ($arg0) => {\n\t\t\treturn callback(Box.fromMini($arg0));\n\t\t});",
	);
});

Deno.test("generateMain adapts an optional callback only when it is given", () => {
	// Given: a method whose optional callback takes a Box
	const visit = withCallback({
		name: "visit",
		callback: callbackOf(
			[param("box", named("Box", [typeParam("A")]))],
			typeParam("A"),
		),
		optional: true,
	});

	// When: generating main
	const output = source([visit]);

	// Then: the parameter stays optional, and undefined passes through
	assertStringIncludes(output, "visit(callback?: (box: Box<T>) => T): T {");

	assertStringIncludes(
		output,
		"return mini.visit(this, callback && (($arg0) => {",
	);
});

Deno.test("generateMain converts each of a callback's arguments that has a main form", () => {
	// Given: a callback taking a Box, a string and a Bag
	const feature: Feature = {
		...FEATURE,
		wraps: [{ type: "Bag", from: "../../bag/main/mod.ts" }],
	};
	const combine = withCallback({
		name: "combine",
		callback: callbackOf(
			[
				param("left", named("Box", [typeParam("A")])),
				param("label", keyword("string")),
				param("bag", named("Bag", [typeParam("A")])),
			],
			typeParam("A"),
		),
	});

	// When: generating main
	const output = source([combine], feature);

	// Then: the Box and the Bag convert, and the string passes through
	assertStringIncludes(
		output,
		"combine(callback: (left: Box<T>, label: string, bag: Bag<T>) => T): T {",
	);

	assertStringIncludes(
		output,
		"return callback(Box.fromMini($arg0), $arg1, Bag.fromMini($arg2));",
	);
});

Deno.test("generateMain leaves a callback with no main argument as it is", () => {
	// Given: a callback taking the generic value and a string
	const fold = withCallback({
		name: "fold",
		callback: callbackOf(
			[param("value", typeParam("A")), param("label", keyword("string"))],
			typeParam("A"),
		),
	});

	// When: generating main
	const output = source([fold]);

	// Then: it is forwarded unchanged, with no adapter
	assertStringIncludes(
		output,
		"fold(callback: (value: T, label: string) => T): T {",
	);

	assertStringIncludes(output, "return mini.fold(this, callback);");

	assert(!output.includes("$arg0"));
});

Deno.test("generateMain rejects payloads it can't convert", async (t) => {
	// Given: a barrel with payloads, and each way a payloads config can be wrong
	const symbols = [SLOT_INTERFACE, BOX_VARIANTS, ...PAYLOAD_FUNCTIONS];
	const cases: { name: string; feature: Feature; symbols: DocSymbol[] }[] = [
		{
			name: "a primary not rebuilt from its variant",
			feature: { ...PAYLOAD_FEATURE, construct: "params" },
			symbols,
		},
		{
			name: "a variants alias the barrel doesn't export",
			feature: PAYLOAD_FEATURE,
			symbols: [SLOT_INTERFACE, ...PAYLOAD_FUNCTIONS],
		},
		{
			name: "a payload that is no interface of the barrel",
			feature: PAYLOAD_FEATURE,
			symbols: [BOX_VARIANTS, ...PAYLOAD_FUNCTIONS],
		},
		{
			name: "a payload whose type parameters don't match the primary's",
			feature: PAYLOAD_FEATURE,
			symbols: [
				{
					...SLOT_INTERFACE,
					declarations: SLOT_INTERFACE.declarations.map((decl) => {
						if (decl.kind !== "other" || decl.shape === undefined) {
							return decl;
						}

						return { ...decl, shape: { ...decl.shape, typeParams: [] } };
					}),
				},
				BOX_VARIANTS,
				...PAYLOAD_FUNCTIONS,
			],
		},
	];
	for (const { name, feature, symbols: barrel } of cases) {
		await t.step(name, () => {
			// When: generating main
			const result = generate(barrel, feature);

			// Then: generation fails, naming the payload feature
			assert(!result.ok);

			assertEquals(result.error.entrypoint, "@pkg/box");
		});
	}
});

Deno.test("generateMain rebuilds Struct-based classes from their params", () => {
	// Given: a feature whose primary is a plain Struct
	const feature: Feature = { ...FEATURE, construct: "params" };

	// When: generating its main module
	const output = source([], feature);

	// Then: fromMini passes the struct params through unchanged
	assertStringIncludes(output, "return new Box(getStructParams(self));");
});

/** A field holding what a reader learns about a Box, built by `boxMeta`. */
const META_FIELD: Field = {
	name: "meta",
	type: "BoxMeta",
	init: "boxMeta",
	from: "./meta.ts",
	doc: "What you read about the box.",
};

Deno.test("generateMain declares a field set once from the new instance", () => {
	// Given: a Struct-based feature with a meta field
	const feature: Feature = {
		...FEATURE,
		construct: "params",
		fields: [META_FIELD],
	};

	// When: generating its main module
	const output = source([], feature);

	// Then: the class declares the field, built once by its init from the
	// instance, and imports both from the field's module
	assertStringIncludes(
		output,
		"\treadonly meta: BoxMeta = boxMeta(this);",
		"the field should be readonly and built from the instance",
	);

	assertStringIncludes(
		output,
		"/**\n\t * What you read about the box.\n\t */",
		"the field should carry its doc",
	);

	assertStringIncludes(
		output,
		'import { boxMeta, type BoxMeta } from "./meta.ts";',
		"the field's builder and type should be imported from its module",
	);
});

Deno.test("generateMain refuses a field it can't declare", async (t) => {
	const cases: { name: string; feature: Feature; message: string }[] = [
		{
			name: "on a class rebuilt from its variant",
			feature: { ...FEATURE, fields: [META_FIELD] },
			message: '`fields` needs `construct: "params"`',
		},
		{
			name: "whose name a method takes",
			feature: {
				...FEATURE,
				construct: "params",
				fields: [{ ...META_FIELD, name: "get" }],
			},
			message: "the field get takes a name a method",
		},
		{
			name: "whose builder clashes with a mini name",
			feature: {
				...FEATURE,
				construct: "params",
				fields: [{ ...META_FIELD, init: "get" }],
			},
			message: "the field meta imports get",
		},
	];
	for (const { name, feature, message } of cases) {
		await t.step(name, () => {
			// Given: a Box with a get method, and the misconfigured field
			const symbols = [
				fn(
					"get",
					signature({
						typeParams: ["A"],
						params: [selfBox()],
						returnType: typeParam("A"),
					}),
				),
			];

			// When: generating
			const result = generate(symbols, feature);

			// Then: generation fails, naming the field
			assert(
				!result.ok,
				"a field that can't be declared should fail generation",
			);

			assertStringIncludes(
				result.error.message,
				message,
				"the failure should say what is wrong with the field",
			);
		});
	}
});

Deno.test("generateMain wraps a class-less feature's functions in the wrap target", () => {
	// Given: a feature with no primary class whose constructor returns a Bag wrap target
	const feature: Feature = {
		entrypoint: "@pkg/bags",
		mini: "pkg/src/bags/mini/mod.ts",
		output: "pkg/src/bags/main/mod.ts",
		wraps: [{ type: "Bag", from: "../../bag/main/mod.ts" }],
	};
	const bag = named("Bag", [keyword("string")]);
	const words = fn(
		"words",
		signature({ params: [param("text", keyword("string"))], returnType: bag }),
	);
	const count = fn(
		"count",
		signature({ params: [], returnType: keyword("number") }),
	);

	// When: generating from a barrel that exports no class
	const result = generateMain({
		feature,
		symbols: [words, count],
		sources: SOURCES,
		miniUrl: "file:///repo/pkg/src/bags/mini/mod.ts",
		outputUrl: "file:///repo/pkg/src/bags/main/mod.ts",
	});

	// Then: there is no class; the constructor returns the main Bag and the rest is re-exported
	assert(result.ok);
	const output = result.value;

	assert(!output.includes("export class"));

	assert(!output.includes("@sekhmet/primordials/struct"));

	assertStringIncludes(output, 'import { Bag } from "../../bag/main/mod.ts";');

	assertStringIncludes(
		output,
		"export function words(text: string): Bag<string> {\n\treturn Bag.fromMini(mini.words(text));",
	);

	assertStringIncludes(output, 'export { count } from "../mini/mod.ts";');

	assertStringIncludes(
		output,
		"Functions whose mini form (`@pkg/bags/mini`) returns `Bag` return the main class instead",
	);
});

Deno.test("generateMain re-exports a class-less feature's self-first functions", () => {
	// Given: a feature with no primary class and a function whose first parameter is self
	const feature: Feature = {
		entrypoint: "@pkg/bags",
		mini: "pkg/src/bags/mini/mod.ts",
		output: "pkg/src/bags/main/mod.ts",
	};
	const size = fn(
		"size",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: keyword("number"),
		}),
	);

	// When: generating
	const result = generateMain({
		feature,
		symbols: [size],
		sources: SOURCES,
		miniUrl: "file:///repo/pkg/src/bags/mini/mod.ts",
		outputUrl: "file:///repo/pkg/src/bags/main/mod.ts",
	});

	// Then: with no class to attach it to, it is re-exported unchanged
	assert(result.ok);

	assertStringIncludes(result.value, 'export { size } from "../mini/mod.ts";');
});

Deno.test("generateMain turns self-first functions into methods with this", () => {
	// Given: map(self: Box<A>, f: (a: A) => B): Box<B>, where A is Box's T
	const map = fn(
		"map",
		signature({
			typeParams: ["A", "B"],
			params: [
				selfBox(),
				param("f", {
					kind: "function",
					constructor: false,
					typeParams: [],
					params: [param("a", typeParam("A"))],
					returnType: typeParam("B"),
				}),
			],
			returnType: named("Box", [typeParam("B")]),
		}),
	);

	// When: generating
	const output = source([map]);

	// Then: A is renamed to the class's T, B stays a method type parameter,
	// and the result is converted to the main class
	assertStringIncludes(output, "map<B>(f: (a: T) => B): Box<B> {");

	assertStringIncludes(output, "return Box.fromMini(mini.map(this, f));");
});

Deno.test("generateMain rewrites self predicates and assertions to this", () => {
	// Given: a type guard and an assertion on self
	const isFull = fn(
		"isFull",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: {
				kind: "predicate",
				asserts: false,
				subject: "self",
				type: named("Box", [keyword("never")]),
			},
		}),
	);
	const assertFull = fn(
		"assertFull",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: {
				kind: "predicate",
				asserts: true,
				subject: "self",
				type: named("Box", [typeParam("T")]),
			},
		}),
	);

	// When: generating
	const output = source([isFull, assertFull]);

	// Then: predicates target this and name the main class; assertions don't return
	assertStringIncludes(output, "isFull(): this is Box<never> {");

	assertStringIncludes(output, "return mini.isFull(this);");

	assertStringIncludes(output, "assertFull(): asserts this is Box<T> {");

	assertStringIncludes(output, "\t\tmini.assertFull(this);\n");
});

Deno.test("generateMain names the main class in each member of an intersection predicate", () => {
	// Given: a guard narrowing self to a variant and to the primary at once
	const isEmpty = fn(
		"isEmpty",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: {
				kind: "predicate",
				asserts: false,
				subject: "self",
				type: {
					kind: "intersection",
					types: [
						named("Enum", [typeParam("T")]),
						named("Box", [keyword("never")]),
					],
				},
			},
		}),
	);

	// When: generating
	const output = source([isEmpty]);

	// Then: the primary member is the main class, and the rest keep their spelling
	assertStringIncludes(output, "isEmpty(): this is Enum<T> & Box<never> {");
});

Deno.test("generateMain does not return from void methods", () => {
	// Given: a void self-first function
	const clear = fn(
		"clear",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: keyword("void"),
		}),
	);

	// When: generating
	const output = source([clear]);

	// Then: the body is a bare call
	assertStringIncludes(output, "clear(): void {\n\t\tmini.clear(this);\n\t}");
});

Deno.test("generateMain re-yields generators of the primary lazily as main", () => {
	// Given: a function returning a Generator of the primary
	const iter = fn(
		"iter",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: {
				kind: "ref",
				name: "Generator",
				args: [named("Box", [typeParam("T")]), keyword("void")],
				resolution: { kind: "global" },
			},
		}),
	);

	// When: generating
	const output = source([iter]);

	// Then: the method is a generator converting each yielded value
	assertStringIncludes(output, "*iter(): Generator<Box<T>, void> {");

	assertStringIncludes(
		output,
		"for (const $item of mini.iter(this)) {\n\t\t\tyield Box.fromMini($item);\n\t\t}",
	);
});

/**
 * A method returning an async iterator of its values (nun's `values`),
 * whose options parameter is optional, or required with `required`.
 */
const streamBox = ({
	required = false,
}: {
	required?: boolean;
} = {}): DocSymbol => {
	return fn(
		"stream",
		signature({
			typeParams: ["T"],
			params: [
				selfBox("T"),
				{
					kind: "identifier",
					name: "options",
					optional: !required,
					type: keyword("number"),
				},
			],
			returnType: {
				kind: "ref",
				name: "AsyncIterableIterator",
				args: [typeParam("T"), keyword("undefined")],
				resolution: { kind: "global" },
			},
		}),
	);
};

Deno.test("generateMain gives the main class the configured async iterator", () => {
	// Given: a feature whose async iterator is its stream method, which
	// takes only an optional parameter
	const feature: Feature = { ...FEATURE, asyncIterator: "stream" };

	// When: generating
	const output = source([streamBox()], feature);

	// Then: for await over a main Box calls main stream with no arguments
	assertStringIncludes(
		output,
		"override [Symbol.asyncIterator](): AsyncIterableIterator<T, undefined> {\n\t\treturn this.stream();",
		"the main class's async iterator should be the method with no arguments",
	);
});

Deno.test("generateMain refuses an async iterator method that is missing or needs an argument", () => {
	// Given: a feature whose async iterator is its stream method
	const feature: Feature = { ...FEATURE, asyncIterator: "stream" };

	// When: generating without the method, and with a required parameter
	const missing = generate([], feature);
	const required = generate([streamBox({ required: true })], feature);

	// Then: both fail, naming the misconfigured option
	assert(!missing.ok, "a missing async iterator method should fail generation");

	assertStringIncludes(
		missing.error.message,
		"`asyncIterator` must name",
		"the failure should name the misconfigured option",
	);

	assert(!required.ok, "a method needing an argument should fail generation");
});

Deno.test("generateMain passes a wrapper's type arguments when its bound call can't infer them", () => {
	// Given: a curried function whose type parameter appears in no parameter,
	// and a constructor whose type parameter its parameter fixes
	const curried = fn(
		"stamp",
		signature({
			typeParams: ["P"],
			params: [param("options", keyword("object"))],
			returnType: {
				kind: "function",
				constructor: false,
				typeParams: [],
				params: [param("source", named("Box", [typeParam("P")]))],
				returnType: named("Box", [typeParam("P")]),
			},
		}),
	);
	const full = fn(
		"Full",
		signature({
			typeParams: ["T"],
			params: [param("value", typeParam("T"))],
			returnType: named("Box", [typeParam("T")]),
		}),
	);

	// When: generating
	const output = source([curried, full]);

	// Then: only the call that can't infer its type argument is given it
	assertStringIncludes(
		output,
		"const $converted = mini.stamp<P>(options);",
		"a bound call that can't infer P should be given it",
	);

	assertStringIncludes(
		output,
		"return Box.fromMini(mini.Full(value));",
		"a call whose parameter fixes T should infer it",
	);
});

Deno.test("generateMain converts primary types in returned tuples", () => {
	// Given: a free function returning a labeled-free tuple of Boxes
	const split = fn(
		"split",
		signature({
			typeParams: ["T"],
			params: [param("pair", named("Box", [typeParam("T")]))],
			returnType: {
				kind: "tuple",
				elements: [named("Box", [typeParam("T")]), keyword("number")],
			},
		}),
	);

	// When: generating
	const output = source([split]);

	// Then: the Box element converts and the other passes through
	assertStringIncludes(
		output,
		"export function split<T>(pair: mini.Box<T>): [Box<T>, number] {",
	);

	assertStringIncludes(
		output,
		"const [$element0, $element1] = mini.split(pair);",
	);

	assertStringIncludes(output, "return [Box.fromMini($element0), $element1];");
});

Deno.test("generateMain converts wrap targets nested in type arguments through mappers", () => {
	// Given: Box<Box<T>> returned by a method, with Box's mapper declared
	const nest = fn(
		"nest",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: named("Box", [named("Box", [typeParam("T")])]),
		}),
	);

	// When: generating with and without the mapper
	const output = source([nest], { ...FEATURE, mappers: ["map"] });
	const missing = generate([nest]);

	// Then: the inner Box converts through the outer's map, or generation explains what's missing
	assertStringIncludes(output, "nest(): Box<Box<T>> {");

	assertStringIncludes(
		output,
		"return Box.fromMini(mini.nest(this)).map(($value0) => { return Box.fromMini($value0); });",
	);

	assert(!missing.ok);

	assertStringIncludes(missing.error.message, "no mapper");
});

Deno.test("generateMain forwards overloads through one implementation", () => {
	// Given: an overloaded self-first function
	const fold = fn(
		"fold",
		signature({
			typeParams: ["T", "U"],
			params: [selfBox("T"), param("init", typeParam("U"))],
			returnType: typeParam("U"),
		}),
		signature({
			typeParams: ["T", "U"],
			params: [
				selfBox("T"),
				{
					kind: "rest",
					name: "args",
					type: { kind: "tuple", elements: [typeParam("U")] },
				},
			],
			returnType: typeParam("U"),
		}),
		{
			...signature({ params: [], returnType: keyword("unknown") }),
			hasBody: true,
		},
	);

	// When: generating
	const output = source([fold]);

	// Then: each overload is a method signature and the implementation forwards everything
	assertStringIncludes(output, "fold<U>(init: U): U;");

	assertStringIncludes(output, "fold<U>(...args: [U]): U;");

	assertStringIncludes(output, "fold(...args: unknown[]): unknown {");

	assertStringIncludes(
		output,
		"return Reflect.apply(mini.fold, undefined, [this, ...args]);",
	);
});

Deno.test("generateMain uncurries configured curried functions", () => {
	// Given: match(self) => <U>(arms: Arms<T, U>) => U, configured to uncurry
	const match = fn(
		"match",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: {
				kind: "function",
				constructor: false,
				typeParams: [declare("U")],
				params: [
					param("arms", named("Arms", [typeParam("T"), typeParam("U")])),
				],
				returnType: typeParam("U"),
			},
		}),
	);
	const arms: DocSymbol = {
		name: "Arms",
		declarations: [{ kind: "other", typeOnly: true }],
	};

	// When: generating with match uncurried
	const output = source([match, arms], { ...FEATURE, uncurry: ["match"] });

	// Then: the method takes the returned function's parameters directly
	assertStringIncludes(output, "match<U>(arms: mini.Arms<T, U>): U {");

	assertStringIncludes(output, "return mini.match(this)(arms);");
});

Deno.test("generateMain wraps non-self functions that return the primary", () => {
	// Given: a constructor and a plain helper
	const full = fn(
		"Full",
		signature({
			typeParams: ["T"],
			params: [param("value", typeParam("T"))],
			returnType: named("Box", [typeParam("T")]),
		}),
	);
	const size = fn(
		"size",
		signature({
			params: [param("n", keyword("number"))],
			returnType: keyword("number"),
		}),
	);

	// When: generating
	const output = source([full, size]);

	// Then: the constructor returns the main class; the helper is re-exported as-is
	assertStringIncludes(output, "export function Full<T>(value: T): Box<T> {");

	assertStringIncludes(output, "return Box.fromMini(mini.Full(value));");

	assertStringIncludes(output, 'export { size } from "../mini/mod.ts";');
});

Deno.test("generateMain wraps a function returning the primary or undefined", () => {
	// Given: a free function and a self-first one, each returning
	// Box<unknown> | undefined
	const union: TypeNode = {
		kind: "union",
		types: [named("Box", [keyword("unknown")]), keyword("undefined")],
	};
	const read = fn(
		"read",
		signature({
			params: [param("value", keyword("unknown"))],
			returnType: union,
		}),
	);
	const inner = fn(
		"inner",
		signature({
			typeParams: ["A"],
			params: [selfBox()],
			returnType: union,
		}),
	);

	// When: generating
	const output = source([read, inner]);

	// Then: both return the main Box or undefined, returning undefined as is
	// in braced statements before converting the rest
	assertStringIncludes(
		output,
		"export function read(value: unknown): Box<unknown> | undefined {\n\tconst $converted = mini.read(value);\n\tif ($converted === undefined) {\n\t\treturn $converted;\n\t}\n\n\treturn Box.fromMini($converted);\n}",
		"a free function should return a main Box or undefined",
	);

	assertStringIncludes(
		output,
		"inner(): Box<unknown> | undefined {\n\t\tconst $converted = mini.inner(this);\n\t\tif ($converted === undefined) {\n\t\t\treturn $converted;\n\t\t}\n\n\t\treturn Box.fromMini($converted);\n\t}",
		"a method should return a main Box or undefined",
	);
});

Deno.test("generateMain wraps a primary's non-self functions that return another package's wrap target", () => {
	// Given: a Box feature with an Option wrap target from another package, and
	// free functions returning Option<T> and Option<Result<T, E>>
	const feature: Feature = {
		...FEATURE,
		wraps: [
			{ type: "Option", from: "@pkg/enum/option", mappers: ["map"] },
			{
				type: "Result",
				from: "@pkg/enum/result",
				mappers: ["map", "mapErr"],
			},
		],
	};
	const fromEnum = (name: string, args: TypeNode[]): TypeNode => ({
		kind: "ref",
		name,
		args,
		resolution: {
			kind: "import",
			specifier: `@pkg/enum/${name.toLowerCase()}/mini`,
			name,
		},
	});
	const lookup = fn(
		"lookup",
		signature({
			typeParams: ["T"],
			params: [param("options", named("LookupOptions", [typeParam("T")]))],
			returnType: fromEnum("Option", [typeParam("T")]),
		}),
	);
	const tryLookup = fn(
		"tryLookup",
		signature({
			typeParams: ["T", "E"],
			params: [param("key", keyword("string"))],
			returnType: fromEnum("Option", [
				fromEnum("Result", [typeParam("T"), typeParam("E")]),
			]),
		}),
	);

	// When: generating
	const output = source([lookup, tryLookup], feature);

	// Then: each becomes a wrapper returning the main Option, whose Result
	// value converts through the option's map, and neither is re-exported
	assertStringIncludes(output, 'import { Option } from "@pkg/enum/option";');

	assertStringIncludes(
		output,
		"export function lookup<T>(options: LookupOptions<T>): Option<T> {\n\treturn Option.fromMini(mini.lookup(options));\n}",
	);

	assertStringIncludes(
		output,
		"export function tryLookup<T, E>(key: string): Option<Result<T, E>> {\n\treturn Option.fromMini(mini.tryLookup(key)).map(($value0) => { return Result.fromMini($value0); });\n}",
	);

	assert(!/export \{[^}]*\blookup\b/.test(output));

	assert(!/export \{[^}]*\btryLookup\b/.test(output));
});

Deno.test("generateMain converts configured wrap targets and aliases clashing imports", () => {
	// Given: a Bag wrap target, a method returning Bag, and one taking a mini Bag
	const feature: Feature = {
		...FEATURE,
		wraps: [{ type: "Bag", from: "../../bag/main/mod.ts" }],
	};
	const bag = (arg: string): TypeNode => ({
		kind: "ref",
		name: "Bag",
		args: [typeParam(arg)],
		resolution: {
			kind: "import",
			specifier: "../../bag/mini/core.ts",
			name: "Bag",
		},
	});
	const toBag = fn(
		"toBag",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: bag("T"),
		}),
	);
	const fill = fn(
		"fill",
		signature({
			typeParams: ["T"],
			params: [selfBox("T"), param("from", bag("T"))],
			returnType: keyword("void"),
		}),
	);

	// When: generating
	const output = source([toBag, fill], feature);

	// Then: the return converts to the main Bag, and the parameter keeps the mini Bag under an alias
	assertStringIncludes(output, 'import { Bag } from "../../bag/main/mod.ts";');

	assertStringIncludes(
		output,
		'import type { Bag as MiniBag } from "../../bag/mini/core.ts";',
	);

	assertStringIncludes(
		output,
		"toBag(): Bag<T> {\n\t\treturn Bag.fromMini(mini.toBag(this));",
	);

	assertStringIncludes(output, "fill(from: MiniBag<T>): void {");
});

Deno.test("generateMain converts a vow from another package to its main class, value and all", () => {
	// Given: Bag and Vow wrap targets, and a method returning Vow<Bag<T>>
	const feature: Feature = {
		...FEATURE,
		wraps: [
			{ type: "Bag", from: "../../bag/main/mod.ts" },
			{ type: "Vow", from: "@pkg/vow", mappers: ["map"] },
		],
	};
	const bag = (arg: string): TypeNode => ({
		kind: "ref",
		name: "Bag",
		args: [typeParam(arg)],
		resolution: {
			kind: "import",
			specifier: "../../bag/mini/core.ts",
			name: "Bag",
		},
	});
	const vow = (inner: TypeNode): TypeNode => ({
		kind: "ref",
		name: "Vow",
		args: [inner],
		resolution: {
			kind: "import",
			specifier: "@pkg/vow/mini/core",
			name: "Vow",
		},
	});
	const later = fn(
		"later",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: vow(bag("T")),
		}),
	);

	// When: generating
	const output = source([later], feature);

	// Then: the main Vow is imported, and the vow converts to it before its
	// value converts to the main Bag through its map
	assertStringIncludes(output, 'import { Vow } from "@pkg/vow";');

	assertStringIncludes(
		output,
		"later(): Vow<Bag<T>> {\n\t\treturn Vow.fromMini(mini.later(this)).map(($value0) => { return Bag.fromMini($value0); });",
	);
});

Deno.test("generateMain re-exports the rest of mini and honours omit", () => {
	// Given: a type, a value and an omitted value
	const variants: DocSymbol = {
		name: "BoxVariants",
		declarations: [{ kind: "other", typeOnly: true }],
	};
	const helper = fn(
		"helper",
		signature({ params: [], returnType: keyword("number") }),
	);
	const clash = fn(
		"Clash",
		signature({ params: [], returnType: keyword("number") }),
	);

	// When: generating with Clash omitted
	const output = source([variants, helper, clash], {
		...FEATURE,
		omit: ["Clash"],
	});

	// Then: types and values are re-exported separately, without the omitted name
	assertStringIncludes(
		output,
		'export type { BoxVariants } from "../mini/mod.ts";',
	);

	assertStringIncludes(output, 'export { helper } from "../mini/mod.ts";');

	assertEquals(output.includes("Clash"), false);
});

Deno.test("generateMain rewrites examples and drops self docs", () => {
	// Given: a documented self-first function
	const jsDoc: JsDoc = {
		doc: "Gets the value.",
		tags: [
			{ kind: "template", name: "T", doc: "The value type" },
			{ kind: "param", name: "self", doc: "The box" },
			{ kind: "return", doc: "The value" },
			{ kind: "example", doc: "```ts ignore\nget(Full(1)); // 1\n```" },
		],
	};
	const get = fn(
		"get",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: typeParam("T"),
			jsDoc,
		}),
	);

	// When: generating
	const output = source([get]);

	// Then: the doc loses @param self and the class's @template, and the example is in method form
	assertStringIncludes(output, "Full(1).get(); // 1");

	assertStringIncludes(output, "@returns The value");

	assertStringIncludes(output, "@see {@link mini.get}");

	assertEquals(output.includes("The box"), false);

	assertEquals(output.includes("The value type"), false);
});

Deno.test("generateMain points example imports from a function feature's mini at its main", () => {
	// Given: a method whose example builds its receiver with a function
	// feature's mini constructor, and that feature omitting one name
	const get = fn(
		"get",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: typeParam("T"),
			jsDoc: {
				doc: "",
				tags: [
					{
						kind: "example",
						doc: [
							"```ts",
							'import { get } from "@pkg/box/mini";',
							'import { boxed, raw } from "@pkg/boxes/mini/boxed";',
							'import { other } from "@pkg/other/mini";',
							"",
							"get(boxed(raw(1), other));",
							"```",
						].join("\n"),
					},
				],
			},
		}),
	);
	const boxes: Feature = {
		entrypoint: "@pkg/boxes",
		mini: "pkg/src/boxes/mini/mod.ts",
		output: "pkg/src/boxes/main/mod.ts",
		omit: ["raw"],
	};

	// When: generating with the function features listed
	const result = generateMain({
		feature: FEATURE,
		symbols: [BOX_CLASS, get],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		functionFeatures: [boxes],
	});

	// Then: the call is in method form on a receiver imported from the
	// feature's main; its omitted name and other packages stay where they were
	assert(result.ok);
	const output = result.value;

	assertStringIncludes(output, "(boxed(raw(1), other)).get();");

	assertStringIncludes(output, 'import { boxed } from "@pkg/boxes";');

	assertStringIncludes(output, 'import { raw } from "@pkg/boxes/mini/boxed";');

	assertStringIncludes(output, 'import { other } from "@pkg/other/mini";');

	assertEquals(output.includes('from "@pkg/box/mini"'), false);
});

Deno.test("generateMain leaves an example's function feature imports alone without the list", () => {
	// Given: the same kind of example, with no function features listed
	const get = fn(
		"get",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: typeParam("T"),
			jsDoc: {
				doc: "",
				tags: [
					{
						kind: "example",
						doc: '```ts\nimport { boxed } from "@pkg/boxes/mini";\n\nget(boxed(1));\n```',
					},
				],
			},
		}),
	);

	// When: generating
	const output = source([get]);

	// Then: the import keeps its mini specifier
	assertStringIncludes(output, 'import { boxed } from "@pkg/boxes/mini";');
});

Deno.test("generateMain points example imports at the main entrypoint", () => {
	// Given: a method and a constructor whose examples import from mini
	const example = (code: string): JsDoc => ({
		doc: "",
		tags: [{ kind: "example", doc: `\`\`\`ts\n${code}\n\`\`\`` }],
	});
	const get = fn(
		"get",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: typeParam("T"),
			jsDoc: example(
				'import { Full, get } from "@pkg/box/mini";\n\nget(Full(1));',
			),
		}),
	);
	const full = fn(
		"Full",
		signature({
			typeParams: ["T"],
			params: [param("value", typeParam("T"))],
			returnType: named("Box", [typeParam("T")]),
			jsDoc: example(
				'import { Full, get } from "@pkg/box/mini/core";\n\nget(Full(1));',
			),
		}),
	);

	// When: generating
	const output = source([get, full]);

	// Then: both import from main, drop the method's import and call it as a method
	assertStringIncludes(
		output,
		'\t * import { Full } from "@pkg/box";\n\t *\n\t * Full(1).get();',
	);

	assertStringIncludes(
		output,
		' * import { Full } from "@pkg/box";\n *\n * Full(1).get();\n',
	);

	assertEquals(output.includes('from "@pkg/box/mini'), false);
});

Deno.test("generateMain's locals don't collide with mini's parameter names", () => {
	// Given: a function whose parameters take the names generated code once
	// used for its locals, returning a tuple that needs converting
	const split = fn(
		"split",
		signature({
			typeParams: ["T"],
			params: [
				param("converted", named("Box", [typeParam("T")])),
				param("element0", keyword("number")),
			],
			returnType: {
				kind: "tuple",
				elements: [named("Box", [typeParam("T")]), keyword("number")],
			},
		}),
	);

	// When: generating
	const output = source([split]);

	// Then: the destructured locals are prefixed, so neither parameter is
	// redeclared
	assertStringIncludes(
		output,
		"const [$element0, $element1] = mini.split(converted, element0);",
	);
});

Deno.test("generateMain rejects a parameter taking the generated-locals prefix", () => {
	// Given: a function with a parameter starting with "$"
	const bad = fn(
		"bad",
		signature({
			typeParams: ["T"],
			params: [param("$item", named("Box", [typeParam("T")]))],
			returnType: named("Box", [typeParam("T")]),
		}),
	);

	// When: generating
	const result = generate([bad]);

	// Then: generation fails, naming the symbol and the parameter
	assert(!result.ok);

	assertEquals(result.error.symbol, "bad");

	assertStringIncludes(result.error.message, "$item");
});

Deno.test("generateMain rejects a method type parameter that shadows the class's", () => {
	// Given: self typed Box<A> with an extra type parameter named T
	const bad = fn(
		"bad",
		signature({
			typeParams: ["A", "T"],
			params: [selfBox("A")],
			returnType: typeParam("T"),
		}),
	);

	// When: generating
	const result = generate([bad]);

	// Then: generation fails, naming the symbol
	assert(!result.ok);

	assertEquals(result.error.symbol, "bad");

	assertStringIncludes(result.error.message, "shadows");
});

Deno.test("generateMain builds a method from the overloads that take self first", () => {
	// Given: one overload with self, one whose receiver no method can take
	// (a bare type parameter), and the implementation
	const mixed = fn(
		"mixed",
		signature({
			typeParams: ["T"],
			params: [selfBox("T"), param("n", keyword("number"))],
			returnType: keyword("void"),
		}),
		signature({
			typeParams: ["S"],
			params: [param("self", typeParam("S")), param("n", keyword("number"))],
			returnType: keyword("void"),
		}),
		{
			...signature({ params: [], returnType: keyword("unknown") }),
			hasBody: true,
		},
	);

	// When: generating
	const output = source([mixed]);

	// Then: the method has the self-first overload alone, forwarding to mini,
	// which keeps both
	assertStringIncludes(
		output,
		"mixed(n: number): void {",
		"the method should be the self-first overload alone",
	);

	assertStringIncludes(
		output,
		"mini.mixed(this, n);",
		"the method should forward to the mini function",
	);

	assert(
		!output.includes("mixed<S>"),
		"the overload with no method receiver should stay off main",
	);

	assert(
		!output.includes("export { mixed }"),
		"a function with a method should not also be re-exported",
	);
});

Deno.test("generateMain builds a method from every self-first overload of a mixed set", () => {
	// Given: two overloads with self and one without
	const mixed = fn(
		"mixed",
		signature({
			typeParams: ["T"],
			params: [selfBox("T"), param("n", keyword("number"))],
			returnType: keyword("void"),
		}),
		signature({
			typeParams: ["T"],
			params: [selfBox("T"), param("s", keyword("string"))],
			returnType: keyword("void"),
		}),
		signature({ params: [], returnType: keyword("void") }),
	);

	// When: generating
	const output = source([mixed]);

	// Then: both self-first overloads are method signatures over one implementation
	assertStringIncludes(
		output,
		"mixed(n: number): void;",
		"the first self-first overload should be a method signature",
	);

	assertStringIncludes(
		output,
		"mixed(s: string): void;",
		"the second self-first overload should be a method signature",
	);

	assertStringIncludes(
		output,
		"return Reflect.apply(mini.mixed, undefined, [this, ...args]);",
		"one implementation should forward every overload",
	);
});

Deno.test("generateMain re-exports a function none of whose overloads take self", () => {
	// Given: two overloads, neither taking self
	const plain = fn(
		"plain",
		signature({
			params: [param("n", keyword("number"))],
			returnType: keyword("void"),
		}),
		signature({
			params: [param("s", keyword("string"))],
			returnType: keyword("void"),
		}),
	);

	// When: generating
	const output = source([plain]);

	// Then: it stays a mini function, re-exported as is
	assertStringIncludes(
		output,
		'export { plain } from "../mini/mod.ts";',
		"a function with no self-first overload should be re-exported",
	);
});

Deno.test("generateMain requires the primary class", () => {
	// Given: a barrel without the primary class
	const input = {
		feature: FEATURE,
		symbols: [],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
	};

	// When: generating
	const result = generateMain(input);

	// Then: generation fails, naming the primary
	assert(!result.ok);

	assertEquals(result.error.symbol, "Box");
});

function rejection(
	symbols: DocSymbol[],
	feature: Feature = FEATURE,
): {
	symbol: string | undefined;
	message: string;
} {
	const result = generate(symbols, feature);
	if (result.ok) throw new Error("expected generation to fail");
	return { symbol: result.error.symbol, message: result.error.message };
}

const isBox = (arg: TypeNode): TypeNode => ({
	kind: "predicate",
	asserts: false,
	subject: "self",
	type: named("Box", [arg]),
});

Deno.test("generateMain rejects self that omits the class's type arguments", () => {
	// Given: self typed as a bare Box although Box takes T
	const bare = fn(
		"bare",
		signature({
			params: [param("self", named("Box"))],
			returnType: keyword("void"),
		}),
	);

	// When: generating
	const error = rejection([bare]);

	// Then: generation fails on the arity
	assertEquals(error.symbol, "bare");

	assertStringIncludes(error.message, "must pass all 1");
});

Deno.test("generateMain declares a receiver with fixed type arguments as this", () => {
	// Given: fixed(self: Box<number>), a receiver of one shape only
	const fixed = fn(
		"fixed",
		signature({
			params: [param("self", named("Box", [keyword("number")]))],
			returnType: keyword("void"),
		}),
	);

	// When: generating
	const output = source([fixed]);

	// Then: the method takes the shape as its this parameter
	assertStringIncludes(output, "fixed(this: Box<number>): void {");

	assertStringIncludes(output, "mini.fixed(this);");
});

/** `flatten<A>(self: Box<Box<A>>): Box<A>`, documented with an example. */
const FLATTEN = fn(
	"flatten",
	signature({
		typeParams: ["A"],
		params: [param("self", named("Box", [named("Box", [typeParam("A")])]))],
		returnType: named("Box", [typeParam("A")]),
		jsDoc: {
			doc: "Flattens a nested box.",
			tags: [
				{ kind: "param", name: "self", doc: "The nested box" },
				{ kind: "return", doc: "The inner box" },
				{
					kind: "example",
					doc: '```ts\nimport { flatten, full } from "@pkg/box/mini";\n\nflatten(full(full(1)));\n```',
				},
			],
		},
	}),
);

Deno.test("generateMain turns a constrained receiver into a this parameter", () => {
	// Given: flatten(self: Box<Box<A>>), whose receiver's type argument is a Box
	const symbols = [FLATTEN];

	// When: generating
	const output = source(symbols);

	// Then: it is a method whose this parameter is the nested shape (the
	// inner Box kept mini, like any parameter), keeping A as its own, and
	// its result is converted to the main class
	assertStringIncludes(output, "flatten<A>(this: Box<mini.Box<A>>): Box<A> {");

	assertStringIncludes(output, "return Box.fromMini(mini.flatten(this));");

	assertEquals(output.includes("export function flatten"), false);

	assertEquals(output.includes("export { flatten"), false);
});

Deno.test("generateMain passes a typed-this method's type arguments to mini with bindTypeArgs", () => {
	// Given: flatten, whose receiver is constrained, in a feature that binds
	// type arguments (nun's Receiver, whose Signals mix their payloads)
	const feature: Feature = { ...FEATURE, bindTypeArgs: true };

	// When: generating with and without the option
	const bound = source([FLATTEN], feature);
	const inferred = source([FLATTEN]);

	// Then: only the bound form spells the mini call's type arguments
	assertStringIncludes(
		bound,
		"return Box.fromMini(mini.flatten<A>(this));",
		"bindTypeArgs should pass the method's type arguments to mini",
	);

	assertStringIncludes(
		inferred,
		"return Box.fromMini(mini.flatten(this));",
		"without bindTypeArgs, mini should infer them",
	);
});

/** A class `Box<T, R = Inner>`, whose default names a mini type. */
const DEFAULTED_BOX: DocSymbol = {
	name: "Box",
	declarations: [
		{
			kind: "class",
			location: { filename: CORE, byteIndex: 0 },
			jsDoc: { doc: "A box.", tags: [] },
			typeParams: [
				declare("T"),
				{ name: "R", constraint: undefined, default: named("Inner") },
			],
		},
	],
};

Deno.test("generateMain spells a type parameter's default as main's with mainDefaults", () => {
	// Given: a class whose R defaults to the mini Inner, and a feature naming
	// main's Inner
	const feature: Feature = {
		...FEATURE,
		mainDefaults: [{ type: "Inner", from: "@pkg/inner" }],
	};

	// When: generating
	const result = generateMain({
		feature,
		symbols: [DEFAULTED_BOX],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
	});

	// Then: the main class defaults R to main's Inner, imported from its module
	assert(result.ok, "generation should succeed");

	assertStringIncludes(
		result.value,
		'import type { Inner } from "@pkg/inner";',
		"the default's main class should be imported",
	);

	assertStringIncludes(
		result.value,
		"export class Box<out T, R = Inner> extends mini.Box<T, R> {",
		"the main class should default R to main's Inner",
	);
});

/** The specifier the config names main's `Inner` by. */
const INNER_ENTRYPOINT = "@pkg/inner";

/** The package-local specifier a mini file names main's `Inner` by. */
const INNER_LOCAL = "@/src/inner/main/mod.ts";

/** `peek(self: Box<T, R>, inner: Inner): void`, naming Inner by `specifier`. */
const peekNaming = (specifier: string): DocSymbol =>
	fn(
		"peek",
		signature({
			typeParams: ["T", "R"],
			params: [
				param("self", named("Box", [typeParam("T"), typeParam("R")])),
				param("inner", {
					kind: "ref",
					name: "Inner",
					args: [],
					resolution: { kind: "import", specifier, name: "Inner" },
				}),
			],
			returnType: keyword("void"),
		}),
	);

/** Generates the defaulted box, with peek naming Inner by `INNER_LOCAL`. */
function generateWithInner(
	resolveModule: GenerateInput["resolveModule"],
): ReturnType<typeof generateMain> {
	return generateMain({
		feature: {
			...FEATURE,
			mainDefaults: [{ type: "Inner", from: INNER_ENTRYPOINT }],
		},
		symbols: [DEFAULTED_BOX, peekNaming(INNER_LOCAL)],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		...(resolveModule === undefined ? {} : { resolveModule }),
	});
}

Deno.test("generateMain imports a name once when two specifiers resolve to one module", () => {
	/** The module both specifiers name. */
	const INNER_URL = "file:///repo/pkg/src/inner/main/mod.ts";

	// Given: the config and a mini file naming Inner by two specifiers that
	// resolve to one module
	const resolveModule: GenerateInput["resolveModule"] = ({ specifier }) => {
		if (![INNER_ENTRYPOINT, INNER_LOCAL].includes(specifier)) return undefined;

		return INNER_URL;
	};

	// When: generating
	const result = generateWithInner(resolveModule);

	// Then: Inner is imported once, and both uses spell it Inner
	assert(result.ok, "generation should succeed");

	assertEquals(
		result.value.match(/import type \{ Inner \} from "[^"]+";/g)?.length,
		1,
		"Inner should be imported exactly once",
	);

	assertStringIncludes(
		result.value,
		"peek(inner: Inner): void {",
		"the mini file's use should spell the one import's name",
	);

	assertStringIncludes(
		result.value,
		"export class Box<out T, R = Inner> extends mini.Box<T, R> {",
		"the config's default should spell the one import's name",
	);
});

Deno.test("generateMain rejects one name from two modules", async (t) => {
	await t.step("when a resolver tells the modules apart", () => {
		// Given: two specifiers for Inner that resolve to different modules
		const resolveModule: GenerateInput["resolveModule"] = ({ specifier }) => {
			return `file:///repo/${specifier}`;
		};

		// When: generating
		const result = generateWithInner(resolveModule);

		// Then: generation fails, naming the name and both specifiers
		assert(!result.ok, "generation should fail");

		for (const expected of ["`Inner`", INNER_ENTRYPOINT, INNER_LOCAL]) {
			assertStringIncludes(
				result.error.message,
				expected,
				`the error should name ${expected}`,
			);
		}
	});

	await t.step("when no resolver knows the specifiers", () => {
		// Given: no resolver, so each bare specifier is its own module
		const resolveModule = undefined;

		// When: generating
		const result = generateWithInner(resolveModule);

		// Then: generation fails rather than importing Inner twice
		assert(!result.ok, "generation should fail");

		assertStringIncludes(
			result.error.message,
			"two modules' type imports bind one name",
			"the error should say one name would be bound twice",
		);
	});
});

Deno.test("generateMain imports the listed names from main in examples with mainImports", () => {
	// Given: flatten's example importing a sibling's constructor from mini,
	// and a feature listing that constructor as main's
	const withSibling = fn(
		"flatten",
		signature({
			typeParams: ["A"],
			params: [param("self", named("Box", [named("Box", [typeParam("A")])]))],
			returnType: named("Box", [typeParam("A")]),
			jsDoc: {
				doc: "Flattens a nested box.",
				tags: [
					{
						kind: "example",
						doc: '```ts\nimport { flatten, full } from "@pkg/box/mini";\nimport { Thing } from "@pkg/thing/mini";\n\nflatten(full(full(Thing())));\n```',
					},
				],
			},
		}),
	);
	const feature: Feature = {
		...FEATURE,
		mainImports: [{ entrypoint: "@pkg/thing", names: ["Thing"] }],
	};

	// When: generating
	const output = source([withSibling], feature);

	// Then: the example imports Thing from main
	assertStringIncludes(
		output,
		'import { Thing } from "@pkg/thing";',
		"a listed name should be imported from its main entrypoint",
	);
});

Deno.test("generateMain rewrites a constrained receiver's docs to method form", () => {
	// Given: flatten documented with a function-form example and @param self
	const symbols = [FLATTEN];

	// When: generating
	const output = source(symbols);

	// Then: the example calls the method, imports it no more, and @param self is gone
	assertStringIncludes(output, "full(full(1)).flatten();");

	assertStringIncludes(output, 'import { full } from "@pkg/box";');

	assertStringIncludes(output, "@returns The inner box");

	assertEquals(output.includes("The nested box"), false);
});

Deno.test("generateMain lets a constrained receiver's type parameters share the class's names", () => {
	// Given: mapInner<T, U>(self: Box<Box<T>>, f: (t: T) => U): Box<U>,
	// whose T is its own, not Box's
	const mapInner = fn(
		"mapInner",
		signature({
			typeParams: ["T", "U"],
			params: [
				param("self", named("Box", [named("Box", [typeParam("T")])])),
				param("f", {
					kind: "function",
					constructor: false,
					typeParams: [],
					params: [param("t", typeParam("T"))],
					returnType: typeParam("U"),
				}),
			],
			returnType: named("Box", [typeParam("U")]),
		}),
	);

	// When: generating
	const output = source([mapInner]);

	// Then: T stays the method's own, and the other parameters follow this
	assertStringIncludes(
		output,
		"mapInner<T, U>(this: Box<mini.Box<T>>, f: (t: T) => U): Box<U> {",
	);

	assertStringIncludes(output, "mini.mapInner(this, f)");
});

Deno.test("generateMain declares a receiver repeating a type parameter as this", () => {
	// Given: same<A>(self: Pair<A, A>) on a two-parameter Pair
	const pairClass: DocSymbol = {
		name: "Pair",
		declarations: [
			{
				kind: "class",
				location: { filename: CORE, byteIndex: 0 },
				jsDoc: undefined,
				typeParams: [declare("L"), declare("R")],
			},
		],
	};
	const same = fn(
		"same",
		signature({
			typeParams: ["A"],
			params: [param("self", named("Pair", [typeParam("A"), typeParam("A")]))],
			returnType: keyword("boolean"),
		}),
	);

	// When: generating
	const result = generateMain({
		feature: { ...FEATURE, primary: "Pair" },
		symbols: [pairClass, same],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
	});

	// Then: A can't be both L and R, so the receiver is constrained
	assert(result.ok);

	assertStringIncludes(result.value, "same<A>(this: Pair<A, A>): boolean {");
});

/** `or<A>(self: Box<A>, other: Box<A>): Box<A>`, a plain receiver. */
const OR = fn(
	"or",
	signature({
		typeParams: ["A"],
		params: [selfBox(), param("other", named("Box", [typeParam("A")]))],
		returnType: named("Box", [typeParam("A")]),
	}),
);

Deno.test("generateMain emits a plain receiver listed in constrained as this", () => {
	// Given: or(self: Box<A>, other: Box<A>), a plain receiver, listed in
	// the feature's `constrained`
	const feature: Feature = { ...FEATURE, constrained: ["or"] };

	// When: generating with and without the listing
	const forced = source([OR], feature);
	const plain = source([OR]);

	// Then: listed, it keeps A as its own and takes the receiver as this,
	// so A is inferred from both; unlisted, A is the class's
	assertStringIncludes(
		forced,
		"or<A>(this: Box<A>, other: mini.Box<A>): Box<A> {",
	);

	assertStringIncludes(forced, "return Box.fromMini(mini.or(this, other));");

	assertStringIncludes(plain, "or(other: mini.Box<T>): Box<T> {");
});

/** Where {@link PAIR_CLASS} is declared, for its `in`/`out` annotations. */
const PAIR_CORE = `${MINI_DIR}pair.ts`;

/** A module of functions that write through their receiver. */
const MUTATION = `${MINI_DIR}mutation.ts`;

/** A two-parameter primary, `Pair<L, R>`. */
const PAIR_CLASS: DocSymbol = {
	name: "Pair",
	declarations: [
		{
			kind: "class",
			location: { filename: PAIR_CORE, byteIndex: 0 },
			jsDoc: undefined,
			typeParams: [declare("L"), declare("R")],
		},
	],
};

/** `self: Pair<A, E>`. */
const SELF_PAIR: Param = param(
	"self",
	named("Pair", [typeParam("A"), typeParam("E")]),
);

/** `Pair<U, E>`, what {@link PAIR_AND_THEN}'s callback and method return. */
const NEXT_PAIR: TypeNode = named("Pair", [typeParam("U"), typeParam("E")]);

/** `andThen<A, E, U>(self: Pair<A, E>, next: (value: A) => Pair<U, E>): Pair<U, E>`. */
const PAIR_AND_THEN: DocSymbol = fn(
	"andThen",
	signature({
		typeParams: ["A", "E", "U"],
		params: [
			param("self", named("Pair", [typeParam("A"), typeParam("E")])),
			param("next", {
				kind: "function",
				constructor: false,
				typeParams: [],
				params: [param("value", typeParam("A"))],
				returnType: NEXT_PAIR,
			}),
		],
		returnType: NEXT_PAIR,
		jsDoc: {
			doc: "Follows a pair with the next.",
			tags: [
				{ kind: "template", name: "A", doc: "The first value" },
				{ kind: "template", name: "E", doc: "What both pairs share" },
				{ kind: "template", name: "U", doc: "The next value" },
			],
		},
	}),
);

/** `rightOr<A, E>(self: Pair<A, E>, other: E): E`, a terminal. */
const PAIR_RIGHT_OR: DocSymbol = fn(
	"rightOr",
	signature({
		typeParams: ["A", "E"],
		params: [SELF_PAIR, param("other", typeParam("E"))],
		returnType: typeParam("E"),
	}),
);

/** `right<A, E>(self: Pair<A, E>): E`, which reads the second value. */
const PAIR_RIGHT: DocSymbol = fn(
	"right",
	signature({
		typeParams: ["A", "E"],
		params: [SELF_PAIR],
		returnType: typeParam("E"),
	}),
);

/**
 * Generates a Pair feature from `symbols`, whose joint methods are `joint`
 * and whose class declares `typeParams` (`out L, out R` by default).
 */
function generatePair({
	symbols,
	joint,
	typeParams = "out L, out R",
}: {
	readonly symbols: readonly DocSymbol[];
	readonly joint: readonly JointMethod[];
	readonly typeParams?: string;
}): ReturnType<typeof generateMain> {
	return generateMain({
		feature: { ...FEATURE, primary: "Pair", joint },
		symbols: [PAIR_CLASS, ...symbols],
		sources: new Map([
			...SOURCES,
			[PAIR_CORE, `export class Pair<${typeParams}> extends Base {}`],
			[MUTATION, "export function f() {}"],
		]),
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
	});
}

Deno.test("generateMain derives a joint method from its mini signature", () => {
	// Given: andThen, joint in E only: its receiver and its callback's return
	// both supply E, and the callback only consumes A
	const joint: JointMethod[] = [{ name: "andThen", parameters: ["E"] }];

	// When: generating with and without the listing
	const listed = generatePair({ symbols: [PAIR_AND_THEN], joint });
	const unlisted = generatePair({ symbols: [PAIR_AND_THEN], joint: [] });

	// Then: listed, it is mini's signature with self moved to this: U stays
	// first, so `andThen<string>(…)` still fits, then the listed E, then A,
	// each the method's own and defaulting to the class's
	assert(listed.ok, "the joint feature should generate");

	assertStringIncludes(
		listed.value,
		"andThen<U, SelfR = R, SelfL = L>(this: mini.Pair<SelfL, SelfR>, next: (value: SelfL) => mini.Pair<U, SelfR>): Pair<U, SelfR> {",
		"a joint method should take mini's receiver as its this",
	);

	assertEquals(
		listed.value.includes("): Pair<U, SelfR>;"),
		false,
		"a joint method should be one signature, with no overload",
	);

	// Then: the docs follow the names
	assertStringIncludes(
		listed.value,
		"@template SelfR - What both pairs share",
		"a joint parameter's docs should use its method name",
	);

	assertStringIncludes(
		listed.value,
		"@template SelfL - The first value",
		"each parameter the method takes over should keep its docs",
	);

	// Then: unlisted, the method is in the class's type parameters
	const plain = "andThen<U>(next: (value: L) => mini.Pair<U, R>): Pair<U, R> {";

	assert(unlisted.ok, "the plain feature should generate");

	assertStringIncludes(
		unlisted.value,
		plain,
		"an unlisted method should use the class's type parameters",
	);
});

Deno.test("generateMain reads a receiver with a parameter erased", () => {
	// Given: andThen on the primary, its A erased
	const aliased = fn(
		"andThen",
		signature({
			typeParams: ["A", "E", "U"],
			params: [
				param(
					"self",
					named("Pair", [named("Erased", [typeParam("A")]), typeParam("E")]),
				),
				param("next", NEXT_PAIR),
			],
			returnType: NEXT_PAIR,
		}),
	);

	// When: generating it, joint in E and not
	const joint = generatePair({
		symbols: [aliased],
		joint: [{ name: "andThen", parameters: ["E"] }],
	});
	const plain = generatePair({ symbols: [aliased], joint: [] });

	// Then: joint, its this erases A as mini does, and the erased A, which
	// nothing infers, defaults to unknown
	assert(joint.ok && plain.ok, "both features should generate");

	assertStringIncludes(
		joint.value,
		"andThen<U, SelfR = R, SelfL = unknown>(this: mini.Pair<Erased<SelfL>, SelfR>, next: mini.Pair<U, SelfR>): Pair<U, SelfR> {",
		"a joint method should take the receiver as mini does",
	);

	// Then: plain, A and E are the class's, as through `Pair<A, E>`
	assertStringIncludes(
		plain.value,
		"andThen<U>(next: mini.Pair<U, R>): Pair<U, R> {",
		"an erased receiver's parameters should be the class's",
	);
});

Deno.test("generateMain takes a joint method's receiver as mini does, whatever the class's variance", () => {
	// Given: a terminal, joint in E, on Pairs annotated and not
	const joint: JointMethod[] = [{ name: "rightOr", parameters: ["E"] }];

	// When: generating
	const results = ["in L, out R", "L, R"].map((typeParams) => {
		return generatePair({ symbols: [PAIR_RIGHT_OR], joint, typeParams });
	});

	// Then: each takes the class's L and R as its own, with nothing erased
	for (const result of results) {
		assert(result.ok, "the feature should generate");

		assertStringIncludes(
			result.value,
			"rightOr<SelfR = R, SelfL = L>(this: mini.Pair<SelfL, SelfR>, other: SelfR): SelfR {",
			"a terminal should infer as its mini function does",
		);
	}
});

Deno.test("generateMain rejects joint methods it can't derive", async (t) => {
	// Given: functions that each can't be joint in some way
	const full = fn(
		"full",
		signature({
			typeParams: ["A"],
			params: [param("value", typeParam("A"))],
			returnType: typeParam("A"),
		}),
	);
	const swap = fn(
		"swap",
		signature({
			typeParams: ["A"],
			params: [param("self", named("Pair", [typeParam("A"), typeParam("A")]))],
			returnType: typeParam("A"),
		}),
	);
	const clash = fn(
		"clash",
		signature({
			typeParams: ["A", "E", "SelfR"],
			params: [
				SELF_PAIR,
				param("other", typeParam("SelfR")),
				param("right", typeParam("E")),
			],
			returnType: typeParam("E"),
		}),
	);
	const nested = fn(
		"nested",
		signature({
			typeParams: ["A", "E"],
			params: [
				SELF_PAIR,
				param("pick", {
					kind: "function",
					constructor: false,
					typeParams: [declare("SelfR")],
					params: [param("other", typeParam("SelfR"))],
					returnType: typeParam("E"),
				}),
			],
			returnType: typeParam("E"),
		}),
	);
	const write = fn("write", {
		...signature({
			typeParams: ["A", "E"],
			params: [SELF_PAIR, param("value", typeParam("E"))],
			returnType: typeParam("E"),
		}),
		location: { filename: MUTATION, byteIndex: 0 },
	});
	const overload = signature({
		typeParams: ["A", "E"],
		params: [SELF_PAIR, param("value", typeParam("E"))],
		returnType: typeParam("E"),
	});
	const overloaded: DocSymbol = {
		name: "overloaded",
		declarations: [overload, overload],
	};

	const symbols = [
		PAIR_AND_THEN,
		PAIR_RIGHT,
		full,
		swap,
		clash,
		nested,
		write,
		overloaded,
	];
	const cases: readonly {
		why: string;
		name: string;
		parameters: string[];
		says: string;
	}[] = [
		{ why: "a typo", name: "andThn", parameters: ["E"], says: "self" },
		{ why: "no receiver", name: "full", parameters: ["A"], says: "self" },
		{ why: "no parameter", name: "andThen", parameters: [], says: "at least" },
		{ why: "a stray parameter", name: "andThen", parameters: ["U"], says: "U" },
		{
			why: "a receiver that isn't plain",
			name: "swap",
			parameters: ["A"],
			says: "distinct type parameters",
		},
		{
			why: "a parameter a callback only consumes",
			name: "andThen",
			parameters: ["A"],
			says: "no argument supplies",
		},
		{
			why: "no argument at all",
			name: "right",
			parameters: ["E"],
			says: "no argument supplies",
		},
		{
			why: "a name that is taken",
			name: "clash",
			parameters: ["E"],
			says: "SelfR is already",
		},
		{
			why: "a name a nested function declares",
			name: "nested",
			parameters: ["E"],
			says: "would capture",
		},
		{
			why: "a function that writes through its receiver",
			name: "write",
			parameters: ["E"],
			says: "writes through",
		},
		{
			why: "an overloaded function",
			name: "overloaded",
			parameters: ["E"],
			says: "overloaded",
		},
	];

	for (const { why, name, parameters, says } of cases) {
		await t.step(why, () => {
			// When: generating
			const result = generatePair({ symbols, joint: [{ name, parameters }] });

			// Then: generation fails, naming the function and the reason
			assert(!result.ok, "a joint method that can't be derived should fail");

			assertEquals(
				result.error.symbol,
				name,
				"the failure should name the function",
			);

			assertStringIncludes(
				result.error.message,
				says,
				"the failure should say why",
			);
		});
	}

	await t.step("a function listed twice", () => {
		// When: generating with two entries for one function
		const entry: JointMethod = { name: "andThen", parameters: ["E"] };
		const result = generatePair({ symbols, joint: [entry, entry] });

		// Then: generation fails, rather than dropping the second
		assert(!result.ok, "a repeated entry should fail");

		assertStringIncludes(
			result.error.message,
			"twice",
			"the failure should say why",
		);
	});
});

/** `Enum<A> & Box<A>`: a receiver already narrowed to a variant. */
const NARROWED_BOX: TypeNode = {
	kind: "intersection",
	types: [named("Enum", [typeParam("A")]), named("Box", [typeParam("A")])],
};

Deno.test("generateMain rejects a constrained name whose receiver can't be constrained", () => {
	// Given: test(self: Enum<A> & Box<A>), a narrowed receiver, listed in
	// the feature's `constrained`
	const test = fn(
		"test",
		signature({
			typeParams: ["A"],
			params: [param("self", NARROWED_BOX)],
			returnType: keyword("boolean"),
		}),
	);

	// When: generating
	const error = rejection([test], { ...FEATURE, constrained: ["test"] });

	// Then: generation fails, rather than leaving the listing unused
	assertEquals(error.symbol, "test");

	assertStringIncludes(error.message, "can't take the constrained form");
});

Deno.test("generateMain rejects a constrained name that isn't a self-first function", () => {
	// Given: a feature listing a typo and a function that doesn't take self
	const full = fn(
		"full",
		signature({
			typeParams: ["A"],
			params: [param("value", typeParam("A"))],
			returnType: named("Box", [typeParam("A")]),
		}),
	);

	// When: generating with each listed in constrained
	const typo = rejection([OR], { ...FEATURE, constrained: ["orr"] });
	const notSelfFirst = rejection([OR, full], {
		...FEATURE,
		constrained: ["full"],
	});

	// Then: each fails, naming the listed function
	assertEquals(typo.symbol, "orr");

	assertStringIncludes(typo.message, "`constrained`");

	assertEquals(notSelfFirst.symbol, "full");

	assertStringIncludes(notSelfFirst.message, "`self`-first");
});

Deno.test("generateMain rejects a method without a return type", () => {
	// Given: a self-first function with no annotated return type
	const untyped = fn(
		"untyped",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: undefined,
		}),
	);

	// When: generating
	const error = rejection([untyped]);

	// Then: generation fails on the missing annotation
	assertEquals(error, {
		symbol: "untyped",
		message: "the return type must be annotated",
	});
});

Deno.test("generateMain rejects uncurrying a function that doesn't return a function", () => {
	// Given: a configured uncurry target that returns a plain value
	const flat = fn(
		"flat",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: typeParam("T"),
		}),
	);

	// When: generating with it uncurried
	const error = rejection([flat], { ...FEATURE, uncurry: ["flat"] });

	// Then: generation fails
	assertEquals(error.symbol, "flat");

	assertStringIncludes(error.message, "uncurried");
});

Deno.test("generateMain rejects overloads that disagree on returning the primary", () => {
	// Given: one overload returning Box and one returning a number
	const split = fn(
		"split",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: named("Box", [typeParam("T")]),
		}),
		signature({
			typeParams: ["T"],
			params: [selfBox("T"), param("n", keyword("number"))],
			returnType: keyword("number"),
		}),
	);

	// When: generating
	const error = rejection([split]);

	// Then: generation fails
	assertEquals(error.symbol, "split");

	assertStringIncludes(error.message, "overloads must agree");
});

Deno.test("generateMain keeps overloaded type predicates", () => {
	// Given: two overloaded type guards on self
	const guard = fn(
		"guard",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: isBox(keyword("never")),
		}),
		signature({
			typeParams: ["T"],
			params: [selfBox("T"), param("strict", keyword("boolean"))],
			returnType: isBox(keyword("never")),
		}),
	);

	// When: generating
	const output = source([guard]);

	// Then: each overload narrows this, and one implementation forwards them
	assertStringIncludes(output, "guard(): this is Box<never>;");

	assertStringIncludes(output, "guard(strict: boolean): this is Box<never>;");

	assertStringIncludes(output, "guard(...args: unknown[]): unknown {");
});

Deno.test("generateMain rejects overloaded assertion signatures", () => {
	// Given: two overloaded assertions on self
	const asserts: TypeNode = {
		kind: "predicate",
		asserts: true,
		subject: "self",
		type: named("Box", [keyword("never")]),
	};
	const check = fn(
		"check",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: asserts,
		}),
		signature({
			typeParams: ["T"],
			params: [selfBox("T"), param("strict", keyword("boolean"))],
			returnType: asserts,
		}),
	);

	// When: generating
	const error = rejection([check]);

	// Then: generation fails, since an assertion must return void
	assertEquals(error, {
		symbol: "check",
		message: "overloaded assertion signatures are not supported",
	});
});

Deno.test("generateMain takes a narrowed receiver as this, keeping the class's parameters", () => {
	// Given: test(self: Enum<A> & Box<A>, p): boolean overloading
	// test(self: Box<A>, p): self is Enum<A> & Box<A>
	const predicate = param("p", keyword("boolean"));
	const test = fn(
		"test",
		signature({
			typeParams: ["A"],
			params: [param("self", NARROWED_BOX), predicate],
			returnType: keyword("boolean"),
		}),
		signature({
			typeParams: ["A"],
			params: [selfBox(), predicate],
			returnType: {
				kind: "predicate",
				asserts: false,
				subject: "self",
				type: NARROWED_BOX,
			},
		}),
	);

	// When: generating
	const output = source([test]);

	// Then: the narrowed overload declares the intersection as this (the
	// primary member main), A becomes the class's T, and the other narrows this
	assertStringIncludes(
		output,
		"test(this: Enum<T> & Box<T>, p: boolean): boolean;",
	);

	assertStringIncludes(output, "test(p: boolean): this is Enum<T> & Box<T>;");

	assertStringIncludes(
		output,
		"return Reflect.apply(mini.test, undefined, [this, ...args]);",
	);
});

/**
 * An `isXAnd`-style guard of Box, overloaded on a narrowed receiver: what
 * each overload takes after `self`.
 */
const guardTaking = ({
	narrowed,
	open,
}: {
	narrowed: Param[];
	open: Param[];
}): DocSymbol => {
	return fn(
		"isFullAnd",
		signature({
			typeParams: ["A"],
			params: [param("self", NARROWED_BOX), ...narrowed],
			returnType: keyword("boolean"),
		}),
		signature({
			typeParams: ["A"],
			params: [selfBox(), ...open],
			returnType: {
				kind: "predicate",
				asserts: false,
				subject: "self",
				type: NARROWED_BOX,
			},
		}),
	);
};

/** A `predicate` parameter whose callback takes a Box, which main converts. */
const BOX_PREDICATE: Param = param(
	"predicate",
	callbackOf(
		[param("box", named("Box", [typeParam("A")]))],
		keyword("boolean"),
	),
);

Deno.test("generateMain adapts a callback that every overload takes", () => {
	// Given: a guard whose two overloads take the same predicate of a Box
	const guard = guardTaking({
		narrowed: [BOX_PREDICATE],
		open: [BOX_PREDICATE],
	});

	// When: generating
	const output = source([guard]);

	// Then: both overloads take a predicate of a main Box, and their
	// implementation hands mini an adapter, not the arguments as they are
	assertStringIncludes(
		output,
		"isFullAnd(this: Enum<T> & Box<T>, predicate: (box: Box<T>) => boolean): boolean;",
		"the narrowed overload should take a predicate of a main Box",
	);

	assertStringIncludes(
		output,
		"isFullAnd(predicate: (box: Box<T>) => boolean): this is Enum<T> & Box<T>;",
		"the open overload should take a predicate of a main Box",
	);

	assertStringIncludes(
		output,
		[
			"\tisFullAnd(predicate: (box: Box<T>) => boolean): unknown {",
			"\t\treturn mini.isFullAnd(this, ($arg0) => {",
			"\t\t\treturn predicate(Box.fromMini($arg0));",
			"\t\t});",
			"\t}",
		].join("\n"),
		"the implementation should hand mini an adapter",
	);

	assert(
		!output.includes("Reflect.apply(mini.isFullAnd"),
		"the arguments should not be forwarded as they are",
	);
});

Deno.test("generateMain rejects an adapted callback in overloads that declare different parameters", async (t) => {
	/** Why one implementation can't adapt the callback of both overloads. */
	const REASON =
		"overloads that hand a callback main values share one implementation, so they must declare the same parameters (type, parameter and callback argument names included), and all or none return `void`";

	// Given: overloads that differ from the first by one thing
	const box = named("Box", [typeParam("A")]);
	const others: readonly { name: string; params: Param[] }[] = [
		{
			name: "another parameter",
			params: [BOX_PREDICATE, param("label", keyword("string"))],
		},
		{
			name: "another parameter name",
			params: [
				param("test", callbackOf([param("box", box)], keyword("boolean"))),
			],
		},
		{
			name: "another callback argument name",
			params: [
				param(
					"predicate",
					callbackOf([param("other", box)], keyword("boolean")),
				),
			],
		},
	];

	for (const { name, params } of others) {
		await t.step(name, () => {
			// When: generating
			const error = rejection([
				guardTaking({ narrowed: [BOX_PREDICATE], open: params }),
			]);

			// Then: generation fails, and the message covers the difference
			assertEquals(
				error,
				{ symbol: "isFullAnd", message: REASON },
				"overloads that can't share an adapter should fail generation",
			);
		});
	}
});

Deno.test("generateMain rejects an adapted callback in overloads of which only some return void", () => {
	// Given: a method whose overloads take the same predicate, and only one
	// returns a value
	const visit = fn(
		"visit",
		signature({
			typeParams: ["A"],
			params: [param("self", NARROWED_BOX), BOX_PREDICATE],
			returnType: keyword("boolean"),
		}),
		signature({
			typeParams: ["A"],
			params: [selfBox(), BOX_PREDICATE],
			returnType: keyword("void"),
		}),
	);

	// When: generating
	const error = rejection([visit]);

	// Then: generation fails, since one body can't both return and not
	assertStringIncludes(
		error.message,
		"all or none return `void`",
		"the failure should say how the overloads must agree",
	);
});

Deno.test("generateMain forwards a callback that only takes payloads as it is", async (t) => {
	// Given: payload features, and the payload their variants hold as main
	const cases: readonly {
		name: string;
		feature: Feature;
		symbols: DocSymbol[];
		payload: string;
	}[] = [
		{
			name: "a bare payload",
			feature: BARE_FEATURE,
			symbols: [BARE_VARIANTS],
			payload: "Bag",
		},
		{
			name: "a payload interface",
			feature: PAYLOAD_FEATURE,
			symbols: [SLOT_INTERFACE, BOX_VARIANTS],
			payload: "Slot",
		},
	];

	for (const { name, feature, symbols, payload } of cases) {
		await t.step(name, () => {
			// Given: a guard whose overloads take a predicate of the payload
			const predicate = param(
				"predicate",
				callbackOf(
					[param("held", named(payload, [typeParam("A")]))],
					keyword("boolean"),
				),
			);
			const guard = guardTaking({ narrowed: [predicate], open: [predicate] });

			// When: generating
			const output = source([...symbols, guard], feature);

			// Then: mini hands the predicate the main payload the variant holds,
			// so it isn't converted a second time
			assertStringIncludes(
				output,
				`isFullAnd(predicate: (held: ${payload}<T>) => boolean): this is`,
				"the predicate should take the main payload",
			);

			assertStringIncludes(
				output,
				"return Reflect.apply(mini.isFullAnd, undefined, [this, ...args]);",
				"the arguments should be forwarded as they are",
			);
		});
	}
});

Deno.test("generateMain adapts a callback that takes a payload interface over another type", () => {
	// Given: a Box whose variants hold a Slot of its own type, and a guard
	// whose overloads take a predicate of a Slot of strings
	const predicate = param(
		"predicate",
		callbackOf(
			[param("names", named("Slot", [keyword("string")]))],
			keyword("boolean"),
		),
	);
	const guard = guardTaking({ narrowed: [predicate], open: [predicate] });

	// When: generating
	const output = source([SLOT_INTERFACE, BOX_VARIANTS, guard], PAYLOAD_FEATURE);

	// Then: no variant holds that Slot, so the implementation converts it
	assertStringIncludes(
		output,
		"return predicate({ ...$arg0, bag: Bag.fromMini($arg0.bag) });",
		"the implementation should hand mini an adapter",
	);

	assert(
		!output.includes("Reflect.apply(mini.isFullAnd"),
		"the arguments should not be forwarded as they are",
	);
});

Deno.test("generateMain adapts a payload feature's callback that takes another main value", async (t) => {
	// Given: a Box whose Full variant holds a main Bag, and a wrap target
	// that no variant holds
	const feature: Feature = {
		...BARE_FEATURE,
		wraps: [
			{ type: "Bag", from: "../../bag/main/mod.ts" },
			{ type: "Sack", from: "../../sack/main/mod.ts" },
		],
	};
	const bag = param("bag", named("Bag", [typeParam("A")]));
	const cases: readonly { name: string; args: Param[]; passed: string }[] = [
		{
			name: "another wrap target",
			args: [param("sack", named("Sack", [typeParam("A")]))],
			passed: "Sack.fromMini($arg0)",
		},
		{
			name: "the payload's class over another type",
			args: [param("names", named("Bag", [keyword("string")]))],
			passed: "Bag.fromMini($arg0)",
		},
		{
			name: "the primary",
			args: [param("box", named("Box", [typeParam("A")]))],
			passed: "Box.fromMini($arg0)",
		},
		{
			name: "the payload and another wrap target",
			args: [bag, param("sack", named("Sack", [typeParam("A")]))],
			passed: "Bag.fromMini($arg0), Sack.fromMini($arg1)",
		},
		{
			name: "another wrap target and the payload",
			args: [param("sack", named("Sack", [typeParam("A")])), bag],
			passed: "Sack.fromMini($arg0), Bag.fromMini($arg1)",
		},
	];

	for (const { name, args, passed } of cases) {
		await t.step(name, () => {
			// Given: a guard whose overloads take a predicate of it
			const predicate = param(
				"predicate",
				callbackOf(args, keyword("boolean")),
			);
			const guard = guardTaking({ narrowed: [predicate], open: [predicate] });

			// When: generating
			const output = source([BARE_VARIANTS, guard], feature);

			// Then: the implementation converts what the variant doesn't hold
			assertStringIncludes(
				output,
				`return predicate(${passed});`,
				"the implementation should hand mini an adapter",
			);

			assert(
				!output.includes("Reflect.apply(mini.isFullAnd"),
				"the arguments should not be forwarded as they are",
			);
		});
	}
});

Deno.test("generateMain takes a narrowed receiver in either order", () => {
	// Given: single-signature functions taking Box<A> & Enum<A> and
	// Enum<A> & Box<A>
	const boxFirst = fn(
		"boxFirst",
		signature({
			typeParams: ["A"],
			params: [
				param("self", {
					kind: "intersection",
					types: [
						named("Box", [typeParam("A")]),
						named("Enum", [typeParam("A")]),
					],
				}),
			],
			returnType: keyword("boolean"),
		}),
	);
	const enumFirst = fn(
		"enumFirst",
		signature({
			typeParams: ["A"],
			params: [param("self", NARROWED_BOX)],
			returnType: keyword("boolean"),
		}),
	);

	// When: generating
	const output = source([boxFirst, enumFirst]);

	// Then: both are methods taking the intersection as this, in its order
	assertStringIncludes(output, "boxFirst(this: Box<T> & Enum<T>): boolean {");

	assertStringIncludes(output, "enumFirst(this: Enum<T> & Box<T>): boolean {");

	assertEquals(output.includes("export function boxFirst"), false);
});

Deno.test("generateMain uses wrap targets only inside bodies", () => {
	// Given: a feature converting to another feature's main class, by method and by wrapper
	const feature: Feature = {
		...FEATURE,
		wraps: [{ type: "Bag", from: "../../bag/main/mod.ts" }],
	};
	const bag: TypeNode = {
		kind: "ref",
		name: "Bag",
		args: [],
		resolution: {
			kind: "import",
			specifier: "../../bag/mini/core.ts",
			name: "Bag",
		},
	};
	const toBag = fn(
		"toBag",
		signature({ typeParams: ["T"], params: [selfBox("T")], returnType: bag }),
	);
	const emptyBag = fn("emptyBag", signature({ params: [], returnType: bag }));

	// When: generating
	const output = source([toBag, emptyBag], feature);

	// Then: Bag is never used while the module evaluates, so the import cycle is safe
	assertStringIncludes(output, "Bag.fromMini(");

	assertEquals(moduleScopeValueUses({ source: output, names: ["Bag"] }), []);
});

const SHELF: Borrow = {
	entrypoint: "@pkg/shelf",
	mini: "pkg/src/shelf/mini/mod.ts",
	namespace: "shelf",
	methods: [{ name: "wrap" }, { name: "stack", field: "item" }],
};
const SHELF_URL = "file:///repo/pkg/src/shelf/mini/mod.ts";
const BORROWING: Feature = { ...FEATURE, borrows: [SHELF] };

const example = (doc: string): JsDoc => ({
	doc: "",
	tags: [{ kind: "example", doc }],
});

/** `wrap<A>(self: Box<A>, label: string): Box<shelf.Label<A>>`. */
const WRAP = fn(
	"wrap",
	signature({
		typeParams: ["A"],
		params: [selfBox("A"), param("label", keyword("string"))],
		returnType: named("Box", [
			{
				kind: "ref",
				name: "Label",
				args: [typeParam("A")],
				resolution: { kind: "local" },
			},
		]),
		jsDoc: example(
			'```ts\nimport { wrap } from "@pkg/shelf/mini";\nimport { full } from "@pkg/box/mini";\n\nwrap(full(1), "a");\n```',
		),
	}),
);

/** `stack<A>(options: StackOptions<A>): Box<A[]>`, filling `item`. */
const STACK = fn(
	"stack",
	signature({
		typeParams: ["A"],
		params: [
			param("options", {
				kind: "ref",
				name: "StackOptions",
				args: [typeParam("A")],
				resolution: { kind: "local" },
			}),
		],
		returnType: named("Box", [{ kind: "array", element: typeParam("A") }]),
		jsDoc: {
			doc: "Stacks a box.",
			tags: [
				{ kind: "param", name: "options", doc: "What to stack" },
				{
					kind: "example",
					doc: '```ts\nimport { stack } from "@pkg/shelf/mini";\nimport { full } from "@pkg/box/mini";\n\nconst pile = stack({ item: full(1) });\n```',
				},
			],
		},
	}),
);

const LABEL: DocSymbol = {
	name: "Label",
	declarations: [{ kind: "other", typeOnly: true }],
};

/** `interface StackOptions<A> { item: Box<A> }`. */
const STACK_OPTIONS: DocSymbol = {
	name: "StackOptions",
	declarations: [{ kind: "other", typeOnly: true, properties: ["item"] }],
};

/** The shelf barrel's symbols. */
const SHELF_SYMBOLS: readonly DocSymbol[] = [WRAP, STACK, LABEL, STACK_OPTIONS];

/** `stack`'s options parameter, `StackOptions<...args>`. */
const stackOptions = (...args: TypeNode[]): Param =>
	param("options", {
		kind: "ref",
		name: "StackOptions",
		args,
		resolution: { kind: "local" },
	});

/** A `stack` signature, varying only what a case needs. */
const stackSignature = ({
	typeParams = ["A"],
	params = [stackOptions(typeParam("A"))],
}: {
	typeParams?: string[];
	params?: Param[];
}): FunctionDeclaration =>
	signature({
		typeParams,
		params,
		returnType: named("Box", [{ kind: "array", element: typeParam("A") }]),
	});

function borrowing({
	borrowed,
	symbols = [],
	feature = BORROWING,
}: {
	borrowed: readonly DocSymbol[] | undefined;
	symbols?: DocSymbol[];
	feature?: Feature;
}): ReturnType<typeof generateMain> {
	return generateMain({
		feature,
		symbols: [BOX_CLASS, ...symbols],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		borrowed:
			borrowed === undefined
				? []
				: [{ borrow: SHELF, url: SHELF_URL, symbols: borrowed }],
	});
}

Deno.test("generateMain makes a borrowed self-first function a method", () => {
	// Given: a feature borrowing wrap(self: Box<A>, label) from the shelf barrel
	const borrowed = SHELF_SYMBOLS;

	// When: generating
	const result = borrowing({ borrowed });

	// Then: the barrel is imported as its namespace, and the method calls it with this
	assert(result.ok);
	const output = result.value;

	assertStringIncludes(
		output,
		'import * as shelf from "../../shelf/mini/mod.ts";',
	);

	assertStringIncludes(output, "wrap(label: string): Box<shelf.Label<T>> {");

	assertStringIncludes(output, "return Box.fromMini(shelf.wrap(this, label));");

	assertStringIncludes(output, "@see {@link shelf.wrap}");

	assertStringIncludes(
		output,
		"It also takes `wrap`, `stack` from `@pkg/shelf/mini` as methods.",
	);
});

Deno.test("generateMain spells a name main omits from mini as the borrowed barrel's", () => {
	// Given: a mini barrel that exports its own Label, as the shelf barrel does
	const borrowed = SHELF_SYMBOLS;
	const symbols = [LABEL];

	// When: generating with mini's Label kept, and with it omitted
	const kept = borrowing({ borrowed, symbols });
	const omitted = borrowing({
		borrowed,
		symbols,
		feature: { ...BORROWING, omit: ["Label"] },
	});

	// Then: a kept name is mini's, and an omitted one is the barrel's
	assert(kept.ok, "a feature keeping mini's Label should generate");

	assertStringIncludes(
		kept.value,
		"wrap(label: string): Box<mini.Label<T>> {",
		"a name mini still exports should be spelled as mini's",
	);

	assert(omitted.ok, "a feature omitting mini's Label should generate");

	assertStringIncludes(
		omitted.value,
		"wrap(label: string): Box<shelf.Label<T>> {",
		"a name main omits from mini should be spelled as the barrel's",
	);
});

Deno.test("generateMain names the entrypoint a borrow gives", () => {
	/** An entrypoint that isn't the borrowed feature's mini one. */
	const SPECIFIER = "@pkg/shelf/flat";

	// Given: a feature borrowing from a module with its own entrypoint
	const borrows: Borrow[] = [{ ...SHELF, specifier: SPECIFIER }];
	const generateFrom = (symbols: readonly DocSymbol[]) => {
		return generateMain({
			feature: { ...FEATURE, borrows },
			symbols: [BOX_CLASS],
			sources: SOURCES,
			miniUrl: MINI_URL,
			outputUrl: OUTPUT_URL,
			borrowed: borrows.map((borrow) => {
				return { borrow, url: SHELF_URL, symbols };
			}),
		});
	};

	// When: generating, with the barrel's functions and without them
	const generated = generateFrom(SHELF_SYMBOLS);
	const missing = generateFrom([]);

	// Then: the module doc and the failure name that entrypoint
	assert(generated.ok, "a borrow with a specifier should generate");

	assertStringIncludes(
		generated.value,
		`It also takes \`wrap\`, \`stack\` from \`${SPECIFIER}\` as methods.`,
		"the module doc should name the borrow's entrypoint",
	);

	assert(!missing.ok, "a borrow of a missing function should fail");

	assertEquals(
		missing.error.message,
		`${SPECIFIER} must export the function wrap`,
		"the failure should name the borrow's entrypoint",
	);
});

Deno.test("generateMain fills a borrowed function's options field with this", () => {
	// Given: a feature borrowing stack({ item }) from the shelf barrel
	const borrowed = SHELF_SYMBOLS;

	// When: generating
	const result = borrowing({ borrowed });

	// Then: the method takes no arguments and passes the receiver as the item
	assert(result.ok);
	const output = result.value;

	assertStringIncludes(output, "stack(): Box<T[]> {");

	assertStringIncludes(
		output,
		"return Box.fromMini(shelf.stack({ item: this }));",
	);

	assert(!output.includes("@param options"));
});

Deno.test("generateMain rewrites borrowed methods' examples to method form", () => {
	// Given: borrowed functions whose examples call them as functions
	const borrowed = SHELF_SYMBOLS;

	// When: generating
	const result = borrowing({ borrowed });

	// Then: the calls are method calls and the borrowed imports are gone
	assert(result.ok);
	const output = result.value;

	assertStringIncludes(output, 'full(1).wrap("a");');

	assertStringIncludes(output, "const pile = full(1).stack();");

	assertStringIncludes(output, 'import { full } from "@pkg/box";');

	assert(!output.includes('from "@pkg/shelf/mini"'));
});

Deno.test("generateMain gives a borrowed method its configured docs", () => {
	// Given: a borrow of stack with docs written for the method
	const feature: Feature = {
		...FEATURE,
		borrows: [
			{
				...SHELF,
				methods: [
					{ name: "wrap" },
					{
						name: "stack",
						field: "item",
						doc: {
							description: "Stacks this box.",
							returns: "A box of this box's values",
							example: "full(1).stack();",
						},
					},
				],
			},
		],
	};

	// When: generating
	const result = generateMain({
		feature,
		symbols: [BOX_CLASS],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		borrowed: [{ borrow: SHELF, url: SHELF_URL, symbols: SHELF_SYMBOLS }],
	});

	// Then: the method's docs are the configured ones, not the function's
	assert(result.ok);
	const output = result.value;

	assertStringIncludes(output, "Stacks this box.");

	assertStringIncludes(output, "@returns A box of this box's values");

	assertStringIncludes(output, "full(1).stack();");

	assertStringIncludes(output, "@see {@link shelf.stack}");

	assert(!output.includes("Stacks a box."));

	assert(!output.includes("const pile ="));
});

Deno.test("generateMain rejects borrows it can't resolve or attach", async (t) => {
	// Given: a box feature that also has its own wrap method
	const ownWrap = fn(
		"wrap",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: keyword("void"),
		}),
	);
	const loose = fn(
		"wrap",
		signature({
			typeParams: ["A"],
			params: [param("label", keyword("string"))],
			returnType: keyword("void"),
		}),
	);
	const generic = fn("stack", {
		...signature({
			typeParams: ["A", "B"],
			params: [
				param("options", {
					kind: "ref",
					name: "StackOptions",
					args: [typeParam("A")],
					resolution: { kind: "local" },
				}),
			],
			returnType: typeParam("B"),
		}),
	});
	const cases: {
		name: string;
		borrowed: readonly DocSymbol[] | undefined;
		symbols?: DocSymbol[];
		message: string;
		symbol: string | undefined;
	}[] = [
		{
			name: "the barrel's symbols are missing",
			borrowed: undefined,
			message: "the symbols of pkg/src/shelf/mini/mod.ts were not provided",
			symbol: undefined,
		},
		{
			name: "the function isn't exported",
			borrowed: [STACK, STACK_OPTIONS],
			message: "@pkg/shelf/mini must export the function wrap",
			symbol: "wrap",
		},
		{
			name: "it clashes with an own method",
			borrowed: SHELF_SYMBOLS,
			symbols: [ownWrap],
			message: "wrap is already a member of Box",
			symbol: "wrap",
		},
		{
			name: "it doesn't take self first",
			borrowed: [loose, STACK, STACK_OPTIONS],
			message:
				"a borrowed function must take `self: Box` first, or name the options field it fills",
			symbol: "wrap",
		},
		{
			name: "a field method has type parameters it can't infer",
			borrowed: [WRAP, generic, STACK_OPTIONS],
			message:
				"a method filling `item` takes no arguments, so it can't infer B",
			symbol: "stack",
		},
		{
			name: "a field method's function takes more than the options object",
			borrowed: [
				WRAP,
				STACK_OPTIONS,
				fn(
					"stack",
					stackSignature({
						params: [
							stackOptions(typeParam("A")),
							param("extra", keyword("string")),
						],
					}),
				),
			],
			message: "a method filling `item` must take one options object",
			symbol: "stack",
		},
		{
			name: "a field method's function is overloaded",
			borrowed: [
				WRAP,
				STACK_OPTIONS,
				fn("stack", stackSignature({}), stackSignature({})),
			],
			message: "an overloaded function can't fill `item`",
			symbol: "stack",
		},
		{
			name: "the options type doesn't pass every type argument",
			borrowed: [
				WRAP,
				STACK_OPTIONS,
				fn("stack", stackSignature({ params: [stackOptions()] })),
			],
			message: "`options` must pass all 1 of Box's type parameters",
			symbol: "stack",
		},
		{
			name: "the options type's type arguments aren't distinct type parameters",
			borrowed: [
				WRAP,
				STACK_OPTIONS,
				fn(
					"stack",
					stackSignature({ params: [stackOptions(keyword("string"))] }),
				),
			],
			message:
				"`options`'s type arguments must be distinct type parameters of stack",
			symbol: "stack",
		},
		{
			name: "the options interface doesn't declare the field",
			borrowed: [
				WRAP,
				STACK,
				{
					name: "StackOptions",
					declarations: [
						{ kind: "other", typeOnly: true, properties: ["items"] },
					],
				},
			],
			message:
				"the borrows entry for stack (@pkg/shelf) fills `item`, which stack's options type doesn't declare",
			symbol: "stack",
		},
		{
			name: "the options type isn't an interface of the barrel",
			borrowed: [WRAP, STACK],
			message:
				"the borrows entry for stack (@pkg/shelf) fills `item`, which stack's options type doesn't declare",
			symbol: "stack",
		},
	];

	for (const { name, borrowed, symbols, message, symbol } of cases) {
		await t.step(name, () => {
			// When: generating
			const result = borrowing({
				borrowed,
				...(symbols === undefined ? {} : { symbols }),
			});

			// Then: generation fails, naming the function at fault
			assert(!result.ok);

			assertEquals(
				{ symbol: result.error.symbol, message: result.error.message },
				{ symbol, message },
			);
		});
	}
});

/** `pair<A, B>(options: PairOptions<A, B>): Box<[A, B]>`, filling `left`. */
const PAIR = fn(
	"pair",
	signature({
		typeParams: ["A", "B"],
		params: [
			param("options", {
				kind: "ref",
				name: "PairOptions",
				args: [typeParam("A"), typeParam("B")],
				resolution: { kind: "local" },
			}),
		],
		returnType: named("Box", [
			{ kind: "tuple", elements: [typeParam("A"), typeParam("B")] },
		]),
	}),
);

/** `interface PairOptions<A, B> { left: Box<A>; right: Box<B> }`. */
const PAIR_OPTIONS: DocSymbol = {
	name: "PairOptions",
	declarations: [
		{ kind: "other", typeOnly: true, properties: ["left", "right"] },
	],
};

const METHOD_DOC = {
	description: "Does it to this box.",
	params: { label: "The label" },
	returns: "A box",
	example: "full(1).on.wrap();",
};

/** The shelf's wrap and pair, on an `.on` namespace (`BoxOn`). */
const ON_SHELF: Borrow = {
	...SHELF,
	property: {
		name: "on",
		className: "BoxOn",
		doc: {
			description: "The shelf's methods for this box.",
			returns: "This box's shelf methods",
			example: "full(1).on;",
		},
	},
	methods: [
		{ name: "wrap", doc: METHOD_DOC },
		{ name: "pair", field: "left", argument: "right", doc: METHOD_DOC },
	],
};

/** Generates the box feature borrowing `borrow` from the shelf barrel. */
function borrowingWith({
	borrow,
	borrowed = [WRAP, PAIR, LABEL, PAIR_OPTIONS],
	symbols = [],
	borrows = [borrow],
}: {
	borrow: Borrow;
	borrowed?: readonly DocSymbol[];
	symbols?: DocSymbol[];
	borrows?: readonly Borrow[];
}): ReturnType<typeof generateMain> {
	return generateMain({
		feature: { ...FEATURE, borrows },
		symbols: [BOX_CLASS, ...symbols],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		borrowed: [{ borrow, url: SHELF_URL, symbols: borrowed }],
	});
}

Deno.test("generateMain fills one options field with this and another with the argument", () => {
	// Given: pair({ left, right }) borrowed onto the primary, filling left
	const borrow: Borrow = {
		...SHELF,
		methods: [{ name: "pair", field: "left", argument: "right" }],
	};

	// When: generating
	const result = borrowingWith({ borrow });

	// Then: the method takes right, typed by indexing the options type, whose
	// type parameters past the class's are the method's own
	assert(result.ok);

	assertStringIncludes(
		result.value,
		'pair<B>(right: shelf.PairOptions<T, B>["right"]): Box<[T, B]> {',
	);

	assertStringIncludes(
		result.value,
		"return Box.fromMini(shelf.pair({ left: this, right }));",
	);
});

Deno.test("generateMain puts a borrow with a property on a namespace class", () => {
	// Given: wrap and pair borrowed onto an `.on` namespace
	const borrow = ON_SHELF;

	// When: generating
	const result = borrowingWith({ borrow });

	// Then: the primary has a getter returning the namespace class, which
	// holds the mini instance and calls each function with it
	assert(result.ok);
	const output = result.value;

	assertStringIncludes(
		output,
		"get on(): BoxOn<T> {\n\t\treturn new BoxOn(this);",
	);

	assertStringIncludes(output, "export class BoxOn<out T> {");

	assertStringIncludes(output, "readonly #self: mini.Box<T>;");

	assertStringIncludes(output, "constructor(self: mini.Box<T>) {");

	assertStringIncludes(
		output,
		"return Box.fromMini(shelf.wrap(this.#self, label));",
	);

	assertStringIncludes(
		output,
		"return Box.fromMini(shelf.pair({ left: this.#self, right }));",
	);

	assertStringIncludes(output, "The shelf's methods for this box.");

	assertStringIncludes(output, "@param label - The label");

	assertStringIncludes(
		output,
		"from `@pkg/shelf/mini` as methods of its `.on` namespace (`BoxOn`).",
	);

	assert(!output.includes("shelf.wrap(this, label)"));
});

Deno.test("generateMain rejects a constrained receiver on a namespace", () => {
	// Given: wrap(self: Box<Box<A>>, label) borrowed onto the `.on` namespace
	const nestedWrap = fn(
		"wrap",
		signature({
			typeParams: ["A"],
			params: [
				param("self", named("Box", [named("Box", [typeParam("A")])])),
				param("label", keyword("string")),
			],
			returnType: keyword("void"),
		}),
	);
	const borrow: Borrow = {
		...ON_SHELF,
		methods: [{ name: "wrap", doc: METHOD_DOC }],
	};

	// When: generating
	const result = borrowingWith({ borrow, borrowed: [nestedWrap, LABEL] });

	// Then: generation fails, since only a this parameter can constrain it
	assert(!result.ok);

	assertEquals(result.error.symbol, "wrap");

	assertStringIncludes(result.error.message, "can't constrain");
});

Deno.test("generateMain rejects a narrowed receiver on a namespace", () => {
	// Given: wrap(self: Enum<A> & Box<A>, label) borrowed onto the `.on` namespace
	const narrowedWrap = fn(
		"wrap",
		signature({
			typeParams: ["A"],
			params: [param("self", NARROWED_BOX), param("label", keyword("string"))],
			returnType: keyword("void"),
		}),
	);
	const borrow: Borrow = {
		...ON_SHELF,
		methods: [{ name: "wrap", doc: METHOD_DOC }],
	};

	// When: generating
	const result = borrowingWith({ borrow, borrowed: [narrowedWrap, LABEL] });

	// Then: generation fails, since only a this parameter can take it
	assert(!result.ok);

	assertEquals(result.error.symbol, "wrap");

	assertStringIncludes(result.error.message, "narrowed receiver");
});

Deno.test("generateMain leaves a namespace method's function examples alone", () => {
	// Given: a box method whose example calls the namespaced wrap
	const fill = fn(
		"fill",
		signature({
			typeParams: ["A"],
			params: [selfBox("A")],
			returnType: keyword("void"),
			jsDoc: example(
				'```ts\nimport { wrap } from "@pkg/shelf/mini";\n\nwrap(full(1), "a");\n```',
			),
		}),
	);

	// When: generating with wrap on the namespace
	const result = borrowingWith({ borrow: ON_SHELF, symbols: [fill] });

	// Then: the call isn't rewritten into a method on the primary
	assert(result.ok);

	assertStringIncludes(result.value, 'wrap(full(1), "a");');
});

Deno.test("generateMain rejects namespaces and arguments it can't generate", async (t) => {
	// Given: borrows that each break one rule
	const onWith = (patch: Partial<Borrow>): Borrow => ({
		...ON_SHELF,
		...patch,
	});
	const ownOn = fn(
		"on",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: keyword("void"),
		}),
	);
	const boxOn: DocSymbol = {
		name: "BoxOn",
		declarations: [{ kind: "other", typeOnly: true }],
	};
	const cases: {
		name: string;
		borrow: Borrow;
		borrows?: readonly Borrow[];
		symbols?: DocSymbol[];
		message: string;
		symbol: string;
	}[] = [
		{
			name: "a namespace method has no docs of its own",
			borrow: onWith({ methods: [{ name: "wrap" }] }),
			message:
				"the borrows entry for wrap (@pkg/shelf) puts it on the `on` namespace, so it needs its own `doc`",
			symbol: "wrap",
		},
		{
			name: "argument without field",
			borrow: { ...SHELF, methods: [{ name: "pair", argument: "right" }] },
			message:
				"the borrows entry for pair (@pkg/shelf) sets `argument` without `field`",
			symbol: "pair",
		},
		{
			name: "argument and field are the same",
			borrow: {
				...SHELF,
				methods: [{ name: "pair", field: "left", argument: "left" }],
			},
			message:
				"the borrows entry for pair (@pkg/shelf) fills `left` with both the receiver and the argument",
			symbol: "pair",
		},
		{
			name: "the options type doesn't declare the argument",
			borrow: {
				...SHELF,
				methods: [{ name: "pair", field: "left", argument: "other" }],
			},
			message:
				"the borrows entry for pair (@pkg/shelf) fills `other`, which pair's options type doesn't declare",
			symbol: "pair",
		},
		{
			name: "the options type's extra type parameters can't be inferred",
			borrow: { ...SHELF, methods: [{ name: "pair", field: "left" }] },
			message:
				"a method filling `left` takes no arguments, so it can't infer B",
			symbol: "pair",
		},
		{
			name: "the getter clashes with an own method",
			borrow: ON_SHELF,
			symbols: [ownOn],
			message: "on is already a member of Box",
			symbol: "on",
		},
		{
			name: "two borrows claim one getter",
			borrow: ON_SHELF,
			borrows: [ON_SHELF, ON_SHELF],
			message: "on is already a member of Box",
			symbol: "on",
		},
		{
			name: "the class name is already a mini export",
			borrow: ON_SHELF,
			symbols: [boxOn],
			message: "BoxOn is already a name in the generated module",
			symbol: "BoxOn",
		},
		{
			name: "a namespace lists a method twice",
			borrow: onWith({
				methods: [
					{ name: "wrap", doc: METHOD_DOC },
					{ name: "wrap", doc: METHOD_DOC },
				],
			}),
			message: "wrap is already a member of BoxOn",
			symbol: "wrap",
		},
	];

	for (const { name, borrow, borrows, symbols, message, symbol } of cases) {
		await t.step(name, () => {
			// When: generating
			const result = borrowingWith({
				borrow,
				...(borrows === undefined ? {} : { borrows }),
				...(symbols === undefined ? {} : { symbols }),
			});

			// Then: generation fails, naming the member at fault
			assert(!result.ok);

			assertEquals(
				{ symbol: result.error.symbol, message: result.error.message },
				{ symbol, message },
			);
		});
	}
});

/** A feature whose Struct-based `Box` carries views, `AnyBox` being any box. */
const VIEWING: Feature = {
	...FEATURE,
	construct: "params",
	views: { any: "AnyBox", subclassCode: "box/SubclassView" },
};

/** A `View<S>` type of the barrel. */
const view = (arg: TypeNode): TypeNode => ({
	kind: "ref",
	name: "View",
	args: [arg],
	resolution: { kind: "local" },
});

/** `S extends Box<A>`, a type parameter standing for the exact receiver. */
const exactParam: TypeParam = {
	name: "S",
	constraint: named("Box", [typeParam("A")]),
	default: undefined,
};

/** A signature with type parameters declared in full (with constraints). */
function constrainedSignature({
	typeParams,
	params,
	returnType,
}: {
	typeParams: TypeParam[];
	params: Param[];
	returnType: TypeNode;
}): FunctionDeclaration {
	return { ...signature({ params, returnType }), typeParams };
}

/** `wrapped<A, S extends Box<A>>(self: S & Box<A>): Box<A> & View<S>`. */
const WRAPPED = fn(
	"wrapped",
	constrainedSignature({
		typeParams: [declare("A"), exactParam],
		params: [
			param("self", {
				kind: "intersection",
				types: [typeParam("S"), named("Box", [typeParam("A")])],
			}),
		],
		returnType: {
			kind: "intersection",
			types: [named("Box", [typeParam("A")]), view(typeParam("S"))],
		},
	}),
);

Deno.test("generateMain gives a primary carrying views a fromMiniView that copies and checks", () => {
	// Given: a feature whose primary carries views
	const feature = VIEWING;

	// When: generating
	const output = source([], feature);

	// Then: fromMiniView rebuilds from the params, copies the view, and
	// panics on any other prototype than mini's or main's
	assertStringIncludes(
		output,
		"static fromMiniView<T, V extends object>(self: mini.Box<T> & V): Box<T> & V {",
	);

	assertStringIncludes(
		output,
		"if (prototype !== Box.prototype && prototype !== mini.Box.prototype) {",
	);

	assertStringIncludes(
		output,
		'raiseToPanic(panicCause<SubclassViewInfo>({ value: { box: self }, code: "box/SubclassView", message: "Box.fromMiniView needs a mini or main Box, not an instance of a subclass." }));',
		"fromMiniView should panic with an issue of the views' code, holding the instance",
	);

	assertStringIncludes(
		output,
		'import { raiseToPanic } from "@sekhmet/issue/issue/mini/raise";',
		"a primary carrying views should import raiseToPanic for fromMiniView",
	);

	assertStringIncludes(
		output,
		"interface SubclassViewInfo {\n\treadonly box: mini.AnyBox;\n}",
		"the issue's value should be a record named after its code, typed by the views' any alias",
	);

	assertStringIncludes(
		output,
		"return Object.assign(new Box(getStructParams(self)), self);",
	);
});

Deno.test("generateMain renders an exact receiver as this and converts its view", () => {
	// Given: wrapped(self: S & Box<A>), returning Box<A> & View<S>
	const symbols = [WRAPPED];

	// When: generating with views
	const output = source(symbols, VIEWING);

	// Then: S is this, A is the class's T, and the result keeps its view
	assertStringIncludes(output, "wrapped(): Box<T> & View<this> {");

	assertStringIncludes(output, "return Box.fromMiniView(mini.wrapped(this));");
});

Deno.test("generateMain renders a receiver typed by the any alias as this", () => {
	// Given: tag<S extends AnyBox>(self: S, label: string): S
	const tag = fn(
		"tag",
		constrainedSignature({
			typeParams: [
				{ name: "S", constraint: named("AnyBox"), default: undefined },
			],
			params: [
				param("self", typeParam("S")),
				param("label", keyword("string")),
			],
			returnType: typeParam("S"),
		}),
	);

	// When: generating with views
	const output = source([tag], VIEWING);

	// Then: the method returns this, unconverted
	assertStringIncludes(output, "tag(label: string): this {");

	assertStringIncludes(output, "return mini.tag(this, label);");
});

Deno.test("generateMain renders a field's receiver type parameter as this", () => {
	// Given: stack<A, S extends Box<A>>(options: StackOptions<A, S>),
	// returning Box<A[]> & View<S>, borrowed onto a viewing primary
	const stack = fn(
		"stack",
		constrainedSignature({
			typeParams: [declare("A"), exactParam],
			params: [stackOptions(typeParam("A"), typeParam("S"))],
			returnType: {
				kind: "intersection",
				types: [
					named("Box", [{ kind: "array", element: typeParam("A") }]),
					view(typeParam("S")),
				],
			},
		}),
	);

	// When: generating
	const result = borrowing({
		borrowed: [WRAP, stack, LABEL, STACK_OPTIONS],
		feature: { ...VIEWING, borrows: [SHELF] },
	});

	// Then: the receiver fills S, so it is this, not a method parameter
	assert(result.ok);

	assertStringIncludes(result.value, "stack(): Box<T[]> & View<this> {");

	assertStringIncludes(
		result.value,
		"return Box.fromMiniView(shelf.stack({ item: this }));",
	);
});

Deno.test("generateMain gives a viewing primary's namespace class a Self for the exact receiver", () => {
	// Given: wrapped borrowed onto an `.on` namespace of a viewing primary
	const borrow: Borrow = {
		...ON_SHELF,
		methods: [{ name: "wrapped", doc: METHOD_DOC }],
	};

	// When: generating
	const result = generateMain({
		feature: { ...VIEWING, borrows: [borrow] },
		symbols: [BOX_CLASS],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		borrowed: [{ borrow, url: SHELF_URL, symbols: [WRAPPED] }],
	});

	// Then: the getter passes this as the class's Self, which the class holds
	// (bounded by the mini Box, never the main one, for sound variance), and
	// S is Self
	assert(result.ok);
	const output = result.value;

	assertStringIncludes(output, "get on(): BoxOn<T, this> {");

	assertStringIncludes(
		output,
		"export class BoxOn<out T, Self extends mini.Box<T> = mini.Box<T>> {",
	);

	assertStringIncludes(output, "readonly #self: Self;");

	assertStringIncludes(output, "constructor(self: Self) {");

	assertStringIncludes(output, "wrapped(): Box<T> & View<Self> {");

	assertStringIncludes(
		output,
		"return Box.fromMiniView(shelf.wrapped(this.#self));",
	);
});

Deno.test("generateMain rejects a namespace method type parameter named Self", () => {
	// Given: a namespace method with its own type parameter Self
	const borrow: Borrow = {
		...ON_SHELF,
		methods: [{ name: "selfish", doc: METHOD_DOC }],
	};
	const selfish = fn(
		"selfish",
		signature({
			typeParams: ["A", "Self"],
			params: [selfBox("A")],
			returnType: named("Box", [typeParam("Self")]),
		}),
	);

	// When: generating
	const result = generateMain({
		feature: { ...VIEWING, borrows: [borrow] },
		symbols: [BOX_CLASS],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		borrowed: [{ borrow, url: SHELF_URL, symbols: [selfish] }],
	});

	// Then: it fails, since Self is the namespace class's own
	assert(!result.ok);

	assertEquals(result.error.symbol, "selfish");

	assertStringIncludes(result.error.message, "type parameter Self shadows");
});

Deno.test("generateMain takes the view receiver forms only with views", () => {
	// Given: wrapped(self: S & Box<A>), in a feature without views
	const feature: Feature = { ...FEATURE, construct: "params" };

	// When: generating
	const result = generate([WRAPPED], feature);

	// Then: it isn't a method, and its intersection can't be converted
	assert(!result.ok);

	assertEquals(result.error.symbol, "wrapped");

	assertStringIncludes(result.error.message, "Box.fromMiniView");
});

Deno.test("generateMain rejects views on an Enum-based primary", () => {
	// Given: views on a primary rebuilt from its variant
	const feature: Feature = { ...VIEWING, construct: "variant" };

	// When: generating
	const result = generate([], feature);

	// Then: it fails, since a view is copied onto a Struct rebuilt from params
	assert(!result.ok);

	assertEquals(result.error.symbol, "Box");

	assertStringIncludes(result.error.message, '`construct: "params"`');
});

/** `retag<A>(self: Box<A>, label: string): Box<A>`, returning its receiver. */
const RETAG = fn(
	"retag",
	signature({
		typeParams: ["A"],
		params: [selfBox("A"), param("label", keyword("string"))],
		returnType: named("Box", [typeParam("A")]),
	}),
);

Deno.test("generateMain returns a main receiver as is from a function that returns it", () => {
	// Given: retag, declared to return its receiver, as a method and borrowed
	const feature: Feature = { ...FEATURE, identities: ["retag"] };
	const borrow: Borrow = {
		...SHELF,
		methods: [{ name: "wrap", identity: true }],
	};

	// When: generating each
	const own = source([RETAG], feature);
	const borrowed = borrowingWith({ borrow });

	// Then: a value already main is returned as is; only mini is converted
	assertStringIncludes(
		own,
		"const $value = mini.retag(this, label);\n\t\tif ($value instanceof Box) return $value;\n\n\t\treturn Box.fromMini($value);",
	);

	assert(borrowed.ok);

	assertStringIncludes(
		borrowed.value,
		"const $value = shelf.wrap(this, label);\n\t\tif ($value instanceof Box) return $value;",
	);
});

Deno.test("generateMain returns a main value as is from a wrapper declared to return its argument", () => {
	// Given: a class-less feature whose retag returns its argument
	const feature: Feature = {
		entrypoint: "@pkg/tags",
		mini: "pkg/src/tags/mini/mod.ts",
		output: "pkg/src/tags/main/mod.ts",
		wraps: [{ type: "Box", from: "../../box/main/mod.ts" }],
		identities: ["retag"],
	};

	// When: generating
	const output = source([RETAG], feature);

	// Then: the wrapper returns a main value as is
	assertStringIncludes(
		output,
		"const $value = mini.retag(self, label);\n\tif ($value instanceof Box) return $value;\n\n\treturn Box.fromMini($value);",
	);
});

Deno.test("generateMain rejects returning the receiver from a function it doesn't convert", () => {
	// Given: a function returning a string, declared to return its receiver
	const label = fn(
		"label",
		signature({
			typeParams: ["A"],
			params: [selfBox("A")],
			returnType: keyword("string"),
		}),
	);

	// When: generating
	const result = generate([label], { ...FEATURE, identities: ["label"] });

	// Then: it fails, naming the function
	assert(!result.ok);

	assertEquals(result.error.symbol, "label");

	assertStringIncludes(result.error.message, "returns its receiver");
});

/** A Box feature whose `caught` builds the Result its narrowed return holds. */
const CAUGHT_FEATURE: Feature = {
	...FEATURE,
	mappers: ["map"],
	wraps: [
		{ type: "Result", from: "@pkg/enum/result", mappers: ["map", "mapErr"] },
	],
	returnMappers: [{ name: "caught", map: "map", target: "Result" }],
};

/** `caught(self: Box<T>): Enum<Eliminate<BoxVariants<Result<T, unknown>>, "Lost">> & Box<Result<T, unknown>>`. */
function caughtSymbol(): DocSymbol {
	const fromEnum = (name: string, args: TypeNode[]): TypeNode => ({
		kind: "ref",
		name,
		args,
		resolution: {
			kind: "import",
			specifier: "@sekhmet/enum/core/mini",
			name,
		},
	});
	const result: TypeNode = {
		kind: "ref",
		name: "Result",
		args: [typeParam("T"), keyword("unknown")],
		resolution: {
			kind: "import",
			specifier: "@pkg/enum/result/mini",
			name: "Result",
		},
	};

	return fn(
		"caught",
		signature({
			typeParams: ["T"],
			params: [selfBox("T")],
			returnType: {
				kind: "intersection",
				types: [
					fromEnum("Enum", [
						fromEnum("Eliminate", [
							named("BoxVariants", [result]),
							{ kind: "literal", text: '"Lost"' },
						]),
					]),
					named("Box", [result]),
				],
			},
		}),
	);
}

Deno.test("generateMain maps a return mapper's target and re-narrows the returned primary", () => {
	// Given: a Box feature with a return mapper for caught's Result

	// When: generating
	const output = source([caughtSymbol()], CAUGHT_FEATURE);

	// Then: the method spells Result as main, maps the Box's Result to main,
	// and re-applies the narrowing, importing what that calls
	assertStringIncludes(
		output,
		'import { assertEliminated } from "@sekhmet/enum/core/mini";',
	);

	assertEquals(output.includes("@sekhmet/panic"), false);

	assertStringIncludes(
		output,
		'caught(): Enum<Eliminate<BoxVariants<Result<T, unknown>>, "Lost">> & Box<Result<T, unknown>> {',
	);

	assertStringIncludes(
		output,
		"const $mapped = Box.fromMini(mini.caught(this)).map(($value0) => { return Result.fromMini($value0); });",
	);

	assertStringIncludes(
		output,
		'assertEliminated($mapped, "Lost", "caught produced a Lost variant");\n\n\t\treturn $mapped;',
	);

	// Then: the mini Result, which main no longer spells, isn't imported
	assertEquals(output.includes("@pkg/enum/result/mini"), false);
});

Deno.test("generateMain imports nothing for narrowings without a return mapper", () => {
	// Given: the same function, with no return mapper configured
	const { returnMappers: _, ...feature } = CAUGHT_FEATURE;

	// When: generating
	const output = source([caughtSymbol()], feature);

	// Then: the narrowing keeps its mini Result, and nothing is re-narrowed
	assertEquals(output.includes("assertEliminated"), false);

	assertStringIncludes(
		output,
		"Object.assign(Box.fromMini($converted), $converted)",
	);
});

Deno.test("generateMain rejects return mappers it can't apply", async (t) => {
	const cases: {
		name: string;
		feature: Feature;
		extra: DocSymbol[];
		message: string;
	}[] = [
		{
			name: "a function the barrel doesn't export",
			feature: {
				...CAUGHT_FEATURE,
				returnMappers: [{ name: "missing", map: "map", target: "Result" }],
			},
			extra: [],
			message:
				"a return mapper names a function the mini barrel doesn't export",
		},
		{
			name: "a target outside the feature's wraps",
			feature: {
				...CAUGHT_FEATURE,
				returnMappers: [{ name: "caught", map: "map", target: "Option" }],
			},
			extra: [],
			message:
				"a return mapper's target `Option` must be one of the feature's `wraps`",
		},
		{
			name: "a barrel exporting a name the narrowing imports",
			feature: CAUGHT_FEATURE,
			extra: [
				fn(
					"assertEliminated",
					signature({ params: [], returnType: keyword("number") }),
				),
			],
			message:
				"a return mapper imports this name, which the mini barrel also exports",
		},
		{
			name: "a function main re-exports unchanged",
			feature: {
				...CAUGHT_FEATURE,
				returnMappers: [{ name: "size", map: "map", target: "Result" }],
			},
			extra: [
				fn(
					"size",
					signature({
						params: [param("n", keyword("number"))],
						returnType: keyword("number"),
					}),
				),
			],
			message:
				"a return mapper names a function main re-exports unchanged, so it would never apply",
		},
		{
			name: "a method returning a type predicate",
			feature: {
				...CAUGHT_FEATURE,
				returnMappers: [{ name: "isFull", map: "map", target: "Result" }],
			},
			extra: [
				fn(
					"isFull",
					signature({
						typeParams: ["T"],
						params: [selfBox("T")],
						returnType: {
							kind: "predicate",
							asserts: false,
							subject: "self",
							type: named("Box", [typeParam("T")]),
						},
					}),
				),
			],
			message:
				"a return mapper names a type predicate, whose return it can't map",
		},
	];

	for (const { name, feature, extra, message } of cases) {
		await t.step(name, () => {
			// Given: the feature and caught, with any extra exports

			// When: generating
			const result = generate([caughtSymbol(), ...extra], feature);

			// Then: generation fails, saying why
			assert(!result.ok);

			assertStringIncludes(result.error.message, message);
		});
	}
});

Deno.test("generateMain converts a listed function's error parameter deeply, and no other", () => {
	// Given: a feature whose `errors` lists `opened`, and two functions returning the box
	const feature: Feature = {
		...FEATURE,
		mappers: ["map"],
		errors: {
			parameter: "A",
			functions: ["opened"],
			type: "MainError",
			convert: "toMainError",
			from: "./error.ts",
		},
	};
	const returnsBox = signature({
		typeParams: ["A"],
		params: [selfBox()],
		returnType: named("Box", [typeParam("A")]),
	});

	// When: generating its main module
	const output = source(
		[fn("opened", returnsBox), fn("kept", returnsBox)],
		feature,
	);

	// Then: the import is added, and only the listed function converts its parameter
	assertStringIncludes(
		output,
		'import { type MainError, toMainError } from "./error.ts";',
	);

	assertStringIncludes(output, "opened(): Box<MainError<T>> {");

	assertStringIncludes(output, "return toMainError($value0);");

	assertStringIncludes(output, "kept(): Box<T> {");
});

/** The module of the Box's `fromMini` converter, beside the generated one. */
const VIEW_URL = "file:///repo/pkg/src/box/main/view.ts";

/** A Struct-based Box whose `fromMini` converts through `viewBox`. */
const CONVERTED: Feature = {
	...FEATURE,
	construct: "params",
	fromMini: { function: "viewBox", module: "pkg/src/box/main/view.ts" },
};

/** A type `specifier` exports as `name`, which the converter calls `local`. */
function imported({
	name,
	local = name,
	specifier,
	args = [],
}: {
	name: string;
	local?: string;
	specifier: string;
	args?: TypeNode[];
}): TypeNode {
	return {
		kind: "ref",
		name: local,
		args,
		resolution: { kind: "import", specifier, name },
	};
}

/** The mini Box, as the converter imports it from the mini barrel. */
const miniBox = (arg: TypeNode): TypeNode => {
	return imported({
		name: "Box",
		local: "MiniBox",
		specifier: "../mini/mod.ts",
		args: [arg],
	});
};

/** The main Box, as the converter imports it from the generated module. */
const mainBox = (arg: TypeNode): TypeNode => {
	return imported({ name: "Box", specifier: "./mod.ts", args: [arg] });
};

/** A converter declaration, overload or implementation. */
function converterSignature({
	typeParams,
	params,
	returnType,
	hasBody = false,
	jsDoc,
}: {
	typeParams: string[];
	params: Param[];
	returnType: TypeNode | undefined;
	hasBody?: boolean;
	jsDoc?: JsDoc;
}): FunctionDeclaration {
	return {
		...signature({ typeParams, params, returnType }),
		location: { filename: VIEW_URL, byteIndex: 0 },
		jsDoc,
		hasBody,
	};
}

/**
 * `viewBox`: a Box of a mini `Tag` comes out a Box of a main one, any
 * other Box as it is.
 */
const VIEW_BOX: DocSymbol = fn(
	"viewBox",
	converterSignature({
		typeParams: [],
		params: [
			param(
				"self",
				miniBox(
					imported({
						name: "Tag",
						local: "MiniTag",
						specifier: "../../tag/mini/mod.ts",
					}),
				),
			),
		],
		returnType: mainBox(
			imported({ name: "Tag", specifier: "../../tag/main/mod.ts" }),
		),
		jsDoc: {
			doc: "Views a mini Box as main, its tag made main.",
			tags: [{ kind: "param", name: "self", doc: "The box" }],
		},
	}),
	converterSignature({
		typeParams: ["T"],
		params: [param("self", miniBox(typeParam("T")))],
		returnType: mainBox(typeParam("T")),
		jsDoc: { doc: "Views any other mini Box as main.", tags: [] },
	}),
	converterSignature({
		typeParams: ["T"],
		params: [param("self", miniBox(typeParam("T")))],
		returnType: mainBox(typeParam("T")),
		hasBody: true,
	}),
);

/** Generates the Box with a converter module exporting `symbols`. */
function generateConverted({
	symbols,
	feature = CONVERTED,
}: {
	symbols: DocSymbol[];
	feature?: Feature;
}): ReturnType<typeof generateMain> {
	return generateMain({
		feature,
		symbols: [BOX_CLASS],
		sources: SOURCES,
		miniUrl: MINI_URL,
		outputUrl: OUTPUT_URL,
		converter: { url: VIEW_URL, symbols },
	});
}

Deno.test("generateMain takes fromMini's overloads and docs from its converter", () => {
	// Given: a Box whose fromMini converts through viewBox, overloaded
	const symbols = [VIEW_BOX];

	// When: generating its main module
	const result = generateConverted({ symbols });

	// Then: fromMini declares each overload with its docs, then keeps a
	// main Box and hands any other to the converter
	assert(result.ok, "generation should succeed");

	const output = result.value;

	assertStringIncludes(
		output,
		"\t/**\n\t * Views a mini Box as main, its tag made main.\n\t *\n\t * @param self - The box\n\t */\n\tstatic fromMini(self: mini.Box<MiniTag>): Box<Tag>;\n\t/**\n\t * Views any other mini Box as main.\n\t */\n\tstatic fromMini<T>(self: mini.Box<T>): Box<T>;\n",
		"each overload should be a static overload with its own docs",
	);

	assertStringIncludes(
		output,
		"\tstatic fromMini<T>(self: mini.Box<T>): Box<T> {\n\t\tif (self instanceof Box) return self;\n\n\t\treturn viewBox(self);\n\t}\n",
		"the implementation should keep a main Box and convert any other",
	);

	assertStringIncludes(
		output,
		'import { viewBox } from "./view.ts";',
		"the converter should be imported by value",
	);

	assertStringIncludes(
		output,
		'import type { Tag as MiniTag } from "../../tag/mini/mod.ts";',
		"a name the converter aliases should keep its alias",
	);

	assertStringIncludes(
		output,
		'import type { Tag } from "../../tag/main/mod.ts";',
		"another module's name should be imported by type",
	);

	assertEquals(
		output.includes("getStructParams"),
		false,
		"a converted fromMini rebuilds nothing from params",
	);
});

Deno.test("generateMain refuses a fromMini converter it can't use", async (t) => {
	const twoParams = fn(
		"viewBox",
		converterSignature({
			typeParams: ["T"],
			params: [
				param("self", miniBox(typeParam("T"))),
				param("extra", keyword("number")),
			],
			returnType: mainBox(typeParam("T")),
		}),
	);
	const cases: {
		name: string;
		symbols: DocSymbol[];
		feature?: Feature;
		message: string;
	}[] = [
		{
			name: "that its module doesn't export",
			symbols: [],
			message: "pkg/src/box/main/view.ts must export the function viewBox",
		},
		{
			name: "whose overload takes more than the instance",
			symbols: [twoParams],
			message: "must take the instance alone",
		},
		{
			name: "beside payloads",
			symbols: [VIEW_BOX],
			feature: {
				...CONVERTED,
				construct: "variant",
				payloads: { variants: "BoxVariants", kinds: [] },
			},
			message: "can't be combined with `payloads`",
		},
	];
	for (const { name, symbols, feature, message } of cases) {
		await t.step(name, () => {
			// Given: the misconfigured converter
			const options =
				feature === undefined ? { symbols } : { symbols, feature };

			// When: generating
			const result = generateConverted(options);

			// Then: generation fails, saying what is wrong with it
			assert(!result.ok, "a converter it can't use should fail generation");

			assertStringIncludes(
				result.error.message,
				message,
				"the failure should say what is wrong with the converter",
			);
		});
	}

	await t.step("whose name the mini barrel exports", () => {
		// Given: a mini barrel exporting viewBox too
		const symbols: DocSymbol[] = [
			BOX_CLASS,
			fn(
				"viewBox",
				signature({
					typeParams: ["T"],
					params: [selfBox("T")],
					returnType: typeParam("T"),
				}),
			),
		];

		// When: generating
		const result = generateMain({
			feature: CONVERTED,
			symbols,
			sources: SOURCES,
			miniUrl: MINI_URL,
			outputUrl: OUTPUT_URL,
			converter: { url: VIEW_URL, symbols: [VIEW_BOX] },
		});

		// Then: generation fails, naming the clash
		assert(!result.ok, "a clashing converter should fail generation");

		assertStringIncludes(
			result.error.message,
			"takes a name the mini barrel already exports",
			"the failure should name the clash",
		);
	});
});
