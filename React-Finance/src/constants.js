export const DEFAULT_TICKERS = ['TQQQ', 'UPRO', 'UDOW', '^VIX', 'BNO'];

export const APPS = [
  ['premarket', 'Premarket'],
  ['open-market', 'Open Market'],
  ['inspector', 'Parabolic short inspector'],
  ['intraday', 'Intraday tape'],
  ['stock-analyzer', 'Stock analyzer'],
  ['intraday-stock-analyzer', 'Intraday + Stock analyzer'],
  ['compare', 'Compare · Normalized prices'],
];

export const APP_DESCRIPTIONS = {
  premarket: ['Premarket', 'Premarket movers with live filters'],
  'open-market': ['Open Market', 'Top daily gainers with live filters'],
  inspector: ['Parabolic Inspector', 'Intraday spikes, borrow risk, and short fundamentals'],
  intraday: ['Intraday Tape', 'Premarket and after-hours price action'],
  'stock-analyzer': ['Stock Analyzer', 'Historical daily prices, dividends, and technical indicators'],
  'intraday-stock-analyzer': [
    'Intraday + Stock Analyzer',
    'Intraday price action and historical analysis in one view',
  ],
  compare: ['Compare', 'Compare normalized price performance across tickers'],
};

export const CHART_COLORS = [
  '#9cddbe',
  '#f0a08e',
  '#8ec5f0',
  '#f4d06f',
  '#c7a6f0',
  '#7fd8d8',
];

export function getDefaultAppForSession(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const hour = Number(parts.find(part => part.type === 'hour')?.value || 0) % 24;
  const minute = Number(parts.find(part => part.type === 'minute')?.value || 0);
  const minutes = hour * 60 + minute;

  return minutes >= 240 && minutes < 570 ? 'premarket' : 'open-market';
}
