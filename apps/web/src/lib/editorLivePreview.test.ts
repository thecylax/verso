import { markdown } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import type { Decoration } from '@codemirror/view';
import { describe, expect, it } from 'vitest';
import { buildLivePreview } from './editorLivePreview';

type Range = { from: number; to: number; value: Decoration };

function rangesFor(doc: string, cursor?: number): Range[] {
	const state = EditorState.create({
		doc,
		selection: cursor === undefined ? undefined : EditorSelection.cursor(cursor),
		extensions: [markdown()]
	});
	const ranges: Range[] = [];
	buildLivePreview(state).between(0, doc.length, (from, to, value) => {
		ranges.push({ from, to, value });
	});
	return ranges;
}

function isReplace(value: Decoration): boolean {
	const spec = value.spec as { class?: string; tag?: string; style?: string; attributes?: unknown };
	return !spec.class && !spec.tag && !spec.style && !spec.attributes;
}

function hidden(ranges: Range[], doc: string): string[] {
	return ranges
		.filter((range) => isReplace(range.value))
		.sort((a, b) => a.from - b.from)
		.map((range) => doc.slice(range.from, range.to));
}

describe('live preview', () => {
	it('esconde os marcadores de negrito e estiliza o conteúdo quando o cursor está fora', () => {
		const doc = 'texto **negrito** fim';
		const ranges = rangesFor(doc, 0);
		expect(hidden(ranges, doc)).toEqual(['**', '**']);
		expect(ranges.some((range) => range.from === 8 && range.to === 15 && range.value.spec?.class === 'cm-live-strong')).toBe(true);
	});

	it('revela os marcadores quando o cursor entra na palavra em negrito', () => {
		const doc = 'texto **negrito** fim';
		expect(hidden(rangesFor(doc, 10), doc)).toEqual([]);
	});

	it('esconde o marcador de heading e aplica a classe do nível', () => {
		const doc = '# Título\ntexto';
		const ranges = rangesFor(doc, doc.length);
		expect(hidden(ranges, doc)).toEqual(['#']);
		expect(ranges.some((range) => range.from === 1 && range.to === 8 && range.value.spec?.class === 'cm-live-h1')).toBe(true);
	});

	it('esconde a sintaxe de link e mantém o rótulo estilizado', () => {
		const doc = 'veja [link](https://x)';
		const ranges = rangesFor(doc, 0);
		expect(hidden(ranges, doc)).toEqual(['[', ']', '(', 'https://x', ')']);
		expect(ranges.some((range) => range.value.spec?.class === 'cm-live-link')).toBe(true);
	});

	it('troca o marcador de lista por uma bullet e estiliza citação e código', () => {
		const bullets = rangesFor('- item\n\nfim', 11);
		expect(bullets.some((range) => range.value.spec?.widget && range.from === 0 && range.to === 1)).toBe(true);

		const quote = rangesFor('> citação', 9);
		expect(quote.some((range) => range.value.spec?.class === 'cm-live-quote-line')).toBe(true);

		const code = rangesFor('```\ncódigo\n```', 13);
		expect(code.some((range) => range.value.spec?.class === 'cm-live-code-line')).toBe(true);
	});
});
