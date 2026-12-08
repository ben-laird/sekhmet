import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { decodeDocJson, decodeType } from "./doc.ts";

const FILE = "file:///repo/mini/ops.ts";

const ref = (name: string, resolution?: unknown): unknown => ({
	repr: name,
	kind: "typeRef",
	value: {
		typeName: name,
		...(resolution === undefined ? {} : { resolution }),
	},
});

function docJson(declarations: unknown[]): unknown {
	return {
		version: 2,
		nodes: { [FILE]: { symbols: [{ name: "isSome", declarations }] } },
	};
}

Deno.test("decodeDocJson decodes a function signature with its JSDoc", () => {
	// Given: deno doc output for `isSome<T>(self: Option<T>): self is Option<T>`
	const json = docJson([
		{
			location: { filename: FILE, line: 1, col: 0, byteIndex: 10 },
			declarationKind: "export",
			jsDoc: {
				doc: "Checks.",
				tags: [{ kind: "param", name: "self", doc: "The Option" }],
			},
			kind: "function",
			def: {
				params: [
					{
						kind: "identifier",
						name: "self",
						optional: false,
						tsType: {
							repr: "Option",
							kind: "typeRef",
							value: {
								typeName: "Option",
								typeParams: [ref("T", { kind: "typeParam" })],
								resolution: {
									kind: "import",
									specifier: "./core.ts",
									name: "Option",
								},
							},
						},
					},
				],
				returnType: {
					kind: "typePredicate",
					value: {
						param: { type: "identifier", name: "self" },
						type: ref("Option", { kind: "local" }),
					},
				},
				hasBody: true,
				typeParams: [{ name: "T" }],
			},
		},
	]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: the signature, resolution and docs are all present
	assert(decoded.ok);
	const [symbol] = decoded.value.get(FILE) ?? [];
	const [declaration] = symbol?.declarations ?? [];

	assert(declaration?.kind === "function");

	assertEquals(declaration.location, { filename: FILE, byteIndex: 10 });

	assertEquals(declaration.jsDoc?.tags, [
		{ kind: "param", name: "self", doc: "The Option" },
	]);

	assertEquals(declaration.params[0]?.type, {
		kind: "ref",
		name: "Option",
		args: [
			{ kind: "ref", name: "T", args: [], resolution: { kind: "typeParam" } },
		],
		resolution: { kind: "import", specifier: "./core.ts", name: "Option" },
	});

	assertEquals(declaration.returnType, {
		kind: "predicate",
		asserts: false,
		subject: "self",
		type: {
			kind: "ref",
			name: "Option",
			args: [],
			resolution: { kind: "local" },
		},
	});

	assertEquals(declaration.hasBody, true);
});

Deno.test("decodeDocJson records type aliases as type-only", () => {
	// Given: a type alias declaration
	const json = docJson([{ kind: "typeAlias", def: {} }]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: it is kept only by kind
	assert(decoded.ok);

	assertEquals(decoded.value.get(FILE)?.[0]?.declarations, [
		{ kind: "other", typeOnly: true },
	]);
});

Deno.test("decodeDocJson keeps a Split alias's variants, each decoded on its own", () => {
	// Given: `type V<T> = Split<{ Full: [value: T]; Odd: <a conditional type> }>`
	const property = (name: string, tsType: unknown): unknown => ({
		name,
		optional: false,
		readonly: false,
		computed: false,
		tsType,
	});
	const json = docJson([
		{
			location: { filename: FILE, line: 1, col: 0, byteIndex: 8 },
			kind: "typeAlias",
			def: {
				typeParams: [{ name: "T" }],
				tsType: {
					kind: "typeRef",
					value: {
						typeName: "Split",
						typeParams: [
							{
								kind: "typeLiteral",
								value: {
									properties: [
										property("Full", {
											kind: "tuple",
											value: [ref("T", { kind: "typeParam" })],
										}),
										property("Odd", { kind: "conditional", value: {} }),
									],
								},
							},
						],
						resolution: {
							kind: "import",
							specifier: "@sekhmet/enum/core/mini",
							name: "Split",
						},
					},
				},
			},
		},
	]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: it keeps its location and type parameters, Full's tuple, and why Odd doesn't decode
	assert(decoded.ok);
	const [declaration] = decoded.value.get(FILE)?.[0]?.declarations ?? [];

	assert(declaration?.kind === "other");

	assertEquals(declaration.typeOnly, true);

	assertEquals(declaration.aliased?.location, { filename: FILE, byteIndex: 8 });

	assertEquals(
		declaration.aliased?.typeParams.map((tp) => tp.name),
		["T"],
	);
	const [full, odd] = declaration.aliased?.split ?? [];

	assertEquals(full, {
		kind: "Full",
		type: {
			ok: true,
			value: {
				kind: "tuple",
				elements: [
					{
						kind: "ref",
						name: "T",
						args: [],
						resolution: { kind: "typeParam" },
					},
				],
			},
		},
	});

	assertEquals(odd?.kind, "Odd");

	assert(odd !== undefined && !odd.type.ok);

	assertStringIncludes(odd.type.error.message, "conditional");

	assertStringIncludes(odd.type.error.path, ".properties[1].tsType");
});

Deno.test("decodeDocJson keeps no variants for a type alias that isn't a Split", () => {
	// Given: `type Pair<T> = [first: T]`
	const json = docJson([
		{
			location: { filename: FILE, line: 1, col: 0, byteIndex: 8 },
			kind: "typeAlias",
			def: {
				typeParams: [{ name: "T" }],
				tsType: { kind: "tuple", value: [ref("T", { kind: "typeParam" })] },
			},
		},
	]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: it keeps its location and type parameters, and no variants
	assert(decoded.ok);

	assertEquals(decoded.value.get(FILE)?.[0]?.declarations, [
		{
			kind: "other",
			typeOnly: true,
			aliased: {
				location: { filename: FILE, byteIndex: 8 },
				typeParams: [{ name: "T", constraint: undefined, default: undefined }],
			},
		},
	]);
});

Deno.test("decodeDocJson keeps no definition for a type alias it can't decode", () => {
	// Given: a type alias whose type parameters don't decode
	const json = docJson([
		{
			location: { filename: FILE, line: 1, col: 0, byteIndex: 0 },
			kind: "typeAlias",
			def: {
				typeParams: "T",
				tsType: { kind: "keyword", value: "string" },
			},
		},
	]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: it is kept only by kind, so main re-exports it as is
	assert(decoded.ok);

	assertEquals(decoded.value.get(FILE)?.[0]?.declarations, [
		{ kind: "other", typeOnly: true },
	]);
});

Deno.test("decodeDocJson records an interface's own property names", () => {
	// Given: an interface declaring two properties
	const json = docJson([
		{
			kind: "interface",
			def: { properties: [{ name: "item" }, { name: "minItems" }] },
		},
	]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: it is type-only, with its property names
	assert(decoded.ok);

	assertEquals(decoded.value.get(FILE)?.[0]?.declarations, [
		{ kind: "other", typeOnly: true, properties: ["item", "minItems"] },
	]);
});

Deno.test("decodeDocJson keeps the shape of an interface of plain properties", () => {
	// Given: `interface Pair<T> { /** The box. */ box: Box<T>; readonly label?: string }`
	const json = docJson([
		{
			location: { filename: FILE, line: 1, col: 0, byteIndex: 4 },
			jsDoc: { doc: "A pair." },
			kind: "interface",
			def: {
				typeParams: [{ name: "T" }],
				properties: [
					{
						name: "box",
						jsDoc: { doc: "The box." },
						tsType: {
							repr: "Box",
							kind: "typeRef",
							value: {
								typeName: "Box",
								typeParams: [ref("T", { kind: "typeParam" })],
							},
						},
					},
					{
						name: "label",
						optional: true,
						readonly: true,
						tsType: { repr: "string", kind: "keyword", value: "string" },
					},
				],
			},
		},
	]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: its fields keep their types, flags and docs
	assert(decoded.ok);
	const [declaration] = decoded.value.get(FILE)?.[0]?.declarations ?? [];

	assert(declaration?.kind === "other");

	assertEquals(declaration.properties, ["box", "label"]);

	assertEquals(declaration.shape?.location, { filename: FILE, byteIndex: 4 });

	assertEquals(declaration.shape?.jsDoc, { doc: "A pair.", tags: [] });

	assertEquals(
		declaration.shape?.typeParams.map((tp) => tp.name),
		["T"],
	);

	assertEquals(
		declaration.shape?.fields.map(({ name, optional, readonly, doc }) => {
			return { name, optional, readonly, doc };
		}),
		[
			{ name: "box", optional: false, readonly: false, doc: "The box." },
			{ name: "label", optional: true, readonly: true, doc: "" },
		],
	);

	assertEquals(declaration.shape?.fields[1]?.type, {
		kind: "keyword",
		keyword: "string",
	});
});

Deno.test("decodeDocJson keeps no shape for an interface that extends another", () => {
	// Given: an interface with a property that also extends another interface
	const json = docJson([
		{
			location: { filename: FILE, line: 1, col: 0, byteIndex: 0 },
			kind: "interface",
			def: {
				extends: [ref("Base")],
				properties: [
					{
						name: "label",
						tsType: { repr: "string", kind: "keyword", value: "string" },
					},
				],
			},
		},
	]);

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: only its property names are kept, so main re-exports it as is
	assert(decoded.ok);

	assertEquals(decoded.value.get(FILE)?.[0]?.declarations, [
		{ kind: "other", typeOnly: true, properties: ["label"] },
	]);
});

Deno.test("decodeDocJson rejects an unknown format version", () => {
	// Given: output in a format this decoder doesn't know
	const json = { version: 1, nodes: {} };

	// When: decoding it
	const decoded = decodeDocJson(json);

	// Then: it fails at the version
	assert(!decoded.ok);

	assertEquals(decoded.error.path, "$.version");
});

Deno.test("decodeType rejects type kinds it can't render", () => {
	// Given: a mapped type
	const json = { kind: "mapped", value: {} };

	// When: decoding it
	const decoded = decodeType(json, "$.t");

	// Then: it fails with the path and kind
	assert(!decoded.ok);

	assertEquals(decoded.error, {
		kind: "decode",
		path: "$.t.kind",
		message: "unsupported type kind mapped",
	});
});
