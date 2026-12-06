import type {
  AiSegment,
  BannerBlock,
  BriefingSession,
  DailyReport,
  EntityChip,
  FallbackBlock,
  GapLevel,
  MarketPulseGroup,
  MarketTicker,
  P0Item,
  P1Item,
  SearchHit,
  SessionMode,
} from './types.ts';

export function detectSessionMode(heading: string): { mode: SessionMode; label: string } {
  const h = heading;
  if (/午盘|午休|midday/i.test(h)) {
    return { mode: 'midday', label: '午盘休市' };
  }
  if (/休市|周末|长假|复市|offmarket/i.test(h)) {
    return { mode: 'offmarket', label: '休市前瞻' };
  }
  if (/盘前|早盘|premarket/i.test(h)) {
    return { mode: 'premarket', label: '盘前' };
  }
  if (/盘后|收盘|postmarket/i.test(h)) {
    return { mode: 'postmarket', label: '盘后' };
  }
  return { mode: 'other', label: '简报' };
}

export function detectGapLevel(text: string): { level: GapLevel; label: string } {
  if (/🔴|高信息差|仍有信息差|high\s*(info\s*)?gap|unpriced/i.test(text)) {
    const label = /仍有信息差/.test(text) ? '仍有信息差' : '高信息差';
    return { level: 'high', label };
  }
  if (/🟠|假期已热议|防.*高开兑现|crowded/i.test(text)) {
    return { level: 'crowded', label: '假期已热议·防兑现' };
  }
  if (/🟡|部分扩散|partial/i.test(text)) {
    return { level: 'partial', label: '部分扩散' };
  }
  if (/🟢|已充分发酵|priced\s*in/i.test(text)) {
    return { level: 'priced_in', label: '已充分发酵' };
  }
  return { level: 'unknown', label: '' };
}

export function detectSegments(text: string): { segments: AiSegment[]; labels: string[] } {
  const segs: AiSegment[] = [];
  const labels: string[] = [];
  const push = (s: AiSegment, l: string) => {
    if (!segs.includes(s)) {
      segs.push(s);
      labels.push(l);
    }
  };
  if (/上游|算力|芯片|半导体|代工|光模块|设备|HBM|CoWoS|出口管制|upstream/i.test(text)) {
    push('upstream', '上游算力');
  }
  if (/中游|大模型|基础模型|推理模型|开源模型|LLM|midstream/i.test(text)) {
    push('midstream', '中游模型');
  }
  if (/下游|AI应用|应用|端侧|眼镜|机器人|具身|Agent|智能体|编程|SaaS|自动驾驶|downstream/i.test(text)) {
    push('downstream', '下游应用');
  }
  if (segs.length === 0) {
    push('general', 'AI综合');
  }
  return { segments: segs, labels };
}

export function detectReversal(text: string): { isReversal: boolean; tag?: string } {
  if (/⚠️|辟谣|否认|澄清|官方回应|反转|denies|rebut|reversal/i.test(text)) {
    return { isReversal: true, tag: '辟谣 / 官方回应' };
  }
  if (/🔄|多源实锤|二次实锤|corroborat/i.test(text)) {
    return { isReversal: true, tag: '多源实锤' };
  }
  return { isReversal: false };
}

