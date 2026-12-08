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
  P0BadgeTag,
  P0Item,
  P1Item,
  SearchHit,
  SessionMode,
} from './types.ts';

export function detectSessionMode(heading: string): { mode: SessionMode; label: string } {
  const h = heading;
  if (/午盘|午休|midday/i.test(h)) {
    const label = /复查/.test(h) ? '午盘复查' : '午盘休市';
    return { mode: 'midday', label };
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
  if (/🟢|已充分发酵|已落地国内|晚间已发酵|复市必看|priced\s*in/i.test(text)) {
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
  if (/上游|算力|芯片|半导体|代工|光模块|光互联|设备|存储|电力|HBM|CoWoS|出口管制|upstream/i.test(text)) {
    push('upstream', '上游算力');
  }
  if (/中游|大模型|基础模型|推理模型|开源模型|国模|LLM|midstream/i.test(text)) {
    push('midstream', '中游模型');
  }
  if (/下游|AI应用|应用|端侧|眼镜|机器人|具身|智驾|网安|网络安全|抗量子|Agent|智能体|编程|SaaS|自动驾驶|downstream/i.test(text)) {
    push('downstream', '下游应用');
  }
  if (segs.length === 0) {
    push('general', 'AI综合');
  }
  return { segments: segs, labels };
}

export function detectReversal(text: string): { isReversal: boolean; tag?: string } {
  if (/⚠️|辟谣|否认|澄清|官方回应|反转|denies|rebut|reversal/i.test(text)) {
    return { isReversal: true, tag: '辟谣 / 澄清' };
  }
  if (/🔄|多源实锤|二次实锤|官方联合声明|corroborat/i.test(text)) {
    return { isReversal: true, tag: '多源实锤 / 升级' };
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

function dedentLines(lines: string[]): string {
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length === 0) return '';
  const minIndent = Math.min(...nonEmpty.map((l) => l.match(/^(\s*)/)?.[1].length ?? 0));
  return lines
    .map((l) => (l.length >= minIndent ? l.slice(minIndent) : l.trimStart()))
    .join('\n')
    .trim();
}

function cleanSectionHeading(rawHeading: string, stripLeadingIcons = true): string {
  let s = rawHeading
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/[：:]\s*$/, '')
    .trim();
  if (stripLeadingIcons) {
    s = s.replace(/^(?:🔥|📌|🔗|📊|📈|🧭)\s*/, '').trim();
  }
  return cleanInlineMd(s);
}

function extractLeadingBracketTags(headRaw: string): {
  rawTags: string[];
  tagsText: string;
  titleMarkdown: string;
  cleanTitle: string;
} {
  // Remove leading number like "1. " or "2) "
  let rest = headRaw.replace(/^\d+[.)、]\s*/, '').trim();
  // Unwrap whole-line bold wrapper like "**`[tag]` Title**"
  if (/^\*\*.*\*\*$/.test(rest) && !rest.slice(2, -2).includes('**')) {
    rest = rest.slice(2, -2).trim();
  }

  const rawTags: string[] = [];

  // Pull off consecutive [...] tags (allowing optional backticks or ** around each tag)
  while (true) {
    const m = rest.match(/^(?:\*\*|`)*\[([^\]]+)\](?:\*\*|`)*\s*/);
    if (!m) break;
    rawTags.push(cleanInlineMd(m[1]));
    rest = rest.slice(m[0].length).trim();
  }

  // Strip stray unbalanced leading/trailing ** left after extracting tags from "**[tag] Title**"
  if (rest.startsWith('**') && !rest.endsWith('**')) {
    rest = rest.slice(2).trim();
  } else if (rest.endsWith('**') && !rest.startsWith('**')) {
    rest = rest.slice(0, -2).trim();
  }

  const titleMarkdown = rest || headRaw;
  return {
    rawTags,
    tagsText: rawTags.join(' '),
    titleMarkdown,
    cleanTitle: cleanInlineMd(titleMarkdown) || cleanInlineMd(headRaw),
  };
}

function buildP0Badges(
  rawTags: string[],
  rev: { isReversal: boolean; tag?: string },
  gap: { level: GapLevel; label: string },
  segs: { segments: AiSegment[]; labels: string[] },
): P0BadgeTag[] {
  if (rawTags.length === 0) {
    const fallback: P0BadgeTag[] = [];
    if (rev.isReversal) {
      fallback.push({ kind: 'reversal', text: rev.tag || '辟谣 / 反转' });
    }
    if (gap.level !== 'unknown') {
      fallback.push({ kind: 'gap', text: gap.label, gapLevel: gap.level });
    }
    segs.segments.forEach((s, i) => {
      fallback.push({ kind: 'segment', text: segs.labels[i], segment: s });
    });
    return fallback;
  }

  const badges: P0BadgeTag[] = [];
  for (const tag of rawTags) {
    const tagGap = detectGapLevel(tag);
    const tagRev = detectReversal(tag);
    const tagSeg = detectSegments(tag);

    // Strip only leading visual indicator emoji (UI renders matching colored dot/icon)
    const displayText = tag.replace(/^(?:🔴|🟠|🟡|🟢|🔄|⚠️)\s*/, '').trim() || tag;

    if (tagGap.level !== 'unknown') {
      badges.push({ kind: 'gap', text: displayText, gapLevel: tagGap.level });
    } else if (tagRev.isReversal) {
      badges.push({ kind: 'reversal', text: displayText });
    } else if (tagSeg.segments[0] !== 'general') {
      badges.push({ kind: 'segment', text: displayText, segment: tagSeg.segments[0] });
    } else {
      badges.push({ kind: 'other', text: displayText });
    }
  }
  return badges;
}

export function extractEntitiesFromMapping(
  text: string,
  defaultSentiment: 'positive' | 'negative' | 'neutral' = 'neutral',
): EntityChip[] {
  if (!text) return [];
  const chips: EntityChip[] = [];
  const seenQuery = new Set<string>();

  const segments: Array<{ sentiment: 'positive' | 'negative' | 'neutral'; body: string }> = [];
  const dirRegex =
    /(强利好|直接利好|利好|受益|积极|偏多|催化|主动去依赖|重度承压|直接承压|短期承压|早盘承压|情绪承压|监管\/制裁承压|承压|利空|偏空|受损方|中性|分化|Positive|Headwind)[：: ]*/gi;
  let lastIndex = 0;
  let currentSentiment: 'positive' | 'negative' | 'neutral' = defaultSentiment;
  let m: RegExpExecArray | null;

  while ((m = dirRegex.exec(text)) !== null) {
    if (m.index > lastIndex) {
      segments.push({ sentiment: currentSentiment, body: text.slice(lastIndex, m.index) });
    }
    const kw = m[1].toLowerCase();
    if (/利好|受益|积极|偏多|催化|positive/.test(kw)) currentSentiment = 'positive';
    else if (/承压|利空|偏空|受损|headwind/.test(kw)) currentSentiment = 'negative';
    else currentSentiment = 'neutral';
    lastIndex = dirRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    segments.push({ sentiment: currentSentiment, body: text.slice(lastIndex) });
  }

  const pushChip = (label: string, query: string, code: string | undefined, sentiment: 'positive' | 'negative' | 'neutral', unlisted: boolean) => {
    const q = query.trim();
    if (!q || q.length < 2) return;
    const key = q.toLowerCase();
    if (seenQuery.has(key)) return;
    seenQuery.add(key);
    chips.push({ label, query: q, code, sentiment, unlisted });
  };

  for (const seg of segments) {
    const body = seg.body;
    // Pattern 1: Explicit backtick entities like `摩尔线程（688795，MTT S5000）` or `英伟达（NVDA）`
    const backtickRe = /`([^`]{2,48})`/g;
    let bm: RegExpExecArray | null;
    while ((bm = backtickRe.exec(body)) !== null) {
      const inner = bm[1].trim();
      // Skip bare ticker codes that will be caught together with company name in Pattern 2
      if (/^(?:\d{6}(?:\.[A-Z]{2})?|\d{4,5}\.HK|[A-Z]{2,5})(?:\s*\/\s*(?:\d{6}|\d{4,5}\.HK|[A-Z]{2,5}))?$/.test(inner)) {
        continue;
      }
      if (/^[+-]?\d+(\.\d+)?%$/.test(inner)) continue;
      const codeMatch = inner.match(/\b(\d{6}(?:\.[A-Z]{2})?|\d{4,5}\.HK|\d{4,6}\.[A-Z]{1,2}|[A-Z]{2,5})\b/);
      const isUnlisted = /未上市/.test(inner);
      const namePart = inner
        .replace(/[（(][^）)]*[）)]/g, '')
        .replace(/\b(\d{6}(?:\.[A-Z]{2})?|\d{4,5}\.HK|[A-Z]{2,5})\b/g, '')
        .replace(/.*(?:→|->)/, '')
        .trim();
      const query = namePart || (codeMatch ? codeMatch[1] : inner);
      const shortLabel = codeMatch && namePart ? `${namePart} ${codeMatch[1]}` : namePart || inner;
      pushChip(shortLabel, query, codeMatch ? codeMatch[1] : undefined, seg.sentiment, isUnlisted);
    }

    // Pattern 2: Name followed by ticker code in parentheses or backticks, e.g. 寒武纪 `688256` or 博通（AVGO） or 中芯国际 `688981 / 0981.HK`
    const nameCodeRe = /([\u4e00-\u9fffA-Za-z][\u4e00-\u9fffA-Za-z0-9·]{1,12})\s*(?:[`（(]\s*(\d{6}(?:\.[A-Z]{2})?|\d{4,5}\.HK|\d{4,6}\.[A-Z]{1,2}|[A-Z]{2,5})(?:[^`）)]*)?[`）)])/g;
    let nm: RegExpExecArray | null;
    while ((nm = nameCodeRe.exec(body)) !== null) {
      const name = nm[1].replace(/^(?:如|包括|关注|以及|及|和|与|含|系|等)/, '').trim();
      const code = nm[2];
      if (!name || /^(?:未上市|同比|环比|占比|预计|约|超|达)$/.test(name)) continue;
      pushChip(`${name} ${code}`, name, code, seg.sentiment, false);
    }
  }

  return chips.slice(0, 14);
}

