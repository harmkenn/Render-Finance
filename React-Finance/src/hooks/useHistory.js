import { useEffect, useState } from 'react';

export function useHistory(symbol, range = '3mo', interval = '1d', active = true, refresh = 0) {
  const [state, setState] = useState({ loading: false, data: null, error: '' });

  useEffect(() => {
    if (!active || !symbol) return;

    const controller = new AbortController();
    setState(prev => ({ ...prev, loading: true, error: '' }));

    const url = `/api/history/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;

    fetch(url, { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Request failed');
        return data;
      })
      .then(data => {
        setState({ data, loading: false, error: '' });
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        setState(prev => ({ ...prev, loading: false, error: error.message }));
      });

    return () => controller.abort();
  }, [symbol, range, interval, active, refresh]);

  return state;
}
