export type MarkdownCommand =
	| 'bold'
	| 'italic'
	| 'strike'
	| 'code'
	| 'link'
	| 'heading'
	| 'quote'
	| 'bulletList'
	| 'orderedList';

export type FormatResult = { text: string; from: number; to: number };

type PrefixRule = { pattern: RegExp; prefix: string };

const WRAPS: Partial<Record<MarkdownCommand, string>> = {
	bold: '**',
	italic: '*',
	strike: '~~',
	code: '`'
};

const PREFIXES: Partial<Record<MarkdownCommand, PrefixRule>> = {
	heading: { pattern: /^#{1,6} /, prefix: '# ' },
	quote: { pattern: /^> ?/, prefix: '> ' },
	bulletList: { pattern: /^[-*+] /, prefix: '- ' },
	orderedList: { pattern: /^\d+\. /, prefix: '1. ' }
};

function wrapEntries(): [MarkdownCommand, string][] {
	return Object.entries(WRAPS) as [MarkdownCommand, string][];
}

function prefixEntries(): [MarkdownCommand, PrefixRule][] {
	return Object.entries(PREFIXES) as [MarkdownCommand, PrefixRule][];
}

function lineRange(text: string, position: number): { start: number; end: number } {
	const start = text.lastIndexOf('\n', position - 1) + 1;
	const next = text.indexOf('\n', position);
	return { start, end: next === -1 ? text.length : next };
}

type WrapPair = { openStart: number; openEnd: number; closeStart: number; closeEnd: number };

function findWrap(text: string, from: number, to: number, marker: string): WrapPair | null {
	const length = marker.length;
	if (from - length >= 0 && text.slice(from - length, from) === marker && text.slice(to, to + length) === marker) {
		return { openStart: from - length, openEnd: from, closeStart: to, closeEnd: to + length };
	}
	if (text.slice(from, from + length) === marker && text.slice(to - length, to) === marker && to - from >= length * 2) {
		return { openStart: from, openEnd: from + length, closeStart: to - length, closeEnd: to };
	}

	const { start, end } = lineRange(text, from);
	const openStart = text.lastIndexOf(marker, from - 1);
	if (openStart < start) return null;
	const openEnd = openStart + length;
	const closeStart = text.indexOf(marker, openEnd);
	const closeEnd = closeStart + length;
	if (closeStart === -1 || closeStart >= end || openEnd > from || closeEnd < to) return null;
	const before = openStart > 0 ? text[openStart - 1] : '';
	const after = closeEnd < text.length ? text[closeEnd] : '';
	if (before === marker[0] || after === marker[0]) return null;
	return { openStart, openEnd, closeStart, closeEnd };
}

function toggleWrap(text: string, from: number, to: number, marker: string): FormatResult {
	const pair = findWrap(text, from, to, marker);
	if (pair) {
		const inner = text.slice(pair.openEnd, pair.closeStart);
		return {
			text: text.slice(0, pair.openStart) + inner + text.slice(pair.closeEnd),
			from: pair.openStart,
			to: pair.openStart + inner.length
		};
	}
	return {
		text: text.slice(0, from) + marker + text.slice(from, to) + marker + text.slice(to),
		from: from + marker.length,
		to: to + marker.length
	};
}

function toggleLink(text: string, from: number, to: number): FormatResult {
	const selected = text.slice(from, to);
	if (selected) {
		return {
			text: text.slice(0, from) + `[${selected}](url)` + text.slice(to),
			from: from + selected.length + 3,
			to: from + selected.length + 6
		};
	}
	return {
		text: text.slice(0, from) + '[text](url)' + text.slice(to),
		from: from + 1,
		to: from + 5
	};
}

function togglePrefix(text: string, from: number, to: number, rule: PrefixRule): FormatResult {
	const first = lineRange(text, from);
	const last = lineRange(text, to > from ? to - 1 : to);
	const lines = text.slice(first.start, last.end).split('\n');
	const remove = lines.every((line) => rule.pattern.test(line));
	const updated = lines.map((line) => {
		if (remove) return line.replace(rule.pattern, '');
		return rule.pattern.test(line) ? line : rule.prefix + line;
	});
	const insert = updated.join('\n');
	return {
		text: text.slice(0, first.start) + insert + text.slice(last.end),
		from: first.start,
		to: first.start + insert.length
	};
}

export function applyCommand(text: string, command: MarkdownCommand, from: number, to: number): FormatResult {
	const marker = WRAPS[command];
	if (marker) return toggleWrap(text, from, to, marker);
	if (command === 'link') return toggleLink(text, from, to);
	const rule = PREFIXES[command];
	if (rule) return togglePrefix(text, from, to, rule);
	return { text, from, to };
}

export function activeCommands(text: string, from: number, to: number): Set<MarkdownCommand> {
	const active = new Set<MarkdownCommand>();
	for (const [command, marker] of wrapEntries()) {
		if (findWrap(text, from, to, marker)) active.add(command);
	}

	const { start, end } = lineRange(text, from);
	const line = text.slice(start, end);
	for (const [command, rule] of prefixEntries()) {
		if (rule.pattern.test(line)) active.add(command);
	}

	const linkStart = text.lastIndexOf('[', Math.max(0, from - 1));
	const linkEnd = text.indexOf('](', to);
	if (linkStart >= start && linkEnd !== -1 && linkEnd < end) active.add('link');

	return active;
}
