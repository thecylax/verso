import { fencedLineFlags } from './markdown';

export type Tempo = {
	targetMs: number;
	alertMs: number | null;
};

const TEMPO_LINE = /^ {0,3}\[\[\s*tempo\s+(.+?)\s*\]\]\s*$/i;
const DURATION = /^(?:(\d+)h)?(?:(\d+)min|(\d+)m)?(?:(\d+)s)?$/i;

export const TEMPO_STEP_MS = 30_000;
const DEFAULT_TARGET_MS = 15 * 60 * 1000;

/** `15m`, `90s`, `1h30m` ou `1h 30m`. Texto que não é duração devolve null. Zero é duração. */
export function parseDuration(raw: string): number | null {
	const text = raw.replace(/\s+/g, '');
	if (!text) return null;
	const match = DURATION.exec(text);
	if (!match) return null;
	const hours = Number(match[1] ?? 0);
	const minutes = Number(match[2] ?? match[3] ?? 0);
	const seconds = Number(match[4] ?? 0);
	return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

export function formatDuration(ms: number): string {
	const total = Math.max(0, Math.round(ms / 1000));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = total % 60;
	const parts: string[] = [];
	if (hours) parts.push(`${hours}h`);
	if (minutes) parts.push(`${minutes}min`);
	if (seconds || parts.length === 0) parts.push(`${seconds}s`);
	return parts.join('');
}

function serializeTempo(targetMs: number, alertMs: number | null): string {
	const target = formatDuration(targetMs);
	return alertMs === null ? `[[tempo ${target}]]` : `[[tempo ${target} alerta ${formatDuration(alertMs)}]]`;
}

export function setTempo(markdown: string, targetMs: number | null, alertMs: number | null): string {
	if (targetMs !== null && (!Number.isFinite(targetMs) || targetMs <= 0)) return markdown;
	const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
	const lines = markdown.split(/\r?\n/);
	const flags = fencedLineFlags(lines);
	for (let i = 0; i < lines.length; i++) {
		if (flags[i]) continue;
		const tempo = tempoFromLine(lines[i]);
		if (!tempo) continue;
		const indent = /^ {0,3}/.exec(lines[i])?.[0] ?? '';
		lines[i] = indent + serializeTempo(targetMs ?? tempo.targetMs, alertMs);
		return lines.join(eol);
	}
	if (targetMs === null && alertMs === null) return markdown;
	const directive = serializeTempo(targetMs ?? DEFAULT_TARGET_MS, alertMs);
	return markdown ? `${directive}${eol}${eol}${markdown}` : directive;
}

export function setTempoAlert(markdown: string, alertMs: number | null): string {
	return setTempo(markdown, null, alertMs);
}

export function stepTempoTarget(markdown: string, deltaMs: number): string {
	const tempo = parseTempo(markdown);
	if (!tempo && deltaMs <= 0) return markdown;
	const target = Math.max(TEMPO_STEP_MS, (tempo?.targetMs ?? 0) + deltaMs);
	const alert = tempo && tempo.alertMs !== null ? Math.min(tempo.alertMs, target) : null;
	return setTempo(markdown, target, alert);
}

export function stepTempoAlert(markdown: string, deltaMs: number): string {
	const tempo = parseTempo(markdown);
	if (!tempo && deltaMs <= 0) return markdown;
	if (tempo?.alertMs === null && deltaMs <= 0) return markdown;
	const targetMs = tempo?.targetMs ?? null;
	const current = tempo?.alertMs ?? 0;
	return setTempo(markdown, targetMs, Math.max(0, Math.min(targetMs ?? DEFAULT_TARGET_MS, current + deltaMs)));
}

export function clearTempoAlert(markdown: string): string {
	const tempo = parseTempo(markdown);
	if (!tempo || tempo.alertMs === null) return markdown;
	return setTempo(markdown, null, null);
}

function tempoFromLine(line: string): Tempo | null {
	const match = TEMPO_LINE.exec(line.replace(/\r$/, ''));
	if (!match) return null;
	const parts = match[1].split(/\s+alerta\s+/i);
	if (parts.length > 2) return null;
	const targetMs = parseDuration(parts[0]);
	if (targetMs === null || targetMs <= 0) return null;
	if (parts.length === 1) return { targetMs, alertMs: null };
	const alertMs = parseDuration(parts[1]);
	if (alertMs === null) return null;
	return { targetMs, alertMs };
}

/** Primeira diretiva válida fora de cerca. As demais são ignoradas. */
export function parseTempo(markdown: string): Tempo | null {
	const lines = markdown.split('\n');
	const flags = fencedLineFlags(lines);
	for (let i = 0; i < lines.length; i++) {
		if (flags[i]) continue;
		const tempo = tempoFromLine(lines[i]);
		if (tempo) return tempo;
	}
	return null;
}

/** Remove as diretivas válidas, para que não apareçam na leitura. */
export function stripTempo(markdown: string): string {
	const lines = markdown.split('\n');
	const flags = fencedLineFlags(lines);
	return lines.filter((line, i) => flags[i] || tempoFromLine(line) === null).join('\n');
}

export function clockState(elapsedMs: number, tempo: Tempo | null): { displayMs: number; alerting: boolean } {
	if (!tempo) return { displayMs: elapsedMs, alerting: false };
	const displayMs = tempo.targetMs - elapsedMs;
	return {
		displayMs,
		alerting: tempo.alertMs !== null && displayMs <= tempo.alertMs
	};
}
