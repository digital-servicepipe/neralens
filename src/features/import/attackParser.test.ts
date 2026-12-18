import { describe, expect, it } from 'vitest';
import { parseAttackText } from './attackParser';
import { parseIndustryText } from './industryParser';

const header = 'client_name,sid_industry,hashed_sid,start_utc,end_utc,duration_minutes,peak_blocked_per_minute,blocked_in_attack,unique_ips,unique_countries,unique_subnets,attacks_in_period';

describe('attackParser', () => {
  it('parses attack rows and derives UTC date and hour', async () => {
    const result = await parseAttackText([
      header,
      'Банк Х,Банки,abc123,2026-09-01 14:03:00,2026-09-01 14:28:00,25,"1 200,5",48000,310,12,40,3',
    ].join('\n'));

    expect(result.rowCount).toBe(1);
    expect(result.rows[0]).toMatchObject({
      clientName: 'Банк Х',
      industry: 'Банки',
      hashedSid: 'abc123',
      startUtc: '2026-09-01T14:03:00.000Z',
      endUtc: '2026-09-01T14:28:00.000Z',
      date: '2026-09-01',
      hour: 14,
      durationMinutes: 25,
      peakBlockedPerMinute: 1200.5,
      blockedInAttack: 48000,
      uniqueIps: 310,
      attacksInPeriod: 3,
    });
  });

  it('accepts ISO timestamps with an explicit offset and converts them to UTC', async () => {
    const result = await parseAttackText([
      header,
      'Банк Х,Банки,abc123,2026-09-01T23:30:00+03:00,2026-09-02T00:10:00+03:00,40,10,100,5,1,2,1',
    ].join('\n'));

    expect(result.rows[0].startUtc).toBe('2026-09-01T20:30:00.000Z');
    expect(result.rows[0].date).toBe('2026-09-01');
  });

  it('falls back to hashed_sid when client_name is empty', async () => {
    const result = await parseAttackText([
      header,
      ',Банки,abc123,2026-09-01 14:03:00,2026-09-01 14:28:00,25,10,100,5,1,2,1',
    ].join('\n'));

    expect(result.rows[0].clientName).toBe('abc123');
  });

  it('rejects missing columns instead of inventing zeroes', async () => {
    await expect(parseAttackText([
      'client_name,sid_industry,hashed_sid,start_utc',
      'Банк Х,Банки,abc123,2026-09-01 14:03:00',
    ].join('\n'))).rejects.toThrow('Не хватает колонок: end_utc');
  });

  it('rejects an invalid number with the source row number', async () => {
    await expect(parseAttackText([
      header,
      'Банк Х,Банки,abc123,2026-09-01 14:03:00,2026-09-01 14:28:00,25,10,-5,5,1,2,1',
    ].join('\n'))).rejects.toThrow('Строка 2: blocked_in_attack должен быть неотрицательным числом.');
  });

  it('rejects an attack that ends before it starts', async () => {
    await expect(parseAttackText([
      header,
      'Банк Х,Банки,abc123,2026-09-01 14:28:00,2026-09-01 14:03:00,25,10,100,5,1,2,1',
    ].join('\n'))).rejects.toThrow('Строка 2: end_utc раньше start_utc.');
  });

  it('rejects an unreadable date with the column name', async () => {
    await expect(parseAttackText([
      header,
      'Банк Х,Банки,abc123,вчера,2026-09-01 14:03:00,25,10,100,5,1,2,1',
    ].join('\n'))).rejects.toThrow('Строка 2: некорректная дата начала «вчера» в start_utc.');
  });

  it('points an industry report to its own section', async () => {
    await expect(parseAttackText([
      'industry,date,all_trafic',
      'Banking,2026-07-01,1000',
    ].join('\n'))).rejects.toThrow('Загрузите его в разделе «Отрасли»');
  });

  it('points an attack file uploaded as an industry report to the attacks section', async () => {
    await expect(parseIndustryText([
      header,
      'Банк Х,Банки,abc123,2026-09-01 14:03:00,2026-09-01 14:28:00,25,10,100,5,1,2,1',
    ].join('\n'))).rejects.toThrow('Загрузите его в разделе «Атаки»');
  });
});
