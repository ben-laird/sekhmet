/**
 * `@sekhmet/machine`: state machines over enums. A {@linkcode Machine} is
 * the one mutable thing: it holds an immutable, covariant snapshot of its
 * state, and a {@linkcode Table} of handlers, keyed by state kind and event
 * kind, replaces that snapshot when an event moves it. Only its
 * {@linkcode Writer}, handed out once when it is made, can send it events;
 * a send returns a `Vow` of the {@linkcode Transition}, the
 * {@linkcode Rejection} or the handler's panic, settled at once when the
 * handler is synchronous.
 *
 * @example
 * ```ts
 * import { Enum, type Split, unionKinds } from "@sekhmet/enum/core/mini";
 * import { Ok } from "@sekhmet/enum/result/mini";
 * import { definePanicRuntime } from "@sekhmet/panic";
 * import { machineWithWriter, type Spec } from "@sekhmet/machine";
 * import { assertEquals } from "@std/assert";
 *
 * type Lamp = Spec<Split<{ On: []; Off: [] }>, Split<{ toggle: [] }>>;
 *
 * const { machine: lamp, writer } = machineWithWriter<Lamp>({
 * 	initial: new Enum("Off"),
 * 	table: {
 * 		On: { toggle: () => Ok(new Enum("Off")) },
 * 		Off: { toggle: () => Ok(new Enum("On")) },
 * 	},
 * 	panics: definePanicRuntime(),
 * });
 *
 * writer.send(new Enum("toggle"));
 * assertEquals(unionKinds(lamp.state()), "On");
 * ```
 *
 * @module
 */

export * from "./src/machine.ts";
export * from "./src/rejection/main/mod.ts";
export * from "./src/spec.ts";
export * from "./src/transition.ts";
export * from "./src/writer.ts";
