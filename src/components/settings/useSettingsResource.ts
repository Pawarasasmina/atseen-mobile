import { useCallback, useEffect, useRef, useState } from 'react';

export function useSettingsResource<T>(fetcher: () => Promise<T>) {
  const [data, updateData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const setData = useCallback((value: T | null) => { requestId.current++; updateData(value); setError(''); setLoading(false); }, []);
  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true); setError('');
    try { const result = await fetcher(); if (id === requestId.current) updateData(result); }
    catch (failure) { if (id === requestId.current) setError(failure instanceof Error ? failure.message : 'Could not load these settings.'); }
    finally { if (id === requestId.current) setLoading(false); }
  }, [fetcher]);
  useEffect(() => { void reload(); return () => { requestId.current++; }; }, [reload]);
  return { data, setData, loading, error, reload };
}