function parseMarketPulseLine(line: string): MarketPulseGroup | null {
  const trimmed = line.replace(/^[-*•]\s*/, '').trim();
  if (!trimmed || trimmed.startsWith('>')) return null;

  let group = '外盘风向标';
  let body = trimmed;
  const grpMatch = trimmed.match(/^(?:\*\*)?([^：:]{2,24})(?:\*\*)?[：:]\s*(.+)$/);
  if (grpMatch) {
    group = cleanInlineMd(grpMatch[1]);
    body = grpMatch[2];
  }

  const tickers: MarketTicker[] = [];
  const extraTexts: string[] = [];
  let closedNote: string | undefined;
  const parts = body.split(/[｜|]+/).map((s) => s.trim()).filter(Boolean);

  for (const raw of parts) {
    const p = cleanInlineMd(raw);

    // Handle grouped HK closed summary like: 港股双休休市（3033.HK 3.38 / 0981.HK 50.85 / 0700.HK 334.40 / 9988.HK 83.75，0 交易日）
    if (/休市/.test(p) && p.includes('/')) {
      const innerMatch = p.match(/^([^（(]*)[（(]([^）)]+)[）)](.*)$/);
      if (innerMatch) {
        const prefixLabel = innerMatch[1].trim();
        const inside = innerMatch[2];
        const suffixLabel = innerMatch[3].trim();
        const commaParts = inside.split(/[，,]/);
        const tickerPart = commaParts[0] || inside;
        const trailingDetail = commaParts.slice(1).join('，').trim();

        const noteBits = [prefixLabel, trailingDetail, suffixLabel].filter(Boolean);
        if (noteBits.length > 0) {
          closedNote = closedNote ? `${closedNote} · ${noteBits.join(' · ')}` : noteBits.join(' · ');
        }

        const subItems = tickerPart.split('/').map((s) => s.trim());
        let parsedAny = false;
        for (const sub of subItems) {
          const sm = sub.match(/([A-Z0-9]{2,6}\.HK|[A-Z]{2,5})\s*([\d.]+)?/);
          if (sm) {
            parsedAny = true;
            tickers.push({
              label: sm[1],
              symbol: sm[1],
              price: sm[2] || undefined,
              changePct: '休市',
              changeNum: null,
              detail: trailingDetail || '0 交易日',
              closed: true,
            });
          }
        }
        if (parsedAny) continue;
      }
    }

    const pctMatch = p.match(/([+-]?\d+(?:\.\d+)?%)/);
    const closedMatch = /休市/.test(p);
    if (!pctMatch && !closedMatch) {
      // Never drop non-ticker prose fragments inside a market pulse line
      extraTexts.push(raw);
      continue;
    }

    const symMatch = p.match(/\b([A-Z]{2,5}|\d{4}\.HK)\b/);
    let label = p;
    let price: string | undefined;
    let detail = '';

    if (pctMatch) {
      const idx = p.indexOf(pctMatch[1]);
      let before = p.slice(0, idx).replace(/[（(\s]+$/, '').trim();
      const after = p.slice(idx + pctMatch[1].length).replace(/^[）)\s，,]+|[）)\s]+$/g, '').trim();

      // Check trailing numeric price in `before`, e.g. "NVDA 138.81"
      const priceMatch = before.match(/^(.+?)\s+(\d+(?:\.\d+)?)$/);
      if (priceMatch) {
        before = priceMatch[1].trim();
        price = priceMatch[2];
      }
      label = before || (symMatch ? symMatch[1] : p);
      detail = after;
    } else {
      label = p.replace(/休市.*$/, '').trim() || (symMatch ? symMatch[1] : p);
      const restAfterClosed = p.replace(/^.*?休市/, '').replace(/^[（(\s，,]+|[）)\s]+$/g, '').trim();
      detail = restAfterClosed || '0 交易日';
    }

    const changePct = pctMatch ? pctMatch[1] : '休市';
    const changeNum = pctMatch ? Number.parseFloat(pctMatch[1].replace('%', '')) : null;
    tickers.push({
      label,
      symbol: symMatch ? symMatch[1] : undefined,
      price,
      changePct,
      changeNum: Number.isNaN(changeNum ?? NaN) ? null : changeNum,
      detail: detail || undefined,
      closed: closedMatch && !pctMatch,
    });
  }

  if (tickers.length === 0) return null;
  return {
    group,
    rawLine: trimmed,
    tickers,
    closedNote,
    extraTexts: extraTexts.length > 0 ? extraTexts : undefined,
  };
}

