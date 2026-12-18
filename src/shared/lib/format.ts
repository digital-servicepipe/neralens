export const formatNumber = (value: number): string => new Intl.NumberFormat('ru-RU').format(value);

export const formatCompactNumber = (value: number): string => {
  const abs = Math.abs(value);
  if (abs < 1000) return formatNumber(Math.round(value));

  const units = [
    { value: 1_000_000_000_000, label: 'трлн' },
    { value: 1_000_000_000, label: 'млрд' },
    { value: 1_000_000, label: 'млн' },
    { value: 1_000, label: 'тыс.' },
  ];
  const unit = units.find((item) => abs >= item.value) ?? units.at(-1)!;
  const scaled = value / unit.value;
  const maximumFractionDigits = Math.abs(scaled) < 10 ? 2 : Math.abs(scaled) < 100 ? 1 : 0;

  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits }).format(scaled)} ${unit.label}`;
};

export const formatPercentValue = (value: number): string => {
  if (!Number.isFinite(value)) return '—';
  const absolute = Math.abs(value);
  const maximumFractionDigits = absolute > 0 && absolute < 0.01
    ? Math.min(20, Math.max(2, Math.ceil(-Math.log10(absolute)) + 2))
    : 2;

  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits }).format(value);
};

export const formatPercent = (value: number): string => `${formatPercentValue(value)}%`;

export function truncateMiddle(value: string, max = 42): string {
  if (value.length <= max) return value;
  const left = Math.ceil((max - 1) * 0.58);
  return `${value.slice(0, left)}…${value.slice(value.length - (max - left - 1))}`;
}

export function pluralFiles(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'файл';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'файла';
  return 'файлов';
}

export function pluralIndustries(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'отрасль';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'отрасли';
  return 'отраслей';
}

export function pluralAttacks(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'атака';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'атаки';
  return 'атак';
}

export function pluralCompanies(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'компания';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'компании';
  return 'компаний';
}

export function formatDurationMinutes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0 мин';
  const rounded = Math.round(value);
  if (rounded < 1) return 'меньше минуты';
  if (rounded < 60) return `${formatNumber(rounded)} мин`;
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  return minutes ? `${formatNumber(hours)} ч ${minutes} мин` : `${formatNumber(hours)} ч`;
}
