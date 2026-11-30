import { useEffect, useMemo, useState } from 'react';
import { Chart } from '../components/Chart';
import { DataTable } from '../components/DataTable';
import { validRows } from '../utils/format';

export function CompareView({ tickers, refresh, onRefresh }) {
  const [selected, setSelected] = useState(() => tickers.slice(0, 5));
  const [horizon, setHorizon] = useState('1y');
  const [states, setStates] = useState([]);

  const tickersKey = tickers.join(',');
  const selectedKey = selected.join(',');

  useEffect(() => {
    setSelected(current => {
      const stillValid = current.filter(ticker => tickers.includes(ticker));
      return stillValid.length ? stillValid : tickers.slice(0, 5);
    });
  }, [tickersKey]);

  useEffect(() => {
    if (!selected.length) {
      setStates([]);
      return;
    }

    const controller = new AbortController();
    setStates(selected.map(ticker => ({ ticker, loading: true, data: null, error: '' })));

    Promise.all(
      selected.map(async ticker => {
        try {
          const url = `/api/history/${encodeURIComponent(ticker)}?range=${encodeURIComponent(horizon)}&interval=1d`;
          const response = await fetch(url, { signal: controller.signal });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Request failed');
          return { ticker, data, loading: false, error: '' };
        } catch (error) {
          if (error.name === 'AbortError') return null;
          return { ticker, data: null, loading: false, error: error.message };
        }
      }),
    ).then(results => {
      if (controller.signal.aborted) return;
      setStates(results.filter(Boolean));
    });

    return () => controller.abort();
  }, [selectedKey, horizon, refresh]);

  const normalized = useMemo(
    () =>
      states.map(item => {
        const rows = validRows(item.data);
        const baseClose = rows[0]?.close;
        return {
          ticker: item.ticker,
          rows: rows.map(row => ({
            ...row,
            close: baseClose ? (row.close / baseClose) * 100 : row.close,
          })),
        };
      }),
    [states],
  );

  const tableRows = useMemo(() => {
    const maxRows = Math.max(0, ...normalized.map(item => item.rows.length));
    const dateReference = normalized.find(item => item.rows.length)?.rows || [];

    return Array.from({ length: Math.min(maxRows, 35) }, (_, index) => {
      const offset = -(index + 1);
      const entries = [
        ['date', dateReference.at(offset)?.date?.slice(0, 10) || '—'],
        ...normalized.map(item => [
          item.ticker,
          item.rows.at(offset)?.close?.toFixed(2) ?? '—',
        ]),
      ];
      return Object.fromEntries(entries);
    });
  }, [normalized]);

  const tableColumns = useMemo(
    () => [{ key: 'date', name: 'Date' }, ...selected.map(ticker => ({ key: ticker, name: ticker }))],
    [selected],
  );

  const toggleTicker = (ticker, checked) => {
    setSelected(current =>
      checked ? [...current, ticker] : current.filter(item => item !== ticker),
    );
  };

  const firstError = states.find(item => item.error)?.error;
  const isLoading = states.some(item => item.loading);

  return (
    <>
      <div className="section-header">
        <div>
          <h2>Normalized Closing Prices</h2>
          <p className="intro-copy">
            Compare the relative performance of the tickers in your sidebar list.
          </p>
        </div>
      </div>

      <div className="compare-controls">
        <div>
          <span className="setting-label">TICKERS TO COMPARE</span>
          <div className="ticker-chips">
            {tickers.map(ticker => (
              <label key={ticker}>
                <input
                  type="checkbox"
                  checked={selected.includes(ticker)}
                  onChange={event => toggleTicker(ticker, event.target.checked)}
                />
                {ticker}
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="setting-label" htmlFor="compare-horizon">
            TIME HORIZON
          </label>
          <select
            id="compare-horizon"
            value={horizon}
            onChange={event => setHorizon(event.target.value)}
          >
            <option value="6mo">6 Months</option>
            <option value="1y">1 Year</option>
            <option value="2y">2 Years</option>
            <option value="ytd">YTD</option>
          </select>
        </div>

        <button type="button" className="add-button" onClick={onRefresh}>
          ↻ Refresh comparison
        </button>
      </div>

      <div className="status-message">
        {firstError ||
          (isLoading
            ? 'Loading comparison history…'
            : selected.length
              ? 'Base value = 100 · rebased to the first available close'
              : 'Select at least one ticker to compare.')}
      </div>

      <section className="surface compare-chart">
        <Chart
          series={normalized.map(item => item.rows)}
          title="Relative performance"
          legend={selected}
          formatY={value => value.toFixed(0)}
        />
      </section>

      <section className="surface compare-data-section">
        <div className="chart-heading">
          <h3>Normalized Prices Table</h3>
          <span className="section-caption">Base value = 100</span>
        </div>
        <DataTable rows={tableRows} columns={tableColumns} />
      </section>
    </>
  );
}
