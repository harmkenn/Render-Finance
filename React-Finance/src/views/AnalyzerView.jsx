import { useMemo, useState } from 'react';
import { Chart } from '../components/Chart';
import { DataTable } from '../components/DataTable';
import { Metric } from '../components/Metric';
import { TickerSelect } from '../components/TickerSelect';
import { useHistory } from '../hooks/useHistory';
import { computeMovingAverage, money, number, pct, validRows } from '../utils/format';

const HISTORY_COLUMNS = [
  { key: 'date', name: 'Date', render: value => value?.slice(0, 10) },
  { key: 'open', name: 'Open', render: value => money(value) },
  { key: 'high', name: 'High', render: value => money(value) },
  { key: 'low', name: 'Low', render: value => money(value) },
  { key: 'close', name: 'Close', render: value => money(value) },
  { key: 'volume', name: 'Volume', render: value => number(value) },
];

export function AnalyzerView({ ticker, tickers, onTickerChange, refresh, onRefresh }) {
  const [range, setRange] = useState('5y');
  const [dividendsOnly, setDividendsOnly] = useState(false);

  const state = useHistory(ticker, range, '1d', true, refresh);
  const rows = useMemo(() => validRows(state.data), [state.data]);

  const movingAverageRows = useMemo(
    () => computeMovingAverage(rows, 20).slice(-120),
    [rows],
  );

  const recentRows = useMemo(() => {
    const filtered = dividendsOnly
      ? rows.filter(row => (row.dividend || 0) > 0)
      : rows;
    return filtered.slice(-40).reverse();
  }, [rows, dividendsOnly]);

  const last = rows.at(-1);
  const prev = rows.at(-2);
  const dailyMove = last && prev ? (last.close / prev.close - 1) * 100 : NaN;
  const periodHigh = rows.length ? Math.max(...rows.map(row => row.high || row.close)) : NaN;
  const periodLow = rows.length ? Math.min(...rows.map(row => row.low || row.close)) : NaN;
  const avgVolume = rows.length
    ? rows.reduce((sum, row) => sum + (row.volume || 0), 0) / rows.length
    : NaN;

  const stats = [
    ['Latest close', money(last?.close)],
    ['Daily change', pct(dailyMove)],
    ['Period high', money(periodHigh)],
    ['Period low', money(periodLow)],
    ['Average volume', number(Math.round(avgVolume))],
    ['Observations', number(rows.length)],
  ];

  return (
    <>
      <div className="section-header">
        <div>
          <h2>Stock Analyzer</h2>
          <p className="intro-copy">
            Explore daily price action, technical indicators, dividends, and historical statistics.
          </p>
        </div>
      </div>

      <div className="stock-analyzer-controls">
        <label className="stock-analyzer-ticker">
          <span className="sr-only">Ticker</span>
          <TickerSelect value={ticker} tickers={tickers} onChange={onTickerChange} />
        </label>

        <label className="range-select">
          <span className="sr-only">History range</span>
          <select value={range} onChange={event => setRange(event.target.value)}>
            <option value="1y">1 year</option>
            <option value="2y">2 years</option>
            <option value="5y">5 years</option>
            <option value="max">Max</option>
          </select>
        </label>

        <button type="button" className="add-button" onClick={onRefresh}>
          Analyze stock
        </button>
      </div>

      <div className="status-message">
        {state.error ||
          (state.loading ? 'Loading historical prices…' : `Daily history for ${ticker}`)}
      </div>

      <div className="stock-analyzer-grid">
        {stats.map(([label, value]) => (
          <Metric key={label} label={label} value={value} variant="stock-analyzer" />
        ))}
      </div>

      <section className="surface stock-analyzer-chart">
        <Chart rows={rows} title={`${ticker} · daily close`} />
      </section>

      <section className="surface stock-analyzer-chart">
        <h3>Technical indicators</h3>
        <Chart rows={movingAverageRows} title="20-day moving average" />
      </section>

      <section className="surface stock-analyzer-data-section">
        <div className="chart-heading">
          <h3>Historical daily data</h3>
          <label className="stock-analyzer-checkbox">
            <input
              type="checkbox"
              checked={dividendsOnly}
              onChange={event => setDividendsOnly(event.target.checked)}
            />
            Dividends only
          </label>
        </div>

        <DataTable
          rows={recentRows}
          columns={HISTORY_COLUMNS}
          empty="No historical rows match this filter."
        />
      </section>
    </>
  );
}
