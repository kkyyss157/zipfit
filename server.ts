import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  getDistrictDealSummaries,
  getMolitKeyConfig,
  matchPlacesWithMolit,
  type PlaceMatchInput,
} from './server/molitService.ts';

const PORT = Number(process.env.PORT) || 3000;
const LAWD_CD_REGEX = /^\d{5}$/;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({limit: '200kb'}));

  app.use((req, res, next) => {
    const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
      .toString()
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (hostHeader === 'www.zipfit.kr') {
      const targetPath = req.originalUrl.startsWith('/')
        ? `/${req.originalUrl.replace(/^\/+/, '')}`
        : '/';
      res.redirect(301, `https://zipfit.kr${targetPath}`);
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'X-Robots-Tag',
      'noindex, nofollow, noarchive, nosnippet, noimageindex'
    );
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(self)'
    );
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }
    next();
  });

  // Lightweight per-IP sliding-window rate limiter to protect MOLIT & Kakao API quotas
  const RATE_WINDOW_MS = 60_000;
  const RATE_MAX_REQUESTS = 120;
  const MAX_TRACKED_IPS = 2000;
  const apiRateBuckets = new Map<string, {count: number; resetAt: number}>();

  app.use('/api', (req, res, next) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const existing = apiRateBuckets.get(clientIp);
    if (!existing || now > existing.resetAt) {
      if (apiRateBuckets.size >= MAX_TRACKED_IPS) {
        const oldestKey = apiRateBuckets.keys().next().value;
        if (oldestKey) apiRateBuckets.delete(oldestKey);
      }
      apiRateBuckets.set(clientIp, {count: 1, resetAt: now + RATE_WINDOW_MS});
      next();
      return;
    }
    if (existing.count >= RATE_MAX_REQUESTS) {
      res.status(429).json({
        error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
      });
      return;
    }
    existing.count += 1;
    next();
  });

  // Health & key configuration status (never returns actual secret values)
  app.get('/api/apartments/status', (_req: Request, res: Response) => {
    const cfg = getMolitKeyConfig();
    res.json({
      tradeConfigured: cfg.hasTradeKey,
      rentConfigured: cfg.hasRentKey,
      basicInfoConfigured: cfg.hasBasicKey,
      aptListConfigured: cfg.hasAptListKey,
      configured: cfg.hasTradeKey || cfg.hasRentKey,
    });
  });

  // Public browser Kakao Maps JS key fallback when runtime env is injected after build
  app.get('/api/config/maps', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const kakaoJsKey = (
      process.env.VITE_KAKAO_MAP_APP_KEY ||
      process.env.KAKAO_JS_APP_KEY ||
      process.env.KAKAO_MAP_APP_KEY ||
      ''
    ).trim();
    const kakaoRestConfigured = Boolean(
      (process.env.KAKAO_REST_API_KEY || '').trim()
    );
    res.json({kakaoJsKey, kakaoRestConfigured});
  });

  // Server-side Kakao Local keyword/category search proxy (uses private KAKAO_REST_API_KEY)
  const ALLOWED_KAKAO_CATEGORIES = new Set([
    'SW8',
    'AT4',
    'SC4',
    'CS2',
    'BK9',
    'HP8',
    'MT1',
    'CT1',
  ]);
  app.get('/api/kakao/search', async (req: Request, res: Response) => {
    const restKey = (process.env.KAKAO_REST_API_KEY || '').trim();
    if (!restKey) {
      res.json({configured: false, documents: []});
      return;
    }

    const mode = req.query.mode === 'category' ? 'category' : 'keyword';
    const queryStr =
      typeof req.query.query === 'string' ? req.query.query.trim().slice(0, 120) : '';
    const categoryCode =
      typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';

    if (mode === 'keyword' && queryStr.length === 0) {
      res.status(400).json({error: '검색어(query)가 필요합니다.'});
      return;
    }
    if (mode === 'category' && !ALLOWED_KAKAO_CATEGORIES.has(categoryCode)) {
      res.status(400).json({error: '유효한 카테고리 코드가 필요합니다.'});
      return;
    }

    const params = new URLSearchParams();
    if (mode === 'keyword') {
      params.set('query', queryStr);
    } else {
      params.set('category_group_code', categoryCode);
    }

    const x = Number(req.query.x);
    const y = Number(req.query.y);
    if (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      x >= -180 &&
      x <= 180 &&
      y >= -90 &&
      y <= 90
    ) {
      params.set('x', String(x));
      params.set('y', String(y));
      const radiusRaw = Number(req.query.radius);
      if (Number.isFinite(radiusRaw) && radiusRaw > 0) {
        params.set('radius', String(Math.min(20000, Math.round(radiusRaw))));
      }
      if (req.query.sort === 'distance') {
        params.set('sort', 'distance');
      }
    }

    const sizeRaw = Number(req.query.size ?? 15);
    const size =
      Number.isInteger(sizeRaw) && sizeRaw >= 1 && sizeRaw <= 15 ? sizeRaw : 15;
    params.set('size', String(size));

    const endpoint =
      mode === 'category'
        ? 'https://dapi.kakao.com/v2/local/search/category.json'
        : 'https://dapi.kakao.com/v2/local/search/keyword.json';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(`${endpoint}?${params.toString()}`, {
        headers: {Authorization: `KakaoAK ${restKey}`},
        signal: controller.signal,
      });
      if (!upstream.ok) {
        res.status(502).json({
          configured: true,
          error: '카카오 로컬 검색 응답 오류가 발생했습니다.',
          documents: [],
        });
        return;
      }
      const data = (await upstream.json()) as {documents?: unknown[]};
      res.json({
        configured: true,
        documents: Array.isArray(data.documents) ? data.documents : [],
      });
    } catch (err) {
      console.error('Kakao local search proxy failed:', err);
      res.status(502).json({
        configured: true,
        error: '카카오 로컬 검색 요청에 실패했습니다.',
        documents: [],
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Server-side Kakao Mobility car directions proxy (uses private KAKAO_REST_API_KEY)
  app.get('/api/kakao/directions', async (req: Request, res: Response) => {
    const restKey = (process.env.KAKAO_REST_API_KEY || '').trim();
    if (!restKey) {
      res.json({configured: false});
      return;
    }

    const originLat = Number(req.query.originLat);
    const originLng = Number(req.query.originLng);
    const destLat = Number(req.query.destLat);
    const destLng = Number(req.query.destLng);

    const isValidCoord = (lat: number, lng: number) =>
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180;

    if (!isValidCoord(originLat, originLng) || !isValidCoord(destLat, destLng)) {
      res.status(400).json({error: '유효한 출발지 및 도착지 좌표가 필요합니다.'});
      return;
    }

    const params = new URLSearchParams({
      origin: `${originLng},${originLat}`,
      destination: `${destLng},${destLat}`,
      priority: 'RECOMMEND',
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(
        `https://apis-navi.kakaomobility.com/v1/directions?${params.toString()}`,
        {
          headers: {Authorization: `KakaoAK ${restKey}`},
          signal: controller.signal,
        }
      );
      if (!upstream.ok) {
        res.status(502).json({
          configured: true,
          error: '카카오내비 경로를 조회하지 못했습니다.',
        });
        return;
      }

      const payload = (await upstream.json()) as {
        routes?: Array<{
          result_code?: number;
          summary?: {distance?: number; duration?: number};
          sections?: Array<{
            roads?: Array<{vertexes?: number[]}>;
          }>;
        }>;
      };

      const route = payload.routes?.[0];
      if (!route || route.result_code !== 0 || !route.summary) {
        res.json({configured: true, found: false});
        return;
      }

      const pathPts: Array<{lat: number; lng: number}> = [];
      for (const section of route.sections ?? []) {
        for (const road of section.roads ?? []) {
          const verts = road.vertexes ?? [];
          for (let i = 0; i + 1 < verts.length; i += 2) {
            const lng = verts[i];
            const lat = verts[i + 1];
            if (Number.isFinite(lat) && Number.isFinite(lng)) {
              pathPts.push({lat, lng});
            }
          }
        }
      }

      res.json({
        configured: true,
        found: true,
        distanceMeters: route.summary.distance ?? 0,
        durationSeconds: route.summary.duration ?? 0,
        path: pathPts,
      });
    } catch (err) {
      console.error('Kakao Mobility directions proxy failed:', err);
      res.status(502).json({
        configured: true,
        error: '카카오내비 경로 요청 중 오류가 발생했습니다.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Direct district query proxy: GET /api/apartments?lawdCd=11440&months=3
  app.get('/api/apartments', async (req: Request, res: Response) => {
    const lawdCd =
      typeof req.query.lawdCd === 'string' ? req.query.lawdCd.trim() : '';
    const monthsRaw = Number(req.query.months ?? 3);
    const months =
      Number.isInteger(monthsRaw) && monthsRaw >= 1 && monthsRaw <= 6
        ? monthsRaw
        : 3;

    if (!LAWD_CD_REGEX.test(lawdCd)) {
      res.status(400).json({
        error: '유효한 5자리 법정동 코드(lawdCd)가 필요합니다. (예: 11440)',
      });
      return;
    }

    const cfg = getMolitKeyConfig();
    if (!cfg.hasTradeKey && !cfg.hasRentKey) {
      res.status(200).json({
        configured: false,
        lawdCd,
        summaries: [],
      });
      return;
    }

    try {
      const result = await getDistrictDealSummaries(lawdCd, months);
      if (result.errors.length > 0) {
        console.warn('MOLIT district query partial errors:', result.errors);
      }
      res.json({
        configured: true,
        lawdCd,
        months,
        count: result.summaries.length,
        summaries: result.summaries,
      });
    } catch (err) {
      console.error('Failed to query MOLIT district summaries:', err);
      res.status(502).json({
        error: '국토교통부 실거래가 데이터를 조회하는 중 오류가 발생했습니다.',
      });
    }
  });

  // Match Kakao Local Places against MOLIT real transactions + basic info
  app.post('/api/apartments/match', async (req: Request, res: Response) => {
    const body = req.body as {
      lawdCodes?: unknown;
      places?: unknown;
    };

    if (!Array.isArray(body?.lawdCodes) || !Array.isArray(body?.places)) {
      res.status(400).json({
        error: 'lawdCodes 배열과 places 배열이 필요합니다.',
      });
      return;
    }

    const validCodes = body.lawdCodes
      .slice(0, 10)
      .filter((c): c is string => typeof c === 'string')
      .map((c) => c.trim())
      .filter((c) => LAWD_CD_REGEX.test(c))
      .slice(0, 4);

    if (validCodes.length === 0) {
      res.status(400).json({
        error: '유효한 5자리 법정동 코드(lawdCodes)가 1개 이상 필요합니다.',
      });
      return;
    }

    const validPlaces: PlaceMatchInput[] = body.places
      .slice(0, 30)
      .filter(
        (p): p is Record<string, unknown> =>
          typeof p === 'object' && p !== null && !Array.isArray(p)
      )
      .map((obj) => ({
        id: typeof obj.id === 'string' ? obj.id.trim().slice(0, 140) : '',
        name: typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : '',
        address:
          typeof obj.address === 'string'
            ? obj.address.trim().slice(0, 200)
            : '',
      }))
      .filter((p) => p.id.length > 0 && p.name.length > 0);

    try {
      const result = await matchPlacesWithMolit(validCodes, validPlaces);
      if (result.errors.length > 0) {
        console.warn('MOLIT match partial errors:', result.errors);
      }
      res.json({
        configured: result.configured,
        matches: result.matches,
      });
    } catch (err) {
      console.error('Failed to match places with MOLIT data:', err);
      res.status(502).json({
        error: '실거래가 매칭 처리 중 오류가 발생했습니다.',
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({error: '지원하지 않는 API 경로입니다.'});
  });

  const httpServer = http.createServer(app);

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' &&
      fs.existsSync(path.join(distDir, 'index.html')));

  // Serve /.well-known (e.g., Android TWA assetlinks.json) with dotfiles explicitly allowed
  const wellKnownDir = isProduction
    ? path.join(distDir, '.well-known')
    : path.resolve(process.cwd(), 'public', '.well-known');
  app.use(
    '/.well-known',
    express.static(wellKnownDir, {
      dotfiles: 'allow',
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.json')) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
      },
    })
  );

  // Mount Vite dev middleware in development, or serve built assets in production
  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {server: httpServer},
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader(
              'Content-Type',
              'application/manifest+json; charset=utf-8'
            );
          } else if (path.basename(filePath) === 'sw.js') {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ZipFit server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
