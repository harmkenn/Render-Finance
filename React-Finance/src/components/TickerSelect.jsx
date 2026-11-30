import { DEFAULT_TICKERS } from '../constants';

export function TickerSelect({ value, onChange, tickers = DEFAULT_TICKERS }) {
  return (
    <select value={value} onChange={event => onChange?.(event.target.value)}>
      {tickers.map(ticker => (
        <option key={ticker} value={ticker}>
          {ticker}
        </option>
      ))}
    </select>
  );
}
