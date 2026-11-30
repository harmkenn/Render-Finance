import { useEffect, useMemo, useState } from 'react';
import { DataTable } from '../components/DataTable';

function getGainBadgeStyle(rawValue, thresholds) {
  const pctValue = Number(String(rawValue).replace(/[%+,]/g, ''));
  if (!Number.isFinite(pctValue)) return undefined;

  if (pctValue >= thresholds[2]) {
    return { background: '#b22222', color: '#ffffff' };
  }
  if (pctValue >= thresholds[1]) {
    return { background: '#ff7f0e', color: '#ffffff' };
  }
  if (pctValue >= thresholds[0]) {
    return { background: '#f4d03f', color: '#102219' };
  }
  return undefined;
}

export function MarketView({ page, refresh, thresholds }) {
  const [state, setState] = useState({
    loading: true,
    rows: [],
    error: '',
    updatedAt: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    setState(prev => ({ ...prev, loading: true, error: '' }));

    fetch(`/api/markets/${encodeURIComponent(page)}`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load market data.');
        return data;
      })
      .then(data => {
        setState({
          loading: false,
          rows: data.stocks || [],
          error: '',
          updatedAt: data.updatedAt,
        });
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        setState(prev => ({ ...prev, loading: false, error: error.message }));
      });

    return () => controller.abort();
  }, [page, refresh]);

  const columns = useMemo(() => {
    if (!state.rows.length) return [];

    const keys = Object.keys(state.rows[0]);
    const symbolKey = keys.find(key => /symbol|ticker/i.test(key)) || keys[0];
    const changeKey = keys.find(key => /%|change/i.test(key));

    return keys
      .filter(key => !/market cap/i.test(key))
      .map(key => ({
        key,
        name: key === symbolKey ? 'Ticker' : key,
        render: value => {
          if (key === symbolKey) {
            return (
              <a
                href={`https://stockanalysis.com/stocks/${String(value).toLowerCase()}/`}
                target="_blank"
                rel="noreferrer"
              >
                {value}
              </a>
            );
          }

          if (key === changeKey) {
            return (
              <span className="gain-cell" style={getGainBadgeStyle(value, thresholds)}>
                {value}
              </span>
            );
          }

          return value;
        },
      }));
  }, [state.rows, thresholds]);

  const isPremarket = page === 'premarket';

  return (
    <>
      <div className="section-header">
        <div>
          <h2>{isPremarket ? 'Premarket' : 'Open Market'}</h2>
          <p className="intro-copy">
            {isPremarket
              ? 'Pre-market movers with live filters.'
              : 'Top daily gainers with live filters.'}
          </p>
        </div>
        <div className="section-caption">
          {state.updatedAt
            ? `Updated ${new Date(state.updatedAt).toLocaleTimeString()}`
            : 'Live source: StockAnalysis.com'}
        </div>
      </div>

      <section className="surface activity-surface">
        <div className="table-heading">
          <div>
            <div className="chart-heading">
              <h3>Top 10: {isPremarket ? 'Premarket Movers' : 'Top Daily Gainers'}</h3>
              <span className="section-caption">
                Click a ticker to open its StockAnalysis page.
              </span>
            </div>
            <div className="status-message">
              {state.error ||
                (state.loading
                  ? 'Loading market data…'
                  : `Showing ${state.rows.length} qualifying stocks`)}
            </div>
          </div>
        </div>

        <DataTable
          rows={state.rows}
          columns={columns}
          empty={
            state.error ||
            (state.loading
              ? 'Loading market data…'
              : 'No stocks matched the current filters.')
          }
        />
      </section>

      <footer className="footer">
        Market research demo. Data is fetched from StockAnalysis.com and is not investment advice.
      </footer>
    </>
  );
}
