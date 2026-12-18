import { describe, expect, it } from 'vitest';
import type { AttackRow } from '../../shared/types/domain';
import {
  buildAttackClientSummaries,
  buildAttackDailySeries,
  buildAttackDurationBuckets,
  buildAttackHourSeries,
  buildAttackIndustrySummaries,
  buildAttackTotals,
  filterAttackRows,
} from './attackSelectors';

function attack(overrides: Partial<AttackRow>): AttackRow {
  return {
    clientName: 'Банк А',
    industry: 'Банки',
    hashedSid: 'sid-a',
    startUtc: '2026-09-01T10:00:00.000Z',
    endUtc: '2026-09-01T10:30:00.000Z',
    date: '2026-09-01',
    hour: 10,
    durationMinutes: 30,
    peakBlockedPerMinute: 100,
    blockedInAttack: 1000,
    uniqueIps: 10,
    uniqueCountries: 2,
    uniqueSubnets: 4,
    attacksInPeriod: 2,
    ...overrides,
  };
}

const rows: AttackRow[] = [
  attack({}),
  attack({ startUtc: '2026-09-01T10:40:00.000Z', durationMinutes: 4, peakBlockedPerMinute: 300, blockedInAttack: 500, uniqueIps: 50 }),
  attack({ clientName: 'Магазин Б', industry: 'Ритейл', hashedSid: 'sid-b', date: '2026-09-02', hour: 3, durationMinutes: 200, peakBlockedPerMinute: 50, blockedInAttack: 4000, attacksInPeriod: 1 }),
];

describe('attackSelectors', () => {
  it('totals count attacks, blocked requests, companies and the peak', () => {
    expect(buildAttackTotals(rows)).toEqual({
      attacks: 3,
      blocked: 5500,
      clients: 2,
      industries: 2,
      averageDuration: (30 + 4 + 200) / 3,
      longestDuration: 200,
      maxPeak: 300,
    });
  });

  it('totals of an empty slice are zero, not NaN', () => {
    expect(buildAttackTotals([])).toMatchObject({ attacks: 0, blocked: 0, averageDuration: 0, maxPeak: 0 });
  });

  it('filters by date range and industry', () => {
    expect(filterAttackRows(rows, { dateFrom: '2026-09-02', dateTo: '', industries: [] })).toHaveLength(1);
    expect(filterAttackRows(rows, { dateFrom: '', dateTo: '2026-09-01', industries: ['Банки'] })).toHaveLength(2);
    expect(filterAttackRows(rows, { dateFrom: '', dateTo: '', industries: ['Ритейл'] })[0].clientName).toBe('Магазин Б');
  });

  it('builds a per-day series sorted by date', () => {
    expect(buildAttackDailySeries(rows)).toEqual([
      { date: '2026-09-01', label: '01.09', attacks: 2, blocked: 1500, peak: 300 },
      { date: '2026-09-02', label: '02.09', attacks: 1, blocked: 4000, peak: 50 },
    ]);
  });

  it('ranks industries and companies by blocked requests', () => {
    expect(buildAttackIndustrySummaries(rows).map((item) => item.industry)).toEqual(['Ритейл', 'Банки']);
    const clients = buildAttackClientSummaries(rows);
    expect(clients[0]).toMatchObject({ client: 'Магазин Б', blocked: 4000, attacks: 1 });
    expect(clients[1]).toMatchObject({ client: 'Банк А', blocked: 1500, attacks: 2, maxUniqueIps: 50, attacksInPeriod: 2 });
  });

  it('puts every attack into exactly one hour and one duration bucket', () => {
    const hours = buildAttackHourSeries(rows);
    expect(hours).toHaveLength(24);
    expect(hours[10].attacks).toBe(2);
    expect(hours[3].blocked).toBe(4000);

    const buckets = buildAttackDurationBuckets(rows);
    expect(buckets.reduce((sum, bucket) => sum + bucket.attacks, 0)).toBe(3);
    expect(buckets.find((bucket) => bucket.key === 'under5')?.attacks).toBe(1);
    expect(buckets.find((bucket) => bucket.key === 'm15to60')?.attacks).toBe(1);
    expect(buckets.find((bucket) => bucket.key === 'over3h')?.attacks).toBe(1);
    expect(buckets.reduce((sum, bucket) => sum + bucket.share, 0)).toBeCloseTo(100, 10);
  });
});
