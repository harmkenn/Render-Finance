import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const DEFAULT_TICKERS = ['TQQQ', 'UPRO', 'UDOW', '^VIX', 'BNO'];
const APPS = [
  ['premarket', 'Premarket'], ['open-market', 'Open Market'], ['inspector', 'Parabolic short inspector'],
  ['intraday', 'Intraday tape'], ['stock-analyzer', 'Stock analyzer'],
  ['intraday-stock-analyzer', 'Intraday + Stock analyzer'], ['compare', 'Compare · Normalized prices'],
];
const descriptions = {
  premarket: ['Premarket', 'Premarket movers with live filters'], 'open-market': ['Open Market', 'Top daily gainers with live filters'],
  inspector: ['Parabolic Inspector', 'Intraday spikes, borrow risk, and short fundamentals'],
  intraday: ['Intraday Tape', 'Premarket and after-hours price action'],
  'stock-analyzer': ['Stock Analyzer', 'Historical daily prices, dividends, and technical indicators'],
  'intraday-stock-analyzer': ['Intraday + Stock Analyzer', 'Intraday price action and historical analysis in one view'],
  compare: ['Compare', 'Compare normalized price performance across tickers'],
};
const money = (n, digits = 2) => Number.isFinite(Number(n)) ? `$${Number(n).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}` : '—';
const pct = n => Number.isFinite(Number(n)) ? `${Number(n) >= 0 ? '+' : ''}${Number(n).toFixed(2)}%` : '—';
const number = n => Number.isFinite(Number(n)) ? Number(n).toLocaleString() : '—';
const validRows = data => (data?.close || []).map((close, i) => ({ date: data.dates[i], close, open: data.open[i], high: data.high[i], low: data.low[i], volume: data.volume[i], dividend: data.dividends?.[i] || 0 })).filter(row => Number.isFinite(row.close));

function useHistory(symbol, range = '3mo', interval = '1d', active = true, refresh = 0) {
  const [state, setState] = useState({ loading: false, data: null, error: '' });
  useEffect(() => {
    if (!active || !symbol) return;
    let cancelled = false;
    setState(s => ({ ...s, loading: true, error: '' }));
    fetch(`/api/history/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`)
      .then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.error || 'Request failed'); return data; })
      .then(data => !cancelled && setState({ data, loading: false, error: '' }))
      .catch(error => !cancelled && setState(s => ({ ...s, loading: false, error: error.message })));
    return () => { cancelled = true; };
  }, [symbol, range, interval, active, refresh]);
  return state;
}

function Metric({ label, value, tone = '' }) { return <div className="intraday-metric"><div className="intraday-label">{label}</div><div className={`intraday-value ${tone}`}>{value}</div></div>; }
function Chart({ rows, title, mode = 'line', secondRows = [], additionalSeries = [], legend = [] }) {
  const width = 900, height = 300, pad = { x: 45, y: 20 };
  const sets = [rows, secondRows, ...additionalSeries];
  const all = sets.flatMap(set => set.map(r => r.close)).filter(Number.isFinite);
  if (!all.length) return <div className="chart-placeholder">Price history will appear here when data is available.</div>;
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1;
  const points = values => values.map((value, i) => `${pad.x + (i / Math.max(values.length - 1, 1)) * (width - pad.x * 2)},${height - pad.y - ((value - min) / span) * (height - pad.y * 2)}`).join(' ');
  const shown = rows.slice(-Math.min(rows.length, 150));
  const closeValues = shown.map(row => row.close);
  return <div className="chart-shell">
    <div className="chart-legend"><strong>{title}</strong>{legend.map((item, i) => <span key={item}><i className={i ? 'legend-line alt' : 'legend-line'} />{item}</span>)}</div>
    <svg className="price-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} price chart`} preserveAspectRatio="none">
      {[0, 1, 2, 3].map(i => <g key={i}><line x1={pad.x} x2={width - pad.x} y1={pad.y + i * (height - pad.y * 2) / 3} y2={pad.y + i * (height - pad.y * 2) / 3} className="grid-line"/><text x="3" y={pad.y + i * (height - pad.y * 2) / 3 + 4} className="axis-label">{money(max - span * i / 3, 0)}</text></g>)}
      {mode === 'candle' ? shown.map((row, i) => { const x = pad.x + (i / Math.max(shown.length - 1, 1)) * (width - pad.x * 2); const y = value => height - pad.y - ((value - min) / span) * (height - pad.y * 2); const color = row.close >= row.open ? '#9cddbe' : '#e89b8a'; return <g key={i} stroke={color}><line x1={x} x2={x} y1={y(row.high)} y2={y(row.low)} /><rect x={x - 2} y={Math.min(y(row.open), y(row.close))} width="4" height={Math.max(1, Math.abs(y(row.close) - y(row.open)))} fill={color}/></g>; }) : <polyline points={points(closeValues)} className="chart-line" />}
      {sets.slice(1).map((set, i) => { const values = set.slice(-Math.min(set.length, 150)).map(row => row.close); return values.length ? <polyline key={i} points={points(values)} className={`chart-line ${i ? 'extra-line' : 'alt-line'}`} /> : null; })}
    </svg>
    <div className="chart-dates"><span>{rows[0]?.date?.slice(0, 10)}</span><span>{rows.at(-1)?.date?.slice(0, 10)}</span></div>
  </div>;
}

