import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import { Bot, CircleHelp, Factory, FileText, FolderTree, LayoutGrid, ShieldAlert, SlidersHorizontal, Upload } from 'lucide-react';
import { emptyFilters, normalizeFilters, type AnalysisMode, type AttackCountryRow, type AttackIndustryStat, type AttackRow, type FiltersState, type ImportedFileKind, type ImportedFileMeta, type IndustryRow, type LogRow, type PersistedState, type TextFilePayload } from '../shared/types/domain';
import { clearPersistedState, loadPersistedState, savePersistedState } from '../shared/lib/storage';
import { parseLogFile } from '../features/import/logParser';
import { parseIndustryFile } from '../features/import/industryParser';
import { parseAttackSources, looksLikeAttackFile } from '../features/import/attackSources';
import { formatNumber, pluralAttacks, pluralFiles } from '../shared/lib/format';
import { readUrlState, writeUrlState } from '../entities/filter/urlState';
import { useAnalytics } from '../features/analytics/useAnalytics';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { ProcessingIndicator } from '../shared/ui/ProcessingIndicator';
import { totalIndustryTraffic } from '../features/analytics/industrySelectors';
import { emptyIndustryFilters, type IndustryFiltersState } from '../features/dashboard/industry/IndustryDashboard';

type Screen = 'overview' | 'pages' | 'sitemap' | 'industries' | 'attacks' | 'help' | 'settings';

const activeScreenKey = 'neralens-active-screen';

const screenMeta: Record<Screen, { title: string; subtitle: string }> = {
  overview: { title: 'Обзор', subtitle: 'Общая картина по запросам AI-ботов к сайту' },
  pages: { title: 'Страницы', subtitle: 'Пути, разделы и детальная статистика по AI-ботам' },
  sitemap: { title: 'Карта сайта', subtitle: 'Дерево страниц Servicepipe и активность AI-ботов' },
  industries: { title: 'Отрасли', subtitle: 'Сводные метрики по отраслям' },
  attacks: { title: 'Атаки', subtitle: 'Отдельные атаки на компании по отраслям' },
  help: { title: 'Справка', subtitle: 'Как читать данные и от чего считаются показатели' },
  settings: { title: 'Настройки', subtitle: 'Режим аналитики, загрузка данных и очистка проекта' },
};

const industryScreenMeta: Record<Screen, { title: string; subtitle: string }> = {
  overview: { title: 'Отраслевой отчёт', subtitle: 'Атаки и ботовый трафик в разрезе отраслей' },
  pages: { title: 'Отраслевой отчёт', subtitle: 'Атаки и ботовый трафик в разрезе отраслей' },
  sitemap: { title: 'Отраслевой отчёт', subtitle: 'Атаки и ботовый трафик в разрезе отраслей' },
  industries: { title: 'Отрасли', subtitle: 'Трафик и атаки по каждой отрасли' },
  attacks: { title: 'Атаки', subtitle: 'Длительность, мощность и охват отдельных атак на компании' },
  help: { title: 'Справка', subtitle: 'Как читать данные и от чего считаются показатели' },
  settings: { title: 'Настройки', subtitle: 'Режим аналитики, загрузка данных и очистка проекта' },
};

function createFileMeta(file: File, rowCount: number, kind: ImportedFileKind): ImportedFileMeta {
  return {
    id: `${Date.now()}-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`,
    kind,
    name: file.name,
    rowCount,
    uploadedAt: new Date().toISOString(),
  };
}

function isScreen(value: unknown): value is Screen {
  return value === 'overview' || value === 'pages' || value === 'sitemap' || value === 'industries' || value === 'attacks' || value === 'help' || value === 'settings';
}

function inferSiteDomain(rows: LogRow[]): string {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const host = String(row.host || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/g, '');
    if (host) counts.set(host, (counts.get(host) ?? 0) + (row.requestCount ?? 1));
  });
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

