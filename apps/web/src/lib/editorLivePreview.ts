import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import {
	Decoration,
	EditorView,
	ViewPlugin,
	WidgetType,
	type DecorationSet,
	type ViewUpdate
} from '@codemirror/view';

type Mark = { name: string; from: number; to: number; parent: string; grandparent: string };
type Container = { from: number; to: number };

const STYLED_TYPES = new Set([
	'StrongEmphasis',
	'Emphasis',
	'Strikethrough',
	'InlineCode',
	'Link',
	'Blockquote',
	'FencedCode',
	'ATXHeading1',
	'ATXHeading2',
	'ATXHeading3',
	'ATXHeading4',
	'ATXHeading5',
	'ATXHeading6'
]);

const HIDDEN_MARKS = new Set([
	'EmphasisMark',
	'StrikethroughMark',
	'CodeMark',
	'HeaderMark',
	'QuoteMark',
	'LinkMark',
	'URL',
	'CodeInfo'
]);

const CLASSES: Record<string, string> = {
	StrongEmphasis: 'cm-live-strong',
	Emphasis: 'cm-live-em',
	Strikethrough: 'cm-live-strike',
	InlineCode: 'cm-live-inline-code',
	Link: 'cm-live-link',
	FencedCode: 'cm-live-code'
};

class BulletWidget extends WidgetType {
	toDOM() {
		const span = document.createElement('span');
		span.className = 'cm-live-bullet';
		span.textContent = '•';
		return span;
	}

	eq(other: BulletWidget) {
		return other instanceof BulletWidget;
	}

	ignoreEvent() {
		return false;
	}
}

function classNameFor(type: string): string | null {
	const heading = /^ATXHeading([1-6])$/.exec(type);
	if (heading) return `cm-live-h${heading[1]}`;
	return CLASSES[type] ?? null;
}

function subtract(from: number, to: number, blocked: Mark[]): { from: number; to: number }[] {
	const segments: { from: number; to: number }[] = [];
	let cursor = from;
	for (const mark of [...blocked].sort((a, b) => a.from - b.from)) {
		if (mark.from > cursor) segments.push({ from: cursor, to: mark.from });
		cursor = Math.max(cursor, mark.to);
	}
	if (cursor < to) segments.push({ from: cursor, to });
	return segments;
}

function addLines(ranges: Range<Decoration>[], state: EditorState, container: Container, className: string) {
	const first = state.doc.lineAt(Math.min(container.from, state.doc.length)).number;
	const end = Math.max(0, Math.min(container.to - 1, state.doc.length - 1));
	const last = state.doc.lineAt(end).number;
	for (let number = first; number <= last; number++) {
		ranges.push(Decoration.line({ class: className }).range(state.doc.line(number).from));
	}
}

export function buildLivePreview(state: EditorState): DecorationSet {
	const ranges: Range<Decoration>[] = [];
	const marks: Mark[] = [];
	const containers: (Container & { type: string })[] = [];
	const listItems: Container[] = [];

	syntaxTree(state).iterate({
		enter(node) {
			if (STYLED_TYPES.has(node.name)) containers.push({ type: node.name, from: node.from, to: node.to });
			if (node.name === 'ListItem') listItems.push({ from: node.from, to: node.to });
			if (HIDDEN_MARKS.has(node.name) || node.name === 'ListMark') {
				marks.push({
					name: node.name,
					from: node.from,
					to: node.to,
					parent: node.node.parent?.name ?? '',
					grandparent: node.node.parent?.parent?.name ?? ''
				});
			}
		}
	});

	const active = (from: number, to: number) =>
		state.selection.ranges.some((range) => range.from <= to && range.to >= from);

	for (const container of containers) {
		const inside = marks.filter((mark) => mark.from >= container.from && mark.to <= container.to);
		const className = classNameFor(container.type);
		if (className) {
			for (const segment of subtract(container.from, container.to, inside)) {
				if (segment.to > segment.from) ranges.push(Decoration.mark({ class: className }).range(segment.from, segment.to));
			}
		}

		if (!active(container.from, container.to)) {
			for (const mark of inside) {
				if (mark.parent === container.type && HIDDEN_MARKS.has(mark.name)) {
					ranges.push(Decoration.replace({ inclusive: false }).range(mark.from, mark.to));
				}
			}
		}

		if (container.type === 'Blockquote') addLines(ranges, state, container, 'cm-live-quote-line');
		if (container.type === 'FencedCode') addLines(ranges, state, container, 'cm-live-code-line');
	}

	for (const item of listItems) {
		if (active(item.from, item.to)) continue;
		for (const mark of marks) {
			if (
				mark.name === 'ListMark' &&
				mark.parent === 'ListItem' &&
				mark.grandparent === 'BulletList' &&
				mark.from >= item.from &&
				mark.to <= item.to
			) {
				ranges.push(Decoration.replace({ widget: new BulletWidget(), inclusive: false }).range(mark.from, mark.to));
			}
		}
	}

	return Decoration.set(ranges, true);
}

export const livePreview = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;

		constructor(view: EditorView) {
			this.decorations = buildLivePreview(view.state);
		}

		update(update: ViewUpdate) {
			if (update.docChanged || update.selectionSet || update.viewportChanged) {
				this.decorations = buildLivePreview(update.state);
			}
		}
	},
	{ decorations: (plugin) => plugin.decorations }
);

export const livePreviewTheme = EditorView.theme(
	{
		'.cm-live-strong': { fontWeight: '700', color: '#f8fafc' },
		'.cm-live-em': { fontStyle: 'italic' },
		'.cm-live-strike': { textDecoration: 'line-through', opacity: '0.75' },
		'.cm-live-inline-code': {
			backgroundColor: 'rgba(148, 163, 184, 0.16)',
			borderRadius: '3px',
			padding: '0 2px',
			color: '#e2e8f0'
		},
		'.cm-live-link': { color: '#7dd3fc', textDecoration: 'underline' },
		'.cm-live-h1': { fontSize: '1.6em', fontWeight: '700', color: '#f8fafc' },
		'.cm-live-h2': { fontSize: '1.4em', fontWeight: '700', color: '#f8fafc' },
		'.cm-live-h3': { fontSize: '1.2em', fontWeight: '700', color: '#f1f5f9' },
		'.cm-live-h4': { fontSize: '1.1em', fontWeight: '700', color: '#f1f5f9' },
		'.cm-live-h5': { fontSize: '1.05em', fontWeight: '700', color: '#f1f5f9' },
		'.cm-live-h6': { fontWeight: '700', color: '#f1f5f9' },
		'.cm-live-quote-line': { borderLeft: '3px solid #475569', paddingLeft: '10px', color: '#cbd5e1' },
		'.cm-live-code-line': { backgroundColor: 'rgba(15, 23, 42, 0.55)' },
		'.cm-live-code': { color: '#e2e8f0' },
		'.cm-live-bullet': { color: '#38bdf8', paddingRight: '2px' }
	},
	{ dark: true }
);