function cleanInlineMd(s: string): string {
  return s
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

export function extractEntitiesFromMapping(
  text: string,
  defaultSentiment: 'positive' | 'negative' | 'neutral' = 'neutral',
): EntityChip[] {
  if (!text) return [];
  const chips: EntityChip[] = [];
  const seen = new Set<string>();

  // Split by directional markers like 利好 / 承压 / 利空 / 中性
  const segments: Array<{ sentiment: 'positive' | 'negative' | 'neutral'; body: string }> = [];
  const dirRegex = /(利好|受益|积极|偏多|承压|利空|偏空|风险|中性|分化|Positive|Headwind)[：: ]*/gi;
  let lastIndex = 0;
  let currentSentiment: 'positive' | 'negative' | 'neutral' = defaultSentiment;
  let m: RegExpExecArray | null;

  while ((m = dirRegex.exec(text)) !== null) {
    if (m.index > lastIndex) {
      segments.push({ sentiment: currentSentiment, body: text.slice(lastIndex, m.index) });
    }
    const kw = m[1].toLowerCase();
    if (/利好|受益|积极|偏多|positive/.test(kw)) currentSentiment = 'positive';
    else if (/承压|利空|偏空|风险|headwind/.test(kw)) currentSentiment = 'negative';
    else currentSentiment = 'neutral';
    lastIndex = dirRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    segments.push({ sentiment: currentSentiment, body: text.slice(lastIndex) });
  }

  for (const seg of segments) {
    const cleaned = seg.body
      .replace(/^[\s\-—–|｜;；，,、:：]+/, '')
      .replace(/[\s;；|｜。.]+$/, '');
    if (!cleaned) continue;

    // Prefer splitting by Chinese/English delimiters while keeping parenthetical codes attached
    const rawParts = cleaned.split(/[、，,;；|｜]+/).map((p) => p.trim()).filter(Boolean);
    for (const rawPart of rawParts) {
      const part = cleanInlineMd(rawPart).replace(/^(相关|代表标的|包括|如|等)[：: ]*/, '').trim();
      if (!part || part.length < 2 || part.length > 52) continue;
      // Skip purely descriptive prose fragments without tickers or concise entity look
      const codeMatch = part.match(/\b(\d{6}(?:\.[A-Z]{2})?|\d{4,5}\.HK|[A-Z]{2,5})\b/);
      const hasArrow = /→|->/.test(part);
      const isUnlisted = /未上市|生态/.test(part);
      if (!codeMatch && !hasArrow && !isUnlisted && part.length > 22) continue;

      let query = part;
      if (hasArrow) {
        const right = part.split(/→|->/).pop()?.trim() || part;
        query = right.replace(/\b(\d{6}(?:\.[A-Z]{2})?|\d{4,5}\.HK)\b/g, '').replace(/[()（）]/g, '').trim() || right;
      } else {
        query = part
          .replace(/\b(\d{6}(?:\.[A-Z]{2})?|\d{4,5}\.HK)\b/g, '')
          .replace(/[（(][^）)]*[）)]/g, '')
          .trim();
      }
      if (!query && codeMatch) query = codeMatch[1];
      if (!query) continue;

      const dedupeKey = `${part.toLowerCase()}|${seg.sentiment}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      chips.push({
        label: part,
        query,
        code: codeMatch ? codeMatch[1] : undefined,
        sentiment: seg.sentiment,
        unlisted: isUnlisted,
      });
    }
  }
  return chips;
}

function parseMarketPulseLine(line: string): MarketPulseGroup | null {
  const trimmed = line.replace(/^[-*•]\s*/, '').trim();
  if (!trimmed) return null;

  let group = '外盘风向标';
  let body = trimmed;
  const grpMatch = trimmed.match(/^(?:\*\*)?([^：:]{2,18})(?:\*\*)?[：:]\s*(.+)$/);
  if (grpMatch) {
    group = cleanInlineMd(grpMatch[1]);
    body = grpMatch[2];
  }

  const tickers: MarketTicker[] = [];
  const parts = body.split(/[｜|、，,;；]+/).map((s) => s.trim()).filter(Boolean);
  for (const raw of parts) {
    const p = cleanInlineMd(raw);
    const pctMatch = p.match(/([+-]?\d+(?:\.\d+)?%)/);
    const closedMatch = /休市/.test(p);
    if (!pctMatch && !closedMatch) continue;

    const symMatch = p.match(/\b([A-Z]{2,5}|\d{4}\.HK)\b/);
    let label = p;
    let detail = '';
    if (pctMatch) {
      const idx = p.indexOf(pctMatch[1]);
      label = p.slice(0, idx).trim();
      detail = p.slice(idx + pctMatch[1].length).replace(/^[（(\s]+|[）)\s]+$/g, '').trim();
    } else {
      label = p.replace(/休市.*$/, '').trim();
      detail = '0交易日';
    }
    label = label.replace(/[（(][^）)]*[）)]$/, (m) => m).trim() || (symMatch ? symMatch[1] : p);
    const changePct = pctMatch ? pctMatch[1] : '休市';
    const changeNum = pctMatch ? Number.parseFloat(pctMatch[1].replace('%', '')) : null;
    tickers.push({
      label,
      symbol: symMatch ? symMatch[1] : undefined,
      changePct,
      changeNum: Number.isNaN(changeNum ?? NaN) ? null : changeNum,
      detail: detail || undefined,
      closed: closedMatch && !pctMatch,
    });
  }

  if (tickers.length === 0) return null;
  return { group, rawLine: trimmed, tickers };
}

function parseP0Block(blockLines: string[], idPrefix: string): P0Item[] {
  const items: P0Item[] = [];
  // Group lines into individual P0 entries (either top-level bullets `- **[` or subheadings `####` / numbered `1. **`)
  const groups: string[][] = [];
  let current: string[] = [];

  for (const line of blockLines) {
    const isNewEntry =
      /^(?:[-*]\s+\*\*|\d+\.\s+\*\*|####\s+)/.test(line) &&
      !/^\s{2,}[-*]/.test(line);
    if (isNewEntry) {
      if (current.length > 0) groups.push(current);
      current = [line];
    } else if (current.length > 0) {
      current.push(line);
    } else if (line.trim()) {
      current = [line];
    }
  }
  if (current.length > 0) groups.push(current);

  groups.forEach((lines, idx) => {
    const rawMarkdown = lines.join('\n').trim();
    if (!rawMarkdown) return;

    const headRaw = lines[0]
      .replace(/^(?:[-*]\s+|\d+\.\s+|#{3,5}\s+)/, '')
      .trim();
    const headClean = cleanInlineMd(headRaw);

    const gap = detectGapLevel(headClean + ' ' + rawMarkdown.slice(0, 260));
    const segs = detectSegments(headClean);
    const rev = detectReversal(headClean);

    // Strip leading bracket tags like [🔴 高信息差] [上游算力] from display title
    let title = headClean
      .replace(/^(?:\[[^\]]+\]\s*)+/, '')
      .replace(/^(?:🔴|🟠|🟡|🟢|⚠️|🔄)\s*(?:高信息差|仍有信息差|假期已热议[^｜|]*|部分扩散|已充分发酵|辟谣\/官方回应|多源实锤更新)?\s*[｜|·]?\s*/, '')
      .trim();
    if (!title) title = headClean;

    let sourceLine: string | undefined;
    let sourceUrl: string | undefined;
    let coreFacts: string | undefined;
    let domesticCheck: string | undefined;
    let directHitsRaw: string | undefined;
    let sectorRippleRaw: string | undefined;
    const extraLines: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const l = lines[i].trim();
      if (!l) continue;
      const bodyLine = l.replace(/^[-*•]\s*/, '');

      if (/^(?:\*\*)?(?:一手来源|来源与时间|Source)/i.test(bodyLine)) {
        const val = bodyLine.replace(/^(?:\*\*)?(?:一手来源与时间|一手来源|来源与时间|Source\s*&?\s*Time?)(?:\*\*)?[：:]\s*/i, '');
        sourceLine = val;
        const urlMatch = val.match(/\]\((https?:\/\/[^)\s]+)\)/) || val.match(/(https?:\/\/[^\s)]+)/);
        if (urlMatch) sourceUrl = urlMatch[1];
      } else if (/^(?:\*\*)?(?:核心事实|Core\s*Facts)/i.test(bodyLine)) {
        coreFacts = bodyLine.replace(/^(?:\*\*)?(?:核心事实|Core\s*Facts)(?:\*\*)?[：:]\s*/i, '');
      } else if (/^(?:\*\*)?(?:国内信息差|国内发酵|Domestic\s*Wire)/i.test(bodyLine)) {
        domesticCheck = bodyLine.replace(/^(?:\*\*)?(?:国内信息差\s*\/?\s*发酵度?|国内信息差|国内发酵度?|Domestic\s*Wire\s*Check)(?:\*\*)?[：:]\s*/i, '');
      } else if (/^(?:\*\*)?(?:核心直击|Direct\s*Hits)/i.test(bodyLine)) {
        directHitsRaw = bodyLine.replace(/^(?:\*\*)?(?:核心直击(?:（[^）]*）|\([^)]*\))?|Direct\s*Hits(?:\([^)]*\))?)(?:\*\*)?[：:]\s*/i, '');
      } else if (/^(?:\*\*)?(?:板块扩散|Sector\s*Ripple)/i.test(bodyLine)) {
        sectorRippleRaw = bodyLine.replace(/^(?:\*\*)?(?:板块扩散(?:（[^）]*）|\([^)]*\))?|Sector\s*Ripple(?:\([^)]*\))?)(?:\*\*)?[：:]\s*/i, '');
      } else if (/^(?:\*\*)?(?:产业链多空映射|Supply-Chain)/i.test(bodyLine)) {
        const inlineRest = bodyLine.replace(/^(?:\*\*)?(?:产业链多空映射|Supply-Chain[^：:]*)(?:\*\*)?[：:]\s*/i, '');
        if (inlineRest) extraLines.push(inlineRest);
      } else {
        extraLines.push(l);
      }
    }

    const directEntities = directHitsRaw ? extractEntitiesFromMapping(directHitsRaw) : [];
    const rippleEntities = sectorRippleRaw ? extractEntitiesFromMapping(sectorRippleRaw) : [];

    items.push({
      id: `${idPrefix}-p0-${idx}`,
      title,
      gapLevel: gap.level,
      gapLabel: gap.label,
      segments: segs.segments,
      segmentLabels: segs.labels,
      isReversal: rev.isReversal,
      reversalTag: rev.tag,
      sourceLine,
      sourceUrl,
      coreFacts,
      domesticCheck,
      directHitsRaw,
      sectorRippleRaw,
      directEntities,
      rippleEntities,
      extraLines,
      rawMarkdown,
    });
  });

  return items;
}

