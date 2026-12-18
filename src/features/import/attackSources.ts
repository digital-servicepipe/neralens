import Papa from 'papaparse';
import type { CellValue } from 'exceljs';
import type { AttackCountryRow, AttackIndustryStat, AttackRow } from '../../shared/types/domain';
import { parseAttackRecords } from './attackParser';

type Record_ = Record<string, unknown>;

export interface AttackTable {
  name: string;
  fields: string[];
  records: Record_[];
}

export type AttackTableKind = 'attacks' | 'summary' | 'countries';

export interface AttackSourceResult {
  attacks: AttackRow[] | null;
  industryStats: AttackIndustryStat[] | null;
  countries: AttackCountryRow[] | null;
  rowCount: number;
  usedTables: string[];
  skippedTables: string[];
}

const summaryColumns = {
  industry: 'sid_industry',
  uniqClients: 'uniq_clients',
  totalAttacks: 'total_attacks',
  avgDurationMinutes: 'avg_duration_minutes',
  avgAttackVolume: 'avg_attack_volume',
  largestAttackVolume: 'largest_attack_volume',
  avgUniqueIps: 'avg_unique_ips',
  avgUniqueCountries: 'avg_unique_countries',
  avgUniqueSubnets: 'avg_unique_subnets',
} as const satisfies Record<keyof AttackIndustryStat, string>;

function normalizeColumnName(column: unknown): string {
  return String(column ?? '').trim().replace(/^\uFEFF/, '').toLowerCase();
}

export function classifyAttackColumns(columns: string[]): AttackTableKind | null {
  const set = new Set(columns.map(normalizeColumnName));
  if (set.has('hashed_sid') && set.has('start_utc')) return 'attacks';
  if (set.has('sid_industry') && set.has('uniq_clients') && set.has('total_attacks')) return 'summary';
  if (set.has('country_code') && set.has('total_blocked')) return 'countries';
  return null;
}

function numberValue(value: unknown): number {
  if (typeof value === 'number') return value;
  const normalized = String(value ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized) return Number.NaN;
  return Number(normalized);
}

