import { useCallback, useEffect, useRef, useState } from 'react';

// Carrega dados ao montar, a cada `intervalMs` (aba visível) e sob demanda.
export function useLoader(loadFn, deps = [], intervalMs = 0) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const fnRef = useRef(loadFn);
  fnRef.current = loadFn;
  const seq = useRef(0);

  const reload = useCallback(async (silent = false) => {
    const my = ++seq.current;
    if (!silent) setLoading(true);
    try {
      const d = await fnRef.current();
      if (my !== seq.current) return;
      setData(d); setError(''); setUpdatedAt(new Date());
    } catch (e) {
      if (my !== seq.current) return;
      setError(e.message);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, deps);

  useEffect(() => {
    if (!intervalMs) return undefined;
    const t = setInterval(() => { if (document.visibilityState === 'visible') reload(true); }, intervalMs);
    return () => clearInterval(t);
  }, [intervalMs, reload]);

  return { data, error, loading, reload, updatedAt };
}
