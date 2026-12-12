/**
 * Tearing down a modal dialog. The dialog owns a channel of form edits and
 * a preview that listens to it, and it adopts each one's `Lifetime` into
 * its own, with no annotations (`fromParent: () => undefined`). Closing
 * the dialog ends them in reverse order of adoption, just as `using`
 * disposes in reverse, so the order the dialog adopts in decides which
 * closer the preview hears: adopt the receiver first and the sender
 * second, and the sender closes first.
 *
 * Whoever ends a view's lifetime, the view closes with its own closer:
 * the dialog, a parent of the dialog, or code holding only the lifetime
 * can't make a receiver's close read as the sender's. A view has one
 * owner, so a second dialog can't adopt it too, and closing a view by hand
 * before its owner ends is idempotent.
 *
 * Exercises `@sekhmet/nun`'s `Sender`, `Receiver` and `Subscription`
 * lifetimes with `@sekhmet/lifetime`'s `Lifetime` and `adopt`.
 */

import * as core from "@sekhmet/enum/core/mini";
import { Lifetime } from "@sekhmet/lifetime";
import {
	type Channel,
	channel,
	type Receiver,
	type Subscription,
} from "@sekhmet/nun";
import { definePanicRuntime, type PanicRuntime } from "@sekhmet/panic";
import { assert, assertEquals } from "@std/assert";

/** Why a dialog closed. */
type DialogEnd = "saved" | "dismissed";

/** One edit to the dialog's form: a field and its new value. */
interface Edit {
	readonly field: string;
	readonly value: string;
}

/** The edit every scenario makes. */
const RENAME: Edit = { field: "name", value: "Ada" };

/** Opens a dialog: a lifetime that ends when the user closes it. */
function openDialog(panics: PanicRuntime): Lifetime<undefined, DialogEnd> {
	return new Lifetime<undefined, DialogEnd>({ value: undefined, panics });
}

/** A preview of the form that records each edit, then how it ended. */
function mountPreview(edits: Receiver<Edit>): {
	readonly shown: string[];
	readonly subscription: Subscription;
} {
	const shown: string[] = [];
	const subscription = edits.subscribe((signal) => {
		shown.push(
			core.match(signal)({
				Next: ({ field, value }) => `${field}=${value}`,
				Ended: (outcome) => {
					if (outcome.isPanicked()) return "preview bug";
					return core.match(outcome.unwrap())({
						Done: () => "done",
						Closed: ({ by }) => `closed by ${by}`,
					});
				},
			}),
		);
	});
	return { shown, subscription };
}

/** Adopts a channel's views into the dialog, in the order given. */
function adoptViews({
	dialog,
	form,
	order,
}: {
	readonly dialog: Lifetime<undefined, DialogEnd>;
	readonly form: Channel<Edit>;
	readonly order: "receiver first" | "sender first";
}): void {
	const views = [form.receiver.lifetime(), form.sender.lifetime()];
	if (order === "sender first") views.reverse();
	for (const child of views) {
		dialog.adopt({ child, fromParent: () => undefined });
	}
}

Deno.test("a dialog that adopts the receiver first closes the sender first", () => {
	// Given: a dialog that adopts its form's receiver, then its sender
	const panics = definePanicRuntime();
	const dialog = openDialog(panics);
	const form = channel<Edit>({ panics });
	adoptViews({ dialog, form, order: "receiver first" });
	const preview = mountPreview(form.receiver);

	// When: the user edits the form, then saves
	form.sender.send(RENAME);
	dialog.end("saved");

	// Then: the last adopted, the sender, ended first, so the preview heard
	// the sender's close
	assertEquals(
		preview.shown,
		["name=Ada", "closed by sender"],
		"the preview should hear the sender's close",
	);
});

Deno.test("adopting the sender first closes the receiver first, as using does", () => {
	// Given: a dialog that adopts its form's sender, then its receiver
	const panics = definePanicRuntime();
	const dialog = openDialog(panics);
	const form = channel<Edit>({ panics });
	adoptViews({ dialog, form, order: "sender first" });
	const preview = mountPreview(form.receiver);

	// When: the user dismisses the dialog
	dialog.end("dismissed");

	// Then: the receiver ended first, so the preview heard its close; the
	// sender's close after it was refused, unheard
	assertEquals(
		preview.shown,
		["closed by receiver"],
		"the preview should hear the receiver's close",
	);
});

Deno.test("ending a receiver's lifetime from outside still closes it by the receiver", () => {
	// Given: a form whose receiver's lifetime is handed to some other code
	const form = channel<Edit>({ panics: definePanicRuntime() });
	const preview = mountPreview(form.receiver);
	const lifetime = form.receiver.lifetime();

	// When: that code ends the lifetime, the only way it can
	lifetime.end(undefined);

	// Then: the preview heard the receiver's close: a lifetime carries no
	// closer to forge
	assertEquals(
		preview.shown,
		["closed by receiver"],
		"the closer should be the view's own",
	);
});

Deno.test("a view has one owner: a second dialog can't adopt it", () => {
	// Given: two dialogs, the first owning the form's sender
	const panics = definePanicRuntime();
	const first = openDialog(panics);
	const second = openDialog(panics);
	const form = channel<Edit>({ panics });
	first.adopt({ child: form.sender.lifetime(), fromParent: () => undefined });

	// When: the second dialog tries to adopt the same sender
	const adoption = second.adopt({
		child: form.sender.lifetime(),
		fromParent: () => undefined,
	});

	// Then: it was refused, as already owned
	assert(adoption.isAlreadyOwned(), "a second owner should be refused");
});

Deno.test("closing the sender by hand before the dialog ends delivers its close once", () => {
	// Given: a dialog that owns its form's sender and the preview's
	// subscription
	const panics = definePanicRuntime();
	const dialog = openDialog(panics);
	const form = channel<Edit>({ panics });
	dialog.adopt({ child: form.sender.lifetime(), fromParent: () => undefined });
	const preview = mountPreview(form.receiver);

	// When: the form closes its sender as it submits, then the dialog ends
	form.sender.send(RENAME);
	form.sender.close();
	dialog.end("saved");

	// Then: the preview heard the close once; the dialog's end found the
	// sender already closed
	assertEquals(
		preview.shown,
		["name=Ada", "closed by sender"],
		"the close should be heard once",
	);

	assert(
		preview.subscription.status().isEnded(),
		"the preview's subscription should have ended",
	);
});
