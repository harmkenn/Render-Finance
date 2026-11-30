import { useEffect, useState } from 'react';
import { money, pct, validRows } from '../utils/format';

function computeRangeSummary(data) {
  const rows = validRows(data);
  if (rows.length < 2) return null;

  const latest = rows.at(-1).close;
  const previousClose = rows.at(-2).close;
  const percentChange = previousClose ? ((latest - previousClose) / previousClose) * 100 : 0;

  let high60d = -Infinity;
  let low60d = Infinity;
  for (const row of rows) {
    const high = Number.isFinite(row.high) ? row.high : row.close;
    const low = Number.isFinite(row.low) ? row.low : row.close;
    if (high > high60d) high60d = high;
    if (low < low60d) low60d = low;
  }

  const rawPosition =
    high60d !== low60d ? ((latest - low60d) / (high60d - low60d)) * 100 : 50;
  const position = Math.max(0, Math.min(rawPosition, 100));

  return {
    latest,
    percentChange,
    high60d,
    low60d,
    position,
    tone: percentChange >= 0 ? 'positive' : 'negative',
  };
}

export function SidebarRangePanel({ tickers, activeTicker, onSelectTicker, refresh }) {
  const [items, setItems] = useState([]);
  const tickersKey = tickers.join(',');

  useEffect(() => {
    if (!tickers.length) {
      setItems([]);
      return;
    }

    const controller = new AbortController();
    setItems(tickers.map(ticker => ({ ticker, loading: true, summary: null, error: '' })));

    Promise.all(
      tickers.map(async ticker => {
        try {
          const url = `/api/history/${encodeURIComponent(ticker)}?range=3mo&interval=1d`;
          const response = await fetch(url, { signal: controller.signal });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Request failed');
          return { ticker, loading: false, summary: computeRangeSummary(data), error: '' };
        } catch (error) {
          if (error.name === 'AbortError') return null;
          return { ticker, loading: false, summary: null, error: error.message };
        }
      }),
    ).then(results => {
      if (controller.signal.aborted) return;
      setItems(results.filter(Boolean));
    });

    return () => controller.abort();
  }, [tickersKey, refresh]);

  return (
    <div className="intraday-sidebar-panel">
      <p className="eyebrow">CURRENT PRICES &amp; 60-DAY RANGE</p>

      {!items.length && <div className="intraday-sidebar-muted">No tickers configured.</div>}

      {items.map(({ ticker, loading, summary, error }) => {
        const isActive = ticker === activeTicker;

        return (
          <div
            key={ticker}
            className={`intraday-sidebar-row ${isActive ? 'active' : ''}`.trim()}
            onClick={() => onSelectTicker?.(ticker)}
            role="button"
            tabIndex={0}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelectTicker?.(ticker);
              }
            }}
          >
            {summary ? (
              <>
                <div className="intraday-sidebar-line">
                  <strong>{ticker}</strong>
                  <span className="intraday-sidebar-price">{money(summary.latest)}</span>
                  <span className={`intraday-sidebar-change ${summary.tone}`}>
                    ({pct(summary.percentChange)})
                  </span>
                </div>

                <div className="intraday-sidebar-bar">
                  <div
                    className={`intraday-sidebar-marker ${summary.tone}`}
                    style={{ left: `${summary.position.toFixed(2)}%` }}
                  />
                </div>

                <small className="intraday-sidebar-range">
                  60-day range: {money(summary.low60d)} - {money(summary.high60d)}
                </small>
              </>
            ) : (
              <div className="intraday-sidebar-line">
                <strong>{ticker}</strong>
                <span className="intraday-sidebar-muted">
                  {loading ? 'Loading…' : error ? 'Unavailable' : 'No data'}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
