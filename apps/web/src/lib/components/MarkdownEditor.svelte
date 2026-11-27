<script lang="ts">
	import { markdown } from '@codemirror/lang-markdown';
	import { redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
	import { oneDark } from '@codemirror/theme-one-dark';
	import { EditorSelection } from '@codemirror/state';
	import { keymap } from '@codemirror/view';
	import { EditorView, basicSetup } from 'codemirror';
	import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
	import {
		faBold,
		faCode,
		faHeading,
		faItalic,
		faLink,
		faList,
		faListOl,
		faQuoteRight,
		faRedo,
		faStrikethrough,
		faUndo
	} from '@fortawesome/free-solid-svg-icons';
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';
	import { livePreview, livePreviewTheme } from '$lib/editorLivePreview';
	import { activeCommands, applyCommand, type MarkdownCommand } from '$lib/editorCommands';

	let { value = $bindable('') }: { value: string } = $props();

	type ToolbarAction = MarkdownCommand | 'undo' | 'redo';
	type ToolbarButton = { action: ToolbarAction; icon: IconDefinition; label: string };

	const toolbar: ToolbarButton[] = [
		{ action: 'bold', icon: faBold, label: 'Negrito (Ctrl+B)' },
		{ action: 'italic', icon: faItalic, label: 'Itálico (Ctrl+I)' },
		{ action: 'strike', icon: faStrikethrough, label: 'Riscado (Ctrl+Shift+X)' },
		{ action: 'code', icon: faCode, label: 'Código inline (Ctrl+`)' },
		{ action: 'link', icon: faLink, label: 'Link (Ctrl+K)' },
		{ action: 'heading', icon: faHeading, label: 'Título' },
		{ action: 'quote', icon: faQuoteRight, label: 'Citação' },
		{ action: 'bulletList', icon: faList, label: 'Lista com marcadores' },
		{ action: 'orderedList', icon: faListOl, label: 'Lista numerada' },
		{ action: 'undo', icon: faUndo, label: 'Desfazer (Ctrl+Z)' },
		{ action: 'redo', icon: faRedo, label: 'Refazer (Ctrl+Shift+Z)' }
	];

	const shortcuts: { key: string; command: MarkdownCommand }[] = [
		{ key: 'Mod-b', command: 'bold' },
		{ key: 'Mod-i', command: 'italic' },
		{ key: 'Mod-Shift-x', command: 'strike' },
		{ key: 'Mod-`', command: 'code' },
		{ key: 'Mod-k', command: 'link' }
	];

	let host: HTMLDivElement;
	let view: EditorView | null = null;
	let active = $state<Set<MarkdownCommand>>(new Set());
	let canUndo = $state(false);
	let canRedo = $state(false);

	function syncToolbar(current: EditorView) {
		const { from, to } = current.state.selection.main;
		active = activeCommands(current.state.doc.toString(), from, to);
		canUndo = undoDepth(current.state) > 0;
		canRedo = redoDepth(current.state) > 0;
	}

	function runAction(action: ToolbarAction) {
		if (!view) return;
		if (action === 'undo' || action === 'redo') {
			(action === 'undo' ? undo : redo)(view);
		} else {
			const { from, to } = view.state.selection.main;
			const result = applyCommand(view.state.doc.toString(), action, from, to);
			view.dispatch({
				changes: { from: 0, to: view.state.doc.length, insert: result.text },
				selection: EditorSelection.range(result.from, result.to),
				scrollIntoView: true
			});
		}
		view.focus();
	}

	function isToggle(action: ToolbarAction): action is MarkdownCommand {
		return action !== 'undo' && action !== 'redo';
	}

	onMount(() => {
		view = new EditorView({
			parent: host,
			doc: value,
			extensions: [
				basicSetup,
				markdown(),
				oneDark,
				livePreview,
				livePreviewTheme,
				EditorView.lineWrapping,
				EditorView.contentAttributes.of({ 'aria-label': 'Texto da nota em Markdown' }),
				keymap.of(
					shortcuts.map(({ key, command }) => ({
						key,
						run: () => {
							runAction(command);
							return true;
						}
					}))
				),
				EditorView.theme({
					'&': { height: '100%', fontSize: '16px' },
					'.cm-scroller': {
						fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
						paddingBottom: 'calc(env(safe-area-inset-bottom) + 72px)'
					}
				}),
				EditorView.updateListener.of((update) => {
					if (update.docChanged) value = update.state.doc.toString();
					syncToolbar(update.view);
				})
			]
		});
		syncToolbar(view);
		return () => {
			view?.destroy();
			view = null;
		};
	});

	$effect(() => {
		const next = value;
		if (!view || next === view.state.doc.toString()) return;
		const cursor = Math.min(view.state.selection.main.head, next.length);
		view.dispatch({
			changes: { from: 0, to: view.state.doc.length, insert: next },
			selection: EditorSelection.cursor(cursor)
		});
	});
</script>

<div class="relative h-full min-h-0">
	<div bind:this={host} class="h-full min-h-0"></div>
	<div
		class="glass absolute left-1/2 z-50 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-full p-1 text-slate-100"
		style="bottom: calc(env(safe-area-inset-bottom) + 12px)"
		role="toolbar"
		aria-label="Formatação do texto"
	>
		{#each toolbar as item, index (item.action)}
			{#if index === 5 || index === 9}
				<span class="mx-0.5 h-5 w-px shrink-0 bg-white/15"></span>
			{/if}
			<button
				class={[
					'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base transition-colors hover:bg-white/10 disabled:opacity-40',
					isToggle(item.action) && active.has(item.action) ? 'bg-white/20 text-white' : 'text-slate-200'
				]}
				type="button"
				title={item.label}
				aria-label={item.label}
				aria-pressed={isToggle(item.action) ? active.has(item.action) : undefined}
				disabled={item.action === 'undo' ? !canUndo : item.action === 'redo' ? !canRedo : false}
				onmousedown={(event) => event.preventDefault()}
				onclick={() => runAction(item.action)}
			>
				<Icon icon={item.icon} />
			</button>
		{/each}
	</div>
</div>