function DataTable({ rows, columns, empty = 'No data available.' }) {
  if (!rows?.length) return <div className="empty-state">{empty}</div>;
  return <div className="table-wrap"><table className="data-table"><thead><tr>{columns.map(col => <th key={col.key}>{col.name}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}>{columns.map(col => <td key={col.key}>{col.render ? col.render(row[col.key], row) : row[col.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}

function MarketView({ page, refresh, thresholds, interval }) {
  const [state, setState] = useState({ loading: true, rows: [], error: '' });
  useEffect(() => {
    let cancelled = false;
    const load = () => fetch(`/api/markets/${page}`).then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.error); return data; })
      .then(data => !cancelled && setState({ loading: false, rows: data.stocks || [], error: '', updatedAt: data.updatedAt, name: data.name }))
      .catch(error => !cancelled && setState(s => ({ ...s, loading: false, error: error.message })));
    load();
    return () => { cancelled = true; };
  }, [page, interval, refresh]);
  const cols = useMemo(() => {
    if (!state.rows.length) return [];
    const keys = Object.keys(state.rows[0]);
    const symbolKey = keys.find(key => /symbol|ticker/i.test(key)) || keys[0];
    return keys.filter(key => !/market cap/i.test(key)).map(key => ({ key, name: key === symbolKey ? 'Ticker' : key, render: (value) => key === symbolKey ? <a href={`https://stockanalysis.com/stocks/${String(value).toLowerCase()}/`} target="_blank" rel="noreferrer">{value}</a> : key === keys.find(k => /%|change/i.test(k)) ? <span className="gain-cell" style={{ background: Number(String(value).replace(/[%+,]/g, '')) >= thresholds[2] ? '#b22222' : Number(String(value).replace(/[%+,]/g, '')) >= thresholds[1] ? '#ff7f0e' : Number(String(value).replace(/[%+,]/g, '')) >= thresholds[0] ? '#f4d03f' : 'transparent', color: Number(String(value).replace(/[%+,]/g, '')) >= thresholds[0] ? 'white' : 'inherit' }}>{value}</span> : value }));
  }, [state.rows, thresholds]);
  return <>
    <div className="section-header"><div><h2>{page === 'premarket' ? 'Premarket' : 'Open Market'}</h2><p className="intro-copy">{page === 'premarket' ? 'Pre-market movers with live filters.' : 'Top daily gainers with live filters.'}</p></div><div className="section-caption">{state.updatedAt ? `Updated ${new Date(state.updatedAt).toLocaleTimeString()}` : 'Live source: StockAnalysis.com'}</div></div>
    <section className="surface activity-surface"><div className="table-heading"><div><div className="chart-heading"><h3>Top 10: {page === 'premarket' ? 'Premarket Movers' : 'Top Daily Gainers'}</h3><span className="section-caption">Click a ticker to open its StockAnalysis page.</span></div><div className="status-message">{state.error || (state.loading ? 'Loading market data…' : `Showing ${state.rows.length} qualifying stocks`)}</div></div></div><DataTable rows={state.rows} columns={cols} empty={state.error || (state.loading ? 'Loading market data…' : 'No stocks matched the current filters.')} /></section>
    <footer className="footer">Market research demo. Data is fetched from StockAnalysis.com and is not investment advice.</footer>
  </>;
}

function IntradayView({ ticker, onTickerChange, refresh, compact = false }) {
  const [range, setRange] = useState('5d');
  const state = useHistory(ticker, range, '5m', true, refresh);
  const rows = useMemo(() => validRows(state.data), [state.data]);
  const last = rows.at(-1), first = rows[0], high = rows.length ? Math.max(...rows.map(r => r.high || r.close)) : NaN, low = rows.length ? Math.min(...rows.map(r => r.low || r.close)) : NaN;
  const move = first && last ? (last.close / first.close - 1) * 100 : NaN;
  return <>
    {!compact && <><div className="section-header"><div><h2>Intraday Tape</h2><p className="intro-copy">Track regular, pre-market, and after-hours price action in one view.</p></div></div><div className="intraday-controls"><label className="intraday-ticker"><span className="sr-only">Ticker</span><TickerSelect value={ticker} onChange={onTickerChange} /></label><div className="intraday-range-control"><span className="intraday-range-label">Range</span><select value={range} onChange={e => setRange(e.target.value)}><option value="1d">1 day</option><option value="5d">5 days</option><option value="1mo">1 month</option></select></div><button className="add-button" onClick={() => window.dispatchEvent(new Event('finance-refresh'))}>Refresh chart</button></div></>}
    {compact && <div className="chart-heading compact-heading"><h3>Intraday tape · {ticker}</h3></div>}
    <div className="status-message">{state.error || (state.loading ? 'Loading intraday prices…' : `Showing ${rows.length} five-minute price points`)}</div>
    <div className="intraday-grid"><Metric label="Latest price" value={money(last?.close)} /><Metric label="Session change" value={pct(move)} tone={move >= 0 ? 'positive' : 'negative'} /><Metric label="Session high" value={money(high)} /><Metric label="Session low" value={money(low)} /></div>
    <div className="intraday-top-grid"><section className="surface intraday-stats"><div className="chart-heading"><h3>Recent daily history</h3><span className="section-caption">3 months of daily closes</span></div><DailyMini ticker={ticker} refresh={refresh} /></section><section className="surface intraday-chart"><Chart rows={rows} title={`${ticker} · 5 minute`} mode="candle" /></section></div>
  </>;
}
function DailyMini({ ticker, refresh }) { const state = useHistory(ticker, '3mo', '1d', true, refresh); const rows = validRows(state.data).slice(-8).reverse(); return <DataTable rows={rows} columns={[{key:'date',name:'Date',render:v=>v?.slice(0,10)},{key:'close',name:'Close',render:money},{key:'volume',name:'Volume',render:number}]} empty={state.error || 'Loading daily history…'} />; }
function TickerSelect({ value, onChange, tickers = DEFAULT_TICKERS }) { return <select value={value} onChange={e => onChange?.(e.target.value)}>{tickers.map(t => <option key={t} value={t}>{t}</option>)}</select>; }

function AnalyzerView({ ticker, onTickerChange, refresh }) {
  const [range, setRange] = useState('5y'); const [divOnly, setDivOnly] = useState(false);
  const state = useHistory(ticker, range, '1d', true, refresh), rows = useMemo(() => validRows(state.data), [state.data]);
  const last = rows.at(-1), prev = rows.at(-2), move = last && prev ? (last.close / prev.close - 1) * 100 : NaN;
  const stats = [['Latest close', money(last?.close)], ['Daily change', pct(move)], ['Period high', money(rows.length ? Math.max(...rows.map(r=>r.high || r.close)) : NaN)], ['Period low', money(rows.length ? Math.min(...rows.map(r=>r.low || r.close)) : NaN)], ['Average volume', number(rows.length ? rows.reduce((s,r)=>s+(r.volume||0),0)/rows.length : NaN)], ['Observations', number(rows.length)]];
  const recent = [...rows].reverse().slice(0, 40).filter(row => !divOnly || (row.dividend || 0) > 0);
  return <><div className="section-header"><div><h2>Stock Analyzer</h2><p className="intro-copy">Explore daily price action, technical indicators, dividends, and historical statistics.</p></div></div><div className="stock-analyzer-controls"><label className="stock-analyzer-ticker"><TickerSelect value={ticker} onChange={onTickerChange} /></label><label className="range-select"><span className="sr-only">History range</span><select value={range} onChange={e=>setRange(e.target.value)}><option value="1y">1 year</option><option value="2y">2 years</option><option value="5y">5 years</option><option value="max">Max</option></select></label><button className="add-button" onClick={()=>window.dispatchEvent(new Event('finance-refresh'))}>Analyze stock</button></div><div className="status-message">{state.error || (state.loading ? 'Loading historical prices…' : `Daily history for ${ticker}`)}</div><div className="stock-analyzer-grid">{stats.map(([label,value])=><div className="stock-analyzer-metric" key={label}><div className="stock-analyzer-label">{label}</div><div className="stock-analyzer-value">{value}</div></div>)}</div><section className="surface stock-analyzer-chart"><Chart rows={rows} title={`${ticker} · daily close`} /></section><section className="surface stock-analyzer-chart"><h3>Technical indicators</h3><Chart rows={rows.slice(-120).map((r,i,a)=>({...r,close:a.slice(Math.max(0,i-19),i+1).reduce((s,x)=>s+x.close,0)/Math.min(i+1,20)}))} title="20-day moving average" /></section><section className="surface stock-analyzer-data-section"><div className="chart-heading"><h3>Historical daily data</h3><label className="stock-analyzer-checkbox"><input type="checkbox" checked={divOnly} onChange={e=>setDivOnly(e.target.checked)}/>Dividends only</label></div><DataTable rows={recent} columns={[{key:'date',name:'Date',render:v=>v?.slice(0,10)},{key:'open',name:'Open',render:money},{key:'high',name:'High',render:money},{key:'low',name:'Low',render:money},{key:'close',name:'Close',render:money},{key:'volume',name:'Volume',render:number}]} empty="No historical rows match this filter." /></section></>;
}

function CompareView({ tickers, refresh }) {
  const [selected, setSelected] = useState(tickers.slice(0, 5)), [horizon, setHorizon] = useState('1y');
  useEffect(()=>setSelected(current=>current.filter(t=>tickers.includes(t)).length ? current.filter(t=>tickers.includes(t)) : tickers.slice(0,5)),[tickers.join(',')]);
  const [states,setStates]=useState([]);
  useEffect(()=>{let cancelled=false;setStates(selected.map(ticker=>({ticker,loading:true,data:null,error:''})));Promise.all(selected.map(async ticker=>{try{const response=await fetch(`/api/history/${encodeURIComponent(ticker)}?range=${horizon}&interval=1d`);const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed');return{ticker,data,loading:false,error:''}}catch(error){return{ticker,data:null,loading:false,error:error.message}}})).then(next=>!cancelled&&setStates(next));return()=>{cancelled=true}},[selected.join(','),horizon,refresh]);
  const series = states.map(item=>({ticker:item.ticker, rows:validRows(item.data)}));
  const normalized = series.map(s=>({ticker:s.ticker, rows:s.rows.map(r=>({...r,close:s.rows[0]?.close ? r.close/s.rows[0].close*100 : r.close}))}));
  const maxRows = Math.max(0,...normalized.map(s=>s.rows.length));
  const table = Array.from({length:Math.min(maxRows,35)},(_,i)=>Object.fromEntries([['date',normalized[0]?.rows.at(-(i+1))?.date?.slice(0,10)],...normalized.map(s=>[s.ticker,s.rows.at(-(i+1))?.close?.toFixed(2)])]));
  return <><div className="section-header"><div><h2>Normalized Closing Prices</h2><p className="intro-copy">Compare the relative performance of the tickers in your sidebar list.</p></div></div><div className="compare-controls"><div><label className="setting-label">TICKERS TO COMPARE</label><div className="ticker-chips">{tickers.map(t=><label key={t}><input type="checkbox" checked={selected.includes(t)} onChange={e=>setSelected(e.target.checked?[...selected,t]:selected.filter(x=>x!==t))}/>{t}</label>)}</div></div><div><label className="setting-label" htmlFor="compare-horizon">TIME HORIZON</label><select id="compare-horizon" value={horizon} onChange={e=>setHorizon(e.target.value)}><option value="6mo">6 Months</option><option value="1y">1 Year</option><option value="2y">2 Years</option><option value="ytd">YTD</option></select></div><button className="add-button" onClick={()=>window.dispatchEvent(new Event('finance-refresh'))}>↻ Refresh comparison</button></div><div className="status-message">{states.find(s=>s.error)?.error || (states.some(s=>s.loading)?'Loading comparison history…':'Base value = 100 · rebased to the first available close')}</div><section className="surface compare-chart"><Chart rows={normalized[0]?.rows||[]} secondRows={normalized[1]?.rows||[]} additionalSeries={normalized.slice(2).map(s=>s.rows)} title="Relative performance" legend={selected} /></section><section className="surface compare-data-section"><div className="chart-heading"><h3>Normalized Prices Table</h3><span className="section-caption">Base value = 100</span></div><DataTable rows={table} columns={[{key:'date',name:'Date'},...selected.map(t=>({key:t,name:t}))]} /></section></>;
}

function InspectorView({ ticker, onTickerChange, refresh }) {
  const state = useHistory(ticker,'10d','5m',true,refresh), rows=useMemo(()=>validRows(state.data),[state.data]);
  const last=rows.at(-1), first=rows[0], high=rows.length?Math.max(...rows.map(r=>r.high||r.close)):NaN, low=rows.length?Math.min(...rows.map(r=>r.low||r.close)):NaN;
  const move=first&&last?(last.close/first.close-1)*100:NaN, vwap=rows.length?rows.reduce((s,r)=>s+(r.close*(r.volume||1)),0)/rows.reduce((s,r)=>s+(r.volume||1),0):NaN;
  const metrics=[['Last price',money(last?.close)],['10-day change',pct(move)],['Period high',money(high)],['Period low',money(low)],['VWAP estimate',money(vwap)],['Data points',number(rows.length)],['Range from high',pct(last&&high?(last.close/high-1)*100:NaN)],['Volume',number(rows.reduce((s,r)=>s+(r.volume||0),0))]];
  return <><div className="section-header"><div><h2>Single-Ticker Parabolic Short Inspector</h2><p className="intro-copy">Evaluate parabolic single-day spikes, VWAP extension, borrow risk, and fundamental stress.</p></div></div><div className="inspector-controls"><label className="inspector-ticker"><TickerSelect value={ticker} onChange={onTickerChange}/></label></div><div className="status-message">{state.error || (state.loading?'Loading ticker history…':'Price and volume history from Yahoo Finance')}</div><div className="inspector-grid">{metrics.map(([label,value])=><div className="inspector-metric" key={label}><div className="inspector-label">{label}</div><div className="inspector-value">{value}</div></div>)}</div><div className="inspector-summary">This view summarizes recent price action. Borrow availability and company fundamentals require broker and filing data; verify those separately before making decisions.</div><section className="surface inspector-section"><h3>10-Day Intraday Baseline Chart</h3><Chart rows={rows} title={`${ticker} · intraday`} mode="candle"/></section><section className="surface inspector-section"><h3>Technical Breakdown</h3><div className="inspector-detail-grid">{metrics.slice(0,6).map(([label,value])=><Metric key={label} label={label} value={value}/>)}</div></section><section className="surface inspector-section"><h3>Micro-Cap Short Fundamentals &amp; Criteria</h3><div className="empty-state">Fundamental and borrow fields are not included in the public price history API.</div></section></>;
}

function App() {
  const [appName,setAppName]=useState(()=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());const hour=Number(parts.find(p=>p.type==='hour')?.value||0),minute=Number(parts.find(p=>p.type==='minute')?.value||0);const minutes=hour*60+minute;return minutes>=240&&minutes<570?'premarket':'open-market';});
  const [collapsed,setCollapsed]=useState(false),[rawTickers,setRawTickers]=useState(DEFAULT_TICKERS.join(', '));
  const [interval,setIntervalSeconds]=useState(10),[thresholds,setThresholds]=useState([100,150,200]),[refresh,setRefresh]=useState(0);
  useEffect(()=>{const handler=()=>setRefresh(x=>x+1);window.addEventListener('finance-refresh',handler);return()=>window.removeEventListener('finance-refresh',handler)},[]);
  const tickers=useMemo(()=>{const parsed=rawTickers.replace(/\n/g,',').split(',').map(x=>x.trim().toUpperCase()).filter(Boolean);return [...new Set(parsed)].length?[...new Set(parsed)]:DEFAULT_TICKERS},[rawTickers]);
  const [ticker,setTicker]=useState(DEFAULT_TICKERS[0]);
  useEffect(()=>{if(!tickers.includes(ticker))setTicker(tickers[0])},[tickers.join(','),ticker]);
  useEffect(()=>{if(!['premarket','open-market'].includes(appName))return;const timer=setInterval(()=>setRefresh(x=>x+1),interval*1000);return()=>clearInterval(timer)},[appName,interval]);
  const info=descriptions[appName];
  return <div className="app-shell"><aside className={`sidebar ${collapsed?'collapsed':''}`}><div><div className="eyebrow sidebar-eyebrow">MARKET INTELLIGENCE</div><div className="sidebar-credit">by Ken Harmon</div></div><button className="sidebar-toggle" onClick={()=>setCollapsed(v=>!v)}>☰ &nbsp;Settings</button><div className="sidebar-settings"><label className="setting-label" htmlFor="tickers">TICKER LIST</label><textarea id="tickers" className="sidebar-input ticker-input" value={rawTickers} onChange={e=>setRawTickers(e.target.value)} placeholder="TQQQ, UPRO, ^VIX"/><span className="setting-suffix">comma separated</span><label className="setting-label" htmlFor="application">APPLICATION</label><select id="application" className="sidebar-app-select" value={appName} onChange={e=>setAppName(e.target.value)}>{APPS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>{['premarket','open-market'].includes(appName)&&<div className="market-settings">{[['Refresh interval (seconds)',interval,setIntervalSeconds,10,600,5],['Yellow threshold (%)',thresholds[0],v=>setThresholds([Number(v),thresholds[1],thresholds[2]]),0,1000,5],['Orange threshold (%)',thresholds[1],v=>setThresholds([thresholds[0],Number(v),thresholds[2]]),0,1000,5],['Red threshold (%)',thresholds[2],v=>setThresholds([thresholds[0],thresholds[1],Number(v)]),0,1000,5]].map(([label,value,change,min,max,step])=><label className="setting-field" key={label}><span className="setting-label">{label}</span><input className="sidebar-input" type="number" min={min} max={max} step={step} value={value} onChange={e=>change(e.target.value)}/></label>)}</div>}</div><div className="sidebar-target"><p className="eyebrow">ACTIVE APP</p><p className="source-name">{info[0]}</p><p className="target-note">{info[1]}</p></div></aside><main className="main-content"><header className="topbar"><div><p className="eyebrow">LIVE MARKET MONITOR</p><h1>Market Intelligence</h1></div><div className="header-actions"><span className="live-status">● Live</span><button className="add-button" onClick={()=>setRefresh(x=>x+1)}>↻ Refresh now</button></div></header>{['premarket','open-market'].includes(appName)&&<MarketView page={appName} refresh={refresh} thresholds={thresholds} interval={interval}/ >}{appName==='inspector'&&<InspectorView ticker={ticker} onTickerChange={setTicker} refresh={refresh}/ >}{appName==='intraday'&&<IntradayView ticker={ticker} onTickerChange={setTicker} refresh={refresh}/ >}{appName==='stock-analyzer'&&<AnalyzerView ticker={ticker} onTickerChange={setTicker} refresh={refresh}/ >}{appName==='intraday-stock-analyzer'&&<><IntradayView ticker={ticker} onTickerChange={setTicker} refresh={refresh} compact/><AnalyzerView ticker={ticker} onTickerChange={setTicker} refresh={refresh}/></>}{appName==='compare'&&<CompareView tickers={tickers} refresh={refresh}/>}</main></div>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
