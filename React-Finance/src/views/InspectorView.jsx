import { useMemo } from 'react';
import { Chart } from '../components/Chart';
import { Metric } from '../components/Metric';
import { TickerSelect } from '../components/TickerSelect';
import { useHistory } from '../hooks/useHistory';
import { money, number, pct, validRows } from '../utils/format';

export function InspectorView({ ticker, tickers, onTickerChange, refresh }) {
  const state = useHistory(ticker, '10d', '5m', true, refresh);
  const rows = useMemo(() => validRows(state.data), [state.data]);

  const last = rows.at(-1);
  const first = rows[0];
  const high = rows.length ? Math.max(...rows.map(row => row.high || row.close)) : NaN;
  const low = rows.length ? Math.min(...rows.map(row => row.low || row.close)) : NaN;
  const move = first && last ? (last.close / first.close - 1) * 100 : NaN;

  const totalVolume = rows.reduce((sum, row) => sum + (row.volume || 0), 0);
  const vwap = rows.length
    ? rows.reduce((sum, row) => sum + row.close * (row.volume || 1), 0) /
      rows.reduce((sum, row) => sum + (row.volume || 1), 0)
    : NaN;

  const metrics = [
    ['Last price', money(last?.close)],
    ['10-day change', pct(move)],
    ['Period high', money(high)],
    ['Period low', money(low)],
    ['VWAP estimate', money(vwap)],
    ['Data points', number(rows.length)],
    ['Range from high', pct(last && high ? (last.close / high - 1) * 100 : NaN)],
    ['Volume', number(totalVolume)],
  ];

  return (
    <>
      <div className="section-header">
        <div>
          <h2>Single-Ticker Parabolic Short Inspector</h2>
          <p className="intro-copy">
            Evaluate parabolic single-day spikes, VWAP extension, borrow risk, and fundamental
            stress.
          </p>
        </div>
      </div>

      <div className="inspector-controls">
        <label className="inspector-ticker">
          <span className="sr-only">Ticker</span>
          <TickerSelect value={ticker} tickers={tickers} onChange={onTickerChange} />
        </label>
      </div>

      <div className="status-message">
        {state.error ||
          (state.loading
            ? 'Loading ticker history…'
            : 'Price and volume history from Yahoo Finance')}
      </div>

      <div className="inspector-grid">
        {metrics.map(([label, value]) => (
          <Metric key={label} label={label} value={value} variant="inspector" />
        ))}
      </div>

      <div className="inspector-summary">
        This view summarizes recent price action. Borrow availability and company fundamentals
        require broker and filing data; verify those separately before making decisions.
      </div>

      <section className="surface inspector-section">
        <h3>10-Day Intraday Baseline Chart</h3>
        <Chart rows={rows} title={`${ticker} · intraday`} mode="candle" />
      </section>

      <section className="surface inspector-section">
        <h3>Technical Breakdown</h3>
        <div className="inspector-detail-grid">
          {metrics.slice(0, 6).map(([label, value]) => (
            <Metric key={label} label={label} value={value} variant="inspector" />
          ))}
        </div>
      </section>

      <section className="surface inspector-section">
        <h3>Micro-Cap Short Fundamentals &amp; Criteria</h3>
        <div className="empty-state">
          Fundamental and borrow fields are not included in the public price history API.
        </div>
      </section>
    </>
  );
}
