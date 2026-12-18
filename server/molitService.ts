import {XMLParser} from 'fast-xml-parser';

const MOLIT_ENDPOINTS = {
  trade:
    'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev',
  rent:
    'https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent',
  aptList:
    'https://apis.data.go.kr/1613000/AptListService4/getSigunguAptList4',
  aptBasis:
    'https://apis.data.go.kr/1613000/AptBasisInfoServiceV6/getAphusBassInfoV6',
  aptDetail:
    'https://apis.data.go.kr/1613000/AptBasisInfoServiceV6/getAphusDtlInfoV6',
} as const;

const xmlParser = new XMLParser({
  ignoreAttributes: true,
  trimValues: true,
  parseTagValue: false,
});

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const MAX_CACHE_ENTRIES = 400;
const TRADE_RENT_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const BASIC_INFO_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function sanitizeErrorMessage(raw: string): string {
  return raw.replace(/serviceKey=[^&\s]+/gi, 'serviceKey=[REDACTED]');
}

const responseCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, {
    expiresAt: Date.now() + ttlMs,
    data,
  });
}

export function getMolitKeyConfig() {
  const fallback = (process.env.MOLIT_API_KEY || '').trim();
  const tradeKey = (process.env.MOLIT_TRADE_API_KEY || fallback).trim();
  const rentKey = (process.env.MOLIT_RENT_API_KEY || fallback).trim();
  const basicKey = (process.env.MOLIT_BASIC_API_KEY || fallback).trim();
  const aptListKey = (
    process.env.MOLIT_APTLIST_API_KEY ||
    process.env.MOLIT_APT_LIST_API_KEY ||
    basicKey ||
    fallback
  ).trim();

  return {
    tradeKey,
    rentKey,
    basicKey,
    aptListKey,
    hasTradeKey: tradeKey.length > 0,
    hasRentKey: rentKey.length > 0,
    hasBasicKey: basicKey.length > 0,
    hasAptListKey: aptListKey.length > 0,
  };
}

function encodeServiceKey(rawKey: string): string {
  // data.go.kr provides both Encoding keys (already contains %) and Decoding keys
  return rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function parseKoreanNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val !== 'string') return 0;
  const cleaned = val.replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function pickField(item: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = item[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return String(v).trim();
    }
  }
  return '';
}

function extractItems(body: Record<string, unknown>): Record<string, unknown>[] {
  const rawItems = body.items;
  if (Array.isArray(rawItems)) {
    return rawItems as Record<string, unknown>[];
  }
  if (rawItems && typeof rawItems === 'object') {
    return asArray(
      (rawItems as Record<string, unknown>).item as
        | Record<string, unknown>
        | Record<string, unknown>[]
    );
  }
  return [];
}

