/**
 * The `american-english` check: Sekhmet writes American English in prose,
 * comments, identifiers and tests (#351), so a British spelling from
 * {@linkcode BRITISH_SPELLINGS} or a phrase from {@linkcode BRITISH_PHRASES}
 * is a finding.
 *
 * Words are matched whole and case-insensitively. A camelCase or
 * SCREAMING_SNAKE_CASE identifier is split into its words first, so
 * `isLabelledBy` is caught, while a longer word that merely starts with a
 * listed stem (`cancellation`, `realistic`, `precise`) is not.
 *
 * This file and its test name the British forms on purpose, so the check
 * skips both ({@linkcode WORD_LIST_FILES}).
 *
 * @module
 */

import type { Finding } from "./finding.ts";
import { lineAt } from "./source.ts";

/**
 * Stems that share an ending rule and a set of endings: each stem ends with
 * `stemEnd.british`, and its American form swaps that for
 * `stemEnd.american` (`colour` + `ful` is `colourful`, American `colorful`).
 */
interface SpellingFamily {
	/** The British stem ending and the American one that replaces it */
	readonly stemEnd: { readonly british: string; readonly american: string };
	/** The British stems, lowercase */
	readonly stems: readonly string[];
	/** The endings every stem takes; `""` is the bare stem */
	readonly endings: readonly string[];
}

/** A British spelling, lowercase, and the American one it maps to. */
interface Spelling {
	/** The British form */
	readonly british: string;
	/** The American form */
	readonly american: string;
}

/**
 * The British spelling families: `-our` (color), `-ise`/`-isation` (`-ize`),
 * `-yse` (`-yze`) and a doubled `l` before an ending (canceled, labeled).
 * Each stem is full enough that no American word shares a listed form.
 */
const FAMILIES: readonly SpellingFamily[] = [
	{
		stemEnd: { british: "our", american: "or" },
		stems: [
			"armour",
			"behaviour",
			"colour",
			"endeavour",
			"favour",
			"flavour",
			"harbour",
			"honour",
			"humour",
			"labour",
			"neighbour",
			"odour",
			"rumour",
			"savour",
			"vapour",
			"vigour",
		],
		endings: [
			"",
			"s",
			"ed",
			"ing",
			"al",
			"ally",
			"able",
			"ably",
			"ful",
			"fully",
			"less",
			"ite",
			"ites",
			"hood",
			"hoods",
			"er",
			"ers",
		],
	},
	{
		stemEnd: { british: "is", american: "iz" },
		stems: [
			"amortis",
			"apologis",
			"authoris",
			"canonicalis",
			"capitalis",
			"categoris",
			"centralis",
			"characteris",
			"criticis",
			"customis",
			"desugaris",
			"emphasis",
			"equalis",
			"finalis",
			"generalis",
			"harmonis",
			"initialis",
			"legitimis",
			"linearis",
			"localis",
			"materialis",
			"maximis",
			"memois",
			"memoris",
			"minimis",
			"mobilis",
			"modularis",
			"neutralis",
			"normalis",
			"optimis",
			"organis",
			"parameteris",
			"personalis",
			"prioritis",
			"randomis",
			"rationalis",
			"realis",
			"recognis",
			"regularis",
			"sanitis",
			"serialis",
			"specialis",
			"stabilis",
			"standardis",
			"summaris",
			"symbolis",
			"synchronis",
			"tokenis",
			"trivialis",
			"utilis",
			"vectoris",
			"virtualis",
			"visualis",
		],
		endings: [
			"e",
			"es",
			"ed",
			"ing",
			"er",
			"ers",
			"able",
			"ation",
			"ations",
			"ational",
		],
	},
	{
		stemEnd: { british: "ys", american: "yz" },
		stems: ["analys", "catalys", "paralys"],
		// "analyses" is also the American plural of "analysis", so no "es"
		endings: ["e", "ed", "ing", "er", "ers"],
	},
	{
		stemEnd: { british: "ll", american: "l" },
		stems: [
			"cancell",
			"channell",
			"counsell",
			"diall",
			"fuell",
			"funnell",
			"labell",
			"levell",
			"marshall",
			"modell",
			"quarrell",
			"signall",
			"travell",
			"tunnell",
		],
		endings: ["ed", "ing", "er", "ers", "able"],
	},
];

