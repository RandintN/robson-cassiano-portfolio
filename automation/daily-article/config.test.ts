import { describe, expect, it } from 'bun:test';
import { dateInTimezone, todayInTimezone } from './config.ts';

describe('date helpers', () => {
  it('calcula janela passada coerente no fuso de São Paulo', () => {
    const now = new Date('2026-12-24T15:00:00Z');
    const today = todayInTimezone('America/Sao_Paulo', now);
    const start = dateInTimezone('America/Sao_Paulo', 27, now);
    expect(today).toBe('2026-12-24');
    expect(start).toBe('2026-11-27');
    expect(start <= today).toBe(true);
  });

  it('respeita a virada de dia no fuso de São Paulo', () => {
    const now = new Date('2026-12-24T01:30:00Z');
    expect(todayInTimezone('America/Sao_Paulo', now)).toBe('2026-12-23');
  });
});
