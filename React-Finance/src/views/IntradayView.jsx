import { useMemo, useState } from 'react';
import { Chart } from '../components/Chart';
import { DataTable } from '../components/DataTable';
import { Metric } from '../components/Metric';
import { TickerSelect } from '../components/TickerSelect';
import { useHistory } from '../hooks/useHistory';
import { money, number, pct, validRows } from '../utils/format';

const DAILY_MINI_COLUMNS = [
  { key: 'date', name: 'Date', render: value => value?.slice(0, 10) },
  { key: 'close', name: 'Close', render: money },
  { key: 'volume', name: 'Volume', render: number },
];

function DailyMini({ ticker, refresh }) {
  const state = useHistory(ticker, '3mo', '1d', true, refresh);
  const rows = useMemo(() => validRows(state.data).slice(-8).reverse(), [state.data]);

  return (
    <DataTable
      rows={rows}
      columns={DAILY_MINI_COLUMNS}
      empty={state.error || 'Loading daily history…'}
    />
  );
}

export function IntradayView({
  ticker,
  tickers,
  onTickerChange,
  refresh,
  onRefresh,
  compact = false,
}) {
  const [range, setRange] = useState('5d');
  const state = useHistory(ticker, range, '5m', true, refresh);
  const rows = useMemo(() => validRows(state.data), [state.data]);

  const last = rows.at(-1);
  const first = rows[0];
  const high = rows.length ? Math.max(...rows.map(row => row.high || row.close)) : NaN;
  const low = rows.length ? Math.min(...rows.map(row => row.low || row.close)) : NaN;
  const move = first && last ? (last.close / first.close - 1) * 100 : NaN;

  return (
    <>
      {!compact && (
        <>
          <div className="section-header">
            <div>
              <h2>Intraday Tape</h2>
              <p className="intro-copy">
                Track regular, pre-market, and after-hours price action in one view.
              </p>
            </div>
          </div>

          <div className="intraday-controls">
            <label className="intraday-ticker">
              <span className="sr-only">Ticker</span>
              <TickerSelect value={ticker} tickers={tickers} onChange={onTickerChange} />
            </label>

            <div className="intraday-range-control">
              <span className="intraday-range-label">Range</span>
              <select value={range} onChange={event => setRange(event.target.value)}>
                <option value="1d">1 day</option>
                <option value="5d">5 days</option>
                <option value="1mo">1 month</option>
              </select>
            </div>

            <button type="button" className="add-button" onClick={onRefresh}>
              Refresh chart
            </button>
          </div>
        </>
      )}

      {compact && (
        <div className="chart-heading compact-heading">
          <h3>Intraday tape · {ticker}</h3>
        </div>
      )}

      <div className="status-message">
        {state.error ||
          (state.loading
            ? 'Loading intraday prices…'
            : `Showing ${rows.length} five-minute price points`)}
      </div>

      <div className="intraday-grid">
        <Metric label="Latest price" value={money(last?.close)} />
        <Metric
          label="Session change"
          value={pct(move)}
          tone={Number.isFinite(move) ? (move >= 0 ? 'positive' : 'negative') : ''}
        />
        <Metric label="Session high" value={money(high)} />
        <Metric label="Session low" value={money(low)} />
      </div>

      <div className="intraday-top-grid">
        <section className="surface intraday-stats">
          <div className="chart-heading">
            <h3>Recent daily history</h3>
            <span className="section-caption">3 months of daily closes</span>
          </div>
          <DailyMini ticker={ticker} refresh={refresh} />
        </section>

        <section className="surface intraday-chart">
          <Chart rows={rows} title={`${ticker} · 5 minute`} mode="candle" />
        </section>
      </div>
    </>
  );
}
