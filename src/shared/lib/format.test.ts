import { describe, expect, it } from 'vitest';
import { formatDurationMinutes, formatPercent, formatPercentValue, pluralAttacks } from './format';

describe('percentage formatting', () => {
  it('keeps the standard two-decimal display for regular percentages', () => {
    expect(formatPercent(70.454)).toBe('70,45%');
  });

  it('never turns a small non-zero percentage into zero', () => {
    expect(formatPercent(0.004)).toBe('0,004%');
    expect(formatPercent(0.004567)).toBe('0,00457%');
    expect(formatPercentValue(-0.00042)).toBe('-0,00042');
  });

  it('shows an actual zero as zero', () => {
    expect(formatPercent(0)).toBe('0%');
  });
});

describe('attack formatting', () => {
  it('formats durations without losing short attacks', () => {
    expect(formatDurationMinutes(0)).toBe('0 мин');
    expect(formatDurationMinutes(0.3)).toBe('меньше минуты');
    expect(formatDurationMinutes(25)).toBe('25 мин');
    expect(formatDurationMinutes(60)).toBe('1 ч');
    expect(formatDurationMinutes(135)).toBe('2 ч 15 мин');
  });

  it('declines the word «атака» next to a number', () => {
    expect(pluralAttacks(1)).toBe('атака');
    expect(pluralAttacks(3)).toBe('атаки');
    expect(pluralAttacks(11)).toBe('атак');
    expect(pluralAttacks(21)).toBe('атака');
  });
});
