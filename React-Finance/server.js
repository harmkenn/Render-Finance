import express from 'express';
import * as cheerio from 'cheerio';

const app = express();
const port = Number(process.env.PORT || 3001);
const cache = new Map();
const marketPages = {
  premarket: ['Premarket Movers', 'https://stockanalysis.com/markets/premarket/'],
  'open-market': ['Top Daily Gainers', 'https://stockanalysis.com/markets/gainers/'],
};

async function cached(key, loader, ttl = 30_000) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  const value = await loader();
  cache.set(key, { at: Date.now(), value });
  return value;
}

app.get('/api/markets/:kind', async (req, res) => {
  const entry = marketPages[req.params.kind];
  if (!entry) return res.status(404).json({ error: 'Unknown market list.' });
  try {
    const stocks = await cached(`market:${req.params.kind}`, async () => {
      const sourceUrl = new URL(entry[1]);
      sourceUrl.searchParams.set('_nocache', String(Date.now()));
      const response = await fetch(sourceUrl, { headers: {
        'user-agent': 'Mozilla/5.0 (compatible; MarketIntelligence/1.0)',
        'cache-control': 'no-cache, no-store, must-revalidate',
        pragma: 'no-cache',
        expires: '0',
      } });
      if (!response.ok) throw new Error(`StockAnalysis returned ${response.status}`);
      const $ = cheerio.load(await response.text());
      const table = $('table').first();
      const headings = table.find('thead th').map((_, el) => $(el).text().trim()).get();
      if (!headings.length) table.find('tr').first().find('th,td').each((_, el) => headings.push($(el).text().trim()));
      const rows = [];
      table.find('tbody tr').each((_, tr) => {
        const cells = $(tr).find('td');
        const row = {};
        cells.each((i, cell) => {
          const heading = headings[i] || `Column ${i + 1}`;
          row[heading] = $(cell).text().trim();
        });
        if (Object.keys(row).length) rows.push(row);
      });
      return rows.filter(row => {
        const values = Object.entries(row);
        const price = Number((values.find(([key]) => /price/i.test(key))?.[1] || '').replace(/[$,]/g, ''));
        const volumeRaw = values.find(([key]) => /vol/i.test(key))?.[1] || '';
        const volume = Number(volumeRaw.replace(/[$,]/g, '').replace(/[KMB]$/i, '')) * (/B$/i.test(volumeRaw) ? 1e9 : /M$/i.test(volumeRaw) ? 1e6 : /K$/i.test(volumeRaw) ? 1e3 : 1);
        return (!price || price >= 0.6) && (!volume || volume >= 1000);
      }).slice(0, 10);
    }, 5_000);
    res.json({ name: entry[0], stocks, updatedAt: new Date().toISOString() });
  } catch (error) { res.status(502).json({ error: `Could not load market data: ${error.message}` }); }
});

app.get('/api/history/:symbol', async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  const range = req.query.range || '3mo';
  const interval = req.query.interval || '1d';
  if (!/^[A-Z0-9.^=_-]{1,20}$/.test(symbol)) return res.status(400).json({ error: 'Invalid ticker.' });
  try {
    const data = await cached(`history:${symbol}:${range}:${interval}`, async () => {
      const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`);
      url.searchParams.set('range', range); url.searchParams.set('interval', interval); url.searchParams.set('includePrePost', 'true'); url.searchParams.set('events', 'div');
      const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
      if (!response.ok) throw new Error(`Yahoo Finance returned ${response.status}`);
      const json = await response.json();
      const result = json.chart?.result?.[0];
      if (!result) throw new Error(json.chart?.error?.description || 'No history was returned.');
      const quote = result.indicators?.quote?.[0] || {};
      const adj = result.indicators?.adjclose?.[0]?.adjclose || [];
      const timestamps = result.timestamp || [];
      const dividendEvents = result.events?.dividends || {};
      const dividends = timestamps.map(timestamp => dividendEvents[timestamp]?.amount || 0);
      return { symbol, currency: result.meta.currency, timestamps, dates: timestamps.map(t => new Date(t * 1000).toISOString()), open: quote.open || [], high: quote.high || [], low: quote.low || [], close: quote.close || [], volume: quote.volume || [], dividends, adjustedClose: adj };
    }, 45_000);
    res.json(data);
  } catch (error) { res.status(502).json({ error: `Could not load ${symbol}: ${error.message}` }); }
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.listen(port, () => console.log(`Market API listening on ${port}`));
