import { describe, expect, it } from 'vitest';
import { parseCitations } from './citations';
import {
	clearTempoAlert,
	clockState,
	formatDuration,
	parseDuration,
	parseTempo,
	setTempo,
	setTempoAlert,
	stepTempoAlert,
	stepTempoTarget,
	stripTempo
} from './tempo';
import { formatClock } from './timer';

const MIN = 60_000;

describe('parseTempo', () => {
	it('lê alvo e alerta', () => {
		expect(parseTempo('[[tempo 15m alerta 2m]]\n# A')).toEqual({ targetMs: 15 * MIN, alertMs: 2 * MIN });
	});

	it('aceita horas, segundos, min e espaços', () => {
		expect(parseTempo('[[ tempo  1h 30m ]]')).toEqual({ targetMs: 90 * MIN, alertMs: null });
		expect(parseTempo('[[Tempo 90s Alerta 0s]]')).toEqual({ targetMs: 90_000, alertMs: 0 });
		expect(parseTempo('[[tempo 15min alerta 30s]]')).toEqual({ targetMs: 15 * MIN, alertMs: 30_000 });
	});

	it('usa a primeira diretiva válida e ignora cerca', () => {
		const markdown = '```\n[[tempo 15m alerta 2m]]\n```\n[[tempo 10m alerta 1m]]\n[[tempo 20m]]';
		expect(parseTempo(markdown)).toEqual({ targetMs: 10 * MIN, alertMs: MIN });
	});

	it('rejeita duração ausente, zero no alvo e linha inválida', () => {
		expect(parseTempo('[[tempo]]')).toBeNull();
		expect(parseTempo('[[tempo 0m alerta 1m]]')).toBeNull();
		expect(parseTempo('[[tempo 15]]')).toBeNull();
		expect(parseTempo('[[tempo 15m alerta]]')).toBeNull();
		expect(parseTempo('[[tempo 15m alerta 2m extra]]')).toBeNull();
	});
});

describe('stripTempo', () => {
	it('tira a diretiva da leitura e preserva o resto', () => {
		const markdown = '[[tempo 15m alerta 2m]]\n\n# A graça\nJoão 3:16';
		expect(stripTempo(markdown)).toBe('\n# A graça\nJoão 3:16');
		expect(parseCitations(markdown).map((c) => c.abbrev)).toEqual(['jo']);
		expect(parseCitations('[[tempo 15m alerta 2m]]')).toEqual([]);
	});

	it('não mexe em diretiva dentro de cerca nem em linha inválida', () => {
		expect(stripTempo('```\n[[tempo 15m]]\n```\n[[tempo 15]]')).toBe('```\n[[tempo 15m]]\n```\n[[tempo 15]]');
	});
});

describe('formatDuration', () => {
	it('gera durações que o próprio parser entende', () => {
		expect(formatDuration(0)).toBe('0s');
		expect(formatDuration(30_000)).toBe('30s');
		expect(formatDuration(2 * MIN)).toBe('2min');
		expect(formatDuration(90 * MIN)).toBe('1h30min');
		expect(parseDuration(formatDuration(95 * MIN))).toBe(95 * MIN);
	});
});

describe('setTempoAlert', () => {
	it('ajusta o alerta preservando o alvo e a marcação no markdown', () => {
		const markdown = 'intro\n\n[[tempo 15m alerta 2m]]\n\n# A';
		const updated = setTempoAlert(markdown, 30_000);
		expect(updated).toBe('intro\n\n[[tempo 15min alerta 30s]]\n\n# A');
		expect(parseTempo(updated)).toEqual({ targetMs: 15 * MIN, alertMs: 30_000 });
	});

	it('cria a diretiva quando não existe e não apaga nada ao remover sem diretiva', () => {
		expect(setTempoAlert('# A', 60_000)).toBe(`[[tempo 15min alerta 1min]]\n\n# A`);
		expect(setTempoAlert('# A', null)).toBe('# A');
	});

	it('remove só o alerta e mantém o tempo', () => {
		expect(setTempoAlert('[[tempo 10m alerta 1m]]', null)).toBe('[[tempo 10min]]');
	});
});

