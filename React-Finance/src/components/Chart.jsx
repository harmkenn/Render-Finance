import { useEffect, useMemo, useRef, useState } from 'react';
import { CHART_COLORS } from '../constants';
import { money } from '../utils/format';

const MAX_CANDLES = 150;
const SVG_WIDTH = 900;
const SVG_HEIGHT = 300;
const PAD = { x: 48, y: 20 };
const PLOT_WIDTH = SVG_WIDTH - PAD.x * 2;
const PLOT_HEIGHT = SVG_HEIGHT - PAD.y * 2;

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

const SESSION_LABELS = {
  premarket: 'Premarket',
  afterhours: 'After-hours',
  regular: 'Regular',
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

function formatTooltipDate(isoDate, intraday) {
  if (!isoDate) return '';
  if (!intraday) return isoDate.slice(0, 10);
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate.slice(0, 10);
  return `${EASTERN_TICK_FORMATTER.format(date)} ET`;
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
  zoomable = true,
  formatY = value => money(value, 2),
}) {
  const svgRef = useRef(null);
  const [zoomRange, setZoomRange] = useState(null);
  const [panMode, setPanMode] = useState(false);
  const [drag, setDrag] = useState(null);
  const [hoverIndex, setHoverIndex] = useState(null);

  const allSeries = useMemo(() => (series ? series : [rows]), [series, rows]);

  const baseSeries = useMemo(
    () =>
      mode === 'candle'
        ? allSeries.map(set => set.slice(-Math.min(set.length, MAX_CANDLES)))
        : allSeries,
    [allSeries, mode],
  );

  const totalCount = useMemo(
    () => Math.max(0, ...baseSeries.map(set => set.length)),
    [baseSeries],
  );

  const resetSignature = `${title}|${totalCount > 0 ? baseSeries[0]?.[0]?.date || '' : ''}`;
  useEffect(() => {
    setZoomRange(null);
    setPanMode(false);
    setDrag(null);
    setHoverIndex(null);
  }, [resetSignature]);

  const [viewStart, viewEnd] = useMemo(() => {
    if (!totalCount) return [0, 0];
    if (!zoomRange) return [0, totalCount - 1];
    const start = Math.max(0, Math.min(zoomRange[0], totalCount - 2));
    const end = Math.max(start + 1, Math.min(zoomRange[1], totalCount - 1));
    return [start, end];
  }, [zoomRange, totalCount]);

  const isZoomed = Boolean(zoomRange && (viewStart > 0 || viewEnd < totalCount - 1));

  const displayedSeries = useMemo(
    () => baseSeries.map(set => set.slice(viewStart, viewEnd + 1)),
    [baseSeries, viewStart, viewEnd],
  );

  const validRefLines = useMemo(
    () => referenceLines.filter(ref => Number.isFinite(ref?.value)),
    [referenceLines],
  );

  const applyZoom = (nextStart, nextEnd) => {
    if (totalCount <= 2) return;
    const clampedStart = Math.max(0, Math.min(Math.round(nextStart), totalCount - 2));
    const clampedEnd = Math.max(clampedStart + 1, Math.min(Math.round(nextEnd), totalCount - 1));
    if (clampedStart <= 0 && clampedEnd >= totalCount - 1) {
      setZoomRange(null);
    } else {
      setZoomRange([clampedStart, clampedEnd]);
    }
  };

  const zoomByFactor = (factor, anchorRatio = 0.5) => {
    if (totalCount <= 2) return;
    const currentSpan = viewEnd - viewStart;
    const nextSpan = Math.max(2, Math.min(totalCount - 1, Math.round(currentSpan * factor)));
    const anchor = viewStart + currentSpan * anchorRatio;
    let nextStart = Math.round(anchor - nextSpan * anchorRatio);
    let nextEnd = nextStart + nextSpan;

    if (nextStart < 0) {
      nextEnd = Math.min(totalCount - 1, nextEnd - nextStart);
      nextStart = 0;
    }
    if (nextEnd > totalCount - 1) {
      nextStart = Math.max(0, nextStart - (nextEnd - (totalCount - 1)));
      nextEnd = totalCount - 1;
    }

    applyZoom(nextStart, nextEnd);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !zoomable || totalCount <= 2) return;

    const handleWheel = event => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((event.clientX - rect.left) / rect.width) * SVG_WIDTH;
      const ratio = Math.max(0, Math.min(1, (svgX - PAD.x) / PLOT_WIDTH));
      const factor = event.deltaY < 0 ? 0.78 : 1.28;
      zoomByFactor(factor, ratio);
    };

    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [zoomable, totalCount, viewStart, viewEnd]);

  const allValues = useMemo(() => {
    const values = displayedSeries.flatMap(set =>
      set.flatMap(row =>
        mode === 'candle' ? [row.low, row.high, row.open, row.close] : [row.close],
      ),
    );
    if (!isZoomed) {
      for (const ref of validRefLines) values.push(ref.value);
    }
    return values.filter(Number.isFinite);
  }, [displayedSeries, mode, isZoomed, validRefLines]);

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

  const yFor = value => SVG_HEIGHT - PAD.y - ((value - min) / span) * PLOT_HEIGHT;
  const xFor = (index, total) => PAD.x + (index / Math.max(total - 1, 1)) * PLOT_WIDTH;

  const pointsFor = values =>
    values.map((value, index) => `${xFor(index, values.length)},${yFor(value)}`).join(' ');

  const primaryRows = displayedSeries[0] || [];
  const dateSource = primaryRows.length
    ? primaryRows
    : displayedSeries.find(set => set.length) || [];

  const sessionBands = shadeExtendedHours ? buildSessionBands(primaryRows) : [];
  const barStep = primaryRows.length > 1 ? PLOT_WIDTH / (primaryRows.length - 1) : PLOT_WIDTH;

  const firstTs = dateSource[0]?.date ? new Date(dateSource[0].date).getTime() : NaN;
  const lastTs = dateSource.at(-1)?.date ? new Date(dateSource.at(-1).date).getTime() : NaN;
  const showTimeTicks =
    shadeExtendedHours && Number.isFinite(firstTs) && Number.isFinite(lastTs) && lastTs - firstTs <= 2.2 * 86_400_000;

  const dateLabels = (() => {
    if (!dateSource.length) return [];
    if (!shadeExtendedHours && !isZoomed) {
      return [dateSource[0]?.date?.slice(0, 10), dateSource.at(-1)?.date?.slice(0, 10)];
    }

    const tickCount = Math.min(5, dateSource.length);
    return Array.from({ length: tickCount }, (_, step) => {
      const idx = Math.round((step * (dateSource.length - 1)) / Math.max(tickCount - 1, 1));
      const iso = dateSource[idx]?.date;
      if (!iso) return '';
      if (showTimeTicks) return formatAxisDate(iso, true);
      if (!shadeExtendedHours) return iso.slice(0, 10);
      const parsed = new Date(iso);
      return Number.isNaN(parsed.getTime()) ? iso.slice(0, 10) : EASTERN_DATE_FORMATTER.format(parsed);
    });
  })();

  const getClampedSvgX = clientX => {
    const svg = svgRef.current;
    if (!svg) return PAD.x;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return PAD.x;
    const rawX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    return Math.max(PAD.x, Math.min(SVG_WIDTH - PAD.x, rawX));
  };

  const handlePointerDown = event => {
    if (!zoomable || event.button !== 0 || totalCount <= 2) return;
    const startX = getClampedSvgX(event.clientX);
    event.currentTarget.setPointerCapture?.(event.pointerId);

    if (isZoomed && (panMode || event.shiftKey)) {
      setDrag({
        kind: 'pan',
        startX,
        currentX: startX,
        origStart: viewStart,
        origEnd: viewEnd,
      });
    } else {
      setDrag({ kind: 'zoom', startX, currentX: startX });
    }
  };

  const handlePointerMove = event => {
    const svgX = getClampedSvgX(event.clientX);

    if (drag) {
      if (drag.kind === 'pan') {
        const deltaRatio = (svgX - drag.startX) / PLOT_WIDTH;
        const windowSpan = drag.origEnd - drag.origStart;
        const deltaBars = Math.round(-deltaRatio * windowSpan);
        let nextStart = drag.origStart + deltaBars;
        let nextEnd = nextStart + windowSpan;
        if (nextStart < 0) {
          nextStart = 0;
          nextEnd = windowSpan;
        }
        if (nextEnd > totalCount - 1) {
          nextEnd = totalCount - 1;
          nextStart = Math.max(0, nextEnd - windowSpan);
        }
        setZoomRange([nextStart, nextEnd]);
      } else {
        setDrag(prev => (prev ? { ...prev, currentX: svgX } : null));
      }
      return;
    }

    if (dateSource.length > 0) {
      const ratio = Math.max(0, Math.min(1, (svgX - PAD.x) / PLOT_WIDTH));
      const idx = Math.round(ratio * Math.max(dateSource.length - 1, 0));
      setHoverIndex(idx);
    }
  };

  const handlePointerUp = event => {
    if (!drag) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    if (drag.kind === 'zoom' && Math.abs(drag.currentX - drag.startX) >= 8) {
      const xMin = Math.min(drag.startX, drag.currentX);
      const xMax = Math.max(drag.startX, drag.currentX);
      const r0 = (xMin - PAD.x) / PLOT_WIDTH;
      const r1 = (xMax - PAD.x) / PLOT_WIDTH;
      const visibleSpan = viewEnd - viewStart;
      const nextStart = viewStart + Math.floor(r0 * visibleSpan);
      const nextEnd = viewStart + Math.ceil(r1 * visibleSpan);
      applyZoom(nextStart, nextEnd);
    }

    setDrag(null);
  };

  const handlePointerLeave = () => {
    if (!drag) setHoverIndex(null);
  };

  const handleDoubleClick = () => {
    if (zoomable) {
      setZoomRange(null);
      setPanMode(false);
    }
  };

  const hoveredRow =
    hoverIndex !== null && primaryRows[hoverIndex] ? primaryRows[hoverIndex] : null;
  const hoverX =
    hoverIndex !== null && primaryRows.length ? xFor(hoverIndex, primaryRows.length) : null;
  const hoverY =
    hoveredRow && Number.isFinite(hoveredRow.close) ? yFor(hoveredRow.close) : null;
  const hoverPercentX = hoverX !== null ? (hoverX / SVG_WIDTH) * 100 : 0;
  const hoverPercentY = hoverY !== null ? (hoverY / SVG_HEIGHT) * 100 : 0;
  const hoverSession =
    hoveredRow && shadeExtendedHours ? getMarketSession(hoveredRow.date) : null;

  const selectionX = drag?.kind === 'zoom' ? Math.min(drag.startX, drag.currentX) : 0;
  const selectionW = drag?.kind === 'zoom' ? Math.abs(drag.currentX - drag.startX) : 0;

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

        {zoomable && totalCount > 2 && (
          <div className="chart-toolbar">
            <button
              type="button"
              className="chart-tool-btn"
              onClick={() => zoomByFactor(0.65)}
              title="Zoom in"
              aria-label="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              className="chart-tool-btn"
              onClick={() => zoomByFactor(1.5)}
              disabled={!isZoomed}
              title="Zoom out"
              aria-label="Zoom out"
            >
              −
            </button>
            {isZoomed && (
              <>
                <button
                  type="button"
                  className={`chart-tool-btn ${panMode ? 'active' : ''}`.trim()}
                  onClick={() => setPanMode(value => !value)}
                  title="Toggle drag to pan"
                >
                  Pan
                </button>
                <button
                  type="button"
                  className="chart-tool-btn"
                  onClick={() => {
                    setZoomRange(null);
                    setPanMode(false);
                  }}
                  title="Reset zoom (or double-click chart)"
                >
                  Reset
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="chart-plot-wrap">
        <svg
          ref={svgRef}
          className={`price-chart ${zoomable ? (panMode && isZoomed ? 'cursor-grab' : 'cursor-zoom') : ''}`.trim()}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label={`${title} price chart`}
          preserveAspectRatio="none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onDoubleClick={handleDoubleClick}
        >
          {sessionBands.map((band, index) => {
            const x0 = Math.max(PAD.x, xFor(band.start, primaryRows.length) - barStep / 2);
            const x1 = Math.min(SVG_WIDTH - PAD.x, xFor(band.end, primaryRows.length) + barStep / 2);
            return (
              <rect
                key={`${band.session}-${index}`}
                x={x0}
                y={PAD.y}
                width={Math.max(1.5, x1 - x0)}
                height={PLOT_HEIGHT}
                fill={SESSION_FILLS[band.session]}
              />
            );
          })}

          {[0, 1, 2, 3].map(step => {
            const y = PAD.y + (step * PLOT_HEIGHT) / 3;
            return (
              <g key={step}>
                <line x1={PAD.x} x2={SVG_WIDTH - PAD.x} y1={y} y2={y} className="grid-line" />
                <text x="3" y={y + 4} className="axis-label">
                  {formatY(max - (span * step) / 3)}
                </text>
              </g>
            );
          })}

          {validRefLines.map(ref => {
            if (ref.value < min || ref.value > max) return null;
            const y = yFor(ref.value);
            return (
              <g key={ref.label}>
                <line
                  x1={PAD.x}
                  x2={SVG_WIDTH - PAD.x}
                  y1={y}
                  y2={y}
                  stroke={ref.color || '#91a39a'}
                  strokeWidth="1.4"
                  strokeDasharray={ref.dash === 'dot' ? '2 4' : '6 4'}
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={SVG_WIDTH - PAD.x - 4}
                  y={Math.max(PAD.y + 10, y - 4)}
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

          {hoverX !== null && !drag && (
            <line
              x1={hoverX}
              x2={hoverX}
              y1={PAD.y}
              y2={SVG_HEIGHT - PAD.y}
              className="crosshair-line"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {drag?.kind === 'zoom' && selectionW > 2 && (
            <rect
              x={selectionX}
              y={PAD.y}
              width={selectionW}
              height={PLOT_HEIGHT}
              className="zoom-selection"
            />
          )}
        </svg>

        {hoveredRow && hoverY !== null && !drag && (
          <>
            <div
              className="chart-hover-dot"
              style={{
                left: `${hoverPercentX}%`,
                top: `${hoverPercentY}%`,
                backgroundColor: lineColor || CHART_COLORS[0],
              }}
            />
            <div
              className={`chart-tooltip ${hoverPercentX > 65 ? 'align-left' : ''}`.trim()}
              style={{ left: `${hoverPercentX}%` }}
            >
              <div className="chart-tooltip-date">
                {formatTooltipDate(hoveredRow.date, shadeExtendedHours)}
                {hoverSession && hoverSession !== 'regular' && (
                  <span className={`chart-tooltip-badge ${hoverSession}`}>
                    {SESSION_LABELS[hoverSession]}
                  </span>
                )}
              </div>
              <div className="chart-tooltip-value">{formatY(hoveredRow.close)}</div>
            </div>
          </>
        )}
      </div>

      <div className="chart-dates">
        {dateLabels.map((label, index) => (
          <span key={`${label}-${index}`}>{label}</span>
        ))}
      </div>

      {zoomable && totalCount > 2 && (
        <div className="chart-hint">
          {isZoomed
            ? `Showing ${viewEnd - viewStart + 1} of ${totalCount} points · Scroll or drag to zoom · Shift+drag to pan · Double-click to reset`
            : 'Drag across chart or scroll to zoom · Double-click to reset'}
        </div>
      )}
    </div>
  );
}
