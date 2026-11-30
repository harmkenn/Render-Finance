export function money(value, digits = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const fractionDigits =
    typeof digits === 'number' && Number.isInteger(digits) && digits >= 0 && digits <= 20
      ? digits
      : 2;
  return `$${num.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })}`;
}

export function pct(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return `${num >= 0 ? '+' : ''}${num.toFixed(2)}%`;
}

export function number(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString();
}

export function validRows(data) {
  return (data?.close || [])
    .map((close, i) => ({
      date: data.dates?.[i],
      close,
      open: data.open?.[i],
      high: data.high?.[i],
      low: data.low?.[i],
      volume: data.volume?.[i],
      dividend: data.dividends?.[i] || 0,
    }))
    .filter(row => Number.isFinite(row.close));
}

export function computeMovingAverage(rows, period = 20) {
  let runningSum = 0;
  return rows.map((row, i) => {
    runningSum += row.close;
    if (i >= period) {
      runningSum -= rows[i - period].close;
    }
    const windowSize = Math.min(i + 1, period);
    return { ...row, close: runningSum / windowSize };
  });
}
