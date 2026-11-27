import { describe, expect, it } from 'vitest';
import { activeCommands, applyCommand } from './editorCommands';

describe('applyCommand', () => {
	it('negrito com cursor vazio insere os marcadores e deixa o cursor no meio', () => {
		const result = applyCommand('abc', 'bold', 1, 1);
		expect(result.text).toBe('a****bc');
		expect(result.text.slice(result.from, result.to)).toBe('');
		expect(result.from).toBe(3);
	});

	it('negrito envolve e desfaz a seleção', () => {
		const wrapped = applyCommand('abc def', 'bold', 4, 7);
		expect(wrapped.text).toBe('abc **def**');
		expect(wrapped.text.slice(wrapped.from, wrapped.to)).toBe('def');
		const unwrapped = applyCommand(wrapped.text, 'bold', wrapped.from, wrapped.to);
		expect(unwrapped.text).toBe('abc def');
		expect([unwrapped.from, unwrapped.to]).toEqual([4, 7]);
	});

	it('desfaz o negrito com o cursor dentro da palavra formatada', () => {
		const result = applyCommand('texto **negrito** fim', 'bold', 10, 10);
		expect(result.text).toBe('texto negrito fim');
		expect([result.from, result.to]).toEqual([6, 13]);
	});

	it('itálico, riscado e código usam seus marcadores', () => {
		expect(applyCommand('abc', 'italic', 0, 3).text).toBe('*abc*');
		expect(applyCommand('abc', 'strike', 0, 3).text).toBe('~~abc~~');
		expect(applyCommand('abc', 'code', 0, 3).text).toBe('`abc`');
	});

	it('link com seleção mantém o texto e aponta o cursor para a URL', () => {
		const result = applyCommand('ver João', 'link', 4, 8);
		expect(result.text).toBe('ver [João](url)');
		expect([result.from, result.to]).toEqual([11, 14]);
		expect(result.text.slice(result.from, result.to)).toBe('url');
	});

	it('link sem seleção oferece o texto do rótulo', () => {
		const result = applyCommand('', 'link', 0, 0);
		expect(result.text).toBe('[text](url)');
		expect(result.text.slice(result.from, result.to)).toBe('text');
	});

	it('heading alterna o prefixo em todas as linhas do bloco', () => {
		const wrapped = applyCommand('a\nb\nc', 'heading', 0, 5);
		expect(wrapped.text).toBe('# a\n# b\n# c');
		const unwrapped = applyCommand(wrapped.text, 'heading', 0, wrapped.to);
		expect(unwrapped.text).toBe('a\nb\nc');
	});

	it('prefixos não duplicam linhas já formatadas', () => {
		expect(applyCommand('## a\nb', 'heading', 0, 6).text).toBe('## a\n# b');
		expect(applyCommand('a\nb', 'quote', 0, 3).text).toBe('> a\n> b');
		expect(applyCommand('a\nb', 'bulletList', 0, 3).text).toBe('- a\n- b');
		expect(applyCommand('a\nb', 'orderedList', 0, 3).text).toBe('1. a\n1. b');
	});

	it('listas desfazem o prefixo quando todas as linhas já têm marcador', () => {
		expect(applyCommand('> a\n> b', 'quote', 0, 7).text).toBe('a\nb');
		expect(applyCommand('- a\n- b', 'bulletList', 0, 7).text).toBe('a\nb');
		expect(applyCommand('1. a\n1. b', 'orderedList', 0, 8).text).toBe('a\nb');
	});

	it('formata apenas as linhas tocadas pela seleção', () => {
		const result = applyCommand('abc\ndef', 'bulletList', 5, 7);
		expect(result.text).toBe('abc\n- def');
		expect(result.from).toBe(4);
	});
});

describe('activeCommands', () => {
	it('reconhece negrito no cursor e na seleção', () => {
		expect(activeCommands('abc **x**', 6, 6).has('bold')).toBe(true);
		expect(activeCommands('abc **x**', 6, 7).has('bold')).toBe(true);
		expect(activeCommands('abc x', 4, 4).has('bold')).toBe(false);
	});

	it('não conta o asterisco do negrito como itálico', () => {
		expect(activeCommands('**x**', 2, 2).has('italic')).toBe(false);
	});

	it('reconhece prefixos de linha e links', () => {
		expect(activeCommands('# Título', 2, 2).has('heading')).toBe(true);
		expect(activeCommands('> citação', 2, 2).has('quote')).toBe(true);
		expect(activeCommands('- item', 2, 2).has('bulletList')).toBe(true);
		expect(activeCommands('1. item', 3, 3).has('orderedList')).toBe(true);
		expect(activeCommands('veja [João 3:16](url)', 8, 8).has('link')).toBe(true);
	});
});
