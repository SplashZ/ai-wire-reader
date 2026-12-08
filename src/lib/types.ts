export type SessionMode = 'premarket' | 'midday' | 'postmarket' | 'offmarket' | 'other';

export type GapLevel = 'high' | 'crowded' | 'partial' | 'priced_in' | 'unknown';

export type AiSegment = 'upstream' | 'midstream' | 'downstream' | 'general';

export interface EntityChip {
  label: string;
  query: string;
  code?: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  unlisted?: boolean;
}

export interface MarketTicker {
  label: string;
  symbol?: string;
  price?: string;
  changePct: string;
  changeNum: number | null;
  detail?: string;
  closed?: boolean;
}

export interface MarketPulseGroup {
  group: string;
  rawLine: string;
  tickers: MarketTicker[];
  closedNote?: string;
  extraTexts?: string[];
}

export interface BannerBlock {
  kind: 'verdict' | 'auto_expand' | 'overview';
  title: string;
  bodyMarkdown: string;
}

export interface P0BadgeTag {
  kind: 'reversal' | 'gap' | 'segment' | 'other';
  text: string;
  gapLevel?: GapLevel;
  segment?: AiSegment;
}

export interface P0Item {
  id: string;
  title: string;
  titleMarkdown: string;
  badges: P0BadgeTag[];
  gapLevel: GapLevel;
  gapLabel: string;
  segments: AiSegment[];
  segmentLabels: string[];
  isReversal: boolean;
  reversalTag?: string;
  primaryTime?: string;
  sources: string[];
  coreFacts?: string;
  domesticCheck?: string;
  directHitsLabel?: string;
  directHitsRaw?: string;
  sectorRippleLabel?: string;
  sectorRippleRaw?: string;
  mappingExtraLines: string[];
  entities: EntityChip[];
  extraLines: string[];
  bodyMarkdown: string;
  rawMarkdown: string;
}

export interface P1Item {
  id: string;
  segment: AiSegment;
  segmentLabel: string;
  categoryLabel?: string;
  time?: string;
  text: string;
  entities: EntityChip[];
}

export interface FallbackBlock {
  id: string;
  markdown: string;
}

export interface BriefingSession {
  id: string;
  date: string;
  mode: SessionMode;
  modeLabel: string;
  time: string;
  heading: string;
  banners: BannerBlock[];
  marketPulseHeading?: string;
  marketPulseGroups: MarketPulseGroup[];
  marketPulseNotes: string[];
  p0Heading?: string;
  p0IntroMarkdown?: string;
  p0Items: P0Item[];
  p0EmptyNote?: string;
  p1Heading?: string;
  p1IntroMarkdown?: string;
  p1Items: P1Item[];
  p1NotesMarkdown?: string;
  threadHeading?: string;
  threadMarkdown?: string;
  telemetryHeading?: string;
  telemetryLines: string[];
  telemetryMarkdown?: string;
  fallbackBlocks: FallbackBlock[];
  rawMarkdown: string;
}

export interface SessionSummary {
  id: string;
  mode: SessionMode;
  modeLabel: string;
  time: string;
  p0Count: number;
  highGapCount: number;
  crowdedCount: number;
  reversalCount: number;
  p1Count: number;
}

export interface DailyReportSummary {
  date: string;
  month: string;
  sessions: SessionSummary[];
  totalP0: number;
  totalHighGap: number;
  totalReversals: number;
  updatedAtMs: number;
}

export interface DailyReport extends DailyReportSummary {
  preambleMarkdown?: string;
  rawMarkdown: string;
  parsedSessions: BriefingSession[];
}

export interface SearchHit {
  id: string;
  date: string;
  sessionId: string;
  mode: SessionMode;
  modeLabel: string;
  time: string;
  kind: 'p0' | 'p1' | 'session';
  title: string;
  snippet: string;
  gapLevel: GapLevel;
  gapLabel: string;
  segments: AiSegment[];
  isReversal: boolean;
  entities: EntityChip[];
}

export interface ReportsMeta {
  reportsDir: string;
  dirExists: boolean;
  isStaticMode: boolean;
  totalReports: number;
  lastScanAt: string;
}

export interface ReportsListResponse {
  meta: ReportsMeta;
  reports: DailyReportSummary[];
}

export interface SearchResponse {
  query: string;
  total: number;
  hits: SearchHit[];
}
