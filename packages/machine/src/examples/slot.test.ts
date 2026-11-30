/**
 * Example client: an `Option` handle (#98). `Option<T>` stays a covariant
 * value with no mutators of its own; a `Slot<T>` machine is the invariant
 * handle that replaces it, the role `&mut Option<T>` plays in Rust.
 */

import { Enum, type Split, union } from "@sekhmet/enum/core/mini";
import {
	isNone,
	isSome,
	None,
	type Option,
	type OptionVariants,
	Some,
	unwrap as unwrapOption,
} from "@sekhmet/enum/option/mini";
import { Ok } from "@sekhmet/enum/result/mini";
import { definePanicRuntime } from "@sekhmet/panic";
import { type Outcome, unwrap } from "@sekhmet/panic/outcome/mini";
import { type Vow, value } from "@sekhmet/vow/mini";
import { assert, assertEquals } from "@std/assert";
import {
	type Arrival,
	type Machine,
	type MachineWithWriter,
	machineWithWriter,
	type Rejection,
	type Spec,
	type StateKind,
	type Transition,
	type Writer,
} from "@/mod.ts";

type Slot<T> = Spec<OptionVariants<T>, Split<{ insert: [value: T]; take: [] }>>;

function fill<T>({ event }: Arrival<Slot<T>, StateKind<Slot<T>>, "insert">) {
	return Ok(Some(union(event)));
}

function empty<T>(_: Arrival<Slot<T>, StateKind<Slot<T>>, "take">) {
	return Ok(None<T>());
}

function slot<T>(initial: Option<T>): MachineWithWriter<Slot<T>> {
	return machineWithWriter<Slot<T>>({
		initial,
		table: {
			Some: { insert: fill, take: empty },
			None: { insert: fill, take: empty },
		},
		panics: definePanicRuntime(),
	});
}

/** A slot's handlers are synchronous, so each send settles at once. */
function now<T>(
	sending: Vow<Outcome<Transition<Slot<T>>, Rejection<Slot<T>>, unknown>>,
): Transition<Slot<T>> {
	const settled = value(sending);

	assert(isSome(settled), "a slot's sends settle synchronously");
	return unwrap(unwrapOption(settled));
}

/** Puts `value` in the slot, returning what it held. */
function insert<T>({
	into,
	value: inserted,
}: {
	readonly into: Writer<Slot<T>>;
	readonly value: T;
}): Option<T> {
	return now(into.send(new Enum("insert", inserted))).from;
}

/** Empties the slot, returning what it held. */
function take<T>(from: Writer<Slot<T>>): Option<T> {
	return now(from.send(new Enum("take"))).from;
}

Deno.test("a slot inserts and takes, returning what it held", () => {
	// Given: an empty slot of names
	const { machine: names, writer } = slot<string>(None());

	// When: a name is inserted, then taken
	const before = insert({ into: writer, value: "ada" });
	const taken = take(writer);

	// Then: each returned what the slot held, and it is empty again
	assert(isNone(before));

	assertEquals(taken, Some("ada"));

	assert(isNone(names.state()));
});

Deno.test("a slot's snapshot is an Option, and its narrowing never goes stale", () => {
	// Given: a slot holding a name, and its snapshot narrowed to Some
	const { machine: names, writer } = slot(Some("ada"));
	const snapshot: Option<string> = names.state();

	assert(isSome(snapshot));

	// When: the slot is taken through a helper
	take(writer);

	// Then: the snapshot still holds the name it was narrowed to (#98's second hole)
	assertEquals(union(snapshot).toUpperCase(), "ADA");

	assert(isNone(names.state()));
});

Deno.test("a slot's writer cannot be widened, so it cannot write the wider type", () => {
	// Given: a slot of names
	const { machine: names, writer } = slot<string>(None());

	// When / Then: widening the writer is rejected (#98's first hole)
	// @ts-expect-error a Writer<Slot<unknown>> could insert a number
	const widened: Writer<Slot<unknown>> = writer;

	// Then: widening the machine is fine, since it only reads
	const wideMachine: Machine<Slot<unknown>> = names;

	// Then: widening the snapshot, a value nobody can write, is fine
	const view: Option<unknown> = names.state();

	assert(isNone(view));
	void [widened, wideMachine];
});
