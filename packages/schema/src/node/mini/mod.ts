/**
 * Tree-shakable `SchemaNode`: what a schema is, as data, with a constructor,
 * predicates, an accessor and unwraps per variant; `nodeOf` and `children`
 * to read and walk a schema's structure; and `nodeKind`, `custom` and
 * `customData` for kinds of your own. For method chaining, import
 * `@sekhmet/schema/node` instead.
 *
 * @example
 * ```ts
 * import { assertEquals } from "@std/assert";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { map, Schema } from "@sekhmet/schema/core/mini";
 * import { isTransformNode, nodeOf } from "@sekhmet/schema/node/mini";
 *
 * const text = new Schema({ parse: (input: unknown) => Ok(String(input)) });
 *
 * assertEquals(
 * 	isTransformNode(nodeOf(map(text, (s) => s.length))),
 * 	true,
 * 	"map should record a TransformNode",
 * );
 * ```
 *
 * @module
 */

export * from "./accessors.ts";
export * from "./core.ts";
export * from "./custom.ts";
export * from "./predicates.ts";
export * from "./unwrap.ts";
export * from "./walk.ts";
