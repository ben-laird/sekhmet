/**
 * The shape of a workflow issue's value, as data: each info record
 * (`TodoInfo` and the rest) is described once as an {@linkcode InfoShape},
 * and {@linkcode matchesShape} interprets it, so an accessor hands out only
 * a value that has the fields and types its record declares.
 *
 * @module
 */

/**
 * What a value must be. A `record` lists its fields; a field that is
 * `optional` may be absent, and is otherwise checked against its shape. A
 * `tagged` record reads its tag field once and checks the rest against the
 * variant the tag names.
 */
export type InfoShape =
	| { readonly kind: "unknown" }
	| { readonly kind: "string" }
	| { readonly kind: "boolean" }
	| { readonly kind: "url" }
	| { readonly kind: "literal"; readonly values: readonly unknown[] }
	| { readonly kind: "orUndefined"; readonly shape: InfoShape }
	| { readonly kind: "array"; readonly items: InfoShape }
	| { readonly kind: "record"; readonly fields: InfoFields }
	| {
			readonly kind: "tagged";
			readonly tag: string;
			readonly variants: Readonly<Record<string, InfoFields>>;
	  };
// {}

/** A record's fields, by key. */
export type InfoFields = Readonly<Record<string, InfoField>>;

/** One field of a record: its shape, and whether its key may be absent. */
export interface InfoField {
	/** What the field's value must be, when present */
	readonly shape: InfoShape;
	/** Whether the key may be absent; required when left out */
	readonly optional?: boolean;
}

/** Any value. */
export const UNKNOWN: InfoShape = { kind: "unknown" };

/** A string. */
export const STRING: InfoShape = { kind: "string" };

/** A boolean. */
export const BOOLEAN: InfoShape = { kind: "boolean" };

/** A `URL`. */
export const URL_SHAPE: InfoShape = { kind: "url" };

/** A `URL` or `undefined`, as every helper's issue and tracking URLs are. */
export const OPTIONAL_URL: InfoShape = {
	kind: "orUndefined",
	shape: URL_SHAPE,
};

/**
 * Whether `value` has `shape`. It reads each field once, and throws only
 * when a getter or Proxy trap of `value` does, so call it inside a
 * `try`/`catch`.
 *
 * @param params.value Any value
 * @param params.shape What it must be
 * @returns Whether `value` has `shape`
 */
export function matchesShape({
	value,
	shape,
}: {
	value: unknown;
	shape: InfoShape;
}): boolean {
	switch (shape.kind) {
		case "unknown": {
			return true;
		}
		case "string": {
			return typeof value === "string";
		}
		case "boolean": {
			return typeof value === "boolean";
		}
		case "url": {
			return value instanceof URL;
		}
		case "literal": {
			return shape.values.includes(value);
		}
		case "orUndefined": {
			return value === undefined || matchesShape({ value, shape: shape.shape });
		}
		case "array": {
			return matchesArray({ value, items: shape.items });
		}
		case "record": {
			return (
				isObjectLike(value) && matchesFields({ value, fields: shape.fields })
			);
		}
		case "tagged": {
			return matchesTagged({ value, tag: shape.tag, variants: shape.variants });
		}
	}
}

/** An array whose every item, read once by index, has `items`. */
function matchesArray({
	value,
	items,
}: {
	value: unknown;
	items: InfoShape;
}): boolean {
	if (!Array.isArray(value)) {
		return false;
	}
	const length: unknown = Reflect.get(value, "length");
	if (typeof length !== "number") {
		return false;
	}
	for (let index = 0; index < length; index++) {
		if (!matchesShape({ value: Reflect.get(value, index), shape: items })) {
			return false;
		}
	}
	return true;
}

/** Every field of `fields`, each read once off `value`. */
function matchesFields({
	value,
	fields,
}: {
	value: object;
	fields: InfoFields;
}): boolean {
	return Object.entries(fields).every(([key, field]) => {
		if (!Reflect.has(value, key)) {
			return field.optional === true;
		}
		return matchesShape({ value: Reflect.get(value, key), shape: field.shape });
	});
}

/** A record whose tag, read once, names a variant whose fields it has. */
function matchesTagged({
	value,
	tag,
	variants,
}: {
	value: unknown;
	tag: string;
	variants: Readonly<Record<string, InfoFields>>;
}): boolean {
	if (!isObjectLike(value)) {
		return false;
	}
	const kind: unknown = Reflect.get(value, tag);
	if (typeof kind !== "string" || !Object.hasOwn(variants, kind)) {
		return false;
	}
	const fields = variants[kind];
	return fields !== undefined && matchesFields({ value, fields });
}

function isObjectLike(value: unknown): value is object {
	return typeof value === "object" && value !== null;
}
