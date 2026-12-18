import { useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Upload } from 'lucide-react';
import { Panel } from '../../../shared/ui/Panel';
import { formatCompactNumber, formatDurationMinutes, formatNumber, formatPercent, pluralAttacks, pluralCompanies, pluralIndustries } from '../../../shared/lib/format';
import type { AttackCountryRow, AttackIndustryStat, AttackRow } from '../../../shared/types/domain';
import {
  buildAttackClientSummaries,
  buildAttackDailySeries,
  buildAttackDurationBuckets,
  buildAttackFilterOptions,
  buildAttackHourSeries,
  buildAttackIndustrySummaries,
  buildAttackTotals,
  filterAttackRows,
  type AttackClientSummary,
  type AttackDailyPoint,
  type AttackHourPoint,
  type AttackIndustrySummary,
} from '../../analytics/attackSelectors';
import { ChartExportMenu, ExportableChart, chartExportFileName } from '../charts/ChartExport';
import {
  IndustryColumnHeader,
  IndustryFilters,
  SingleLineYAxisTick,
  brandColors,
  emptyIndustryFilters,
  type IndustryFiltersState,
} from '../industry/IndustryDashboard';

const axis = { fill: 'var(--fk-muted)', fontSize: 12 };
const grid = 'rgba(255,255,255,.08)';
const chartBarCursor = { fill: 'rgba(255,255,255,.075)' };
const chartLineCursor = { stroke: 'rgba(255,255,255,.18)', strokeWidth: 1 };

const attackColors = {
  attacks: brandColors.orange,
  blocked: brandColors.yellow,
  hours: brandColors.neutralBlue,
  industries: brandColors.orange,
};

const durationColors = [brandColors.turquoiseSoft, brandColors.neutralBlue, brandColors.yellow, brandColors.orangeMid, brandColors.orange];
const clientRowsLimit = 100;
const industryBarsLimit = 15;

type TooltipLine = [label: string, value: string];