function parseP1Block(blockLines: string[], idPrefix: string): P1Item[] {
  const items: P1Item[] = [];
  let activeSegment: AiSegment = 'general';
  let activeSegLabel = 'AI综合';

  for (let i = 0; i < blockLines.length; i++) {
    const raw = blockLines[i].trim();
    if (!raw) continue;

    // Check if this line is a sub-category header like "**上游算力**" or "#### 上游算力"
    const isSubHeading =
      /^####\s+/.test(raw) ||
      (/^\*\*[^*]{2,14}\*\*[：:]?$/.test(raw) && !/^[-*]/.test(raw));
    if (isSubHeading) {
      const seg = detectSegments(raw);
      activeSegment = seg.segments[0];
      activeSegLabel = seg.labels[0];
      continue;
    }

    if (/^[-*•]\s+/.test(raw) || /^\d+\.\s+/.test(raw)) {
      const content = raw.replace(/^(?:[-*•]\s+|\d+\.\s+)/, '').trim();
      if (!content) continue;
      const explicitSeg = detectSegments(content);
      const seg = explicitSeg.segments[0] !== 'general' ? explicitSeg.segments[0] : activeSegment;
      const label = explicitSeg.segments[0] !== 'general' ? explicitSeg.labels[0] : activeSegLabel;
      items.push({
        id: `${idPrefix}-p1-${items.length}`,
        segment: seg,
        segmentLabel: label,
        text: content,
        entities: extractEntitiesFromMapping(content, 'neutral'),
      });
    }
  }
  return items;
}

