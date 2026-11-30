import { CHART_COLORS } from '../constants';
import { money } from '../utils/format';

const MAX_CANDLES = 150;

export function Chart({
  rows = [],
  title,
  mode = 'line',
  series = null,
  legend = [],
  formatY = value => money(value, 0),
}) {
  const width = 900;
  const height = 300;
  const pad = { x: 45, y: 20 };

  const allSeries = series ? series : [rows];
  const displayedSeries =
    mode === 'candle'
      ? allSeries.map(set => set.slice(-Math.min(set.length, MAX_CANDLES)))
      : allSeries;

  const allValues = displayedSeries
    .flatMap(set =>
      set.flatMap(row =>
        mode === 'candle'
          ? [row.low, row.high, row.open, row.close]
          : [row.close],
      ),
    )
    .filter(Number.isFinite);

  if (!allValues.length) {
    return (
      <div className="chart-placeholder">
        Price history will appear here when data is available.
      </div>
    );
  }

  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const span = max - min || 1;
  const plotWidth = width - pad.x * 2;
  const plotHeight = height - pad.y * 2;

  const yFor = value => height - pad.y - ((value - min) / span) * plotHeight;

  const pointsFor = values =>
    values
      .map((value, index) => {
        const x = pad.x + (index / Math.max(values.length - 1, 1)) * plotWidth;
        return `${x},${yFor(value)}`;
      })
      .join(' ');

  const primaryRows = displayedSeries[0] || [];
  const dateSource = primaryRows.length
    ? primaryRows
    : displayedSeries.find(set => set.length) || [];

  return (
    <div className="chart-shell">
      <div className="chart-legend">
        <strong>{title}</strong>
        {legend.map((item, index) => (
          <span key={item}>
            <i
              className="legend-line"
              style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
            />
            {item}
          </span>
        ))}
      </div>

      <svg
        className="price-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title} price chart`}
        preserveAspectRatio="none"
      >
        {[0, 1, 2, 3].map(step => {
          const y = pad.y + (step * plotHeight) / 3;
          return (
            <g key={step}>
              <line x1={pad.x} x2={width - pad.x} y1={y} y2={y} className="grid-line" />
              <text x="3" y={y + 4} className="axis-label">
                {formatY(max - (span * step) / 3)}
              </text>
            </g>
          );
        })}

        {mode === 'candle'
          ? primaryRows.map((row, index) => {
              const x =
                pad.x + (index / Math.max(primaryRows.length - 1, 1)) * plotWidth;
              const open = Number.isFinite(row.open) ? row.open : row.close;
              const high = Number.isFinite(row.high) ? row.high : Math.max(open, row.close);
              const low = Number.isFinite(row.low) ? row.low : Math.min(open, row.close);
              const color = row.close >= open ? '#9cddbe' : '#e89b8a';
              const bodyTop = Math.min(yFor(open), yFor(row.close));
              const bodyHeight = Math.max(1, Math.abs(yFor(row.close) - yFor(open)));

              return (
                <g key={row.date || index} stroke={color}>
                  <line x1={x} x2={x} y1={yFor(high)} y2={yFor(low)} />
                  <rect x={x - 2} y={bodyTop} width="4" height={bodyHeight} fill={color} />
                </g>
              );
            })
          : displayedSeries.map((set, seriesIndex) => {
              const values = set.map(row => row.close).filter(Number.isFinite);
              if (!values.length) return null;
              return (
                <polyline
                  key={seriesIndex}
                  points={pointsFor(values)}
                  className="chart-line"
                  style={{ stroke: CHART_COLORS[seriesIndex % CHART_COLORS.length] }}
                />
              );
            })}
      </svg>

      <div className="chart-dates">
        <span>{dateSource[0]?.date?.slice(0, 10)}</span>
        <span>{dateSource.at(-1)?.date?.slice(0, 10)}</span>
      </div>
    </div>
  );
}