function nonNegative(record: Record_, column: string, rowNumber: number): number {
  const value = numberValue(record[column]);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Строка ${rowNumber}: ${column} должен быть неотрицательным числом.`);
  }
  return value;
}

function requireColumns(fields: string[], required: readonly string[], what: string): void {
  const missing = required.filter((column) => !fields.includes(column));
  if (missing.length) {
    throw new Error(`Файл загружен, но структура не подходит для ${what}. Не хватает колонок: ${missing.join(', ')}.`);
  }
}

export function parseIndustryStatRecords(fields: string[], records: Record_[]): AttackIndustryStat[] {
  requireColumns(fields, Object.values(summaryColumns), 'сводки по отраслям');
  return records.map((record, index) => {
    const rowNumber = index + 2;
    const industry = String(record[summaryColumns.industry] ?? '').trim();
    if (!industry) throw new Error(`Строка ${rowNumber}: не указана отрасль (sid_industry).`);
    return {
      industry,
      uniqClients: nonNegative(record, summaryColumns.uniqClients, rowNumber),
      totalAttacks: nonNegative(record, summaryColumns.totalAttacks, rowNumber),
      avgDurationMinutes: nonNegative(record, summaryColumns.avgDurationMinutes, rowNumber),
      avgAttackVolume: nonNegative(record, summaryColumns.avgAttackVolume, rowNumber),
      largestAttackVolume: nonNegative(record, summaryColumns.largestAttackVolume, rowNumber),
      avgUniqueIps: nonNegative(record, summaryColumns.avgUniqueIps, rowNumber),
      avgUniqueCountries: nonNegative(record, summaryColumns.avgUniqueCountries, rowNumber),
      avgUniqueSubnets: nonNegative(record, summaryColumns.avgUniqueSubnets, rowNumber),
    };
  });
}

export function parseCountryRecords(fields: string[], records: Record_[]): AttackCountryRow[] {
  requireColumns(fields, ['country_code', 'total_blocked'], 'списка стран');
  return records.map((record, index) => {
    const rowNumber = index + 2;
    const countryCode = String(record.country_code ?? '').trim().toUpperCase();
    if (!countryCode) throw new Error(`Строка ${rowNumber}: не указан код страны (country_code).`);
    return { countryCode, totalBlocked: nonNegative(record, 'total_blocked', rowNumber) };
  });
}

function withSheetName<T>(table: AttackTable, build: () => T): T {
  try {
    return build();
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Не удалось прочитать данные.';
    throw new Error(table.name ? `Лист «${table.name}»: ${message}` : message);
  }
}

export function parseAttackTables(tables: AttackTable[]): AttackSourceResult {
  const result: AttackSourceResult = { attacks: null, industryStats: null, countries: null, rowCount: 0, usedTables: [], skippedTables: [] };
  for (const table of tables) {
    const kind = classifyAttackColumns(table.fields);
    if (!kind) {
      result.skippedTables.push(table.name);
      continue;
    }
    if (!table.records.length) {
      result.skippedTables.push(table.name);
      continue;
    }
    if (kind === 'attacks') {
      const parsed = withSheetName(table, () => parseAttackRecords(table.fields, table.records));
      result.attacks = [...(result.attacks ?? []), ...parsed.rows];
      result.rowCount += parsed.rowCount;
    } else if (kind === 'summary') {
      const parsed = withSheetName(table, () => parseIndustryStatRecords(table.fields, table.records));
      result.industryStats = [...(result.industryStats ?? []), ...parsed];
      result.rowCount += parsed.length;
    } else {
      const parsed = withSheetName(table, () => parseCountryRecords(table.fields, table.records));
      result.countries = [...(result.countries ?? []), ...parsed];
      result.rowCount += parsed.length;
    }
    result.usedTables.push(table.name);
  }
  if (!result.usedTables.length) {
    if (tables.some((table) => table.fields.includes('all_trafic') && table.fields.includes('industry'))) {
      throw new Error('Это отраслевой отчёт, а не файл с атаками. Загрузите его в разделе «Отрасли».');
    }
    throw new Error('Файл загружен, но данных об атаках в нём нет. Нужны таблицы с колонками hashed_sid и start_utc (атаки), sid_industry и uniq_clients (сводка по отраслям) или country_code и total_blocked (страны).');
  }
  return result;
}

function csvToTable(name: string, text: string): AttackTable {
  const parsed = Papa.parse<Record_>(text, { header: true, skipEmptyLines: 'greedy', transformHeader: normalizeColumnName });
  if (parsed.errors.length) {
    throw new Error('Не удалось распознать CSV/TSV с атаками. Проверьте заголовки колонок и разделитель.');
  }
  return { name, fields: parsed.meta.fields ?? [], records: parsed.data };
}

function formatUtc(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

function cellValue(value: CellValue): unknown {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return formatUtc(value);
  if (typeof value === 'object') {
    if ('result' in value) return cellValue(value.result as CellValue);
    if ('richText' in value) return value.richText.map((part) => part.text).join('');
    if ('text' in value) return String(value.text);
    return '';
  }
  return value;
}

export async function readXlsxTables(buffer: ArrayBuffer): Promise<AttackTable[]> {
  const module = await import('exceljs');
  const ExcelJS = (module as unknown as { default?: typeof module }).default ?? module;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  return workbook.worksheets.map((sheet) => {
    const fields: string[] = [];
    const records: Record_[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const values = row.values as CellValue[];
      if (rowNumber === 1) {
        for (let column = 1; column < values.length; column += 1) fields[column] = normalizeColumnName(cellValue(values[column]));
        return;
      }
      const record: Record_ = {};
      let filled = false;
      for (let column = 1; column < fields.length; column += 1) {
        const name = fields[column];
        if (!name) continue;
        const value = cellValue(values[column]);
        record[name] = value;
        if (value !== '') filled = true;
      }
      if (filled) records.push(record);
    });
    return { name: sheet.name, fields: fields.filter(Boolean), records };
  });
}

export async function looksLikeAttackFile(file: File): Promise<boolean> {
  if (/\.xlsx?$/i.test(file.name)) return false;
  const head = await file.slice(0, 4096).text();
  return classifyAttackColumns((head.split(/\r?\n/, 1)[0] ?? '').split(/[,;\t]/)) !== null;
}

export async function parseAttackSources(file: File): Promise<AttackSourceResult> {
  if (/\.xls$/i.test(file.name)) {
    throw new Error('Старый формат XLS не читается. Сохраните книгу как XLSX или CSV.');
  }
  const tables = /\.xlsx$/i.test(file.name)
    ? await readXlsxTables(await file.arrayBuffer())
    : [csvToTable(file.name, await file.text())];
  return parseAttackTables(tables);
}