async function fetchMolitXml(
  baseUrl: string,
  serviceKey: string,
  params: Record<string, string>
): Promise<Record<string, unknown>> {
  const queryParts = [`serviceKey=${encodeServiceKey(serviceKey)}`];
  for (const [k, v] of Object.entries(params)) {
    queryParts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  }
  const url = `${baseUrl}?${queryParts.join('&')}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {Accept: 'application/xml, application/json, text/xml, */*'},
    });
    const rawText = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      const trimmed = rawText.trimStart();
      if (trimmed.startsWith('{')) {
        parsed = JSON.parse(trimmed) as Record<string, unknown>;
      } else if (trimmed.startsWith('<')) {
        parsed = xmlParser.parse(trimmed) as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }

    const openApiErr = (
      parsed?.OpenAPI_ServiceResponse as Record<string, unknown> | undefined
    )?.cmmMsgHeader as Record<string, unknown> | undefined;
    if (openApiErr) {
      const errMsg = String(
        openApiErr.returnAuthMsg || openApiErr.errMsg || 'API Key Error'
      );
      throw new Error(`MOLIT OpenAPI error: ${errMsg}`);
    }

    if (!res.ok) {
      throw new Error(`MOLIT HTTP ${res.status}`);
    }
    if (!parsed) {
      throw new Error('MOLIT invalid response format');
    }

    const response = parsed.response as Record<string, unknown> | undefined;
    const header = response?.header as Record<string, unknown> | undefined;
    const resultCode = String(header?.resultCode ?? '');
    if (resultCode && resultCode !== '00' && resultCode !== '000') {
      throw new Error(
        `MOLIT resultCode ${resultCode}: ${String(header?.resultMsg ?? '')}`
      );
    }

    return (response?.body as Record<string, unknown>) ?? {};
  } finally {
    clearTimeout(timeout);
  }
}

export interface NormalizedDealSummary {
  aptName: string;
  normalizedName: string;
  umdNm: string;
  jibun: string;
  buildYear?: number;
  areaSqm: number;
  areaPyeong: number;
  latestSaleMan?: number;
  latestSaleDate?: string;
  saleCount: number;
  latestJeonseMan?: number;
  latestJeonseDate?: string;
  jeonseCount: number;
}

export interface AptBasicInfoSummary {
  kaptCode: string;
  kaptName: string;
  normalizedName: string;
  umdNm: string;
  households: number;
  parkingTotal: number;
  parkingPerUnit?: number;
  builtYear?: number;
}

export function normalizeComplexName(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, '') // 괄호 내용 제거
    .replace(/\[[^\]]*\]/g, '')
    .replace(/Ⅰ/g, '1')
    .replace(/Ⅱ/g, '2')
    .replace(/Ⅲ/g, '3')
    .replace(/Ⅳ/g, '4')
    .replace(/e[-\s]?편한세상/gi, '이편한세상')
    .replace(/(아파트|주상복합|오피스텔|도시형생활주택)/g, '')
    .replace(/(?<=\D)단지$/g, '')
    .replace(/[\s·\-_.,]/g, '')
    .toLowerCase();
}

export function extractDongFromAddress(address: string): string {
  const match = address.match(
    /(?:^|[\s,(])([가-힣0-9]+(?:동|읍|면|가))(?=$|[\s,)])/
  );
  return match ? match[1] : '';
}

export function getRecentDealMonths(count = 3): string[] {
  const months: string[] = [];
  const now = new Date();
  for (let i = 0; i < count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    months.push(`${y}${m}`);
  }
  return months;
}

interface RawTradeRecord {
  aptName: string;
  umdNm: string;
  jibun: string;
  buildYear?: number;
  areaSqm: number;
  dealAmountMan: number;
  dealDate: string;
}

interface RawRentRecord {
  aptName: string;
  umdNm: string;
  jibun: string;
  buildYear?: number;
  areaSqm: number;
  depositMan: number;
  dealDate: string;
}

async function fetchTradeForMonth(
  lawdCd: string,
  dealYmd: string,
  serviceKey: string
): Promise<RawTradeRecord[]> {
  const cacheKey = `trade:${lawdCd}:${dealYmd}`;
  const cached = getCached<RawTradeRecord[]>(cacheKey);
  if (cached) return cached;

  const body = await fetchMolitXml(MOLIT_ENDPOINTS.trade, serviceKey, {
    LAWD_CD: lawdCd,
    DEAL_YMD: dealYmd,
    pageNo: '1',
    numOfRows: '1000',
  });

  const items = extractItems(body);

  const records: RawTradeRecord[] = [];
  for (const item of items) {
    const cancelType = pickField(item, ['cdealType', '해제여부']);
    if (cancelType === 'O') continue; // 계약 해제건 제외

    const aptName = pickField(item, ['aptNm', '아파트']);
    const umdNm = pickField(item, ['umdNm', '법정동']);
    const jibun = pickField(item, ['jibun', '지번']);
    const dealAmountMan = parseKoreanNumber(
      pickField(item, ['dealAmount', '거래금액'])
    );
    const areaSqm = parseKoreanNumber(
      pickField(item, ['excluUseAr', '전용면적'])
    );
    const buildYear = parseKoreanNumber(
      pickField(item, ['buildYear', '건축년도'])
    );
    const y = pickField(item, ['dealYear', '년']);
    const m = pickField(item, ['dealMonth', '월']).padStart(2, '0');
    const d = pickField(item, ['dealDay', '일']).padStart(2, '0');

    if (!aptName || dealAmountMan <= 0 || areaSqm <= 0) continue;
    records.push({
      aptName,
      umdNm,
      jibun,
      buildYear: buildYear > 1960 ? buildYear : undefined,
      areaSqm: Math.round(areaSqm * 10) / 10,
      dealAmountMan,
      dealDate: `${y}.${m}.${d}`,
    });
  }

  setCached(cacheKey, records, TRADE_RENT_TTL_MS);
  return records;
}

async function fetchRentForMonth(
  lawdCd: string,
  dealYmd: string,
  serviceKey: string
): Promise<RawRentRecord[]> {
  const cacheKey = `rent:${lawdCd}:${dealYmd}`;
  const cached = getCached<RawRentRecord[]>(cacheKey);
  if (cached) return cached;

  const body = await fetchMolitXml(MOLIT_ENDPOINTS.rent, serviceKey, {
    LAWD_CD: lawdCd,
    DEAL_YMD: dealYmd,
    pageNo: '1',
    numOfRows: '1000',
  });

  const items = extractItems(body);

  const records: RawRentRecord[] = [];
  for (const item of items) {
    const monthlyRent = parseKoreanNumber(
      pickField(item, ['monthlyRent', '월세금액'])
    );
    if (monthlyRent > 0) continue; // 순수 전세만 집계

    const aptName = pickField(item, ['aptNm', '아파트']);
    const umdNm = pickField(item, ['umdNm', '법정동']);
    const jibun = pickField(item, ['jibun', '지번']);
    const depositMan = parseKoreanNumber(
      pickField(item, ['deposit', '보증금액'])
    );
    const areaSqm = parseKoreanNumber(
      pickField(item, ['excluUseAr', '전용면적'])
    );
    const buildYear = parseKoreanNumber(
      pickField(item, ['buildYear', '건축년도'])
    );
    const y = pickField(item, ['dealYear', '년']);
    const m = pickField(item, ['dealMonth', '월']).padStart(2, '0');
    const d = pickField(item, ['dealDay', '일']).padStart(2, '0');

    if (!aptName || depositMan <= 0 || areaSqm <= 0) continue;
    records.push({
      aptName,
      umdNm,
      jibun,
      buildYear: buildYear > 1960 ? buildYear : undefined,
      areaSqm: Math.round(areaSqm * 10) / 10,
      depositMan,
      dealDate: `${y}.${m}.${d}`,
    });
  }

  setCached(cacheKey, records, TRADE_RENT_TTL_MS);
  return records;
}

export async function getDistrictDealSummaries(
  lawdCd: string,
  monthsCount = 3
): Promise<{
  summaries: NormalizedDealSummary[];
  errors: string[];
}> {
  const keys = getMolitKeyConfig();
  const months = getRecentDealMonths(monthsCount);
  const errors: string[] = [];

  const tradePromises = keys.hasTradeKey
    ? months.map((ym) =>
        fetchTradeForMonth(lawdCd, ym, keys.tradeKey).catch((e: Error) => {
          errors.push(`매매(${ym}): ${sanitizeErrorMessage(e.message)}`);
          return [] as RawTradeRecord[];
        })
      )
    : [];

  const rentPromises = keys.hasRentKey
    ? months.map((ym) =>
        fetchRentForMonth(lawdCd, ym, keys.rentKey).catch((e: Error) => {
          errors.push(`전월세(${ym}): ${sanitizeErrorMessage(e.message)}`);
          return [] as RawRentRecord[];
        })
      )
    : [];

  const [tradeBatches, rentBatches] = await Promise.all([
    Promise.all(tradePromises),
    Promise.all(rentPromises),
  ]);

  const trades = tradeBatches.flat();
  const rents = rentBatches.flat();

  // Group by (umdNm + normalizedName) and pick a consistent representative area band
  const grouped = new Map<
    string,
    {
      aptName: string;
      normalizedName: string;
      umdNm: string;
      jibun: string;
      buildYear?: number;
      trades: RawTradeRecord[];
      rents: RawRentRecord[];
    }
  >();

  for (const t of trades) {
    const norm = normalizeComplexName(t.aptName);
    const key = `${t.umdNm}::${norm}`;
    const bucket = grouped.get(key) ?? {
      aptName: t.aptName,
      normalizedName: norm,
      umdNm: t.umdNm,
      jibun: t.jibun,
      buildYear: t.buildYear,
      trades: [],
      rents: [],
    };
    if (!bucket.buildYear && t.buildYear) bucket.buildYear = t.buildYear;
    bucket.trades.push(t);
    grouped.set(key, bucket);
  }

  for (const r of rents) {
    const norm = normalizeComplexName(r.aptName);
    const key = `${r.umdNm}::${norm}`;
    const bucket = grouped.get(key) ?? {
      aptName: r.aptName,
      normalizedName: norm,
      umdNm: r.umdNm,
      jibun: r.jibun,
      buildYear: r.buildYear,
      trades: [],
      rents: [],
    };
    if (!bucket.buildYear && r.buildYear) bucket.buildYear = r.buildYear;
    bucket.rents.push(r);
    grouped.set(key, bucket);
  }

  const summaries: NormalizedDealSummary[] = [];

  for (const bucket of grouped.values()) {
    // Choose a single anchor area (prefer ~84m2, then ~59m2, else median area)
    // and require both trades and rents to be within ±10m2 of that anchor
    // so sale and jeonse prices always refer to the same floor-plan band.
    const allAreas = [
      ...bucket.trades.map((x) => x.areaSqm),
      ...bucket.rents.map((x) => x.areaSqm),
    ].sort((a, b) => a - b);
    if (allAreas.length === 0) continue;

    const areas84 = allAreas.filter((a) => a >= 75 && a <= 95);
    const areas59 = allAreas.filter((a) => a >= 50 && a < 75);

    let anchorArea: number;
    if (areas84.length > 0) {
      anchorArea = areas84[Math.floor(areas84.length / 2)];
    } else if (areas59.length > 0) {
      anchorArea = areas59[Math.floor(areas59.length / 2)];
    } else {
      anchorArea = allAreas[Math.floor(allAreas.length / 2)];
    }

    const withinAnchorBand = (a: number) => Math.abs(a - anchorArea) <= 10;

    const filteredTrades = bucket.trades
      .filter((t) => withinAnchorBand(t.areaSqm))
      .sort((a, b) => b.dealDate.localeCompare(a.dealDate));

    const filteredRents = bucket.rents
      .filter((r) => withinAnchorBand(r.areaSqm))
      .sort((a, b) => b.dealDate.localeCompare(a.dealDate));

    const repArea =
      filteredTrades[0]?.areaSqm ?? filteredRents[0]?.areaSqm ?? anchorArea;
    // Approximate supply pyeong from exclusive m2 (84.9m2 -> 33py, 59.9m2 -> 24py)
    const areaPyeong = Math.max(10, Math.round(repArea / 2.54));

    // Average of latest up to 3 transactions in the same area band
    const recentTrades = filteredTrades.slice(0, 3);
    const latestSaleMan =
      recentTrades.length > 0
        ? Math.round(
            recentTrades.reduce((sum, x) => sum + x.dealAmountMan, 0) /
              recentTrades.length
          )
        : undefined;

    const recentRents = filteredRents.slice(0, 3);
    const latestJeonseMan =
      recentRents.length > 0
        ? Math.round(
            recentRents.reduce((sum, x) => sum + x.depositMan, 0) /
              recentRents.length
          )
        : undefined;

    summaries.push({
      aptName: bucket.aptName,
      normalizedName: bucket.normalizedName,
      umdNm: bucket.umdNm,
      jibun: bucket.jibun,
      buildYear: bucket.buildYear,
      areaSqm: repArea,
      areaPyeong,
      latestSaleMan,
      latestSaleDate: filteredTrades[0]?.dealDate,
      saleCount: filteredTrades.length,
      latestJeonseMan,
      latestJeonseDate: filteredRents[0]?.dealDate,
      jeonseCount: filteredRents.length,
    });
  }

  return {summaries, errors};
}

interface AptListEntry {
  kaptCode: string;
  kaptName: string;
  normalizedName: string;
  umdNm: string;
}

async function getSigunguAptList(
  lawdCd: string,
  serviceKey: string
): Promise<AptListEntry[]> {
  const cacheKey = `aptlist:${lawdCd}`;
  const cached = getCached<AptListEntry[]>(cacheKey);
  if (cached) return cached;

  const body = await fetchMolitXml(MOLIT_ENDPOINTS.aptList, serviceKey, {
    sigunguCode: lawdCd,
    pageNo: '1',
    numOfRows: '1000',
  });

  const items = extractItems(body);

  const entries: AptListEntry[] = [];
  for (const item of items) {
    const kaptCode = pickField(item, ['kaptCode']);
    const kaptName = pickField(item, ['kaptName']);
    const umdNm = pickField(item, ['as3', 'umdNm', 'bjdCode']);
    if (!kaptCode || !kaptName) continue;
    entries.push({
      kaptCode,
      kaptName,
      normalizedName: normalizeComplexName(kaptName),
      umdNm,
    });
  }

  setCached(cacheKey, entries, BASIC_INFO_TTL_MS);
  return entries;
}

async function getAptBasisInfo(
  kaptCode: string,
  kaptName: string,
  umdNm: string,
  serviceKey: string
): Promise<AptBasicInfoSummary | null> {
  const cacheKey = `aptbasis:${kaptCode}`;
  const cached = getCached<AptBasicInfoSummary>(cacheKey);
  if (cached) return cached;

  try {
    let body: Record<string, unknown>;
    try {
      body = await fetchMolitXml(MOLIT_ENDPOINTS.aptBasis, serviceKey, {
        kaptCode,
      });
    } catch {
      body = await fetchMolitXml(
        'https://apis.data.go.kr/1613000/AptBasisInfoServiceV5/getAphusBassInfoV5',
        serviceKey,
        {kaptCode}
      );
    }
    const item = (body.item as Record<string, unknown> | undefined) ?? body;
    const households = parseKoreanNumber(item.kaptdaCnt);
    let groundPark = parseKoreanNumber(item.kaptdPcnt);
    let underPark = parseKoreanNumber(item.kaptdPcntu);

    // Parking counts may live on getAphusDtlInfoV6 in AptBasisInfoServiceV6
    if (groundPark + underPark === 0) {
      try {
        const dtlBody = await fetchMolitXml(
          MOLIT_ENDPOINTS.aptDetail,
          serviceKey,
          {kaptCode}
        );
        const dtlItem =
          (dtlBody.item as Record<string, unknown> | undefined) ?? dtlBody;
        groundPark = parseKoreanNumber(dtlItem.kaptdPcnt);
        underPark = parseKoreanNumber(dtlItem.kaptdPcntu);
      } catch {
        // Ignore detail fetch failure; parking falls back cleanly
      }
    }

    const parkingTotal = groundPark + underPark;
    const useDateStr = pickField(item, ['kaptUsedate']);
    const builtYear =
      useDateStr.length >= 4 ? parseKoreanNumber(useDateStr.slice(0, 4)) : undefined;

    if (households <= 0) return null;
    const summary: AptBasicInfoSummary = {
      kaptCode,
      kaptName,
      normalizedName: normalizeComplexName(kaptName),
      umdNm,
      households,
      parkingTotal,
      parkingPerUnit:
        parkingTotal > 0
          ? Math.round((parkingTotal / households) * 100) / 100
          : undefined,
      builtYear: builtYear && builtYear > 1960 ? builtYear : undefined,
    };
    setCached(cacheKey, summary, BASIC_INFO_TTL_MS);
    return summary;
  } catch {
    return null;
  }
}

function stripAdminDongDigits(dong: string): string {
  return dong.replace(/\d+(?=동$)/, '');
}

/**
 * Extract numeric complex/phase tokens (e.g. "1단지", "2차", "3블록", or standalone trailing digits)
 * so "래미안1단지" never cross-matches "래미안2단지".
 */
function extractPhaseTokens(norm: string): string[] {
  const tokens: string[] = [];
  const matches = norm.match(/\d+(?:단지|차|블록|블럭|구역|지구)?/g);
  if (!matches) return tokens;
  for (const m of matches) {
    const num = m.match(/\d+/)?.[0];
    if (num) tokens.push(num);
  }
  return tokens;
}

function hasConflictingPhaseNumbers(a: string, b: string): boolean {
  const numsA = extractPhaseTokens(a);
  const numsB = extractPhaseTokens(b);
  if (numsA.length === 0 || numsB.length === 0) return false;
  // If both names contain numeric complex/phase identifiers and share none in common -> mismatch
  const setB = new Set(numsB);
  const hasOverlap = numsA.some((n) => setB.has(n));
  if (!hasOverlap) return true;
  // Also reject if the primary (last) complex number differs when both end with a number/단지/차
  const lastA = numsA[numsA.length - 1];
  const lastB = numsB[numsB.length - 1];
  if (numsA.length === 1 && numsB.length === 1 && lastA !== lastB) {
    return true;
  }
  return false;
}

function scoreNameMatch(
  placeNorm: string,
  placeDong: string,
  candidateNorm: string,
  candidateDong: string
): number {
  if (!placeNorm || !candidateNorm) return 0;

  // Reject mismatched complex/phase numbers (e.g. 1단지 vs 2단지, 1차 vs 3차)
  if (hasConflictingPhaseNumbers(placeNorm, candidateNorm)) {
    return 0;
  }

  let dongBonus = 0;
  if (placeDong && candidateDong && !/^\d+$/.test(candidateDong)) {
    const pBase = stripAdminDongDigits(placeDong);
    const cBase = stripAdminDongDigits(candidateDong);
    if (
      placeDong === candidateDong ||
      candidateDong.includes(placeDong) ||
      placeDong.includes(candidateDong)
    ) {
      dongBonus = 30;
    } else if (pBase === cBase) {
      dongBonus = 22;
    } else {
      // Different legal dong inside the same gu -> reject false positives
      return 0;
    }
  }

  if (placeNorm === candidateNorm) return 100 + dongBonus;
  if (
    placeNorm.length >= 3 &&
    candidateNorm.length >= 3 &&
    (placeNorm.includes(candidateNorm) || candidateNorm.includes(placeNorm))
  ) {
    const ratio =
      Math.min(placeNorm.length, candidateNorm.length) /
      Math.max(placeNorm.length, candidateNorm.length);
    if (ratio < 0.5) return 0;
    return Math.round(85 * ratio) + dongBonus;
  }

  // Character bigram Dice similarity for partial Korean complex names
  const bigrams = (s: string): string[] => {
    const out: string[] = [];
    for (let i = 0; i < s.length - 1; i += 1) {
      out.push(s.slice(i, i + 2));
    }
    return out;
  };
  const b1 = bigrams(placeNorm);
  const b2 = bigrams(candidateNorm);
  if (b1.length === 0 || b2.length === 0) return 0;

  const set2 = new Set(b2);
  let overlap = 0;
  for (const bg of b1) {
    if (set2.has(bg)) overlap += 1;
  }
  const dice = (2 * overlap) / (b1.length + b2.length);
  if (dice < 0.55) return 0;
  return Math.round(dice * 75) + dongBonus;
}

export interface PlaceMatchInput {
  id: string;
  name: string;
  address: string;
}

export interface MatchedComplexData {
  placeId: string;
  matchedName: string;
  umdNm: string;
  areaSqm?: number;
  areaPyeong?: number;
  buildYear?: number;
  salePriceMan?: number;
  latestSaleDate?: string;
  saleCount: number;
  jeonsePriceMan?: number;
  latestJeonseDate?: string;
  jeonseCount: number;
  households?: number;
  parkingPerUnit?: number;
  matchScore: number;
}

export async function matchPlacesWithMolit(
  lawdCodes: string[],
  places: PlaceMatchInput[]
): Promise<{
  configured: boolean;
  matches: Record<string, MatchedComplexData>;
  errors: string[];
}> {
  const keys = getMolitKeyConfig();
  if (!keys.hasTradeKey && !keys.hasRentKey) {
    return {configured: false, matches: {}, errors: []};
  }

  const uniqueCodes = Array.from(new Set(lawdCodes)).slice(0, 4);
  const allErrors: string[] = [];

  const [dealBatches, aptListBatches] = await Promise.all([
    Promise.all(uniqueCodes.map((cd) => getDistrictDealSummaries(cd, 6))),
    keys.hasAptListKey
      ? Promise.all(
          uniqueCodes.map((cd) =>
            getSigunguAptList(cd, keys.aptListKey).catch((e: Error) => {
              if (e.message.includes('등록되지 않은 서비스키')) {
                allErrors.push(
                  '단지목록 API(공동주택 단지 목록제공 서비스) 활용신청이 필요하여 세대수·주차대수는 미확인으로 표시됩니다.'
                );
              } else {
                allErrors.push(`단지목록(${cd}): ${sanitizeErrorMessage(e.message)}`);
              }
              return [] as AptListEntry[];
            })
          )
        )
      : Promise.resolve([] as AptListEntry[][]),
  ]);

  const summaries = dealBatches.flatMap((b) => {
    allErrors.push(...b.errors);
    return b.summaries;
  });
  const aptList = aptListBatches.flat();

  const matches: Record<string, MatchedComplexData> = {};
  const basisFetchQueue: {placeId: string; entry: AptListEntry; score: number}[] = [];

  for (const place of places) {
    const placeNorm = normalizeComplexName(place.name);
    const placeDong = extractDongFromAddress(place.address);

    let bestSummary: NormalizedDealSummary | null = null;
    let bestScore = 0;

    for (const candidate of summaries) {
      let s = scoreNameMatch(
        placeNorm,
        placeDong,
        candidate.normalizedName,
        candidate.umdNm
      );
      if (s > 0) {
        // Tiebreaker: prefer sub-complexes with both sale and jeonse transactions
        if (candidate.latestSaleMan && candidate.latestJeonseMan) s += 3;
        else if (candidate.latestSaleMan || candidate.latestJeonseMan) s += 1;
      }
      if (s > bestScore) {
        bestScore = s;
        bestSummary = candidate;
      }
    }

    // Match AptList entry for households / parking enrichment
    let bestListEntry: AptListEntry | null = null;
    let bestListScore = 0;
    for (const entry of aptList) {
      const s = scoreNameMatch(
        placeNorm,
        placeDong,
        entry.normalizedName,
        entry.umdNm
      );
      if (s > bestListScore) {
        bestListScore = s;
        bestListEntry = entry;
      }
    }

    if (bestSummary && bestScore >= 62) {
      matches[place.id] = {
        placeId: place.id,
        matchedName: bestSummary.aptName,
        umdNm: bestSummary.umdNm,
        areaSqm: bestSummary.areaSqm,
        areaPyeong: bestSummary.areaPyeong,
        buildYear: bestSummary.buildYear,
        salePriceMan: bestSummary.latestSaleMan,
        latestSaleDate: bestSummary.latestSaleDate,
        saleCount: bestSummary.saleCount,
        jeonsePriceMan: bestSummary.latestJeonseMan,
        latestJeonseDate: bestSummary.latestJeonseDate,
        jeonseCount: bestSummary.jeonseCount,
        matchScore: bestScore,
      };
    }

    if (bestListEntry && bestListScore >= 65 && basisFetchQueue.length < 35) {
      basisFetchQueue.push({
        placeId: place.id,
        entry: bestListEntry,
        score: bestListScore,
      });
    }
  }

  // Enrich households, parking, and builtYear via AptBasisInfoServiceV6
  if (keys.hasBasicKey && basisFetchQueue.length > 0) {
    const basisResults = await Promise.all(
      basisFetchQueue.map(async ({placeId, entry, score}) => ({
        placeId,
        score,
        basis: await getAptBasisInfo(
          entry.kaptCode,
          entry.kaptName,
          entry.umdNm,
          keys.basicKey
        ),
      }))
    );

    for (const {placeId, score, basis} of basisResults) {
      if (!basis) continue;
      const existing = matches[placeId];
      if (existing) {
        existing.households = basis.households;
        if (basis.parkingPerUnit !== undefined) {
          existing.parkingPerUnit = basis.parkingPerUnit;
        }
        if (basis.builtYear) existing.buildYear = basis.builtYear;
      } else {
        // Preserve verified basic info (households/parking/builtYear) even when no recent trades exist
        matches[placeId] = {
          placeId,
          matchedName: basis.kaptName,
          umdNm: basis.umdNm,
          buildYear: basis.builtYear,
          saleCount: 0,
          jeonseCount: 0,
          households: basis.households,
          parkingPerUnit: basis.parkingPerUnit,
          matchScore: score,
        };
      }
    }
  }

  return {
    configured: true,
    matches,
    errors: Array.from(new Set(allErrors)).slice(0, 5),
  };
}

export async function probeAptBasicPipeline(lawdCd: string) {
  const keys = getMolitKeyConfig();
  if (!keys.hasAptListKey) {
    return {configured: false, aptListCount: 0, error: 'aptListKey 미설정'};
  }
  try {
    const listBody = await fetchMolitXml(
      MOLIT_ENDPOINTS.aptList,
      keys.aptListKey,
      {sigunguCode: lawdCd, pageNo: '1', numOfRows: '10'}
    );
    const items = extractItems(listBody);
    const firstRaw = items[0] ?? null;
    const kaptCode = firstRaw ? pickField(firstRaw, ['kaptCode']) : '';
    const kaptName = firstRaw ? pickField(firstRaw, ['kaptName']) : '';
    let basisV6: Record<string, unknown> | null = null;
    let basisV5: Record<string, unknown> | null = null;
    let detailV6: Record<string, unknown> | null = null;
    let basisV6Error: string | null = null;
    let basisV5Error: string | null = null;
    let detailV6Error: string | null = null;

    if (kaptCode && keys.hasBasicKey) {
      try {
        basisV6 = await fetchMolitXml(
          MOLIT_ENDPOINTS.aptBasis,
          keys.basicKey,
          {kaptCode}
        );
      } catch (e) {
        basisV6Error = e instanceof Error ? e.message : String(e);
      }
      try {
        basisV5 = await fetchMolitXml(
          'https://apis.data.go.kr/1613000/AptBasisInfoServiceV5/getAphusBassInfoV5',
          keys.basicKey,
          {kaptCode}
        );
      } catch (e) {
        basisV5Error = e instanceof Error ? e.message : String(e);
      }
      try {
        detailV6 = await fetchMolitXml(
          MOLIT_ENDPOINTS.aptDetail,
          keys.basicKey,
          {kaptCode}
        );
      } catch (e) {
        detailV6Error = e instanceof Error ? e.message : String(e);
      }
    }

    return {
      configured: true,
      listItemCount: items.length,
      firstListItem: firstRaw,
      kaptCode,
      kaptName,
      basisConnected: Boolean(basisV6 || basisV5),
      basisError:
        basisV6 || basisV5
          ? null
          : sanitizeErrorMessage(basisV6Error ?? basisV5Error ?? ''),
      detailConnected: Boolean(detailV6),
      detailError: detailV6 ? null : sanitizeErrorMessage(detailV6Error ?? ''),
    };
  } catch (e) {
    return {
      configured: true,
      error: sanitizeErrorMessage(e instanceof Error ? e.message : String(e)),
    };
  }
}