function cleanSourceBullet(rawLine: string): string {
  return rawLine.replace(/^[-*•]\s*/, '').trim();
}

function extractPrimaryTime(sources: string[], reportDate: string): string | undefined {
  const reportMd = reportDate.slice(5); // "MM-DD"
  for (const src of sources) {
    // 1. Full YYYY-MM-DD HH:MM
    const full = src.match(/(\d{4})-(\d{2}-\d{2})\s+(\d{1,2}:\d{2})/);
    if (full) {
      const md = full[2];
      const hm = full[3].padStart(5, '0');
      return md === reportMd ? hm : `${md} ${hm}`;
    }
    // 2. MM-DD HH:MM
    const mdTime = src.match(/\b(\d{2}-\d{2})\s+(\d{1,2}:\d{2})\b/);
    if (mdTime) {
      const md = mdTime[1];
      const hm = mdTime[2].padStart(5, '0');
      return md === reportMd ? hm : `${md} ${hm}`;
    }
    // 3. Bare HH:MM (prefer backticked or standalone clock time)
    const hmOnly = src.match(/(?:^|[\s`·（(])(\d{1,2}:\d{2})(?:$|[\s`·）)，,–—-])/);
    if (hmOnly) {
      return hmOnly[1].padStart(5, '0');
    }
  }
  return undefined;
}

