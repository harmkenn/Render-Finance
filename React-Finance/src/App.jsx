import { useCallback, useEffect, useMemo, useState } from 'react';
import { SidebarRangePanel } from './components/SidebarRangePanel';
import {
  APPS,
  APP_DESCRIPTIONS,
  DEFAULT_TICKERS,
  getDefaultAppForSession,
} from './constants';
import { AnalyzerView } from './views/AnalyzerView';
import { CompareView } from './views/CompareView';
import { InspectorView } from './views/InspectorView';
import { IntradayView } from './views/IntradayView';
import { MarketView } from './views/MarketView';

export function App() {
  const [appName, setAppName] = useState(getDefaultAppForSession);
  const [collapsed, setCollapsed] = useState(false);
  const [rawTickers, setRawTickers] = useState(DEFAULT_TICKERS.join(', '));
  const [intervalSeconds, setIntervalSeconds] = useState(10);
  const [thresholds, setThresholds] = useState([100, 150, 200]);
  const [refresh, setRefresh] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefresh(count => count + 1);
  }, []);

  const tickers = useMemo(() => {
    const parsed = rawTickers
      .replace(/\n/g, ',')
      .split(',')
      .map(item => item.trim().toUpperCase())
      .filter(Boolean);
    const unique = [...new Set(parsed)];
    return unique.length ? unique : DEFAULT_TICKERS;
  }, [rawTickers]);

  const [ticker, setTicker] = useState(DEFAULT_TICKERS[0]);
  const tickersKey = tickers.join(',');

  useEffect(() => {
    if (!tickers.includes(ticker)) {
      setTicker(tickers[0]);
    }
  }, [tickersKey, ticker]);

  const isMarketView = appName === 'premarket' || appName === 'open-market';

  useEffect(() => {
    if (!isMarketView) return;
    const safeSeconds = Math.max(5, Number(intervalSeconds) || 10);
    const timer = setInterval(triggerRefresh, safeSeconds * 1000);
    return () => clearInterval(timer);
  }, [isMarketView, intervalSeconds, triggerRefresh]);

  const updateThreshold = (index, value) => {
    const numeric = Number(value);
    setThresholds(prev => prev.map((item, i) => (i === index ? numeric : item)));
  };

  const info = APP_DESCRIPTIONS[appName];

  const marketSettingFields = [
    {
      label: 'Refresh interval (seconds)',
      value: intervalSeconds,
      onChange: value => setIntervalSeconds(Number(value) || 0),
      min: 10,
      max: 600,
      step: 5,
    },
    {
      label: 'Yellow threshold (%)',
      value: thresholds[0],
      onChange: value => updateThreshold(0, value),
      min: 0,
      max: 1000,
      step: 5,
    },
    {
      label: 'Orange threshold (%)',
      value: thresholds[1],
      onChange: value => updateThreshold(1, value),
      min: 0,
      max: 1000,
      step: 5,
    },
    {
      label: 'Red threshold (%)',
      value: thresholds[2],
      onChange: value => updateThreshold(2, value),
      min: 0,
      max: 1000,
      step: 5,
    },
  ];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`.trim()}>
        <div>
          <div className="eyebrow sidebar-eyebrow">MARKET INTELLIGENCE</div>
          <div className="sidebar-credit">by Ken Harmon</div>
        </div>

        <button
          type="button"
          className="sidebar-toggle"
          onClick={() => setCollapsed(value => !value)}
        >
          ☰ &nbsp;Settings
        </button>

        <div className="sidebar-settings">
          <label className="setting-label" htmlFor="tickers">
            TICKER LIST
          </label>
          <textarea
            id="tickers"
            className="sidebar-input ticker-input"
            value={rawTickers}
            onChange={event => setRawTickers(event.target.value)}
            placeholder="TQQQ, UPRO, ^VIX"
          />
          <span className="setting-suffix">comma separated</span>

          <span className="setting-label" id="application-label">
            APPLICATION
          </span>
          <div className="sidebar-radio" role="radiogroup" aria-labelledby="application-label">
            {APPS.map(([value, label]) => (
              <label
                key={value}
                className={`sidebar-radio-label ${appName === value ? 'active' : ''}`.trim()}
              >
                <input
                  type="radio"
                  name="application"
                  value={value}
                  checked={appName === value}
                  onChange={() => setAppName(value)}
                  className="sidebar-radio-input"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {isMarketView && (
            <div className="market-settings">
              {marketSettingFields.map(field => (
                <label className="setting-field" key={field.label}>
                  <span className="setting-label">{field.label}</span>
                  <input
                    className="sidebar-input"
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={field.value}
                    onChange={event => field.onChange(event.target.value)}
                  />
                </label>
              ))}
            </div>
          )}

          {(appName === 'intraday' || appName === 'intraday-stock-analyzer') && (
            <SidebarRangePanel
              tickers={tickers}
              activeTicker={ticker}
              onSelectTicker={setTicker}
              refresh={refresh}
            />
          )}
        </div>

        <div className="sidebar-target">
          <p className="eyebrow">ACTIVE APP</p>
          <p className="source-name">{info[0]}</p>
          <p className="target-note">{info[1]}</p>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">LIVE MARKET MONITOR</p>
            <h1>Market Intelligence</h1>
          </div>
          <div className="header-actions">
            <span className="live-status">● Live</span>
            <button type="button" className="add-button" onClick={triggerRefresh}>
              ↻ Refresh now
            </button>
          </div>
        </header>

        {isMarketView && (
          <MarketView page={appName} refresh={refresh} thresholds={thresholds} />
        )}

        {appName === 'inspector' && (
          <InspectorView
            ticker={ticker}
            tickers={tickers}
            onTickerChange={setTicker}
            refresh={refresh}
            onRefresh={triggerRefresh}
          />
        )}

        {appName === 'intraday' && (
          <IntradayView
            ticker={ticker}
            tickers={tickers}
            onTickerChange={setTicker}
            refresh={refresh}
            onRefresh={triggerRefresh}
          />
        )}

        {appName === 'stock-analyzer' && (
          <AnalyzerView
            ticker={ticker}
            tickers={tickers}
            onTickerChange={setTicker}
            refresh={refresh}
            onRefresh={triggerRefresh}
          />
        )}

        {appName === 'intraday-stock-analyzer' && (
          <>
            <IntradayView
              ticker={ticker}
              tickers={tickers}
              onTickerChange={setTicker}
              refresh={refresh}
              onRefresh={triggerRefresh}
              compact
            />
            <AnalyzerView
              ticker={ticker}
              tickers={tickers}
              onTickerChange={setTicker}
              refresh={refresh}
              onRefresh={triggerRefresh}
            />
          </>
        )}

        {appName === 'compare' && (
          <CompareView
            tickers={tickers}
            refresh={refresh}
            onRefresh={triggerRefresh}
          />
        )}
      </main>
    </div>
  );
}
