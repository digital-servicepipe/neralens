import type { AttackRow } from '../../shared/types/domain';

export interface AttackFilters {
  dateFrom: string;
  dateTo: string;
  industries: string[];
}

export interface AttackTotals {
  attacks: number;
  blocked: number;
  clients: number;
  industries: number;
  averageDuration: number;
  longestDuration: number;
  maxPeak: number;
}

export interface AttackDailyPoint {
  date: string;
  label: string;
  attacks: number;
  blocked: number;
  peak: number;
}

export interface AttackIndustrySummary {
  industry: string;
  attacks: number;
  blocked: number;
  clients: number;
  averageDuration: number;
  maxPeak: number;
}

export interface AttackClientSummary {
  client: string;
  industry: string;
  attacks: number;
  blocked: number;
  averageDuration: number;
  maxPeak: number;
  maxUniqueIps: number;
  maxUniqueCountries: number;
  maxUniqueSubnets: number;
  attacksInPeriod: number;
}

export interface AttackHourPoint {
  hour: number;
  label: string;
  attacks: number;
  blocked: number;
}

export interface AttackDurationBucket {
  key: string;
  label: string;
  attacks: number;
  share: number;
}

const durationBuckets = [
  { key: 'under5', label: 'До 5 минут', from: 0, to: 5 },
  { key: 'm5to15', label: '5–15 минут', from: 5, to: 15 },
  { key: 'm15to60', label: '15–60 минут', from: 15, to: 60 },
  { key: 'h1to3', label: '1–3 часа', from: 60, to: 180 },
  { key: 'over3h', label: 'Больше 3 часов', from: 180, to: Number.POSITIVE_INFINITY },
] as const;

export function filterAttackRows(rows: AttackRow[], filters: AttackFilters): AttackRow[] {
  const industries = new Set(filters.industries);
  return rows.filter((row) => {
    if (filters.dateFrom && row.date < filters.dateFrom) return false;
    if (filters.dateTo && row.date > filters.dateTo) return false;
    if (industries.size && !industries.has(row.industry)) return false;
    return true;
  });
}

export function buildAttackFilterOptions(rows: AttackRow[]) {
  const activeDates: Record<string, number> = {};
  const industries = new Set<string>();
  rows.forEach((row) => {
    industries.add(row.industry);
    activeDates[row.date] = (activeDates[row.date] ?? 0) + row.blockedInAttack;
  });
  return {
    activeDates,
    industries: Array.from(industries).sort((a, b) => a.localeCompare(b, 'ru')),
  };
}

function mean(total: number, count: number): number {
  return count ? total / count : 0;
}

export function buildAttackTotals(rows: AttackRow[]): AttackTotals {
  const clients = new Set<string>();
  const industries = new Set<string>();
  let blocked = 0;
  let duration = 0;
  let longestDuration = 0;
  let maxPeak = 0;
  rows.forEach((row) => {
    clients.add(row.clientName);
    industries.add(row.industry);
    blocked += row.blockedInAttack;
    duration += row.durationMinutes;
    longestDuration = Math.max(longestDuration, row.durationMinutes);
    maxPeak = Math.max(maxPeak, row.peakBlockedPerMinute);
  });
  return {
    attacks: rows.length,
    blocked,
    clients: clients.size,
    industries: industries.size,
    averageDuration: mean(duration, rows.length),
    longestDuration,
    maxPeak,
  };
}

export function buildAttackDailySeries(rows: AttackRow[]): AttackDailyPoint[] {
  const byDate = new Map<string, AttackDailyPoint>();
  rows.forEach((row) => {
    const point = byDate.get(row.date) ?? { date: row.date, label: `${row.date.slice(8, 10)}.${row.date.slice(5, 7)}`, attacks: 0, blocked: 0, peak: 0 };
    point.attacks += 1;
    point.blocked += row.blockedInAttack;
    point.peak = Math.max(point.peak, row.peakBlockedPerMinute);
    byDate.set(row.date, point);
  });
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function buildAttackIndustrySummaries(rows: AttackRow[]): AttackIndustrySummary[] {
  const groups = new Map<string, { rows: AttackRow[]; clients: Set<string> }>();
  rows.forEach((row) => {
    const group = groups.get(row.industry) ?? { rows: [], clients: new Set<string>() };
    group.rows.push(row);
    group.clients.add(row.clientName);
    groups.set(row.industry, group);
  });
  return Array.from(groups.entries())
    .map(([industry, group]) => ({
      industry,
      attacks: group.rows.length,
      blocked: group.rows.reduce((sum, row) => sum + row.blockedInAttack, 0),
      clients: group.clients.size,
      averageDuration: mean(group.rows.reduce((sum, row) => sum + row.durationMinutes, 0), group.rows.length),
      maxPeak: group.rows.reduce((max, row) => Math.max(max, row.peakBlockedPerMinute), 0),
    }))
    .sort((a, b) => b.blocked - a.blocked || b.attacks - a.attacks || a.industry.localeCompare(b.industry, 'ru'));
}

export function buildAttackClientSummaries(rows: AttackRow[]): AttackClientSummary[] {
  const groups = new Map<string, AttackRow[]>();
  rows.forEach((row) => {
    const group = groups.get(row.clientName) ?? [];
    group.push(row);
    groups.set(row.clientName, group);
  });
  return Array.from(groups.entries())
    .map(([client, group]) => ({
      client,
      industry: dominantIndustry(group),
      attacks: group.length,
      blocked: group.reduce((sum, row) => sum + row.blockedInAttack, 0),
      averageDuration: mean(group.reduce((sum, row) => sum + row.durationMinutes, 0), group.length),
      maxPeak: group.reduce((max, row) => Math.max(max, row.peakBlockedPerMinute), 0),
      maxUniqueIps: group.reduce((max, row) => Math.max(max, row.uniqueIps), 0),
      maxUniqueCountries: group.reduce((max, row) => Math.max(max, row.uniqueCountries), 0),
      maxUniqueSubnets: group.reduce((max, row) => Math.max(max, row.uniqueSubnets), 0),
      attacksInPeriod: group.reduce((max, row) => Math.max(max, row.attacksInPeriod), 0),
    }))
    .sort((a, b) => b.blocked - a.blocked || b.attacks - a.attacks || a.client.localeCompare(b.client, 'ru'));
}

function dominantIndustry(rows: AttackRow[]): string {
  const counts = new Map<string, number>();
  rows.forEach((row) => counts.set(row.industry, (counts.get(row.industry) ?? 0) + 1));
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'))[0]?.[0] ?? '';
}

export function buildAttackHourSeries(rows: AttackRow[]): AttackHourPoint[] {
  const points: AttackHourPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: String(hour).padStart(2, '0'),
    attacks: 0,
    blocked: 0,
  }));
  rows.forEach((row) => {
    const point = points[row.hour];
    if (!point) return;
    point.attacks += 1;
    point.blocked += row.blockedInAttack;
  });
  return points;
}

export function buildAttackDurationBuckets(rows: AttackRow[]): AttackDurationBucket[] {
  const counts = durationBuckets.map(() => 0);
  rows.forEach((row) => {
    const index = durationBuckets.findIndex((bucket) => row.durationMinutes >= bucket.from && row.durationMinutes < bucket.to);
    if (index >= 0) counts[index] += 1;
  });
  return durationBuckets.map((bucket, index) => ({
    key: bucket.key,
    label: bucket.label,
    attacks: counts[index],
    share: rows.length ? (counts[index] / rows.length) * 100 : 0,
  }));
}
