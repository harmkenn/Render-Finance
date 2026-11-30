import { useCallback, useEffect, useMemo, useState } from 'react';
import { DataTable } from '../components/DataTable';

function getThresholdRowClass(rawValue, thresholds) {
  const pctValue = Number(String(rawValue).replace(/[%+,]/g, ''));
  if (!Number.isFinite(pctValue)) return '';

  if (pctValue >= thresholds[2]) return 'threshold-red';
  if (pctValue >= thresholds[1]) return 'threshold-orange';
  if (pctValue >= thresholds[0]) return 'threshold-yellow';
  return '';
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

  const changeKey = useMemo(() => {
    if (!state.rows.length) return null;
    return Object.keys(state.rows[0]).find(key => /%|change/i.test(key)) || null;
  }, [state.rows]);

  const getRowClassName = useCallback(
    row => (changeKey ? getThresholdRowClass(row[changeKey], thresholds) : ''),
    [changeKey, thresholds],
  );

  const columns = useMemo(() => {
    if (!state.rows.length) return [];

    const keys = Object.keys(state.rows[0]);
    const symbolKey = keys.find(key => /symbol|ticker/i.test(key)) || keys[0];

    return keys
      .filter(key => !/market cap/i.test(key))
      .map(key => ({
        key,
        name: key === symbolKey ? 'Ticker' : key,
        render:
          key === symbolKey
            ? value => (
                <a
                  href={`https://stockanalysis.com/stocks/${String(value).toLowerCase()}/`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {value}
                </a>
              )
            : undefined,
      }));
  }, [state.rows]);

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
          getRowClassName={getRowClassName}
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