function extractInlineTime(text: string, reportDate: string): string | undefined {
  return extractPrimaryTime([text.slice(0, 64)], reportDate);
}

const KNOWN_FIELD_RE =
  /^(?:[-*•]\s*)?(?:\*\*)?(?:一手来源|来源与时间|Source|核心事实|Core\s*Facts|国内信息差|国内发酵|Domestic\s*Wire|产业链多空映射|Supply-Chain|核心直击|Direct\s*Hits|板块扩散|Sector\s*Ripple|强利好|直接利好|利好|短期承压|早盘承压|直接承压|承压|催化|主题催化|中期关注|分化\/承压)/i;

function parseP0Block(
  blockLines: string[],
  idPrefix: string,
  reportDate: string,
): { introMarkdown?: string; items: P0Item[] } {
  const cleanedLines = blockLines.filter((l) => !/^-{3,}\s*$/.test(l.trim()));
  const hasH4Entries = cleanedLines.some((l) => /^####\s+/.test(l.trim()));

  const introLines: string[] = [];
  const groups: string[][] = [];
  let current: string[] = [];

  for (const line of cleanedLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (current.length > 0) current.push(line);
      else if (introLines.length > 0) introLines.push(line);
      continue;
    }

    let isNewEntry = false;
    if (hasH4Entries) {
      isNewEntry = /^####\s+/.test(trimmed);
    } else {
      // Without #### headings, match bullet/numbered P0 titles while NEVER splitting on known field names
      const looksLikeEntryHead =
        (/^(?:[-*]\s+\*\*|\s*\d+\.\s+\*\*)/.test(line) &&
          /\[|🔴|🟠|🟡|🟢|⚠️|🔄/.test(trimmed)) ||
        /^\s*\d+\.\s+\*\*/.test(line);
      isNewEntry = looksLikeEntryHead && !KNOWN_FIELD_RE.test(trimmed);
    }

    if (isNewEntry) {
      if (current.length > 0) groups.push(current);
      current = [line];
    } else if (current.length > 0) {
      current.push(line);
    } else {
      introLines.push(line);
    }
  }
  if (current.length > 0) groups.push(current);

  const items: P0Item[] = [];

  groups.forEach((lines, idx) => {
    const rawMarkdown = lines.join('\n').trim();
    if (!rawMarkdown) return;

    const headRaw = lines[0]
      .trim()
      .replace(/^(?:####\s+|[-*]\s+|\d+\.\s+)/, '')
      .trim();
    const { rawTags, tagsText, titleMarkdown, cleanTitle } = extractLeadingBracketTags(headRaw);

    // Prioritize tags inside the heading brackets so body mentions don't misclassify segment/gap
    const rev = detectReversal(tagsText || cleanTitle);
    let gap = detectGapLevel(tagsText || cleanTitle);
    const segs = detectSegments(tagsText || cleanTitle);

    const sources: string[] = [];
    const factsLines: string[] = [];
    const domesticLines: string[] = [];
    let directHitsLabel: string | undefined;
    const directLines: string[] = [];
    let sectorRippleLabel: string | undefined;
    const rippleLines: string[] = [];
    const mappingExtraLines: string[] = [];
    const extraLines: string[] = [];

    type FieldKey = 'source' | 'facts' | 'domestic' | 'mapping' | 'direct' | 'ripple' | 'extra';
    let activeField: FieldKey = 'extra';
    let activeFieldIndent = 0;

    for (let i = 1; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      const indent = rawLine.match(/^(\s*)/)?.[1].length ?? 0;
      const bodyLine = trimmed.replace(/^[-*•]\s*/, '');

      // Top-level / section field headers inside a P0 card
      if (/^(?:\*\*)?(?:一手来源与时间|一手来源|来源与时间|Source(?:\s*&?\s*Time)?)(?:\*\*)?[：:]/i.test(bodyLine)) {
        activeField = 'source';
        activeFieldIndent = indent;
        const val = bodyLine
          .replace(/^(?:\*\*)?(?:一手来源与时间|一手来源|来源与时间|Source(?:\s*&?\s*Time)?)(?:\*\*)?[：:]\s*/i, '')
          .trim();
        if (val) sources.push(cleanSourceBullet(val));
        continue;
      }

      if (/^(?:\*\*)?(?:核心事实|Core\s*Facts)(?:\*\*)?[：:]/i.test(bodyLine)) {
        activeField = 'facts';
        activeFieldIndent = indent;
        const val = bodyLine.replace(/^(?:\*\*)?(?:核心事实|Core\s*Facts)(?:\*\*)?[：:]\s*/i, '').trim();
        if (val) factsLines.push(val);
        continue;
      }

      if (/^(?:\*\*)?(?:国内信息差(?:\s*\/?\s*发酵度?)?|国内发酵度?|Domestic\s*Wire(?:\s*Check)?)(?:\*\*)?[：:]/i.test(bodyLine)) {
        activeField = 'domestic';
        activeFieldIndent = indent;
        const val = bodyLine
          .replace(/^(?:\*\*)?(?:国内信息差(?:\s*\/?\s*发酵度?)?|国内发酵度?|Domestic\s*Wire(?:\s*Check)?)(?:\*\*)?[：:]\s*/i, '')
          .trim();
        if (val) domesticLines.push(val);
        continue;
      }

      if (/^(?:\*\*)?(?:产业链多空映射|Supply-Chain[^：:]*)(?:\*\*)?[：:]/i.test(bodyLine)) {
        activeField = 'mapping';
        activeFieldIndent = indent;
        const val = bodyLine
          .replace(/^(?:\*\*)?(?:产业链多空映射|Supply-Chain[^：:]*)(?:\*\*)?[：:]\s*/i, '')
          .trim();
        if (val) mappingExtraLines.push(val);
        continue;
      }

      const directMatch = bodyLine.match(/^(?:\*\*)?(核心直击(?:（[^）]*）|\([^)]*\))?|Direct\s*Hits(?:\([^)]*\))?)(?:\*\*)?[：:]\s*(.*)$/i);
      if (directMatch) {
        activeField = 'direct';
        activeFieldIndent = indent;
        directHitsLabel = cleanInlineMd(directMatch[1]);
        const val = directMatch[2].trim();
        if (val) directLines.push(val);
        continue;
      }

      const rippleMatch = bodyLine.match(/^(?:\*\*)?(板块扩散(?:（[^）]*）|\([^)]*\))?|Sector\s*Ripple(?:\([^)]*\))?)(?:\*\*)?[：:]\s*(.*)$/i);
      if (rippleMatch) {
        activeField = 'ripple';
        activeFieldIndent = indent;
        sectorRippleLabel = cleanInlineMd(rippleMatch[1]);
        const val = rippleMatch[2].trim();
        if (val) rippleLines.push(val);
        continue;
      }

      // If an unindented sibling bullet appears after a top-level field (e.g., `- **风险提示**：...`), keep it in extraLines
      const isSiblingTopBullet = indent <= activeFieldIndent && /^[-*•]\s+\*\*[^*]+\*\*[：:]/.test(trimmed);
      if (isSiblingTopBullet && activeField !== 'mapping') {
        activeField = 'extra';
        activeFieldIndent = indent;
        extraLines.push(rawLine);
        continue;
      }

      // Indented sub-bullets / continuation lines belong to activeField (preserving relative indentation)
      if (activeField === 'source' && indent > activeFieldIndent) {
        sources.push(cleanSourceBullet(trimmed));
      } else if (activeField === 'facts') {
        factsLines.push(rawLine);
      } else if (activeField === 'domestic') {
        domesticLines.push(rawLine);
      } else if (activeField === 'direct') {
        directLines.push(rawLine);
      } else if (activeField === 'ripple') {
        rippleLines.push(rawLine);
      } else if (activeField === 'mapping') {
        mappingExtraLines.push(rawLine);
      } else {
        extraLines.push(rawLine);
      }
    }

    const coreFacts = factsLines.length > 0 ? dedentLines(factsLines) : undefined;
    const domesticCheck = domesticLines.length > 0 ? dedentLines(domesticLines) : undefined;
    const directHitsRaw = directLines.length > 0 ? dedentLines(directLines) : undefined;
    const sectorRippleRaw = rippleLines.length > 0 ? dedentLines(rippleLines) : undefined;
    const mappingExtraDedented = mappingExtraLines.length > 0 ? [dedentLines(mappingExtraLines)] : [];
    const extraDedented = extraLines.length > 0 ? [dedentLines(extraLines)] : [];

    if (gap.level === 'unknown' && domesticCheck) {
      gap = detectGapLevel(domesticCheck);
    }

    const badges = buildP0Badges(rawTags, rev, gap, segs);

    const combinedMappingText = [directHitsRaw, sectorRippleRaw, ...mappingExtraDedented]
      .filter(Boolean)
      .join('\n');
    const entities = extractEntitiesFromMapping(combinedMappingText);

    const bodyMarkdown = dedentLines(lines.slice(1));
    const primaryTime = extractPrimaryTime(sources, reportDate);

    items.push({
      id: `${idPrefix}-p0-${idx}`,
      title: cleanTitle,
      titleMarkdown,
      badges,
      gapLevel: gap.level,
      gapLabel: gap.label,
      segments: segs.segments,
      segmentLabels: segs.labels,
      isReversal: rev.isReversal,
      reversalTag: rev.tag,
      primaryTime,
      sources,
      coreFacts,
      domesticCheck,
      directHitsLabel,
      directHitsRaw,
      sectorRippleLabel,
      sectorRippleRaw,
      mappingExtraLines: mappingExtraDedented,
      entities,
      extraLines: extraDedented,
      bodyMarkdown,
      rawMarkdown,
    });
  });

  const introMarkdown = introLines.join('\n').trim() || undefined;
  return { introMarkdown, items };
}