/** British words with no family, each with its American spelling. */
const SINGLE_WORDS: readonly Spelling[] = [
	{ british: "ageing", american: "aging" },
	{ british: "amongst", american: "among" },
	{ british: "analogue", american: "analog" },
	{ british: "artefact", american: "artifact" },
	{ british: "artefacts", american: "artifacts" },
	{ british: "catalogue", american: "catalog" },
	{ british: "catalogued", american: "cataloged" },
	{ british: "catalogues", american: "catalogs" },
	{ british: "cataloguing", american: "cataloging" },
	{ british: "centre", american: "center" },
	{ british: "centred", american: "centered" },
	{ british: "centres", american: "centers" },
	{ british: "defence", american: "defense" },
	{ british: "defences", american: "defenses" },
	{ british: "enrolment", american: "enrollment" },
	{ british: "fulfil", american: "fulfill" },
	{ british: "fulfilment", american: "fulfillment" },
	{ british: "fulfils", american: "fulfills" },
	{ british: "grey", american: "gray" },
	{ british: "greyed", american: "grayed" },
	{ british: "greys", american: "grays" },
	{ british: "instalment", american: "installment" },
	{ british: "judgement", american: "judgment" },
	{ british: "judgements", american: "judgments" },
	{ british: "learnt", american: "learned" },
	{ british: "licence", american: "license" },
	{ british: "licences", american: "licenses" },
	{ british: "offence", american: "offense" },
	{ british: "offences", american: "offenses" },
	{ british: "programme", american: "program" },
	{ british: "programmes", american: "programs" },
	{ british: "sceptical", american: "skeptical" },
	{ british: "skilful", american: "skillful" },
	{ british: "spelt", american: "spelled" },
	{ british: "whilst", american: "while" },
	{ british: "wilful", american: "willful" },
];

/**
 * British idioms, matched case-insensitively across line breaks, each with
 * its American form. "Way round" covers "the other way round".
 */
export const BRITISH_PHRASES: readonly Spelling[] = [
	{ british: "way round", american: "way around" },
];

/**
 * Names from other tools that a doc must quote exactly, British spelling and
 * all, each with where it comes from. Only these exact texts pass; the same
 * word anywhere else is still a finding.
 */
export const EXTERNAL_NAMES: readonly {
	readonly text: string;
	readonly source: string;
}[] = [{ text: "if: cancelled()", source: "GitHub Actions' status check" }];

/**
 * Prefixes a listed word may carry and still be the same word
 * (`unrecognised`, `relabelled`).
 */
const PREFIXES: readonly string[] = ["de", "mis", "non", "pre", "re", "un"];

/**
 * Every British spelling the check flags, lowercase, mapped to its American
 * form: each family's stems with each of its endings, then the single words.
 */
export const BRITISH_SPELLINGS: ReadonlyMap<string, string> = new Map([
	...FAMILIES.flatMap(({ stemEnd, stems, endings }) => {
		return stems.flatMap((stem) => {
			const american = `${stem.slice(0, -stemEnd.british.length)}${stemEnd.american}`;
			return endings.map(
				(ending) => [`${stem}${ending}`, `${american}${ending}`] as const,
			);
		});
	}),
	...SINGLE_WORDS.map(({ british, american }) => [british, american] as const),
]);

/**
 * The check's own word list and its test, which name the British forms on
 * purpose and so are never checked.
 */
export const WORD_LIST_FILES: ReadonlySet<string> = new Set([
	"scripts/ci/src/readiness/american-english.ts",
	"scripts/ci/src/readiness/american-english.test.ts",
]);

/**
 * Directories whose American English pass is still to come, with the issue
 * that does it. Their current versions live on the integration branch of
 * #113, which runs its own pass and deletes this list.
 */
export const PENDING_PASS: readonly {
	readonly dir: string;
	readonly until: `#${number}`;
}[] = [
	{ dir: "packages/atum", until: "#351" },
	{ dir: "packages/nun", until: "#351" },
	{ dir: "packages/seshat", until: "#351" },
];

/** Root directories of generated or scratch files, never checked. */
const SKIPPED_ROOTS: readonly string[] = [
	"playground/",
	"scripts/docs-site/content/",
];

/** File names never checked: release history, written by dv. */
const SKIPPED_NAMES: ReadonlySet<string> = new Set(["CHANGELOG.md"]);

/**
 * The one dot-directory checked: the checked-in agent docs at the root,
 * all but each agent's own checkout of the repo under its `worktrees/`.
 */
const AGENT_DOCS = { dir: ".claude/", worktrees: ".claude/worktrees/" };

