export type AgentGroup =
  | 'ai_data_scraper_bot'
  | 'ai_assistant_bot'
  | 'ai_agent_bot'
  | 'ai_bot_search_crawler';

export type PageType = 'technical' | 'service' | 'file' | 'other';
export type AnalysisMode = 'logs' | 'industry';
export type ImportedFileKind = AnalysisMode | 'attacks';

export interface LogRow {
  sid?: string;
  datetimeRaw: string;
  dateRaw?: string;
  parsedAt: Date | null;
  date: string;
  requestCount?: number;
  hour: number | null;
  minute: number | null;
  httpUserAgent: string;
  uniqId: string;
  path: string;
  country: string;
  asn: string;
  subnet: string;
  netname: string;
  requestStatus: string;
  botType: string;
  agentGroup: AgentGroup;
  host?: string;
  sslsignName?: string;
  uaGroup?: string;
  section: string;
  pageType: PageType;
}

export interface ImportedFileMeta {
  id: string;
  kind: ImportedFileKind;
  name: string;
  rowCount: number;
  uploadedAt: string;
}

export interface IndustryRow {
  industry: string;
  date: string;
  allTrafic: number;
  badBotsPercent: number;
  goodBotsPercent: number;
  humansPercent: number;
  checkPercent?: number;
  botsPercent: number;
  strongBotsPercent: number;
  mobileBotsPercent: number;
  desktopBotsPercent: number;
  unknownBotsPercent: number;
  dataCentersPercent: number;
  apiPercent: number;
  ruPercent: number;
  foreignPercent: number;
  parsersPercent: number;
  credsPercent: number;
  scanerPercent: number;
  paymentsCrackPercent: number;
  smsPushBomberPercent: number;
}

export interface AttackRow {
  clientName: string;
  industry: string;
  hashedSid: string;
  startUtc: string;
  endUtc: string;
  date: string;
  hour: number;
  durationMinutes: number;
  peakBlockedPerMinute: number;
  blockedInAttack: number;
  uniqueIps: number;
  uniqueCountries: number;
  uniqueSubnets: number;
  attacksInPeriod: number;
}

export interface AttackIndustryStat {
  industry: string;
  uniqClients: number;
  totalAttacks: number;
  avgDurationMinutes: number;
  avgAttackVolume: number;
  largestAttackVolume: number;
  avgUniqueIps: number;
  avgUniqueCountries: number;
  avgUniqueSubnets: number;
}

export interface AttackCountryRow {
  countryCode: string;
  totalBlocked: number;
}

export interface TextFilePayload {
  name: string;
  content: string;
}

export interface FiltersState {
  dateFrom: string;
  dateTo: string;
  agentGroups: AgentGroup[];
  agentDetails: string[];
  companies: string[];
  requestStatuses: string[];
  sections: string[];
  excludedSections: string[];
  countries: string[];
  pathQuery: string;
}

export interface ParsedLogResult {
  rows: LogRow[];
  rowCount: number;
  detectedColumns: string[];
  usedUaGroupColumn: boolean;
}

export interface ParsedIndustryResult {
  rows: IndustryRow[];
  rowCount: number;
  detectedColumns: string[];
}

export interface ParsedAttackResult {
  rows: AttackRow[];
  rowCount: number;
  detectedColumns: string[];
}

export interface SitemapUrl {
  url: string;
  path: string;
  title: string;
  group: string;
  depth: number;
  lastmod: string;
  changefreq: string;
  priority: string;
}

export interface RobotsRule {
  agent: string;
  directive: 'disallow' | 'crawl-delay' | 'sitemap' | 'clean-param';
  value: string;
}

export interface PersistedState {
  version: number;
  analysisMode: AnalysisMode;
  rows: LogRow[];
  industryRows: IndustryRow[];
  attackRows: AttackRow[];
  attackIndustryStats: AttackIndustryStat[];
  attackCountries: AttackCountryRow[];
  files: ImportedFileMeta[];
  sitemapFiles: TextFilePayload[];
  robotsTxt: string;
  servicepipeLogs: boolean;
}

export const emptyFilters: FiltersState = {
  dateFrom: '',
  dateTo: '',
  agentGroups: [],
  agentDetails: [],
  companies: [],
  requestStatuses: [],
  sections: [],
  excludedSections: [],
  countries: [],
  pathQuery: '',
};

export function normalizeFilters(filters?: Partial<FiltersState> | null): FiltersState {
  return {
    dateFrom: filters?.dateFrom ?? '',
    dateTo: filters?.dateTo ?? '',
    agentGroups: Array.isArray(filters?.agentGroups) ? filters.agentGroups : [],
    agentDetails: Array.isArray(filters?.agentDetails) ? filters.agentDetails : [],
    companies: Array.isArray(filters?.companies) ? filters.companies : [],
    requestStatuses: Array.isArray(filters?.requestStatuses) ? filters.requestStatuses : [],
    sections: Array.isArray(filters?.sections) ? filters.sections : [],
    excludedSections: Array.isArray(filters?.excludedSections) ? filters.excludedSections : [],
    countries: Array.isArray(filters?.countries) ? filters.countries : [],
    pathQuery: filters?.pathQuery ?? '',
  };
}
