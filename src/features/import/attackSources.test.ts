import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { classifyAttackColumns, parseAttackTables, readXlsxTables } from './attackSources';

describe('attackSources', () => {
  it('classifies attack, industry summary, and country tables', () => {
    expect(classifyAttackColumns(['client_name', 'sid_industry', 'hashed_sid', 'start_utc'])).toBe('attacks');
    expect(classifyAttackColumns(['sid_industry', 'uniq_clients', 'total_attacks'])).toBe('summary');
    expect(classifyAttackColumns(['country_code', 'total_blocked'])).toBe('countries');
    expect(classifyAttackColumns(['industry', 'all_trafic', 'bad_bots_percent'])).toBeNull();
  });

  it('reads multi-sheet XLSX workbooks and ignores non-attack sheets', async () => {
    const workbook = new ExcelJS.Workbook();
    const ddosData = workbook.addWorksheet('ddos_data');
    ddosData.addRow([
      'client_name', 'sid_industry', 'hashed_sid', 'start_utc', 'end_utc',
      'duration_minutes', 'peak_blocked_per_minute', 'blocked_in_attack',
      'unique_ips', 'unique_countries', 'unique_subnets', 'attacks_in_period',
    ]);
    ddosData.addRow([
      '1,5208E+19', 'Betting + Gambling + Lottery', '1,49111E+18',
      '13.11.2026 18:56', '13.11.2026 19:04', 8, 47871363, 183346018, 923783, 220, 74104, 7,
    ]);

    const ddosIndustry = workbook.addWorksheet('ddos_industry');
    ddosIndustry.addRow([
      'sid_industry', 'uniq_clients', 'total_attacks', 'avg_duration_minutes',
      'avg_attack_volume', 'largest_attack_volume', 'avg_unique_ips', 'avg_unique_countries', 'avg_unique_subnets',
    ]);
    ddosIndustry.addRow(['Retail + E-com + Marketplaces', 14, 1092, 4, 128727, 36194177, 958, 27, 246]);

    const ddosCountries = workbook.addWorksheet('ddos_countries');
    ddosCountries.addRow(['country_code', 'total_blocked']);
    ddosCountries.addRow(['RU', 1507386523]);
    ddosCountries.addRow(['CN', 343054042]);

    const totalSheet = workbook.addWorksheet('total');
    totalSheet.addRow(['all_trafic', 'bad_bots_percent']);
    totalSheet.addRow([3629700000000, 9.22]);

    const buffer = await workbook.xlsx.writeBuffer();
    const tables = await readXlsxTables(buffer as ArrayBuffer);
    const result = parseAttackTables(tables);

    expect(result.usedTables).toEqual(['ddos_data', 'ddos_industry', 'ddos_countries']);
    expect(result.skippedTables).toEqual(['total']);
    expect(result.attacks).toHaveLength(1);
    expect(result.attacks?.[0]).toMatchObject({
      industry: 'Betting + Gambling + Lottery',
      date: '2026-11-13',
      durationMinutes: 8,
      blockedInAttack: 183346018,
    });
    expect(result.industryStats).toHaveLength(1);
    expect(result.industryStats?.[0]).toMatchObject({
      industry: 'Retail + E-com + Marketplaces',
      uniqClients: 14,
      totalAttacks: 1092,
      largestAttackVolume: 36194177,
    });
    expect(result.countries).toEqual([
      { countryCode: 'RU', totalBlocked: 1507386523 },
      { countryCode: 'CN', totalBlocked: 343054042 },
    ]);
  });

  it('rejects an industry-only workbook with a hint to the Industries section', () => {
    expect(() => parseAttackTables([
      { name: 'industry', fields: ['industry', 'all_trafic'], records: [{ industry: 'Automotive', all_trafic: 100 }] },
    ])).toThrow('Загрузите его в разделе «Отрасли»');
  });
});