function parseSessionBody(
  date: string,
  index: number,
  heading: string,
  bodyLines: string[],
  rawMarkdown: string,
): BriefingSession {
  const { mode, label: modeLabel } = detectSessionMode(heading);
  const timeMatch = heading.match(/(\d{1,2}:\d{2})/);
  const time = timeMatch ? timeMatch[1].padStart(5, '0') : '';
  const sessionId = `${date}-${index}-${mode}`;

  const banners: BannerBlock[] = [];
  const marketPulseGroups: MarketPulseGroup[] = [];
  let p0Items: P0Item[] = [];
  let p0EmptyNote: string | undefined;
  let p1Items: P1Item[] = [];
  let threadMarkdown: string | undefined;
  const telemetryLines: string[] = [];
  const fallbackBlocks: FallbackBlock[] = [];

  type SectionKind = 'intro' | 'overview' | 'pulse' | 'p0' | 'p1' | 'thread' | 'telemetry' | 'other';
  interface RawSection {
    kind: SectionKind;
    headingLine?: string;
    lines: string[];
  }

  const sections: RawSection[] = [];
  let current: RawSection = { kind: 'intro', lines: [] };

  const flush = () => {
    if (current.headingLine || current.lines.some((l) => l.trim().length > 0)) {
      sections.push(current);
    }
  };

  for (const line of bodyLines) {
    const trimmed = line.trim();
    // Detect level-3 headings or bold top-level section markers
    const isH3 = /^###\s+/.test(trimmed);
    const isBoldHeader = /^\*\*(?:🔥|📌|🔗|📊|📈|🧭)[^*]+\*\*[：:]?$/.test(trimmed);

    if (isH3 || isBoldHeader) {
      const cleanH = trimmed.replace(/^###\s+/, '');
      let nextKind: SectionKind = 'other';
      if (/🔥|P0\s*重大|P0\s*硬核|P0\s*Breaking/i.test(cleanH)) nextKind = 'p0';
      else if (/📌|P1\s*重点|P1\s*Watchlist/i.test(cleanH)) nextKind = 'p1';
      else if (/🔗|主线串联|Timeline/i.test(cleanH)) nextKind = 'thread';
      else if (/📊|抓取与降噪|统计|Telemetry/i.test(cleanH)) nextKind = 'telemetry';
      else if (/📈|风向标|Market\s*Pulse/i.test(cleanH)) nextKind = 'pulse';
      else if (/🧭|复市开盘总览|开盘总览|Reopen\s*Overview/i.test(cleanH)) nextKind = 'overview';

      flush();
      current = { kind: nextKind, headingLine: trimmed, lines: [] };
      continue;
    }

    current.lines.push(line);
  }
  flush();

  for (const sec of sections) {
    if (sec.kind === 'intro') {
      const unclaimed: string[] = [];
      for (const line of sec.lines) {
        const t = line.trim();
        if (!t) {
          unclaimed.push(line);
          continue;
        }
        if (/^>?\s*ℹ️/.test(t) || /检测到休市期间未运行/.test(t)) {
          banners.push({
            kind: 'auto_expand',
            title: '盘前自动休市补扫',
            bodyMarkdown: t.replace(/^>\s*/, ''),
          });
        } else if (/^>?\s*⚡/.test(t) || /13:00\s*开盘前结论/.test(t)) {
          banners.push({
            kind: 'verdict',
            title: '13:00 开盘前结论',
            bodyMarkdown: t.replace(/^>\s*/, ''),
          });
        } else if (/^[-*]?\s*\*\*?(?:上游算力|中游云与模型|下游应用|港股与中概|中概)/.test(t) && /[+-]?\d+\.\d+%|休市/.test(t)) {
          const parsed = parseMarketPulseLine(t);
          if (parsed) marketPulseGroups.push(parsed);
          else unclaimed.push(line);
        } else if (/^(?:📊|🆕)/.test(t)) {
          telemetryLines.push(t);
        } else {
          unclaimed.push(line);
        }
      }
      const leftover = unclaimed.join('\n').trim();
      if (leftover) {
        fallbackBlocks.push({ id: `${sessionId}-fb-${fallbackBlocks.length}`, markdown: leftover });
      }
    } else if (sec.kind === 'overview') {
      const md = sec.lines.join('\n').trim();
      if (md) {
        banners.push({
          kind: 'overview',
          title: cleanInlineMd((sec.headingLine || '复市开盘总览').replace(/^###\s+/, '')).replace(/^🧭\s*/, ''),
          bodyMarkdown: md,
        });
      }
    } else if (sec.kind === 'pulse') {
      const unclaimed: string[] = [];
      for (const line of sec.lines) {
        const t = line.trim();
        if (!t) continue;
        const parsed = parseMarketPulseLine(t);
        if (parsed) marketPulseGroups.push(parsed);
        else unclaimed.push(line);
      }
      if (unclaimed.length > 0) {
        fallbackBlocks.push({
          id: `${sessionId}-fb-${fallbackBlocks.length}`,
          markdown: `${sec.headingLine || ''}\n${unclaimed.join('\n')}`.trim(),
        });
      }
    } else if (sec.kind === 'p0') {
      const nonEmpty = sec.lines.filter((l) => l.trim().length > 0);
      const joined = nonEmpty.join(' ');
      if (nonEmpty.length <= 2 && /无\s*P0|风平浪静|暂无新增突发/.test(joined)) {
        p0EmptyNote = cleanInlineMd(joined);
      } else {
        const parsed = parseP0Block(sec.lines, sessionId);
        if (parsed.length > 0) {
          p0Items = p0Items.concat(parsed);
        } else if (nonEmpty.length > 0) {
          fallbackBlocks.push({
            id: `${sessionId}-fb-${fallbackBlocks.length}`,
            markdown: `${sec.headingLine || ''}\n${sec.lines.join('\n')}`.trim(),
          });
        }
      }
    } else if (sec.kind === 'p1') {
      const parsed = parseP1Block(sec.lines, sessionId);
      if (parsed.length > 0) {
        p1Items = p1Items.concat(parsed);
      } else {
        const md = sec.lines.join('\n').trim();
        if (md) {
          fallbackBlocks.push({
            id: `${sessionId}-fb-${fallbackBlocks.length}`,
            markdown: `${sec.headingLine || ''}\n${md}`.trim(),
          });
        }
      }
    } else if (sec.kind === 'thread') {
      const md = sec.lines.join('\n').trim();
      if (md) threadMarkdown = md;
    } else if (sec.kind === 'telemetry') {
      for (const l of sec.lines) {
        const t = l.trim();
        if (t) telemetryLines.push(t);
      }
    } else {
      const md = `${sec.headingLine ? sec.headingLine + '\n' : ''}${sec.lines.join('\n')}`.trim();
      if (md) {
        fallbackBlocks.push({ id: `${sessionId}-fb-${fallbackBlocks.length}`, markdown: md });
      }
    }
  }

  return {
    id: sessionId,
    date,
    mode,
    modeLabel,
    time,
    heading,
    banners,
    marketPulseGroups,
    p0Items,
    p0EmptyNote,
    p1Items,
    threadMarkdown,
    telemetryLines,
    fallbackBlocks,
    rawMarkdown: rawMarkdown.trim(),
  };
}

export function parseDailyReport(date: string, rawMarkdown: string, updatedAtMs: number): DailyReport {
  const normalized = rawMarkdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  // Split by level-2 session headers like `## 【午盘休市】11:45 简报` or tolerant `## 盘前 ...`
  const sessionChunks: Array<{ heading: string; lines: string[]; raw: string }> = [];
  let curHeading = '';
  let curLines: string[] = [];
  let curRawLines: string[] = [];

  const isSessionHeader = (line: string): boolean => {
    return /^##\s+(?:【[^】]+】|(?:\[[^\]]+\])|(?:盘前|午盘|盘后|休市|周末|Pre-?market|Midday|Post-?market|Off-?market))/i.test(
      line.trim(),
    );
  };

  for (const line of lines) {
    if (isSessionHeader(line)) {
      if (curHeading || curLines.some((l) => l.trim())) {
        sessionChunks.push({
          heading: curHeading || `${date} 简报`,
          lines: curLines,
          raw: curRawLines.join('\n'),
        });
      }
      curHeading = line.replace(/^##\s+/, '').trim();
      curLines = [];
      curRawLines = [line];
    } else {
      curLines.push(line);
      curRawLines.push(line);
    }
  }
  if (curHeading || curLines.some((l) => l.trim())) {
    sessionChunks.push({
      heading: curHeading || `${date} 简报`,
      lines: curLines,
      raw: curRawLines.join('\n'),
    });
  }

  const parsedSessions = sessionChunks.map((ch, idx) =>
    parseSessionBody(date, idx, ch.heading, ch.lines, ch.raw),
  );

  const sessions = parsedSessions.map((s) => ({
    id: s.id,
    mode: s.mode,
    modeLabel: s.modeLabel,
    time: s.time,
    p0Count: s.p0Items.length,
    highGapCount: s.p0Items.filter((p) => p.gapLevel === 'high').length,
    crowdedCount: s.p0Items.filter((p) => p.gapLevel === 'crowded').length,
    reversalCount: s.p0Items.filter((p) => p.isReversal).length,
    p1Count: s.p1Items.length,
  }));

  return {
    date,
    month: date.slice(0, 7),
    sessions,
    totalP0: sessions.reduce((acc, s) => acc + s.p0Count, 0),
    totalHighGap: sessions.reduce((acc, s) => acc + s.highGapCount, 0),
    totalReversals: sessions.reduce((acc, s) => acc + s.reversalCount, 0),
    updatedAtMs,
    rawMarkdown: normalized,
    parsedSessions,
  };
}

export function searchReports(
  reports: DailyReport[],
  params: {
    q?: string;
    mode?: SessionMode | 'all';
    segment?: AiSegment | 'all';
    gap?: GapLevel | 'all';
    onlyReversal?: boolean;
  },
): SearchHit[] {
  const q = (params.q || '').trim().toLowerCase();
  const modeFilter = params.mode && params.mode !== 'all' ? params.mode : null;
  const segFilter = params.segment && params.segment !== 'all' ? params.segment : null;
  const gapFilter = params.gap && params.gap !== 'all' ? params.gap : null;
  const onlyRev = Boolean(params.onlyReversal);

  const hits: SearchHit[] = [];

  for (const rep of reports) {
    for (const sess of rep.parsedSessions) {
      if (modeFilter && sess.mode !== modeFilter) continue;

      let matchedInsideSession = false;

      for (const p0 of sess.p0Items) {
        if (segFilter && !p0.segments.includes(segFilter)) continue;
        if (gapFilter && p0.gapLevel !== gapFilter) continue;
        if (onlyRev && !p0.isReversal) continue;
        if (q && !p0.rawMarkdown.toLowerCase().includes(q)) continue;

        matchedInsideSession = true;
        hits.push({
          id: p0.id,
          date: rep.date,
          sessionId: sess.id,
          mode: sess.mode,
          modeLabel: sess.modeLabel,
          time: sess.time,
          kind: 'p0',
          title: p0.title,
          snippet: p0.coreFacts || cleanInlineMd(p0.rawMarkdown).slice(0, 180),
          gapLevel: p0.gapLevel,
          gapLabel: p0.gapLabel,
          segments: p0.segments,
          isReversal: p0.isReversal,
          entities: [...p0.directEntities, ...p0.rippleEntities].slice(0, 8),
        });
      }

      if (!gapFilter && !onlyRev) {
        for (const p1 of sess.p1Items) {
          if (segFilter && p1.segment !== segFilter) continue;
          if (q && !p1.text.toLowerCase().includes(q)) continue;

          matchedInsideSession = true;
          hits.push({
            id: p1.id,
            date: rep.date,
            sessionId: sess.id,
            mode: sess.mode,
            modeLabel: sess.modeLabel,
            time: sess.time,
            kind: 'p1',
            title: cleanInlineMd(p1.text),
            snippet: '',
            gapLevel: 'unknown',
            gapLabel: '',
            segments: [p1.segment],
            isReversal: false,
            entities: p1.entities.slice(0, 5),
          });
        }
      }

      // Fallback match against thread/banners/unparsed markdown when keyword matches
      if (q && !matchedInsideSession && !segFilter && !gapFilter && !onlyRev) {
        if (sess.rawMarkdown.toLowerCase().includes(q)) {
          const idx = sess.rawMarkdown.toLowerCase().indexOf(q);
          const start = Math.max(0, idx - 60);
          const snippet = cleanInlineMd(sess.rawMarkdown.slice(start, start + 200));
          hits.push({
            id: `${sess.id}-match`,
            date: rep.date,
            sessionId: sess.id,
            mode: sess.mode,
            modeLabel: sess.modeLabel,
            time: sess.time,
            kind: 'session',
            title: sess.heading,
            snippet,
            gapLevel: 'unknown',
            gapLabel: '',
            segments: ['general'],
            isReversal: false,
            entities: [],
          });
        }
      }
    }
  }

  return hits;
}
