import { useEffect, useState } from 'react';
import { Chart } from '../components/Chart';
import { Metric } from '../components/Metric';
import { TickerSelect } from '../components/TickerSelect';
import { money } from '../utils/format';

function formatSigned(value, digits = 1, suffix = '%') {
  const num = Number(value);
  if (!Number.isFinite(num)) return 'N/A';
  return `${num >= 0 ? '+' : ''}${num.toFixed(digits)}${suffix}`;
}

function getCriteriaStatus(value, predicate) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return { text: '—', className: 'unknown' };
  }
  return predicate
    ? { text: '✓ Match', className: 'match' }
    : { text: '× No', className: 'no' };
}

function ScorePointsColumn({ title, points, emptyMessage, className }) {
  return (
    <div className={`score-breakdown-column ${className}`}>
      <h3>{title}</h3>
      <ul>
        {points.length ? (
          points.map((item, index) => (
            <li key={`${item.description}-${index}`}>
              <strong>{item.points >= 0 ? `+${item.points}` : item.points}</strong>
              {`: ${item.description}`}
            </li>
          ))
        ) : (
          <li>{emptyMessage}</li>
        )}
      </ul>
    </div>
  );
}

function CriteriaPanel({ data, score }) {
  const criteriaRows = [
    {
      metric: 'Altman Z-Score',
      target: '< 1.8 (Distress)',
      value: data.z_score,
      valueText: data.z_score !== null ? data.z_score.toFixed(2) : 'N/A',
      predicate: data.z_score !== null && data.z_score < 1.8,
    },
    {
      metric: 'Piotroski F-Score',
      target: '0 - 2 (Weak)',
      value: data.f_score,
      valueText: data.f_score !== null ? `${data.f_score}/9` : 'N/A',
      predicate: data.f_score !== null && data.f_score <= 2,
    },
    {
      metric: 'Cash Runway',
      target: '< 6 Months',
      value: data.cash_runway_months,
      valueText:
        data.cash_runway_months !== null
          ? `${data.cash_runway_months.toFixed(1)} months`
          : 'N/A',
      predicate: data.cash_runway_months !== null && data.cash_runway_months < 6,
    },
    {
      metric: 'Cost to Borrow (CTB)',
      target: '< 20% APY',
      value: data.ctb_estimated,
      valueText:
        data.ctb_estimated !== null ? `${data.ctb_estimated.toFixed(1)}% APY` : 'N/A',
      predicate: data.ctb_estimated !== null && data.ctb_estimated < 20,
    },
    {
      metric: 'Shares Growth YoY',
      target: '> 20% (Active Dilution)',
      value: data.share_growth_yoy,
      valueText:
        data.share_growth_yoy !== null
          ? formatSigned(data.share_growth_yoy, 1, '%')
          : 'N/A',
      predicate: data.share_growth_yoy !== null && data.share_growth_yoy > 20,
    },
    {
      metric: 'Short Interest / Float',
      target: '< 15% (Low Squeeze)',
      value: data.short_pct_float,
      valueText:
        data.short_pct_float !== null && data.short_pct_float !== undefined
          ? `${(data.short_pct_float * 100).toFixed(1)}%`
          : 'N/A',
      predicate:
        data.short_pct_float !== null &&
        data.short_pct_float !== undefined &&
        data.short_pct_float < 0.15,
    },
  ];

  return (
    <div className="criteria-panel">
      <div className="criteria-header">
        <div className="criteria-icon">▣</div>
        <h3>Short Candidate Target Criteria</h3>
      </div>

      <table className="criteria-table">
        <thead>
          <tr>
            <th>Metric</th>
            <th>Target Signal</th>
            <th>Current</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {criteriaRows.map(row => {
            const status = getCriteriaStatus(row.value, row.predicate);
            return (
              <tr key={row.metric} className="criteria-row">
                <td className="criteria-metric">{row.metric}</td>
                <td className="criteria-target">{row.target}</td>
                <td className="criteria-value">{row.valueText}</td>
                <td className={`criteria-status ${status.className}`}>{status.text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="score-breakdown">
        <ScorePointsColumn
          title="Positive Exhaustion Points"
          points={score.boosters || []}
          emptyMessage="No positive setup points triggered."
          className="score-boosters"
        />
        <ScorePointsColumn
          title="Warning Penalties"
          points={score.penalties || []}
          emptyMessage="No active warning penalties."
          className="score-penalties"
        />
      </div>
    </div>
  );
}

export function InspectorView({ ticker, tickers, onTickerChange, refresh, onRefresh }) {
  const [state, setState] = useState({ loading: true, payload: null, error: '' });

  useEffect(() => {
    if (!ticker) return;

    const controller = new AbortController();
    setState(prev => ({ ...prev, loading: true, error: '' }));

    fetch(`/api/inspector/${encodeURIComponent(ticker)}`, { signal: controller.signal })
      .then(async response => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || 'Could not retrieve data for this ticker.');
        return json;
      })
      .then(payload => {
        setState({ loading: false, payload, error: '' });
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        setState(prev => ({ ...prev, loading: false, error: error.message }));
      });

    return () => controller.abort();
  }, [ticker, refresh]);

  const data = state.payload?.data;
  const score = state.payload?.score;
  const borrow = state.payload?.borrow;
  const history = state.payload?.history || [];

  const headlineMetrics = data
    ? [
        ['Short score', `${score.score}/100`],
        ['Signal state', score.status],
        ['Current price', `${money(data.price)} (${formatSigned(data.gain_24h * 100, 1, '%')})`],
        ['Borrow outlook', borrow.status],
      ]
    : [
        ['Short score', '—'],
        ['Signal state', '—'],
        ['Current price', '—'],
        ['Borrow outlook', '—'],
      ];

  const technicalMetrics = data
    ? [
        ['Day high', money(data.day_high)],
        ['Previous close', money(data.prev_close)],
        ['Drop from high', `${(data.drop_from_high * 100).toFixed(1)}%`],
        ['Today VWAP', `${money(data.vwap)} (${formatSigned(score.vwap_diff, 1, '%')})`],
        ['RVOL proxy', `${data.rvol.toFixed(1)}x`],
        ['Float size', data.float_shares ? `${(data.float_shares / 1e6).toFixed(1)}M` : 'N/A'],
        ['Borrow note', borrow.reason],
      ]
    : [];

  const fundamentalMetrics = data
    ? [
        ['Altman Z-Score', data.z_score !== null ? data.z_score.toFixed(2) : 'N/A'],
        ['Piotroski F-Score', data.f_score !== null ? `${data.f_score}/9` : 'N/A'],
        [
          'Cash runway',
          data.cash_runway_months !== null ? `${data.cash_runway_months.toFixed(1)} months` : 'N/A',
        ],
        [
          'Monthly cash burn',
          data.cash_burn_monthly ? `$${(data.cash_burn_monthly / 1e6).toFixed(2)}M` : 'N/A',
        ],
        [
          'Estimated CTB',
          data.ctb_estimated !== null ? `${data.ctb_estimated.toFixed(1)}% APY` : 'N/A',
        ],
        [
          'Share dilution',
          data.share_growth_yoy !== null
            ? `${formatSigned(data.share_growth_yoy, 1, '%')} YoY`
            : 'N/A',
        ],
      ]
    : [];

  const referenceLines = data
    ? [
        {
          value: data.prev_close,
          label: `Prev Close (${money(data.prev_close)})`,
          color: '#9aa59f',
          dash: 'dash',
        },
        {
          value: data.vwap,
          label: `VWAP (${money(data.vwap)})`,
          color: '#ffa500',
          dash: 'dot',
        },
      ]
    : [];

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
        <button type="button" className="add-button" onClick={onRefresh}>
          Analyze stock
        </button>
      </div>

      <div className="status-message">
        {state.error ||
          (state.loading
            ? `Analyzing ${ticker}…`
            : data
              ? `${data.symbol} · ${score.message}`
              : 'Select a ticker to inspect.')}
      </div>

      <div className="inspector-grid">
        {headlineMetrics.map(([label, value]) => (
          <Metric key={label} label={label} value={value} variant="inspector" />
        ))}
      </div>

      {data && <CriteriaPanel data={data} score={score} />}

      <section className="surface inspector-section">
        <h3>Intraday Baseline Chart (5-Day · US/Eastern)</h3>
        <Chart
          rows={history}
          title={`${ticker} intraday baseline`}
          mode="line"
          lineColor="#00B4D8"
          shadeExtendedHours
          referenceLines={referenceLines}
        />
      </section>

      <section className="surface inspector-section">
        <h3>Technical Breakdown</h3>
        {technicalMetrics.length ? (
          <div className="inspector-detail-grid">
            {technicalMetrics.map(([label, value]) => (
              <Metric key={label} label={label} value={value} variant="inspector" />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            {state.error || (state.loading ? 'Loading technical metrics…' : 'No data available.')}
          </div>
        )}
      </section>

      <section className="surface inspector-section">
        <h3>Micro-Cap Short Fundamentals &amp; Criteria</h3>
        {fundamentalMetrics.length ? (
          <div className="inspector-detail-grid">
            {fundamentalMetrics.map(([label, value]) => (
              <Metric key={label} label={label} value={value} variant="inspector" />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            {state.error ||
              (state.loading ? 'Loading fundamental metrics…' : 'No fundamental data available.')}
          </div>
        )}
      </section>
    </>
  );
}
