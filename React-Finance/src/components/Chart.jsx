import { CHART_COLORS } from '../constants';
import { money } from '../utils/format';

const MAX_CANDLES = 150;

const EASTERN_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const EASTERN_TICK_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const EASTERN_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
});

const SESSION_FILLS = {
  premarket: 'rgba(255, 165, 0, 0.18)',
  afterhours: 'rgba(155, 89, 182, 0.22)',
};

function getMarketSession(isoDate) {
  if (!isoDate) return 'regular';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'regular';

  const parts = EASTERN_TIME_FORMATTER.formatToParts(date);
  const hour = Number(parts.find(part => part.type === 'hour')?.value || 0);
  const minute = Number(parts.find(part => part.type === 'minute')?.value || 0);
  const minutes = (hour % 24) * 60 + minute;

  if (minutes >= 240 && minutes < 570) return 'premarket';
  if (minutes >= 960 && minutes <= 1200) return 'afterhours';
  return 'regular';
}

function buildSessionBands(rows) {
  const bands = [];
  let current = null;

  rows.forEach((row, index) => {
    const session = getMarketSession(row.date);
    if (session === 'regular') {
      if (current) {
        bands.push(current);
        current = null;
      }
      return;
    }

    if (current && current.session === session) {
      current.end = index;
    } else {
      if (current) bands.push(current);
      current = { session, start: index, end: index };
    }
  });

  if (current) bands.push(current);
  return bands;
}

function formatAxisDate(isoDate, includeTime) {
  if (!isoDate) return '';
  if (!includeTime) return isoDate.slice(0, 10);
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate.slice(0, 10);
  return EASTERN_TICK_FORMATTER.format(date);
}

export function Chart({
  rows = [],
  title,
  mode = 'line',
  series = null,
  legend = [],
  shadeExtendedHours = false,
  referenceLines = [],
  lineColor = null,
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

  const validRefLines = referenceLines.filter(ref => Number.isFinite(ref?.value));

  const allValues = [
    ...displayedSeries.flatMap(set =>
      set.flatMap(row =>
        mode === 'candle'
          ? [row.low, row.high, row.open, row.close]
          : [row.close],
      ),
    ),
    ...validRefLines.map(ref => ref.value),
  ].filter(Number.isFinite);

  if (!allValues.length) {
    return (
      <div className="chart-placeholder">
        Price history will appear here when data is available.
      </div>
    );
  }

  let min = Infinity;
  let max = -Infinity;
  for (const value of allValues) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const span = max - min || 1;
  const plotWidth = width - pad.x * 2;
  const plotHeight = height - pad.y * 2;

  const yFor = value => height - pad.y - ((value - min) / span) * plotHeight;
  const xFor = (index, total) => pad.x + (index / Math.max(total - 1, 1)) * plotWidth;

  const pointsFor = values =>
    values.map((value, index) => `${xFor(index, values.length)},${yFor(value)}`).join(' ');

  const primaryRows = displayedSeries[0] || [];
  const dateSource = primaryRows.length
    ? primaryRows
    : displayedSeries.find(set => set.length) || [];

  const sessionBands = shadeExtendedHours ? buildSessionBands(primaryRows) : [];
  const barStep = primaryRows.length > 1 ? plotWidth / (primaryRows.length - 1) : plotWidth;

  const spansSingleDay =
    dateSource.length > 1 &&
    dateSource[0]?.date?.slice(0, 10) === dateSource.at(-1)?.date?.slice(0, 10);

  const dateLabels = (() => {
    if (!dateSource.length) return [];
    if (!shadeExtendedHours) {
      return [dateSource[0]?.date?.slice(0, 10), dateSource.at(-1)?.date?.slice(0, 10)];
    }

    const tickCount = Math.min(5, dateSource.length);
    return Array.from({ length: tickCount }, (_, step) => {
      const idx = Math.round((step * (dateSource.length - 1)) / Math.max(tickCount - 1, 1));
      const iso = dateSource[idx]?.date;
      if (!iso) return '';
      if (spansSingleDay) return formatAxisDate(iso, true);
      const parsed = new Date(iso);
      return Number.isNaN(parsed.getTime()) ? iso.slice(0, 10) : EASTERN_DATE_FORMATTER.format(parsed);
    });
  })();

  return (
    <div className="chart-shell">
      <div className="chart-legend">
        <strong>{title}</strong>
        {shadeExtendedHours && (
          <>
            <span>
              <i className="legend-swatch premarket" />
              Premarket (4:00–9:30 ET)
            </span>
            <span>
              <i className="legend-swatch afterhours" />
              After-hours (16:00–20:00 ET)
            </span>
          </>
        )}
        {legend.map((item, index) => (
          <span key={item}>
            <i
              className="legend-line"
              style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
            />
            {item}
          </span>
        ))}
        {validRefLines.map(ref => (
          <span key={ref.label}>
            <i
              className={`legend-line ${ref.dash === 'dot' ? 'dotted' : 'dashed'}`}
              style={{ borderColor: ref.color || '#91a39a' }}
            />
            {ref.label}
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
        {sessionBands.map((band, index) => {
          const x0 = Math.max(pad.x, xFor(band.start, primaryRows.length) - barStep / 2);
          const x1 = Math.min(width - pad.x, xFor(band.end, primaryRows.length) + barStep / 2);
          return (
            <rect
              key={`${band.session}-${index}`}
              x={x0}
              y={pad.y}
              width={Math.max(1.5, x1 - x0)}
              height={plotHeight}
              fill={SESSION_FILLS[band.session]}
            />
          );
        })}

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

        {validRefLines.map(ref => {
          const y = yFor(ref.value);
          return (
            <g key={ref.label}>
              <line
                x1={pad.x}
                x2={width - pad.x}
                y1={y}
                y2={y}
                stroke={ref.color || '#91a39a'}
                strokeWidth="1.4"
                strokeDasharray={ref.dash === 'dot' ? '2 4' : '6 4'}
              />
              <text
                x={width - pad.x - 4}
                y={Math.max(pad.y + 10, y - 4)}
                textAnchor="end"
                className="ref-label"
                fill={ref.color || '#91a39a'}
              >
                {ref.label}
              </text>
            </g>
          );
        })}

        {mode === 'candle'
          ? primaryRows.map((row, index) => {
              const x = xFor(index, primaryRows.length);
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
              const stroke =
                seriesIndex === 0 && lineColor
                  ? lineColor
                  : CHART_COLORS[seriesIndex % CHART_COLORS.length];
              return (
                <polyline
                  key={seriesIndex}
                  points={pointsFor(values)}
                  className="chart-line"
                  style={{ stroke }}
                />
              );
            })}
      </svg>

      <div className="chart-dates">
        {dateLabels.map((label, index) => (
          <span key={`${label}-${index}`}>{label}</span>
        ))}
      </div>
    </div>
  );
}
