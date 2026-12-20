<script lang="ts">
	import { onMount } from 'svelte';
	import { faClock } from '@fortawesome/free-solid-svg-icons';
	import {
		clearTempoAlert,
		formatDuration,
		parseTempo,
		stepTempoAlert,
		stepTempoTarget,
		TEMPO_STEP_MS
	} from '$lib/tempo';
	import Icon from './Icon.svelte';

	let { markdown = $bindable('') }: { markdown: string } = $props();

	const PANEL_WIDTH = 240;

	let root: HTMLDivElement;
	let open = $state(false);
	let position = $state({ left: 0, top: 0 });

	const tempo = $derived(parseTempo(markdown));
	const target = $derived(tempo?.targetMs ?? null);
	const targetLabel = $derived(target === null ? '—' : formatDuration(target));
	const alert = $derived(tempo?.alertMs ?? null);
	const alertLabel = $derived(alert === null ? '—' : formatDuration(alert));
	const stepLabel = $derived(formatDuration(TEMPO_STEP_MS));
	const targetAtMin = $derived(target !== null && target <= TEMPO_STEP_MS);
	const alertAtMax = $derived(alert !== null && target !== null && alert >= target);

	function stepTarget(delta: number) {
		markdown = stepTempoTarget(markdown, delta);
	}

	function stepAlert(delta: number) {
		markdown = stepTempoAlert(markdown, delta);
	}

	function clear() {
		markdown = clearTempoAlert(markdown);
	}

	function place() {
		if (!root) return;
		const rect = root.getBoundingClientRect();
		position = {
			left: Math.max(8, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - 8)),
			top: rect.bottom + 8
		};
	}

	function toggle() {
		if (!open) place();
		open = !open;
	}

	function onPointerDown(event: PointerEvent) {
		if (open && !root?.contains(event.target as Node)) open = false;
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') open = false;
	}

	function onViewportChange() {
		if (open) place();
	}

	onMount(() => {
		window.addEventListener('pointerdown', onPointerDown);
		window.addEventListener('keydown', onKeydown);
		window.addEventListener('resize', onViewportChange);
		window.addEventListener('scroll', onViewportChange, true);
		return () => {
			window.removeEventListener('pointerdown', onPointerDown);
			window.removeEventListener('keydown', onKeydown);
			window.removeEventListener('resize', onViewportChange);
			window.removeEventListener('scroll', onViewportChange, true);
		};
	});
</script>

<div class="relative shrink-0" bind:this={root}>
	<button
		class="glass flex h-10 items-center gap-1.5 rounded-full px-3 text-sm text-slate-100 transition-colors hover:bg-white/10"
		type="button"
		title="Tempo: {targetLabel}. Alarme: {alertLabel}. Ajustar"
		aria-label="Tempo: {targetLabel}. Alarme: {alertLabel}. Ajustar"
		aria-haspopup="true"
		aria-expanded={open}
		onclick={toggle}
	>
		<Icon icon={faClock} />
		<span class="text-[11px] uppercase tracking-wide text-slate-400">T</span>
		<span class="tabular-nums">{targetLabel}</span>
		<span class="text-slate-600">·</span>
		<span class="text-[11px] uppercase tracking-wide text-slate-400">A</span>
		<span class="tabular-nums">{alertLabel}</span>
	</button>

	{#if open}
		<div
			class="glass fixed z-50 w-60 rounded-xl p-3 text-slate-100"
			style="left: {position.left}px; top: {position.top}px"
			role="group"
			aria-label="Ajustar tempo e alarme"
		>
			<div class="flex items-center justify-between">
				<span class="text-sm font-medium text-slate-300">Tempo</span>
				<span class="font-mono text-base tabular-nums" aria-live="polite">{targetLabel}</span>
			</div>
			<div class="mt-1 flex items-center justify-between gap-2">
				<button
					class="h-10 w-10 shrink-0 rounded-full text-lg hover:bg-white/10 disabled:opacity-40"
					type="button"
					aria-label="Diminuir tempo em {stepLabel}"
					disabled={targetAtMin}
					onclick={() => stepTarget(-TEMPO_STEP_MS)}
				>
					−
				</button>
				<span class="text-[11px] text-slate-500">{stepLabel} por passo</span>
				<button
					class="h-10 w-10 shrink-0 rounded-full text-lg hover:bg-white/10 disabled:opacity-40"
					type="button"
					aria-label="Aumentar tempo em {stepLabel}"
					onclick={() => stepTarget(TEMPO_STEP_MS)}
				>
					+
				</button>
			</div>

			<div class="my-3 h-px bg-white/10"></div>

			<div class="flex items-center justify-between">
				<span class="text-sm font-medium text-slate-300">Alarme</span>
				<span class="font-mono text-base tabular-nums" aria-live="polite">{alertLabel}</span>
			</div>
			<div class="mt-1 flex items-center justify-between gap-2">
				<button
					class="h-10 w-10 shrink-0 rounded-full text-lg hover:bg-white/10 disabled:opacity-40"
					type="button"
					aria-label="Diminuir alarme em {stepLabel}"
					disabled={alert === null || alert <= 0}
					onclick={() => stepAlert(-TEMPO_STEP_MS)}
				>
					−
				</button>
				<span class="text-[11px] text-slate-500">{stepLabel} por passo</span>
				<button
					class="h-10 w-10 shrink-0 rounded-full text-lg hover:bg-white/10 disabled:opacity-40"
					type="button"
					aria-label="Aumentar alarme em {stepLabel}"
					disabled={alertAtMax}
					onclick={() => stepAlert(TEMPO_STEP_MS)}
				>
					+
				</button>
			</div>

			<button
				class="mt-3 w-full rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-white/10 disabled:opacity-40"
				type="button"
				disabled={alert === null}
				onclick={clear}
			>
				Remover alarme
			</button>
		</div>
	{/if}
</div>