function parseP1Block(
  blockLines: string[],
  idPrefix: string,
  reportDate: string,
): { introMarkdown?: string; items: P1Item[]; notesMarkdown?: string } {
  const introLines: string[] = [];
  const notesLines: string[] = [];
  const items: P1Item[] = [];
  let activeSegment: AiSegment = 'general';
  let activeSegLabel = 'AI综合';
  let activeCategoryLabel: string | undefined;
  let lastItemIndent = -1;

  for (const rawLine of blockLines) {
    const raw = rawLine.trim();
    if (!raw || /^-{3,}\s*$/.test(raw)) continue;

    const indent = rawLine.match(/^(\s*)/)?.[1].length ?? 0;

    // Standalone category heading like "- **【上游算力、代工与存储】**" or "#### 上游算力"
    const catOnlyMatch =
      raw.match(/^(?:[-*•]\s+|####\s+)?\*\*【([^】]+)】\*\*[：:]?\s*$/) ||
      raw.match(/^####\s+(.+)$/) ||
      raw.match(/^\*\*([^*]{2,24})\*\*[：:]?\s*$/);
    if (catOnlyMatch) {
      const exactCat = cleanInlineMd(catOnlyMatch[1]);
      const seg = detectSegments(exactCat);
      activeSegment = seg.segments[0];
      activeSegLabel = seg.labels[0];
      activeCategoryLabel = exactCat;
      lastItemIndent = -1;
      continue;
    }

    // Inline category + content on same line: "- **【下游端侧芯片】** `12:44` · ..."
    const inlineCatMatch = raw.match(/^[-*•]\s+\*\*【([^】]+)】\*\*[：:]?\s*(.+)$/);
    if (inlineCatMatch) {
      const exactCat = cleanInlineMd(inlineCatMatch[1]);
      const seg = detectSegments(exactCat);
      const p1Text = inlineCatMatch[2].trim();
      items.push({
        id: `${idPrefix}-p1-${items.length}`,
        segment: seg.segments[0],
        segmentLabel: seg.labels[0],
        categoryLabel: exactCat,
        time: extractInlineTime(p1Text, reportDate),
        text: p1Text,
        entities: extractEntitiesFromMapping(inlineCatMatch[2], 'neutral').slice(0, 6),
      });
      lastItemIndent = indent;
      continue;
    }

    const isBullet = /^[-*•]\s+/.test(raw) || /^\d+\.\s+/.test(raw);
    if (isBullet) {
      // Nested sub-bullet under an existing P1 item: attach to parent instead of detaching
      if (items.length > 0 && lastItemIndent >= 0 && indent > lastItemIndent) {
        const parent = items[items.length - 1];
        parent.text = `${parent.text}\n${raw}`;
        continue;
      }

      const content = raw.replace(/^(?:[-*•]\s+|\d+\.\s+)/, '').trim();
      if (!content) continue;
      // Preserve active category heading when inside nested group; only override if still general
      const seg = activeSegment !== 'general' ? activeSegment : detectSegments(content).segments[0];
      const label = activeSegment !== 'general' ? activeSegLabel : detectSegments(content).labels[0];
      items.push({
        id: `${idPrefix}-p1-${items.length}`,
        segment: seg,
        segmentLabel: label,
        categoryLabel: activeCategoryLabel,
        time: extractInlineTime(content, reportDate),
        text: content,
        entities: extractEntitiesFromMapping(content, 'neutral').slice(0, 6),
      });
      lastItemIndent = indent;
      continue;
    }

    // Non-bullet line (blockquote, continuation paragraph, table row, etc.) — NEVER drop!
    if (items.length === 0) {
      introLines.push(rawLine);
    } else if (lastItemIndent >= 0 && indent > lastItemIndent && !raw.startsWith('>') && !raw.startsWith('|')) {
      const parent = items[items.length - 1];
      parent.text = `${parent.text}\n${raw}`;
    } else {
      notesLines.push(rawLine);
    }
  }

  return {
    introMarkdown: dedentLines(introLines) || undefined,
    items,
    notesMarkdown: dedentLines(notesLines) || undefined,
  };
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
  let marketPulseHeading: string | undefined;
  const marketPulseGroups: MarketPulseGroup[] = [];
  const marketPulseNotes: string[] = [];
  let p0Heading: string | undefined;
  let p0IntroMarkdown: string | undefined;
  let p0Items: P0Item[] = [];
  let p0EmptyNote: string | undefined;
  let p1Heading: string | undefined;
  let p1IntroMarkdown: string | undefined;
  let p1Items: P1Item[] = [];
  let p1NotesMarkdown: string | undefined;
  let threadHeading: string | undefined;
  let threadMarkdown: string | undefined;
  let telemetryHeading: string | undefined;
  const telemetryLines: string[] = [];
  const telemetryRawChunks: string[] = [];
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
    if (current.headingLine || current.lines.some((l) => l.trim().length > 0 && !/^-{3,}\s*$/.test(l.trim()))) {
      sections.push(current);
    }
  };

  for (const line of bodyLines) {
    const trimmed = line.trim();
    // Recognize both ### and stray ## inside a session as section boundaries so nothing gets swallowed into P1/P0
    const isH2OrH3 = /^#{2,3}\s+/.test(trimmed);
    const isBoldHeader = /^\*\*(?:🔥|📌|🔗|📊|📈|🧭)[^*]+\*\*[：:]?$/.test(trimmed);

    if (isH2OrH3 || isBoldHeader) {
      const cleanH = trimmed.replace(/^#{2,3}\s+/, '');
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
      let activeBanner: BannerBlock | null = null;

      for (const line of sec.lines) {
        const t = line.trim();
        if (!t || /^-{3,}\s*$/.test(t)) {
          activeBanner = null;
          continue;
        }
        if (/^>?\s*ℹ️/.test(t) || /检测到休市期间未运行/.test(t)) {
          activeBanner = {
            kind: 'auto_expand',
            title: '盘前自动休市补扫',
            bodyMarkdown: t.replace(/^>\s*/, ''),
          };
          banners.push(activeBanner);
        } else if (/^>?\s*⚡/.test(t) || /13:00\s*开盘前结论/.test(t)) {
          activeBanner = {
            kind: 'verdict',
            title: '13:00 开盘前结论',
            bodyMarkdown: t.replace(/^>\s*/, '').replace(/^⚡\s*/, ''),
          };
          banners.push(activeBanner);
        } else if (activeBanner && t.startsWith('>')) {
          // Keep multi-line blockquote continuations attached to the banner
          activeBanner.bodyMarkdown = `${activeBanner.bodyMarkdown}\n${t.replace(/^>\s*/, '')}`;
        } else if (/^[-*]?\s*\*\*?(?:上游算力|中游云与模型|下游应用|港股与中概|中概)/.test(t) && /[+-]?\d+\.\d+%|休市/.test(t)) {
          activeBanner = null;
          const parsed = parseMarketPulseLine(t);
          if (parsed) marketPulseGroups.push(parsed);
          else unclaimed.push(line);
        } else if (/^(?:📊|🆕)/.test(t)) {
          activeBanner = null;
          telemetryLines.push(t);
          telemetryRawChunks.push(line);
        } else {
          activeBanner = null;
          unclaimed.push(line);
        }
      }
      const leftover = unclaimed.join('\n').trim();
      if (leftover) {
        fallbackBlocks.push({ id: `${sessionId}-fb-${fallbackBlocks.length}`, markdown: leftover });
      }
    } else if (sec.kind === 'overview') {
      const md = sec.lines.filter((l) => !/^-{3,}\s*$/.test(l.trim())).join('\n').trim();
      if (md) {
        banners.push({
          kind: 'overview',
          title: cleanSectionHeading(sec.headingLine || '复市开盘总览'),
          bodyMarkdown: md,
        });
      }
    } else if (sec.kind === 'pulse') {
      if (sec.headingLine && !marketPulseHeading) {
        marketPulseHeading = cleanSectionHeading(sec.headingLine);
      }
      for (const line of sec.lines) {
        const t = line.trim();
        if (!t || /^-{3,}\s*$/.test(t)) continue;
        if (t.startsWith('>')) {
          marketPulseNotes.push(t.replace(/^>\s*/, ''));
          continue;
        }
        const parsed = parseMarketPulseLine(t);
        if (parsed) marketPulseGroups.push(parsed);
        else marketPulseNotes.push(t);
      }
    } else if (sec.kind === 'p0') {
      if (sec.headingLine && !p0Heading) {
        p0Heading = cleanSectionHeading(sec.headingLine);
      }
      const nonEmpty = sec.lines.filter((l) => l.trim().length > 0 && !/^-{3,}\s*$/.test(l.trim()));
      const joined = nonEmpty.join(' ');
      if (nonEmpty.length <= 2 && /无\s*P0|风平浪静|暂无新增突发/.test(joined)) {
        p0EmptyNote = nonEmpty.join('\n').trim();
      } else {
        const { introMarkdown, items } = parseP0Block(sec.lines, sessionId, date);
        if (introMarkdown) {
          p0IntroMarkdown = p0IntroMarkdown ? `${p0IntroMarkdown}\n\n${introMarkdown}` : introMarkdown;
        }
        if (items.length > 0) {
          p0Items = p0Items.concat(items);
        } else if (!introMarkdown && nonEmpty.length > 0) {
          fallbackBlocks.push({
            id: `${sessionId}-fb-${fallbackBlocks.length}`,
            markdown: `${sec.headingLine || ''}\n${nonEmpty.join('\n')}`.trim(),
          });
        }
      }
    } else if (sec.kind === 'p1') {
      if (sec.headingLine && !p1Heading) {
        p1Heading = cleanSectionHeading(sec.headingLine);
      }
      const { introMarkdown, items, notesMarkdown } = parseP1Block(sec.lines, sessionId, date);
      if (introMarkdown) {
        p1IntroMarkdown = p1IntroMarkdown ? `${p1IntroMarkdown}\n\n${introMarkdown}` : introMarkdown;
      }
      if (items.length > 0) {
        p1Items = p1Items.concat(items);
      }
      if (notesMarkdown) {
        p1NotesMarkdown = p1NotesMarkdown ? `${p1NotesMarkdown}\n\n${notesMarkdown}` : notesMarkdown;
      }
      if (items.length === 0 && !introMarkdown && !notesMarkdown) {
        const md = sec.lines.filter((l) => !/^-{3,}\s*$/.test(l.trim())).join('\n').trim();
        if (md) {
          fallbackBlocks.push({
            id: `${sessionId}-fb-${fallbackBlocks.length}`,
            markdown: `${sec.headingLine || ''}\n${md}`.trim(),
          });
        }
      }
    } else if (sec.kind === 'thread') {
      if (sec.headingLine && !threadHeading) {
        threadHeading = cleanSectionHeading(sec.headingLine);
      }
      const md = sec.lines.filter((l) => !/^-{3,}\s*$/.test(l.trim())).join('\n').trim();
      if (md) {
        threadMarkdown = threadMarkdown ? `${threadMarkdown}\n\n${md}` : md;
      }
    } else if (sec.kind === 'telemetry') {
      if (sec.headingLine && !telemetryHeading) {
        telemetryHeading = cleanSectionHeading(sec.headingLine);
      }
      const chunkLines = sec.lines.filter((l) => !/^-{3,}\s*$/.test(l.trim()));
      const chunkMd = chunkLines.join('\n').trim();
      if (chunkMd) telemetryRawChunks.push(chunkMd);
      for (const l of chunkLines) {
        const t = l.trim();
        if (t) telemetryLines.push(t);
      }
    } else {
      const md = `${sec.headingLine ? sec.headingLine + '\n' : ''}${sec.lines
        .filter((l) => !/^-{3,}\s*$/.test(l.trim()))
        .join('\n')}`.trim();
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
    marketPulseHeading,
    marketPulseGroups,
    marketPulseNotes,
    p0Heading,
    p0IntroMarkdown,
    p0Items,
    p0EmptyNote,
    p1Heading,
    p1IntroMarkdown,
    p1Items,
    p1NotesMarkdown,
    threadHeading,
    threadMarkdown,
    telemetryHeading,
    telemetryLines,
    telemetryMarkdown: telemetryRawChunks.join('\n\n').trim() || undefined,
    fallbackBlocks,
    rawMarkdown: rawMarkdown.trim(),
  };
}

export function parseDailyReport(date: string, rawMarkdown: string, updatedAtMs: number): DailyReport {
  const normalized = rawMarkdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  const sessionChunks: Array<{ heading: string; lines: string[]; raw: string }> = [];
  let preambleLines: string[] = [];
  let seenFirstSession = false;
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
      if (!seenFirstSession) {
        seenFirstSession = true;
        // If pre-session content contains structured ### sections, keep it as its own session;
        // otherwise keep it as a file-level preamble shown above session tabs.
        const hasRealContent = curLines.some((l) => l.trim() && !/^-{3,}\s*$/.test(l.trim()));
        if (hasRealContent) {
          const hasSubSections = curLines.some((l) => /^###\s+/.test(l.trim()));
          if (hasSubSections) {
            sessionChunks.push({
              heading: `${date} 简报`,
              lines: curLines,
              raw: curRawLines.join('\n'),
            });
          } else {
            preambleLines = curLines;
          }
        }
      } else if (curHeading || curLines.some((l) => l.trim() && !/^-{3,}\s*$/.test(l.trim()))) {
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
  if (curHeading || curLines.some((l) => l.trim() && !/^-{3,}\s*$/.test(l.trim()))) {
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

  const preambleMarkdown = preambleLines
    .filter((l) => !/^-{3,}\s*$/.test(l.trim()))
    .join('\n')
    .trim() || undefined;

  return {
    date,
    month: date.slice(0, 7),
    sessions,
    totalP0: sessions.reduce((acc, s) => acc + s.p0Count, 0),
    totalHighGap: sessions.reduce((acc, s) => acc + s.highGapCount, 0),
    totalReversals: sessions.reduce((acc, s) => acc + s.reversalCount, 0),
    updatedAtMs,
    preambleMarkdown,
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
          snippet: p0.coreFacts ? cleanInlineMd(p0.coreFacts).slice(0, 220) : cleanInlineMd(p0.bodyMarkdown).slice(0, 200),
          gapLevel: p0.gapLevel,
          gapLabel: p0.gapLabel,
          segments: p0.segments,
          isReversal: p0.isReversal,
          entities: p0.entities.slice(0, 8),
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
