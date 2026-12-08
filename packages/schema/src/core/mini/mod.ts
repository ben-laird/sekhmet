/**
 * Tree-shakable core schema utilities.
 *
 * This module provides granular exports for the schema core functionality,
 * including the Schema type, how it parses (a `Vow` of an `Outcome` under a
 * panic runtime), and all its manipulation functions.
 *
 * @module
 */

export {
	Annotation,
	type AnnotationKey,
	type AnnotationOptions,
	annotate,
	annotation,
	annotationKey,
	description,
	title,
} from "./annotation.ts";
export { is } from "./guard.ts";
export {
	concat,
	entries,
	type Flatten,
	fromError,
	Issues,
	isIssues,
	issues,
	type Located,
	locate,
	type NonEmpty,
	prefix,
	toIssues,
} from "./issues.ts";

export {
	type AnySchema,
	andThen,
	type ErrorOf,
	type FilterOptions,
	filter,
	type Infer,
	type Input,
	inspect,
	inspectErr,
	type MaybePromise,
	map,
	mapErr,
	type Output,
	orElse,
	type ParseOptions,
	type Parser,
	type ParserInit,
	parse,
	parseSync,
	pipe,
	preprocess,
	type Runner,
	type RunnerInit,
	Schema,
	type SchemaInit,
	type SchemaInitBase,
	type SchemaParams,
} from "./schema.ts";
export {
	type MainSchemaMember,
	type PipeView,
	RESERVED_VIEW_NAMES,
	type ReservedViewKey,
	type ReservedViewNames,
	type TransformView,
	type ViewedOptions,
	type ViewOf,
	viewed,
	type WrapperView,
} from "./view.ts";
