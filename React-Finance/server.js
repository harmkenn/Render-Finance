import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as cheerio from 'cheerio';

const app = express();
const port = Number(process.env.PORT || 3001);
const appDirectory = path.dirname(fileURLToPath(import.meta.url));
const distDirectory = path.join(appDirectory, 'dist');
const indexHtmlPath = path.join(distDirectory, 'index.html');

const MAX_CACHE_ENTRIES = 200;
const cache = new Map();

const MARKET_PAGES = {
  premarket: {
    name: 'Premarket Movers',
    url: 'https://stockanalysis.com/markets/premarket/',
  },
  'open-market': {
    name: 'Top Daily Gainers',
    url: 'https://stockanalysis.com/markets/gainers/',
  },
};

const VALID_RANGES = new Set([
  '1d',
  '5d',
  '10d',
  '1mo',
  '3mo',
  '6mo',
  '1y',
  '2y',
  '5y',
  '10y',
  'ytd',
  'max',
]);

const VALID_INTERVALS = new Set([
  '1m',
  '2m',
  '5m',
  '15m',
  '30m',
  '60m',
  '90m',
  '1h',
  '1d',
  '5d',
  '1wk',
  '1mo',
  '3mo',
]);

function pruneCache() {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now >= entry.expiresAt) {
      cache.delete(key);
    }
  }
  while (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

async function cached(key, loader, ttlMs = 30_000) {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now < hit.expiresAt) {
    return hit.value;
  }

  const value = await loader();
  if (cache.size >= MAX_CACHE_ENTRIES) {
    pruneCache();
  }
  cache.set(key, { expiresAt: now + ttlMs, value });
  return value;
}

function parsePrice(raw = '') {
  return Number(String(raw).replace(/[$,]/g, ''));
}

function parseVolume(raw = '') {
  const text = String(raw).trim();
  const numeric = Number(text.replace(/[$,]/g, '').replace(/[KMB]$/i, ''));
  if (!Number.isFinite(numeric)) return NaN;
  if (/B$/i.test(text)) return numeric * 1e9;
  if (/M$/i.test(text)) return numeric * 1e6;
  if (/K$/i.test(text)) return numeric * 1e3;
  return numeric;
}

async function scrapeMarketMovers(url) {
  const sourceUrl = new URL(url);
  sourceUrl.searchParams.set('_nocache', String(Date.now()));

  const response = await fetch(sourceUrl, {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; MarketIntelligence/1.0)',
      'cache-control': 'no-cache, no-store, must-revalidate',
      pragma: 'no-cache',
      expires: '0',
    },
  });

  if (!response.ok) {
    throw new Error(`StockAnalysis returned ${response.status}`);
  }

  const $ = cheerio.load(await response.text());
  const table = $('table').first();

  const headings = table
    .find('thead th')
    .map((_, el) => $(el).text().trim())
    .get();

  if (!headings.length) {
    table
      .find('tr')
      .first()
      .find('th,td')
      .each((_, el) => headings.push($(el).text().trim()));
  }

  const rows = [];
  table.find('tbody tr').each((_, tr) => {
    const row = {};
    $(tr)
      .find('td')
      .each((index, cell) => {
        const heading = headings[index] || `Column ${index + 1}`;
        row[heading] = $(cell).text().trim();
      });
    if (Object.keys(row).length) {
      rows.push(row);
    }
  });

  return rows
    .filter(row => {
      const entries = Object.entries(row);
      const priceEntry = entries.find(([key]) => /price/i.test(key));
      const volumeEntry = entries.find(([key]) => /vol/i.test(key));

      const price = parsePrice(priceEntry?.[1]);
      const volume = parseVolume(volumeEntry?.[1]);

      const meetsPrice = !price || price >= 0.6;
      const meetsVolume = !volume || volume >= 1000;
      return meetsPrice && meetsVolume;
    })
    .slice(0, 10);
}

async function fetchYahooHistory(symbol, range, interval) {
  const url = new URL(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
  );
  url.searchParams.set('range', range);
  url.searchParams.set('interval', interval);
  url.searchParams.set('includePrePost', 'true');
  url.searchParams.set('events', 'div');

  const response = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0' },
  });

  if (!response.ok) {
    throw new Error(`Yahoo Finance returned ${response.status}`);
  }

  const json = await response.json();
  const result = json.chart?.result?.[0];
  if (!result) {
    throw new Error(json.chart?.error?.description || 'No history was returned.');
  }

  const quote = result.indicators?.quote?.[0] || {};
  const adjustedClose = result.indicators?.adjclose?.[0]?.adjclose || [];
  const timestamps = result.timestamp || [];
  const dividendEvents = result.events?.dividends || {};
  const dividends = timestamps.map(ts => dividendEvents[ts]?.amount || 0);

  return {
    symbol,
    currency: result.meta?.currency,
    timestamps,
    dates: timestamps.map(ts => new Date(ts * 1000).toISOString()),
    open: quote.open || [],
    high: quote.high || [],
    low: quote.low || [],
    close: quote.close || [],
    volume: quote.volume || [],
    dividends,
    adjustedClose,
  };
}

app.get('/api/markets/:kind', async (req, res) => {
  const entry = MARKET_PAGES[req.params.kind];
  if (!entry) {
    return res.status(404).json({ error: 'Unknown market list.' });
  }

  try {
    const stocks = await cached(
      `market:${req.params.kind}`,
      () => scrapeMarketMovers(entry.url),
      5_000,
    );
    res.json({
      name: entry.name,
      stocks,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    res.status(502).json({ error: `Could not load market data: ${error.message}` });
  }
});

app.get('/api/history/:symbol', async (req, res) => {
  const symbol = String(req.params.symbol || '').toUpperCase();
  const range = typeof req.query.range === 'string' ? req.query.range : '3mo';
  const interval = typeof req.query.interval === 'string' ? req.query.interval : '1d';

  if (!/^[A-Z0-9.^=_-]{1,20}$/.test(symbol)) {
    return res.status(400).json({ error: 'Invalid ticker.' });
  }
  if (!VALID_RANGES.has(range)) {
    return res.status(400).json({ error: 'Invalid range parameter.' });
  }
  if (!VALID_INTERVALS.has(interval)) {
    return res.status(400).json({ error: 'Invalid interval parameter.' });
  }

  try {
    const data = await cached(
      `history:${symbol}:${range}:${interval}`,
      () => fetchYahooHistory(symbol, range, interval),
      45_000,
    );
    res.json(data);
  } catch (error) {
    res.status(502).json({ error: `Could not load ${symbol}: ${error.message}` });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use(express.static(distDirectory));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API route not found.' });
  }
  if (!fs.existsSync(indexHtmlPath)) {
    return res
      .status(503)
      .send('Frontend bundle not found. Run "npm run build" in React-Finance first.');
  }
  res.sendFile(indexHtmlPath, error => {
    if (error) next(error);
  });
});

app.listen(port, () => {
  console.log(`Market API listening on ${port}`);
});