export function AttacksPage({ rows, industryStats, countries, onAdd }: {
  rows: AttackRow[];
  industryStats: AttackIndustryStat[];
  countries: AttackCountryRow[];
  onAdd: () => void;
}) {
  const [filters, setFilters] = useState<IndustryFiltersState>(emptyIndustryFilters);
  const options = useMemo(() => {
    const base = buildAttackFilterOptions(rows);
    const industries = new Set([...base.industries, ...industryStats.map((item) => item.industry)]);
    return { ...base, industries: Array.from(industries).sort((a, b) => a.localeCompare(b, 'ru')) };
  }, [industryStats, rows]);
  const filteredRows = useMemo(() => filterAttackRows(rows, filters), [filters, rows]);
  const filteredStats = useMemo(
    () => (filters.industries.length ? industryStats.filter((item) => filters.industries.includes(item.industry)) : industryStats),
    [filters.industries, industryStats],
  );
  const totals = useMemo(() => buildAttackTotals(filteredRows), [filteredRows]);
  const daily = useMemo(() => buildAttackDailySeries(filteredRows), [filteredRows]);
  const industries = useMemo(() => buildAttackIndustrySummaries(filteredRows), [filteredRows]);
  const clients = useMemo(() => buildAttackClientSummaries(filteredRows), [filteredRows]);
  const hours = useMemo(() => buildAttackHourSeries(filteredRows), [filteredRows]);
  const durations = useMemo(() => buildAttackDurationBuckets(filteredRows).map((bucket, index) => ({
    name: bucket.label,
    value: bucket.share,
    count: bucket.attacks,
    color: durationColors[index],
  })), [filteredRows]);
  const hasAttacks = rows.length > 0;

  if (!hasAttacks && !industryStats.length && !countries.length) {
    return (
      <section className="panel p-6">
        <div className="drop-zone">
          <p className="text-2xl font-extrabold text-ink">Загрузите файл с атаками</p>
          <p className="mt-2 text-sm text-muted">Подойдёт XLSX-книга с листами ddos_data, ddos_industry и ddos_countries или CSV/TSV. В ddos_data одна строка — одна атака: client_name, sid_industry, hashed_sid, start_utc, end_utc, duration_minutes, peak_blocked_per_minute, blocked_in_attack, unique_ips, unique_countries, unique_subnets, attacks_in_period.</p>
          <button className="primary-button mt-3" type="button" onClick={onAdd}>
            <Upload className="h-4 w-4" />
            Загрузить файл
          </button>
        </div>
      </section>
    );
  }

  const topIndustry = industries[0];
  const topIndustryShare = topIndustry && totals.blocked > 0 ? (topIndustry.blocked / totals.blocked) * 100 : 0;

  return (
    <div className="view-stack industry-dashboard attacks-dashboard">
      <IndustryFilters filters={filters} options={options} onChange={setFilters} onReset={() => setFilters(emptyIndustryFilters)} showThreats={false} />

      {hasAttacks && (
        <>
          <section className="kpi-grid grid gap-3">
            <AttackKpi label="АТАКИ" value={formatNumber(totals.attacks)} hint={`${formatNumber(totals.industries)} ${pluralIndustries(totals.industries)} в срезе`} />
            <AttackKpi label="ЗАБЛОКИРОВАНО" value={formatCompactNumber(totals.blocked)} hint="запросов за время атак" />
            <AttackKpi label="КОМПАНИИ" value={formatNumber(totals.clients)} hint="подвергались атакам" />
            <AttackKpi label="СРЕДНЯЯ ДЛИТЕЛЬНОСТЬ" value={formatDurationMinutes(totals.averageDuration)} hint={`самая долгая: ${formatDurationMinutes(totals.longestDuration)}`} compact />
            <AttackKpi label="РЕКОРДНЫЙ ПИК" value={formatCompactNumber(totals.maxPeak)} hint="блокировок в минуту" />
            <AttackKpi label="КЛЮЧЕВАЯ ОТРАСЛЬ" value={topIndustry?.industry ?? 'Нет данных'} hint={topIndustry ? `${formatPercent(topIndustryShare)} всех блокировок` : 'в срезе нет атак'} compact />
          </section>

          <section className="industry-main-grid grid gap-3">
            <AttackAreaChart
              title="Динамика атак по дням"
              subtitle="Сколько атак началось в каждый день по UTC"
              fileName="nera-lens-attacks-daily"
              data={daily}
              dataKey="attacks"
              name="Атаки"
              color={attackColors.attacks}
              formatValue={formatNumber}
              lines={(point) => [
                ['Атак', formatNumber(point.attacks)],
                ['Заблокировано', formatCompactNumber(point.blocked)],
                ['Пик в минуту', formatNumber(point.peak)],
              ]}
            />
            <AttackAreaChart
              title="Заблокированные запросы по дням"
              subtitle="Сколько запросов заблокировано в атаках, начатых в этот день"
              fileName="nera-lens-attacks-blocked-daily"
              data={daily}
              dataKey="blocked"
              name="Заблокировано"
              color={attackColors.blocked}
              formatValue={formatCompactNumber}
              lines={(point) => [
                ['Заблокировано', formatNumber(point.blocked)],
                ['Атак', formatNumber(point.attacks)],
                ['Пик в минуту', formatNumber(point.peak)],
              ]}
            />
            <AttackIndustryBar className="industry-wide-chart" data={industries.slice(0, industryBarsLimit)} total={industries.length} />
          </section>

          <section className="industry-detail-grid grid gap-3">
            <AttackHourChart className="attacks-hour-chart" data={hours} />
            <AttackDonutPanel title="Длительность атак" subtitle="Доля атак по времени от начала до конца" data={durations} />
          </section>
        </>
      )}

      {(countries.length > 0 || filteredStats.length > 0) && (
        <section className="industry-main-grid grid gap-3">
          {countries.length > 0 && <AttackCountriesBar countries={countries} />}
          {filteredStats.length > 0 && <AttackLargestBar stats={filteredStats} />}
        </section>
      )}

      {hasAttacks && <AttackClientsTable clients={clients} totalAttacks={totals.attacks} totalBlocked={totals.blocked} averageDuration={totals.averageDuration} maxPeak={totals.maxPeak} />}
      {filteredStats.length > 0 && <AttackStatsTable stats={filteredStats} />}
    </div>
  );
}

function AttackKpi({ label, value, hint, compact }: { label: string; value: string; hint: string; compact?: boolean }) {
  return (
    <article className={`kpi-card panel ${compact ? 'compact' : ''}`}>
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">{value}</p>
      <p className="kpi-hint">{hint}</p>
    </article>
  );
}

