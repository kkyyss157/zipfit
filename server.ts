import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {
  getDistrictDealSummaries,
  getMolitKeyConfig,
  matchPlacesWithMolit,
  type PlaceMatchInput,
  probeAptBasicPipeline,
} from './server/molitService.ts';

const PORT = Number(process.env.PORT) || 3000;
const LAWD_CD_REGEX = /^\d{5}$/;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({limit: '200kb'}));

  app.use((_req, res, next) => {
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
    next();
  });

  // Lightweight per-IP sliding-window rate limiter to protect MOLIT API quota
  const RATE_WINDOW_MS = 60_000;
  const RATE_MAX_REQUESTS = 60;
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

  // Public browser Google Maps JS key fallback when runtime env is injected after build
  app.get('/api/config/maps', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const apiKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    res.json({apiKey});
  });

  app.get('/api/apartments/basic', async (req: Request, res: Response) => {
    const lawdCd =
      typeof req.query.lawdCd === 'string'
        ? req.query.lawdCd.trim()
        : '11440';
    if (!LAWD_CD_REGEX.test(lawdCd)) {
      res.status(400).json({error: '유효한 5자리 법정동 코드(lawdCd)가 필요합니다.'});
      return;
    }
    try {
      const result = await probeAptBasicPipeline(lawdCd);
      res.json(result);
    } catch (err) {
      console.error('Failed to probe MOLIT basic pipeline:', err);
      res.status(502).json({error: '단지 기본정보 상태를 확인하는 중 오류가 발생했습니다.'});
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
        errors: ['MOLIT API 키가 아직 설정되지 않았습니다.'],
      });
      return;
    }

    try {
      const result = await getDistrictDealSummaries(lawdCd, months);
      res.json({
        configured: true,
        lawdCd,
        months,
        count: result.summaries.length,
        summaries: result.summaries,
        errors: result.errors,
      });
    } catch (err) {
      console.error('Failed to query MOLIT district summaries:', err);
      res.status(502).json({
        error: '국토교통부 실거래가 데이터를 조회하는 중 오류가 발생했습니다.',
      });
    }
  });

  // Match Google Maps Places against MOLIT real transactions + basic info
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
      res.json(result);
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

  // Mount Vite dev middleware in development, or serve built assets in production
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZipFit server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