/**
 * Whether the check reads a file: every `.ts` and `.md` file except release
 * history (`CHANGELOG.md`), files in a dot-directory other than the root
 * `.claude/` (`.scratch/`, `.git/`), agent worktrees (`.claude/worktrees/`),
 * `playground/`, the assembled docs site, the {@linkcode WORD_LIST_FILES}
 * and the {@linkcode PENDING_PASS} directories.
 */
export function isAmericanEnglishCheckedPath(path: string): boolean {
	if (!path.endsWith(".ts") && !path.endsWith(".md")) return false;
	if (path.startsWith(AGENT_DOCS.worktrees)) return false;
	const segments = path.split("/");
	const name = segments.at(-1) ?? path;
	if (SKIPPED_NAMES.has(name)) return false;
	const inRepo = path.startsWith(AGENT_DOCS.dir) ? segments.slice(1) : segments;
	if (inRepo.some((segment) => segment.startsWith("."))) return false;
	if (SKIPPED_ROOTS.some((root) => path.startsWith(root))) return false;
	if (WORD_LIST_FILES.has(path)) return false;
	return !PENDING_PASS.some(({ dir }) => path.startsWith(`${dir}/`));
}

/** A British word or phrase found in a text, and where it starts. */
export interface BritishSpelling {
	/** The text as written, e.g. `Labelled` */
	readonly found: string;
	/** Its American form, in the same case, e.g. `Labeled` */
	readonly american: string;
	/** The index in the text where it starts */
	readonly index: number;
}

/**
 * The words of a run of letters: a camelCase or PascalCase identifier splits
 * at each capital, an all-caps run stays whole.
 */
const WORD: RegExp = /[A-Z]{2,}(?![a-z])|[A-Z]?[a-z]+|[A-Z]/g;

/** A run of letters: words, and the parts of identifiers between `_`s. */
const LETTERS: RegExp = /[A-Za-z]+/g;

/** The American form of a lowercase word, or `undefined` if it isn't British. */
function americanOf(word: string): string | undefined {
	const direct = BRITISH_SPELLINGS.get(word);
	if (direct !== undefined) return direct;
	for (const prefix of PREFIXES) {
		if (!word.startsWith(prefix)) continue;
		const american = BRITISH_SPELLINGS.get(word.slice(prefix.length));
		if (american !== undefined) return `${prefix}${american}`;
	}
	return undefined;
}

/** `american` in the case `found` is written in: lower, Capitalized or UPPER. */
function inCaseOf({
	found,
	american,
}: {
	found: string;
	american: string;
}): string {
	if (found.length > 1 && found === found.toUpperCase()) {
		return american.toUpperCase();
	}
	if (found[0] !== found[0]?.toLowerCase()) {
		return `${american[0]?.toUpperCase() ?? ""}${american.slice(1)}`;
	}
	return american;
}

/**
 * Every British spelling in a text, in order: listed words, whole or as a
 * word of an identifier, and listed phrases.
 */
export function findBritishSpellings(text: string): BritishSpelling[] {
	const found: BritishSpelling[] = [];
	const read = EXTERNAL_NAMES.reduce((masked, { text: name }) => {
		return masked.replaceAll(name, " ".repeat(name.length));
	}, text);
	for (const letters of read.matchAll(LETTERS)) {
		for (const word of letters[0].matchAll(WORD)) {
			const american = americanOf(word[0].toLowerCase());
			if (american === undefined) continue;
			found.push({
				found: word[0],
				american: inCaseOf({ found: word[0], american }),
				index: letters.index + word.index,
			});
		}
	}
	for (const { british, american } of BRITISH_PHRASES) {
		const words = british.split(" ").join("\\s+");
		for (const match of read.matchAll(new RegExp(`\\b${words}\\b`, "gi"))) {
			found.push({
				found: match[0],
				american: inCaseOf({ found: match[0], american }),
				index: match.index,
			});
		}
	}
	return found.sort((a, b) => a.index - b.index);
}

/**
 * Reports each British spelling in a checked file at its line, with the
 * American form to write instead.
 */
export function checkAmericanEnglish({
	path,
	text,
}: {
	path: string;
	text: string;
}): Finding[] {
	return findBritishSpellings(text).map(({ found, american, index }) => {
		return {
			check: "american-english",
			file: path,
			line: lineAt({ text, index }),
			message: `British spelling "${found}"; write "${american}" (Sekhmet uses American English)`,
		};
	});
}