function DetailTooltip({ active, payload, title, color, lines }: any & { title: (datum: any) => string; color: string | ((datum: any) => string); lines: (datum: any) => TooltipLine[] }) {
  if (!active || !payload?.length) return null;
  const datum = payload[0].payload;
  return (
    <div className="chart-tooltip industry-metric-tooltip">
      <p><i style={{ backgroundColor: typeof color === 'function' ? color(datum) : color }} />{title(datum)}</p>
      {lines(datum).map(([label, value]: TooltipLine, index: number) => (
        <div className={`industry-threat-tooltip-row ${index === 0 ? 'accent' : ''}`} key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function AttackAreaChart({ title, subtitle, fileName, data, dataKey, name, color, formatValue, lines }: {
  title: string;
  subtitle: string;
  fileName: string;
  data: AttackDailyPoint[];
  dataKey: 'attacks' | 'blocked';
  name: string;
  color: string;
  formatValue: (value: number) => string;
  lines: (point: AttackDailyPoint) => TooltipLine[];
}) {
  return (
    <Panel title={title} subtitle={subtitle} bodyClassName="height-chart" action={<ChartExportMenu fileName={fileName} />}>
      <ExportableChart fileName={fileName}>
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -14 }}>
            <defs>
              <linearGradient id={`${fileName}-${dataKey}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.16} />
                <stop offset="95%" stopColor={color} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: grid }} minTickGap={24} />
            <YAxis tick={axis} tickLine={false} axisLine={false} width={70} allowDecimals={false} tickFormatter={(value) => formatValue(Number(value))} />
            <Tooltip
              content={<DetailTooltip title={(point: AttackDailyPoint) => point.label} color={color} lines={lines} />}
              cursor={chartLineCursor}
              allowEscapeViewBox={{ x: false, y: false }}
              wrapperStyle={{ outline: 'none' }}
            />
            <Area dataKey={dataKey} name={name} type="monotone" stroke={color} fill={`url(#${fileName}-${dataKey})`} strokeWidth={2.25} isAnimationActive={false} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
          </AreaChart>
        </ResponsiveContainer>
      </ExportableChart>
    </Panel>
  );
}

function AttackIndustryBar({ data, total, className }: { data: AttackIndustrySummary[]; total: number; className?: string }) {
  const title = 'Отрасли по блокировкам';
  const fileName = chartExportFileName(title);
  const height = Math.min(560, Math.max(180, data.length * 40 + 48));
  const subtitle = total > data.length
    ? `Запросы, заблокированные в атаках. Показаны ${formatNumber(data.length)} из ${formatNumber(total)} ${pluralIndustries(total)}`
    : 'Запросы, заблокированные в атаках';

  return (
    <Panel className={className} title={title} subtitle={subtitle} action={<ChartExportMenu fileName={fileName} />}>
      <ExportableChart fileName={fileName}>
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={grid} horizontal={false} />
            <XAxis type="number" tick={axis} axisLine={false} tickFormatter={(value) => formatCompactNumber(Number(value))} />
            <YAxis dataKey="industry" type="category" tick={<SingleLineYAxisTick />} tickLine={false} width={220} interval={0} />
            <Tooltip
              content={(
                <DetailTooltip
                  title={(item: AttackIndustrySummary) => item.industry}
                  color={attackColors.industries}
                  lines={(item: AttackIndustrySummary) => [
                    ['Заблокировано', formatNumber(item.blocked)],
                    ['Атак', formatNumber(item.attacks)],
                    ['Компаний', formatNumber(item.clients)],
                    ['Средняя длительность', formatDurationMinutes(item.averageDuration)],
                    ['Пик в минуту', formatNumber(item.maxPeak)],
                  ]}
                />
              )}
              cursor={chartBarCursor}
              allowEscapeViewBox={{ x: false, y: false }}
              wrapperStyle={{ outline: 'none' }}
            />
            <Bar dataKey="blocked" name="Заблокировано" fill={attackColors.industries} radius={[0, 8, 8, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ExportableChart>
    </Panel>
  );
}

function AttackHourChart({ data, className }: { data: AttackHourPoint[]; className?: string }) {
  const title = 'Время начала атак';
  const fileName = chartExportFileName(title);

  return (
    <Panel className={className} title={title} subtitle="Сколько атак стартовало в каждый час по UTC" action={<ChartExportMenu fileName={fileName} />}>
      <ExportableChart fileName={fileName}>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -14 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: grid }} interval={0} />
            <YAxis tick={axis} tickLine={false} axisLine={false} width={70} allowDecimals={false} tickFormatter={(value) => formatCompactNumber(Number(value))} />
            <Tooltip
              content={(
                <DetailTooltip
                  title={(point: AttackHourPoint) => `${point.label}:00–${point.label}:59 UTC`}
                  color={attackColors.hours}
                  lines={(point: AttackHourPoint) => [
                    ['Атак', formatNumber(point.attacks)],
                    ['Заблокировано', formatCompactNumber(point.blocked)],
                  ]}
                />
              )}
              cursor={chartBarCursor}
              allowEscapeViewBox={{ x: false, y: false }}
              wrapperStyle={{ outline: 'none' }}
            />
            <Bar dataKey="attacks" name="Атаки" fill={attackColors.hours} radius={[8, 8, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ExportableChart>
    </Panel>
  );
}

interface DonutDatum {
  name: string;
  value: number;
  count: number;
  color: string;
}

function AttackDonutPanel({ title, subtitle, data }: { title: string; subtitle: string; data: DonutDatum[] }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const fileName = chartExportFileName(title);

  return (
    <Panel title={title} subtitle={subtitle} bodyClassName="industry-donut-body" action={<ChartExportMenu fileName={fileName} />}>
      <div className="industry-donut-chart">
        <ExportableChart fileName={fileName}>
          <ResponsiveContainer width="100%" height={168}>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={0} outerRadius={72} startAngle={90} endAngle={-270} paddingAngle={0} stroke="#0f0f0f" strokeWidth={2} isAnimationActive={false}>
                {data.map((item) => <Cell key={item.name} fill={item.color} />)}
              </Pie>
              <Tooltip
                content={(
                  <DetailTooltip
                    title={(item: DonutDatum) => item.name}
                    color={(item: DonutDatum) => item.color}
                    lines={(item: DonutDatum) => [
                      ['Доля атак', formatPercent(item.value)],
                      ['Атак', formatNumber(item.count)],
                    ]}
                  />
                )}
                allowEscapeViewBox={{ x: true, y: true }}
                wrapperStyle={{ outline: 'none', zIndex: 30 }}
              />
            </PieChart>
          </ResponsiveContainer>
        </ExportableChart>
      </div>
      <div className="industry-donut-legend">
        {data.map((item) => (
          <div className="industry-donut-legend-row" key={item.name}>
            <span><i style={{ backgroundColor: item.color }} />{item.name}</span>
            <strong>{formatPercent(item.value)}<small>{formatNumber(item.count)} {pluralAttacks(item.count)}</small></strong>
          </div>
        ))}
        {total <= 0 && <p className="settings-empty">Нет данных для отображения.</p>}
      </div>
    </Panel>
  );
}

type ClientSortKey = keyof AttackClientSummary;
type ClientSort = { key: ClientSortKey; direction: 'asc' | 'desc' } | null;

const clientColumns: Array<{ key: ClientSortKey; sourceKey: string; label: string; description: string; numeric?: boolean }> = [
  { key: 'client', sourceKey: 'client_name', label: 'Компания', description: 'Компания, на которую были направлены атаки' },
  { key: 'industry', sourceKey: 'sid_industry', label: 'Отрасль', description: 'Отрасль компании. Если в файле у компании указано несколько отраслей, берётся самая частая' },
  { key: 'attacks', sourceKey: 'start_utc', label: 'Атаки', description: 'Число атак на компанию в выбранном срезе. Одна строка файла — одна атака', numeric: true },
  { key: 'blocked', sourceKey: 'blocked_in_attack', label: 'Заблокировано', description: 'Сумма запросов, заблокированных во время всех атак на компанию', numeric: true },
  { key: 'averageDuration', sourceKey: 'duration_minutes', label: 'Средняя длительность', description: 'Средняя длительность одной атаки на компанию', numeric: true },
  { key: 'maxPeak', sourceKey: 'peak_blocked_per_minute', label: 'Пик в минуту', description: 'Наибольшее число блокировок в минуту среди атак на компанию', numeric: true },
  { key: 'maxUniqueIps', sourceKey: 'unique_ips', label: 'IP · максимум', description: 'Наибольшее число уникальных IP-адресов в одной атаке. Между атаками IP не суммируются: один адрес мог повторяться', numeric: true },
  { key: 'maxUniqueCountries', sourceKey: 'unique_countries', label: 'Страны · максимум', description: 'Наибольшее число уникальных стран в одной атаке', numeric: true },
  { key: 'maxUniqueSubnets', sourceKey: 'unique_subnets', label: 'Подсети · максимум', description: 'Наибольшее число уникальных подсетей в одной атаке', numeric: true },
  { key: 'attacksInPeriod', sourceKey: 'attacks_in_period', label: 'Атак за период', description: 'Значение attacks_in_period из файла. Если у компании несколько строк, берётся наибольшее', numeric: true },
];

function AttackClientsTable({ clients, totalAttacks, totalBlocked, averageDuration, maxPeak }: {
  clients: AttackClientSummary[];
  totalAttacks: number;
  totalBlocked: number;
  averageDuration: number;
  maxPeak: number;
}) {
  const [sort, setSort] = useState<ClientSort>(null);
  const sorted = useMemo(() => sortClients(clients, sort), [clients, sort]);
  const visible = sorted.slice(0, clientRowsLimit);
  const toggleSort = (key: ClientSortKey) => {
    setSort((current) => {
      if (!current || current.key !== key) return { key, direction: 'desc' };
      if (current.direction === 'desc') return { key, direction: 'asc' };
      return null;
    });
  };

  return (
    <article className="panel industry-table-panel attacks-table-panel">
      <div className="section-heading">
        <div>
          <h2>Компании под атаками</h2>
          <p>Сводка по каждой компании: сколько атак, сколько заблокировано и насколько они были мощными.</p>
        </div>
        <span className="industry-table-count">{formatNumber(clients.length)} {pluralCompanies(clients.length)}</span>
      </div>
      <div className="industry-table-wrap">
        <table className="industry-table">
          <thead>
            <tr>
              {clientColumns.map((column) => (
                <th key={column.key} className={column.numeric ? 'numeric-cell' : ''}>
                  <IndustryColumnHeader column={column} sort={sort} onSort={() => toggleSort(column.key)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((item) => (
              <tr key={item.client}>
                <td><strong>{item.client}</strong></td>
                <td>{item.industry}</td>
                <td className="numeric-cell">{formatNumber(item.attacks)}</td>
                <td className="numeric-cell">
                  <span className="industry-metric-value">
                    <strong>{formatNumber(item.blocked)}</strong>
                    <small>{formatPercent(totalBlocked > 0 ? (item.blocked / totalBlocked) * 100 : 0)} всех блокировок</small>
                  </span>
                </td>
                <td className="numeric-cell">{formatDurationMinutes(item.averageDuration)}</td>
                <td className="numeric-cell">{formatNumber(item.maxPeak)}</td>
                <td className="numeric-cell">{formatNumber(item.maxUniqueIps)}</td>
                <td className="numeric-cell">{formatNumber(item.maxUniqueCountries)}</td>
                <td className="numeric-cell">{formatNumber(item.maxUniqueSubnets)}</td>
                <td className="numeric-cell">{formatNumber(item.attacksInPeriod)}</td>
              </tr>
            ))}
            {!visible.length && (
              <tr>
                <td className="industry-table-empty" colSpan={clientColumns.length}>По выбранным фильтрам атаки не найдены.</td>
              </tr>
            )}
          </tbody>
          {visible.length > 0 && (
            <tfoot>
              <tr>
                <td><strong>Итого</strong></td>
                <td>—</td>
                <td className="numeric-cell">{formatNumber(totalAttacks)}</td>
                <td className="numeric-cell">{formatNumber(totalBlocked)}</td>
                <td className="numeric-cell">{formatDurationMinutes(averageDuration)}</td>
                <td className="numeric-cell">{formatNumber(maxPeak)}</td>
                <td className="numeric-cell">—</td>
                <td className="numeric-cell">—</td>
                <td className="numeric-cell">—</td>
                <td className="numeric-cell">—</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="industry-table-note">
        {clients.length > clientRowsLimit ? `Показаны первые ${formatNumber(clientRowsLimit)} из ${formatNumber(clients.length)} ${pluralCompanies(clients.length)}; итог считается по всем. ` : ''}
        Длительность — среднее по атакам, пик и охват — наибольшие значения за одну атаку. IP, страны и подсети между атаками не суммируются, потому что одни и те же адреса могли повторяться.
      </p>
    </article>
  );
}

function sortClients(clients: AttackClientSummary[], sort: ClientSort) {
  if (!sort) return clients;
  return [...clients].sort((a, b) => {
    const left = a[sort.key];
    const right = b[sort.key];
    const result = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'ru');
    return sort.direction === 'asc' ? result : -result;
  });
}

function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['ru'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function AttackCountriesBar({ countries }: { countries: AttackCountryRow[] }) {
  const title = 'Страны по блокировкам';
  const fileName = chartExportFileName(title);
  const total = countries.reduce((sum, item) => sum + item.totalBlocked, 0);
  const all = useMemo(() => {
    const byCode = new Map<string, number>();
    countries.forEach((item) => byCode.set(item.countryCode, (byCode.get(item.countryCode) ?? 0) + item.totalBlocked));
    return Array.from(byCode.entries())
      .map(([code, blocked]) => ({ code, name: countryName(code), blocked, share: total > 0 ? (blocked / total) * 100 : 0 }))
      .sort((a, b) => b.blocked - a.blocked);
  }, [countries, total]);
  const data = all.slice(0, industryBarsLimit);
  const height = Math.min(560, Math.max(180, data.length * 40 + 48));
  const subtitle = all.length > data.length
    ? `Откуда пришли заблокированные запросы, весь период файла. Показаны ${formatNumber(data.length)} из ${formatNumber(all.length)} стран`
    : 'Откуда пришли заблокированные запросы, весь период файла';

  return (
    <Panel title={title} subtitle={subtitle} action={<ChartExportMenu fileName={fileName} />}>
      <ExportableChart fileName={fileName}>
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={grid} horizontal={false} />
            <XAxis type="number" tick={axis} axisLine={false} tickFormatter={(value) => formatCompactNumber(Number(value))} />
            <YAxis dataKey="name" type="category" tick={<SingleLineYAxisTick />} tickLine={false} width={160} interval={0} />
            <Tooltip
              content={(
                <DetailTooltip
                  title={(item: { name: string; code: string }) => `${item.name} (${item.code})`}
                  color={brandColors.violet}
                  lines={(item: { blocked: number; share: number }) => [
                    ['Заблокировано', formatNumber(item.blocked)],
                    ['Доля всех блокировок', formatPercent(item.share)],
                  ]}
                />
              )}
              cursor={chartBarCursor}
              allowEscapeViewBox={{ x: false, y: false }}
              wrapperStyle={{ outline: 'none' }}
            />
            <Bar dataKey="blocked" name="Заблокировано" fill={brandColors.violet} radius={[0, 8, 8, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ExportableChart>
    </Panel>
  );
}

function AttackLargestBar({ stats }: { stats: AttackIndustryStat[] }) {
  const title = 'Крупнейшие атаки по отраслям';
  const fileName = chartExportFileName(title);
  const sorted = useMemo(() => [...stats].sort((a, b) => b.largestAttackVolume - a.largestAttackVolume), [stats]);
  const data = sorted.slice(0, industryBarsLimit);
  const height = Math.min(560, Math.max(180, data.length * 40 + 48));
  const subtitle = sorted.length > data.length
    ? `Заблокировано запросов в самой большой атаке отрасли. Показаны ${formatNumber(data.length)} из ${formatNumber(sorted.length)} ${pluralIndustries(sorted.length)}`
    : 'Заблокировано запросов в самой большой атаке отрасли';

  return (
    <Panel title={title} subtitle={subtitle} action={<ChartExportMenu fileName={fileName} />}>
      <ExportableChart fileName={fileName}>
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 18, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={grid} horizontal={false} />
            <XAxis type="number" tick={axis} axisLine={false} tickFormatter={(value) => formatCompactNumber(Number(value))} />
            <YAxis dataKey="industry" type="category" tick={<SingleLineYAxisTick />} tickLine={false} width={220} interval={0} />
            <Tooltip
              content={(
                <DetailTooltip
                  title={(item: AttackIndustryStat) => item.industry}
                  color={brandColors.orangeMid}
                  lines={(item: AttackIndustryStat) => [
                    ['Крупнейшая атака', formatNumber(item.largestAttackVolume)],
                    ['Средний объём атаки', formatNumber(Math.round(item.avgAttackVolume))],
                    ['Атак', formatNumber(item.totalAttacks)],
                    ['Компаний', formatNumber(item.uniqClients)],
                  ]}
                />
              )}
              cursor={chartBarCursor}
              allowEscapeViewBox={{ x: false, y: false }}
              wrapperStyle={{ outline: 'none' }}
            />
            <Bar dataKey="largestAttackVolume" name="Крупнейшая атака" fill={brandColors.orangeMid} radius={[0, 8, 8, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ExportableChart>
    </Panel>
  );
}

type StatSortKey = keyof AttackIndustryStat;
type StatSort = { key: StatSortKey; direction: 'asc' | 'desc' } | null;

const statColumns: Array<{ key: StatSortKey; sourceKey: string; label: string; description: string; numeric?: boolean; render: (item: AttackIndustryStat) => string }> = [
  { key: 'industry', sourceKey: 'sid_industry', label: 'Отрасль', description: 'Отрасль компании', render: (item) => item.industry },
  { key: 'uniqClients', sourceKey: 'uniq_clients', label: 'Компании', description: 'Сколько разных компаний отрасли подвергались атакам', numeric: true, render: (item) => formatNumber(item.uniqClients) },
  { key: 'totalAttacks', sourceKey: 'total_attacks', label: 'Атаки', description: 'Сколько атак было в отрасли', numeric: true, render: (item) => formatNumber(item.totalAttacks) },
  { key: 'avgDurationMinutes', sourceKey: 'avg_duration_minutes', label: 'Средняя длительность', description: 'Средняя длительность одной атаки', numeric: true, render: (item) => formatDurationMinutes(item.avgDurationMinutes) },
  { key: 'avgAttackVolume', sourceKey: 'avg_attack_volume', label: 'Средний объём атаки', description: 'Среднее число заблокированных запросов в одной атаке', numeric: true, render: (item) => formatNumber(Math.round(item.avgAttackVolume)) },
  { key: 'largestAttackVolume', sourceKey: 'largest_attack_volume', label: 'Крупнейшая атака', description: 'Число заблокированных запросов в самой большой атаке отрасли', numeric: true, render: (item) => formatNumber(item.largestAttackVolume) },
  { key: 'avgUniqueIps', sourceKey: 'avg_unique_ips', label: 'IP · в среднем', description: 'Среднее число уникальных IP в одной атаке', numeric: true, render: (item) => formatNumber(Math.round(item.avgUniqueIps)) },
  { key: 'avgUniqueCountries', sourceKey: 'avg_unique_countries', label: 'Страны · в среднем', description: 'Среднее число уникальных стран в одной атаке', numeric: true, render: (item) => formatNumber(Math.round(item.avgUniqueCountries)) },
  { key: 'avgUniqueSubnets', sourceKey: 'avg_unique_subnets', label: 'Подсети · в среднем', description: 'Среднее число уникальных подсетей в одной атаке', numeric: true, render: (item) => formatNumber(Math.round(item.avgUniqueSubnets)) },
];

function AttackStatsTable({ stats }: { stats: AttackIndustryStat[] }) {
  const [sort, setSort] = useState<StatSort>(null);
  const ordered = useMemo(() => {
    const base = [...stats].sort((a, b) => b.totalAttacks - a.totalAttacks);
    if (!sort) return base;
    return base.sort((a, b) => {
      const left = a[sort.key];
      const right = b[sort.key];
      const result = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'ru');
      return sort.direction === 'asc' ? result : -result;
    });
  }, [sort, stats]);
  const toggleSort = (key: StatSortKey) => {
    setSort((current) => {
      if (!current || current.key !== key) return { key, direction: 'desc' };
      if (current.direction === 'desc') return { key, direction: 'asc' };
      return null;
    });
  };

  return (
    <article className="panel industry-table-panel attacks-table-panel">
      <div className="section-heading">
        <div>
          <h2>Сводка по отраслям</h2>
          <p>Готовые значения из файла за весь его период: фильтр по дате на них не действует.</p>
        </div>
        <span className="industry-table-count">{formatNumber(ordered.length)} {pluralIndustries(ordered.length)}</span>
      </div>
      <div className="industry-table-wrap">
        <table className="industry-table">
          <thead>
            <tr>
              {statColumns.map((column) => (
                <th key={column.key} className={column.numeric ? 'numeric-cell' : ''}>
                  <IndustryColumnHeader column={column} sort={sort} onSort={() => toggleSort(column.key)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered.map((item) => (
              <tr key={item.industry}>
                {statColumns.map((column) => (
                  <td key={column.key} className={column.numeric ? 'numeric-cell' : ''}>
                    {column.key === 'industry' ? <strong>{column.render(item)}</strong> : column.render(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