describe('stepTempoTarget', () => {
	it('ajusta o tempo alvo preservando o alerta dentro do limite', () => {
		expect(stepTempoTarget('[[tempo 15min alerta 2min]]', 30_000)).toBe('[[tempo 15min30s alerta 2min]]');
		expect(stepTempoTarget('[[tempo 1min alerta 30s]]', -30_000)).toBe('[[tempo 30s alerta 30s]]');
		expect(stepTempoTarget('[[tempo 30s alerta 30s]]', -30_000)).toBe('[[tempo 30s alerta 30s]]');
	});

	it('cria apenas a diretiva de tempo quando ainda não existe', () => {
		expect(stepTempoTarget('# A', 30_000)).toBe('[[tempo 30s]]\n\n# A');
		expect(stepTempoTarget('# A', -30_000)).toBe('# A');
	});

	it('reduz o alerta se o novo tempo alvo ficar menor', () => {
		expect(stepTempoTarget('[[tempo 2min alerta 1min]]', -90_000)).toBe('[[tempo 30s alerta 30s]]');
	});
});

describe('setTempo', () => {
	it('define tempo e alarme de uma vez sem perder o resto do markdown', () => {
		expect(setTempo('intro\n[[tempo 5min]]', 10 * MIN, 2 * MIN)).toBe('intro\n[[tempo 10min alerta 2min]]');
		expect(setTempo('', 90_000, 30_000)).toBe('[[tempo 1min30s alerta 30s]]');
		expect(setTempo('# A', 0, 30_000)).toBe('# A');
	});
});

describe('stepTempoAlert', () => {
	it('aumenta em passos e limita ao tempo alvo', () => {
		expect(stepTempoAlert('[[tempo 2min]]', 30_000)).toBe('[[tempo 2min alerta 30s]]');
		expect(stepTempoAlert('[[tempo 1min alerta 30s]]', 30_000)).toBe('[[tempo 1min alerta 1min]]');
		expect(stepTempoAlert('[[tempo 1min alerta 1min]]', 30_000)).toBe('[[tempo 1min alerta 1min]]');
	});

	it('não cria diretiva ao diminuir sem alerta e nunca passa de zero', () => {
		expect(stepTempoAlert('# A', -30_000)).toBe('# A');
		expect(stepTempoAlert('[[tempo 2min alerta 30s]]', -30_000)).toBe('[[tempo 2min alerta 0s]]');
		expect(stepTempoAlert('[[tempo 2min alerta 0s]]', -30_000)).toBe('[[tempo 2min alerta 0s]]');
	});

	it('clearTempoAlert remove apenas o alerta', () => {
		expect(clearTempoAlert('[[tempo 15m alerta 2m]]')).toBe('[[tempo 15min]]');
		expect(clearTempoAlert('[[tempo 15m]]')).toBe('[[tempo 15m]]');
	});
});

describe('clockState', () => {
	const tempo = { targetMs: 15 * MIN, alertMs: 2 * MIN };

	it('sem diretiva conta para a frente', () => {
		expect(clockState(5000, null)).toEqual({ displayMs: 5000, alerting: false });
	});

	it('conta para trás e alerta no restante', () => {
		expect(clockState(0, tempo)).toEqual({ displayMs: 15 * MIN, alerting: false });
		expect(clockState(13 * MIN, tempo)).toEqual({ displayMs: 2 * MIN, alerting: true });
		expect(clockState(15 * MIN + 1000, tempo).displayMs).toBe(-1000);
		expect(clockState(15 * MIN + 1000, tempo).alerting).toBe(true);
	});

	it('sem alerta não muda a cor, mesmo depois do zero', () => {
		expect(clockState(20 * MIN, { targetMs: 15 * MIN, alertMs: null })).toEqual({
			displayMs: -5 * MIN,
			alerting: false
		});
	});
});

describe('formatClock', () => {
	it('mostra o sinal negativo no segundo cheio', () => {
		expect(formatClock(0)).toBe('00:00');
		expect(formatClock(90_000)).toBe('01:30');
		expect(formatClock(-999)).toBe('00:00');
		expect(formatClock(-1000)).toBe('-00:01');
		expect(formatClock(-3_661_000)).toBe('-1:01:01');
	});
});
