import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DataTable } from '../components/DataTable';

function getThresholdRowClass(rawValue, thresholds) {
  const pctValue = Number(String(rawValue).replace(/[%+,]/g, ''));
  if (!Number.isFinite(pctValue)) return '';

  if (pctValue >= thresholds[2]) return 'threshold-red';
  if (pctValue >= thresholds[1]) return 'threshold-orange';
  if (pctValue >= thresholds[0]) return 'threshold-yellow';
  return '';
}

export function MarketView({ page, refresh, intervalSeconds = 10, thresholds }) {
  const [state, setState] = useState({
    loading: true,
    refreshing: false,
    rows: [],
    error: '',
    updatedAt: null,
    refreshCount: 0,
  });

  const lastPageRef = useRef(page);

  useEffect(() => {
    let active = true;
    let timerId = null;
    let controller = null;

    if (lastPageRef.current !== page) {
      lastPageRef.current = page;
      setState({
        loading: true,
        refreshing: false,
        rows: [],
        error: '',
        updatedAt: null,
        refreshCount: 0,
      });
    }

    const load = async () => {
      if (!active) return;

      controller = new AbortController();
      setState(prev => ({
        ...prev,
        loading: prev.rows.length === 0,
        refreshing: true,
      }));

      try {
        const url = `/api/markets/${encodeURIComponent(page)}?_t=${Date.now()}`;
        const response = await fetch(url, {
          signal: controller.signal,
          cache: 'no-store',
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Could not load market data.');
        }
        if (!active) return;

        setState(prev => ({
          loading: false,
          refreshing: false,
          rows: data.stocks || [],
          error: '',
          updatedAt: data.updatedAt,
          refreshCount: prev.refreshCount + 1,
        }));
      } catch (error) {
        if (!active || error.name === 'AbortError') return;
        setState(prev => ({
          ...prev,
          loading: false,
          refreshing: false,
          error: error.message,
        }));
      } finally {
        if (active) {
          timerId = setTimeout(load, Math.max(5, intervalSeconds) * 1000);
        }
      }
    };

    load();

    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
      if (controller) controller.abort();
    };
  }, [page, refresh, intervalSeconds]);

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

  const caption = state.updatedAt
    ? `Updated ${new Date(state.updatedAt).toLocaleTimeString()} · Every ${intervalSeconds}s · Refresh #${state.refreshCount}${state.refreshing ? ' · Refreshing…' : ''}`
    : state.refreshing
      ? 'Fetching live data from StockAnalysis.com…'
      : 'Live source: StockAnalysis.com';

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
        <div className="section-caption">{caption}</div>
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
