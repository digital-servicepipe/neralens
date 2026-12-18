import Papa from 'papaparse';
import type { AttackRow, ParsedAttackResult } from '../../shared/types/domain';

type CsvRecord = Record<string, unknown>;

const columnAliases: Record<string, keyof AttackRow> = {
  client_name: 'clientName',
  sid_industry: 'industry',
  hashed_sid: 'hashedSid',
  start_utc: 'startUtc',
  end_utc: 'endUtc',
  duration_minutes: 'durationMinutes',
  peak_blocked_per_minute: 'peakBlockedPerMinute',
  blocked_in_attack: 'blockedInAttack',
  unique_ips: 'uniqueIps',
  unique_countries: 'uniqueCountries',
  unique_subnets: 'uniqueSubnets',
  attacks_in_period: 'attacksInPeriod',
};

const requiredColumns = [
  'clientName', 'industry', 'hashedSid', 'startUtc', 'endUtc', 'durationMinutes', 'peakBlockedPerMinute',
  'blockedInAttack', 'uniqueIps', 'uniqueCountries', 'uniqueSubnets', 'attacksInPeriod',
] as const satisfies readonly (keyof AttackRow)[];

const numericColumns = [
  'durationMinutes', 'peakBlockedPerMinute', 'blockedInAttack', 'uniqueIps', 'uniqueCountries', 'uniqueSubnets', 'attacksInPeriod',
] as const satisfies readonly (keyof AttackRow)[];

function normalizeColumnName(column: string): string {
  return column.trim().replace(/^\uFEFF/, '').toLowerCase();
}

function sourceName(key: keyof AttackRow): string {
  return Object.entries(columnAliases).find(([, target]) => target === key)?.[0] ?? key;
}

function numberValue(value: unknown): number {
  if (typeof value === 'number') return value;
  const normalized = String(value ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized) return Number.NaN;
  return Number(normalized);
}

function stringValue(value: unknown): string {
  return String(value ?? '').trim();
}

function parseUtc(value: unknown): Date | null {
  const raw = stringValue(value);
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|UTC|[+-]\d{2}:?\d{2})?$/i);
  const ru = raw.match(/^(\d{2})[./](\d{2})[./](\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  const parts = iso
    ? { year: iso[1], month: iso[2], day: iso[3], hour: iso[4], minute: iso[5], second: iso[6], zone: iso[7] }
    : ru
      ? { year: ru[3], month: ru[2], day: ru[1], hour: ru[4], minute: ru[5], second: ru[6], zone: undefined }
      : null;
  if (!parts) return null;

  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour ?? 0);
  const minute = Number(parts.minute ?? 0);
  const second = Number(parts.second ?? 0);
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const offset = parts.zone?.match(/^([+-])(\d{2}):?(\d{2})$/);
  if (offset) {
    const minutes = (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === '-' ? -1 : 1);
    date.setUTCMinutes(date.getUTCMinutes() - minutes);
  }
  return date;
}

function toAttackRow(record: CsvRecord, rowNumber: number): AttackRow {
  const normalized = Object.fromEntries(
    Object.entries(record).map(([key, value]) => [columnAliases[normalizeColumnName(key)] ?? normalizeColumnName(key), value]),
  ) as Record<keyof AttackRow, unknown>;

  const industry = stringValue(normalized.industry);
  if (!industry) throw new Error(`Строка ${rowNumber}: не указана отрасль (sid_industry).`);
  const hashedSid = stringValue(normalized.hashedSid);
  const clientName = stringValue(normalized.clientName) || hashedSid;
  if (!clientName) throw new Error(`Строка ${rowNumber}: не указана компания (client_name или hashed_sid).`);

  const start = parseUtc(normalized.startUtc);
  if (!start) throw new Error(`Строка ${rowNumber}: некорректная дата начала «${stringValue(normalized.startUtc)}» в start_utc.`);
  const end = parseUtc(normalized.endUtc);
  if (!end) throw new Error(`Строка ${rowNumber}: некорректная дата конца «${stringValue(normalized.endUtc)}» в end_utc.`);
  if (end.getTime() < start.getTime()) throw new Error(`Строка ${rowNumber}: end_utc раньше start_utc.`);

  const numbers = Object.fromEntries(numericColumns.map((key) => {
    const value = numberValue(normalized[key]);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`Строка ${rowNumber}: ${sourceName(key)} должен быть неотрицательным числом.`);
    }
    return [key, value];
  })) as Record<(typeof numericColumns)[number], number>;

  return {
    clientName,
    industry,
    hashedSid,
    startUtc: start.toISOString(),
    endUtc: end.toISOString(),
    date: start.toISOString().slice(0, 10),
    hour: start.getUTCHours(),
    ...numbers,
  };
}

function validate(fields: string[], records: CsvRecord[]): void {
  const canonicalFields: string[] = fields.map((field) => columnAliases[normalizeColumnName(field)] ?? normalizeColumnName(field));
  if (!canonicalFields.length || !records.length) {
    throw new Error('Файл пустой или в нём нет строк с атаками.');
  }
  const missing = requiredColumns.filter((column) => !canonicalFields.includes(column));
  if (!missing.length) return;
  if (canonicalFields.includes('all_trafic') && canonicalFields.includes('industry')) {
    throw new Error('Это отраслевой отчёт, а не файл с атаками. Загрузите его в разделе «Отрасли».');
  }
  throw new Error(`Файл загружен, но структура не подходит для отчёта по атакам. Не хватает колонок: ${missing.map(sourceName).join(', ')}.`);
}

export function parseAttackRecords(fields: string[], records: CsvRecord[]): ParsedAttackResult {
  validate(fields, records);
  const rows = records.map((record, index) => toAttackRow(record, index + 2));
  return { rows, rowCount: rows.length, detectedColumns: fields };
}

export async function parseAttackText(text: string): Promise<ParsedAttackResult> {
  const result = Papa.parse<CsvRecord>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: normalizeColumnName,
  });
  if (result.errors.length) {
    throw new Error('Не удалось распознать CSV/TSV с атаками. Проверьте заголовки колонок и разделитель.');
  }
  const fields = result.meta.fields ?? [];
  return parseAttackRecords(fields.map(normalizeColumnName), result.data);
}