export function App() {
  const [isReady, setReady] = useState(false);
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('logs');
  const [rows, setRows] = useState<LogRow[]>([]);
  const [industryRows, setIndustryRows] = useState<IndustryRow[]>([]);
  const [attackRows, setAttackRows] = useState<AttackRow[]>([]);
  const [attackIndustryStats, setAttackIndustryStats] = useState<AttackIndustryStat[]>([]);
  const [attackCountries, setAttackCountries] = useState<AttackCountryRow[]>([]);
  const [files, setFiles] = useState<ImportedFileMeta[]>([]);
  const [sitemapFiles, setSitemapFiles] = useState<TextFilePayload[]>([]);
  const [robotsTxt, setRobotsTxt] = useState('');
  const [servicepipeLogs, setServicepipeLogs] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [isParsing, setParsing] = useState(false);
  const [isModePending, startModeTransition] = useTransition();
  const [filters, setFilters] = useState<FiltersState>(() => normalizeFilters(readUrlState().filters));
  const [industryFilters, setIndustryFilters] = useState<IndustryFiltersState>(emptyIndustryFilters);
  const [activeScreen, setActiveScreen] = useState<Screen>(() => {
    const urlScreen = readUrlState().screen;
    if (isScreen(urlScreen)) return urlScreen;
    const stored = localStorage.getItem(activeScreenKey);
    return isScreen(stored) ? stored : 'overview';
  });

  const logInputRef = useRef<HTMLInputElement | null>(null);
  const industryInputRef = useRef<HTMLInputElement | null>(null);
  const attackInputRef = useRef<HTMLInputElement | null>(null);
  const skipInitialSaveRef = useRef(true);

  useEffect(() => {
    loadPersistedState()
      .then((state) => {
        setRows(state.rows);
        setIndustryRows(state.industryRows);
        setAttackRows(state.attackRows);
    setAttackIndustryStats(state.attackIndustryStats);
    setAttackCountries(state.attackCountries);
        setFiles(state.files);
        setSitemapFiles(state.sitemapFiles);
        setRobotsTxt(state.robotsTxt);
        setServicepipeLogs(state.servicepipeLogs);
        setAnalysisMode(state.analysisMode);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const persist = useCallback(async (state: PersistedState) => {
    setRows(state.rows);
    setIndustryRows(state.industryRows);
    setAttackRows(state.attackRows);
    setAttackIndustryStats(state.attackIndustryStats);
    setAttackCountries(state.attackCountries);
    setFiles(state.files);
    setSitemapFiles(state.sitemapFiles);
    setRobotsTxt(state.robotsTxt);
    setServicepipeLogs(state.servicepipeLogs);
    setAnalysisMode(state.analysisMode);
    await savePersistedState(state);
    setError('');
  }, []);

  useEffect(() => {
    localStorage.setItem(activeScreenKey, activeScreen);
    writeUrlState(activeScreen, filters);
  }, [activeScreen, filters]);

  useEffect(() => {
    if (!isReady) return;
    // Первый прогон после loadPersistedState перезаписывал бы только что прочитанные данные.
    if (skipInitialSaveRef.current) {
      skipInitialSaveRef.current = false;
      return;
    }
    void savePersistedState({ version: 5, analysisMode, rows, industryRows, attackRows, attackIndustryStats, attackCountries, files, sitemapFiles, robotsTxt, servicepipeLogs });
  }, [analysisMode, attackCountries, attackIndustryStats, attackRows, files, industryRows, isReady, robotsTxt, rows, servicepipeLogs, sitemapFiles]);

  useEffect(() => {
    if (!isReady) return;
    if (analysisMode === 'industry' && (activeScreen === 'pages' || activeScreen === 'sitemap')) setActiveScreen('overview');
    if (analysisMode === 'logs' && activeScreen === 'industries') setActiveScreen('overview');
    if (analysisMode === 'logs' && activeScreen === 'attacks') setActiveScreen('overview');
    if (analysisMode === 'logs' && activeScreen === 'sitemap' && !servicepipeLogs) setActiveScreen('pages');
  }, [activeScreen, analysisMode, isReady, servicepipeLogs]);

  const deferredFilters = useDeferredValue(filters);
  const analyticsPending = deferredFilters !== filters;
  const analytics = useAnalytics(rows, deferredFilters, robotsTxt, activeScreen, servicepipeLogs);
  const visibleRowsCount = analysisMode === 'industry' ? totalIndustryTraffic(industryRows) : analytics.kpis.totalRequests;
  const siteDomain = useMemo(() => inferSiteDomain(rows), [rows]);

  const handleLogFiles = async (incoming: FileList | File[]) => {
    const selected = Array.from(incoming);
    if (!selected.length) return;
    setParsing(true);
    setError('');
    setNote('');
    try {
      const parsed = await Promise.all(selected.map(async (file) => ({ file, parsed: await parseLogFile(file) })));
      const metas = parsed.map(({ file, parsed: result }) => createFileMeta(file, result.rowCount, 'logs'));
      const nextRows = [...rows, ...parsed.flatMap((item) => item.parsed.rows)];
      await persist({ version: 5, analysisMode: 'logs', rows: nextRows, industryRows, attackRows, attackIndustryStats, attackCountries, files: [...files, ...metas], sitemapFiles, robotsTxt, servicepipeLogs });
      const total = parsed.reduce((sum, item) => sum + item.parsed.rowCount, 0);
      const usedUaGroup = parsed.some((item) => item.parsed.usedUaGroupColumn);
      setNote(`Загрузка прошла нормально: ${selected.length} ${pluralFiles(selected.length)}, ${formatNumber(total)} строк. ${usedUaGroup ? 'Группы ботов определены из файла.' : 'Группы ботов определены автоматически.'}`);
      setActiveScreen('overview');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось прочитать файл с логами.');
    } finally {
      setParsing(false);
    }
  };

  const handleIndustryFiles = async (incoming: FileList | File[]) => {
    const selected = Array.from(incoming);
    if (!selected.length) return;
    const attackFlags = await Promise.all(selected.map((file) => looksLikeAttackFile(file)));
    if (attackFlags.every(Boolean)) {
      await handleAttackFiles(selected);
      return;
    }
    if (attackFlags.some(Boolean)) {
      setNote('');
      setError('Файлы с атаками и отраслевой отчёт нужно загружать по отдельности: у них разная структура.');
      return;
    }
    setParsing(true);
    setError('');
    setNote('');
    try {
      const parsed = await Promise.all(selected.map(async (file) => ({ file, parsed: await parseIndustryFile(file) })));
      const metas = parsed.map(({ file, parsed: result }) => createFileMeta(file, result.rowCount, 'industry'));
      const nextRows = parsed.flatMap((item) => item.parsed.rows);
      await persist({ version: 5, analysisMode: 'industry', rows, industryRows: nextRows, attackRows, attackIndustryStats, attackCountries, files: [...files.filter((file) => file.kind !== 'industry'), ...metas], sitemapFiles, robotsTxt, servicepipeLogs });
      const total = totalIndustryTraffic(nextRows);
      setNote(`Отраслевой файл загружен: ${selected.length} ${pluralFiles(selected.length)}, ${formatNumber(nextRows.length)} строк, ${formatNumber(total)} трафика.`);
      setActiveScreen('overview');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось прочитать отраслевой файл.');
    } finally {
      setParsing(false);
    }
  };

  const handleAttackFiles = async (incoming: FileList | File[]) => {
    const selected = Array.from(incoming);
    if (!selected.length) return;
    setParsing(true);
    setError('');
    setNote('');
    try {
      const parsed = await Promise.all(selected.map(async (file) => ({ file, parsed: await parseAttackSources(file) })));
      const metas = parsed.map(({ file, parsed: result }) => createFileMeta(file, result.rowCount, 'attacks'));
      const nextRows = parsed.some((item) => item.parsed.attacks) ? parsed.flatMap((item) => item.parsed.attacks ?? []) : attackRows;
      const nextStats = parsed.some((item) => item.parsed.industryStats) ? parsed.flatMap((item) => item.parsed.industryStats ?? []) : attackIndustryStats;
      const nextCountries = parsed.some((item) => item.parsed.countries) ? parsed.flatMap((item) => item.parsed.countries ?? []) : attackCountries;
      const skipped = parsed.flatMap((item) => item.parsed.skippedTables);
      await persist({ version: 5, analysisMode: 'industry', rows, industryRows, attackRows: nextRows, attackIndustryStats: nextStats, attackCountries: nextCountries, files: [...files.filter((file) => file.kind !== 'attacks'), ...metas], sitemapFiles, robotsTxt, servicepipeLogs });
      setNote(`Файл с атаками загружен: ${formatNumber(nextRows.length)} ${pluralAttacks(nextRows.length)}${nextStats.length ? `, сводка по ${formatNumber(nextStats.length)} отраслям` : ''}${nextCountries.length ? `, ${formatNumber(nextCountries.length)} стран` : ''}.${skipped.length ? ` Не относятся к атакам и пропущены листы: ${skipped.join(', ')}.` : ''}`);
      setActiveScreen('attacks');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось прочитать файл с атаками.');
    } finally {
      setParsing(false);
    }
  };

  const resetAll = async () => {
    await clearPersistedState();
    setRows([]);
    setIndustryRows([]);
    setAttackRows([]);
    setAttackIndustryStats([]);
    setAttackCountries([]);
    setFiles([]);
    setSitemapFiles([]);
    setRobotsTxt('');
    setServicepipeLogs(true);
    setFilters(emptyFilters);
    setIndustryFilters(emptyIndustryFilters);
    setActiveScreen('overview');
    setNote('');
    setError('');
  };

  const pickFilesForMode = useCallback((mode: AnalysisMode) => {
    if (mode === 'industry') industryInputRef.current?.click();
    else logInputRef.current?.click();
  }, []);

  const pickAttackFiles = useCallback(() => attackInputRef.current?.click(), []);

  const controls = useMemo(
    () => (
      <>
        <input ref={logInputRef} className="hidden" type="file" accept=".csv,text/csv" multiple onChange={(event) => { if (event.currentTarget.files) void handleLogFiles(event.currentTarget.files); event.currentTarget.value = ''; }} />
        <input ref={industryInputRef} className="hidden" type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" multiple onChange={(event) => { if (event.currentTarget.files) void handleIndustryFiles(event.currentTarget.files); event.currentTarget.value = ''; }} />
        <input ref={attackInputRef} className="hidden" type="file" accept=".csv,.tsv,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple onChange={(event) => { if (event.currentTarget.files) void handleAttackFiles(event.currentTarget.files); event.currentTarget.value = ''; }} />
      </>
    ),
    [rows, industryRows, attackRows, attackIndustryStats, attackCountries, files, sitemapFiles, robotsTxt],
  );

  if (!isReady) {
    return <LoadingScreen />;
  }

  const hasProjectData = analysisMode === 'industry' ? industryRows.length > 0 || attackRows.length > 0 || attackIndustryStats.length > 0 || attackCountries.length > 0 : rows.length > 0 || files.some((file) => file.kind === 'logs');
  const dashboardContent = (
    <DashboardPage
      screen={activeScreen}
      analysisMode={analysisMode}
      rows={rows}
      industryRows={industryRows}
      attackRows={attackRows}
      attackIndustryStats={attackIndustryStats}
      attackCountries={attackCountries}
      files={files}
      sitemapFiles={sitemapFiles}
      robotsTxt={robotsTxt}
      siteDomain={siteDomain}
      servicepipeLogs={servicepipeLogs}
      filters={filters}
      industryFilters={industryFilters}
      analytics={analytics}
      analyticsPending={analyticsPending}
      onFiltersChange={setFilters}
      onIndustryFiltersChange={setIndustryFilters}
      onResetFilters={() => setFilters(emptyFilters)}
      onPathSelect={(path) => setFilters((current) => ({ ...current, pathQuery: path }))}
      onAddLogs={() => pickFilesForMode('logs')}
      onAddIndustry={() => pickFilesForMode('industry')}
      onAddAttacks={pickAttackFiles}
      onClearLogs={() => void resetAll()}
      onServicepipeLogsChange={setServicepipeLogs}
      onAnalysisModeChange={(mode) => {
        startModeTransition(() => {
          setAnalysisMode(mode);
          setActiveScreen('overview');
          setFilters(emptyFilters);
        });
      }}
    />
  );
  const content = activeScreen === 'settings' || activeScreen === 'help' || hasProjectData ? dashboardContent : (
    <EmptyImportScreen
      error={error}
      onLogFiles={(incoming) => void handleLogFiles(incoming)}
      onIndustryFiles={(incoming) => void handleIndustryFiles(incoming)}
      onAttackFiles={(incoming) => void handleAttackFiles(incoming)}
      onPickLogs={() => pickFilesForMode('logs')}
      onPickIndustry={() => pickFilesForMode('industry')}
      onPickAttacks={pickAttackFiles}
    />
  );
  const currentScreenMeta = analysisMode === 'industry' ? industryScreenMeta[activeScreen] : screenMeta[activeScreen];

  return (
    <div className="app-shell">
      {controls}
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><NeraLensLogo /></span>
          <span>
            <strong>NeraLens</strong>
            <small>{analysisMode === 'industry' ? 'Отраслевые атаки' : 'ИИ-запросы по логам'}</small>
          </span>
        </div>
        <nav className="sidebar-nav">
          <button className={`nav-link ${activeScreen === 'overview' ? 'active' : ''}`} onClick={() => setActiveScreen('overview')}><LayoutGrid className="h-4 w-4" />Обзор</button>
          {analysisMode === 'logs' && <button className={`nav-link ${activeScreen === 'pages' ? 'active' : ''}`} onClick={() => setActiveScreen('pages')}><FileText className="h-4 w-4" />Страницы</button>}
          {analysisMode === 'logs' && servicepipeLogs && <button className={`nav-link ${activeScreen === 'sitemap' ? 'active' : ''}`} onClick={() => setActiveScreen('sitemap')}><FolderTree className="h-4 w-4" />Карта сайта</button>}
          {analysisMode === 'industry' && <button className={`nav-link ${activeScreen === 'industries' ? 'active' : ''}`} onClick={() => setActiveScreen('industries')}><Factory className="h-4 w-4" />Отрасли</button>}
          {analysisMode === 'industry' && <button className={`nav-link ${activeScreen === 'attacks' ? 'active' : ''}`} onClick={() => setActiveScreen('attacks')}><ShieldAlert className="h-4 w-4" />Атаки</button>}
          {analysisMode === 'industry' && <button className={`nav-link ${activeScreen === 'help' ? 'active' : ''}`} onClick={() => setActiveScreen('help')}><CircleHelp className="h-4 w-4" />Справка</button>}
          <button className={`nav-link ${activeScreen === 'settings' ? 'active' : ''}`} onClick={() => setActiveScreen('settings')}><SlidersHorizontal className="h-4 w-4" />Настройки</button>
        </nav>
      </aside>
      <main className="workspace">
        <header className="topbar">
          <div>
            <h1 className="page-title">{currentScreenMeta.title}</h1>
            <p className="page-subtitle">{currentScreenMeta.subtitle}</p>
          </div>
          <div className="row-count-badge">{analyticsPending ? 'Обновляем...' : activeScreen === 'attacks' && analysisMode === 'industry' ? `${formatNumber(attackRows.length)} ${pluralAttacks(attackRows.length)}` : `${formatNumber(visibleRowsCount)} ${analysisMode === 'industry' ? 'трафик' : 'строк'}`}</div>
        </header>
        {error && <div className="panel mb-3 p-3 text-sm text-danger">{error}</div>}
        {note && !error && <div className="panel mb-3 p-3 text-sm text-ink">{note}</div>}
        {content}
      </main>
      {(isParsing || isModePending) && (
        <div className="processing-overlay" role="status" aria-live="polite">
          <ProcessingIndicator />
        </div>
      )}
    </div>
  );
}

function LoadingScreen() {
  return (
    <main className="loading-screen" aria-live="polite" aria-label="Загрузка NeraLens">
      <ProcessingIndicator />
    </main>
  );
}

function NeraLensLogo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="13.5" cy="13.5" r="7.5" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M19.4 19.4 26 26" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
      <circle cx="12.3" cy="12.1" r="2.2" fill="currentColor" />
      <path d="M22.5 6.5h5M25 4v5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.4" opacity=".72" />
    </svg>
  );
}

function EmptyImportScreen({
  error,
  onLogFiles,
  onIndustryFiles,
  onAttackFiles,
  onPickLogs,
  onPickIndustry,
  onPickAttacks,
}: {
  error: string;
  onLogFiles: (files: FileList | File[]) => void;
  onIndustryFiles: (files: FileList | File[]) => void;
  onAttackFiles: (files: FileList | File[]) => void;
  onPickLogs: () => void;
  onPickIndustry: () => void;
  onPickAttacks: () => void;
}) {
  return (
    <section className="panel empty-import-panel">
      <div className="empty-import-head">
        <div>
          <p className="empty-import-kicker">Начало работы</p>
          <h2>Что будем анализировать?</h2>
          <p>Загрузите файл, и NeraLens сам откроет подходящий дашборд. Режим можно поменять позже в настройках.</p>
        </div>
      </div>
      <div className="empty-import-grid">
        <ImportChoiceCard
          icon={<Bot className="h-5 w-5" />}
          title="ИИ-боты"
          description="Покажем, какие ИИ-боты ходят на сайт, какие страницы они читают и как меняется активность."
          meta="CSV"
          onDrop={onLogFiles}
          onPick={onPickLogs}
        />
        <ImportChoiceCard
          icon={<Factory className="h-5 w-5" />}
          title="Отраслевой отчёт"
          description="Соберём картину по отраслям: общий трафик, человеческий трафик, боты и типы атак."
          meta="CSV/TSV"
          onDrop={onIndustryFiles}
          onPick={onPickIndustry}
        />
        <ImportChoiceCard
          icon={<ShieldAlert className="h-5 w-5" />}
          title="Атаки"
          description="Покажем атаки на компании: сколько их было, как долго они шли, сколько запросов заблокировано и из каких стран."
          meta="CSV/XLSX"
          onDrop={onAttackFiles}
          onPick={onPickAttacks}
        />
      </div>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </section>
  );
}

function ImportChoiceCard({
  icon,
  title,
  description,
  meta,
  onDrop,
  onPick,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  meta: string;
  onDrop: (files: FileList | File[]) => void;
  onPick: () => void;
}) {
  return (
    <div className="import-choice-card" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onDrop(event.dataTransfer.files); }}>
      <div className="import-choice-top">
        <span className="settings-icon" aria-hidden="true">{icon}</span>
        <span className="import-choice-meta">{meta}</span>
      </div>
      <div className="import-choice-copy">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <button className="primary-button" type="button" onClick={onPick}>
        <Upload className="h-4 w-4" />
        Загрузить файл
      </button>
    </div>
  );
}
