import {
	FailedClosed,
	FailedOpen,
	type FailureMode,
	failureMode,
	inspectFailedClosed,
	inspectFailedOpen,
	map,
	mapFailedClosed,
	mapFailedOpen,
} from "@sekhmet/enum/failure-mode/mini";
import { assertEquals, assertStrictEquals } from "@std/assert";

const open: FailureMode<string, number> = FailedOpen("cache");
const closed: FailureMode<string, number> = FailedClosed(503);

Deno.test("mapFailedOpen and mapFailedClosed map only their own side", () => {
	// Given: one failure mode of each kind
	/** The details {@linkcode open} carries. */
	const OPEN_DETAILS = "cache";

	/** The status {@linkcode closed} carries. */
	const STATUS = 503;

	const length = (details: string): number => details.length;
	const describe = (status: number): string => `HTTP ${status}`;

	// When: each side is mapped
	const opened = [mapFailedOpen(open, length), mapFailedOpen(closed, length)];
	const closedOnes = [
		mapFailedClosed(open, describe),
		mapFailedClosed(closed, describe),
	];

	// Then: each mapping touches only its side
	assertEquals(
		opened,
		[FailedOpen(OPEN_DETAILS.length), FailedClosed(STATUS)],
		"mapFailedOpen should map FailedOpen's details and leave FailedClosed alone",
	);

	assertEquals(
		closedOnes,
		[FailedOpen(OPEN_DETAILS), FailedClosed(`HTTP ${STATUS}`)],
		"mapFailedClosed should map FailedClosed's details and leave FailedOpen alone",
	);
});

Deno.test("failureMode collapses either side to one value", () => {
	// Given: handlers for both sides
	const handlers = {
		onOpen: (details: string) => `through: ${details}`,
		onClosed: (status: number) => `blocked: ${status}`,
	};

	// When: each is collapsed
	const said = [failureMode(open, handlers), failureMode(closed, handlers)];

	// Then: the handler for its side ran
	assertEquals(
		said,
		["through: cache", "blocked: 503"],
		"failureMode should run the handler for each value's own side",
	);
});

Deno.test("inspectFailedOpen and inspectFailedClosed see only their side, and return the value", () => {
	// Given: a log
	const seen: string[] = [];

	// When: both sides are inspected on both values
	const results = [open, closed].map((mode) => {
		return inspectFailedClosed(
			inspectFailedOpen(mode, (details) => seen.push(`open ${details}`)),
			(status) => seen.push(`closed ${status}`),
		);
	});

	// Then: each inspector ran once, and the values are unchanged
	assertEquals(
		seen,
		["open cache", "closed 503"],
		"each inspector should run once, only on its own side",
	);

	assertStrictEquals(
		results[0],
		open,
		"inspecting a FailedOpen should return the same value",
	);

	assertStrictEquals(
		results[1],
		closed,
		"inspecting a FailedClosed should return the same value",
	);
});

Deno.test("map maps both sides of a failure mode whose sides share a type", () => {
	// Given: one failure mode of each kind, with details of the same type
	/** The details the open policy carries. */
	const OPEN_DETAILS = "cache";

	/** The closed policy's status, as text. */
	const STATUS_TEXT = "503";

	const sameOpen: FailureMode<string, string> = FailedOpen(OPEN_DETAILS);
	const sameClosed: FailureMode<string, string> = FailedClosed(STATUS_TEXT);

	// When: each is mapped with the same function
	const mapped = [sameOpen, sameClosed].map((mode) => {
		return map(mode, (details) => details.length);
	});

	// Then: the details are mapped and each keeps its variant
	assertEquals(
		mapped,
		[FailedOpen(OPEN_DETAILS.length), FailedClosed(STATUS_TEXT.length)],
		"map should map the details of either side and keep the variant",
	);
});
