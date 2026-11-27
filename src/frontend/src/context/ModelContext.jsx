import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getStatus } from '../api.js';

export const RETRY_DELAYS_MS = [500, 1000, 1500, 2000, 3000, 4000, 5000];
export const MAX_STARTUP_RETRIES = 15;
export const ERROR_AFTER_ATTEMPT = 2;

const ModelContext = createContext(null);

export function ModelProvider({ children }) {
  const [status, setStatusRaw] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const retryTimerRef = useRef(null);
  const hasStatusRef = useRef(false);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const setStatus = useCallback(
    (next) => {
      requestIdRef.current += 1;
      if (next != null) {
        clearRetryTimer();
        hasStatusRef.current = true;
        setLoading(false);
      } else {
        hasStatusRef.current = false;
      }
      setStatusRaw(next);
      setError('');
    },
    [clearRetryTimer],
  );

  const fetchStatus = useCallback(
    async (attempt = 0, allowStartupRetry = false, silentInitialRetries = false) => {
      clearRetryTimer();
      const reqId = ++requestIdRef.current;
      if (!hasStatusRef.current) {
        setLoading(true);
        if (!silentInitialRetries) setError('');
      }
      try {
        const next = await getStatus();
        if (!mountedRef.current || reqId !== requestIdRef.current) return next;
        hasStatusRef.current = true;
        setStatusRaw(next);
        setError('');
        setLoading(false);
        return next;
      } catch (e) {
        if (!mountedRef.current || reqId !== requestIdRef.current) return null;
        const message = e?.message || 'Model belum siap digunakan.';
        const shouldRetry = allowStartupRetry && !hasStatusRef.current && attempt < MAX_STARTUP_RETRIES;
        if (!shouldRetry || !silentInitialRetries || attempt + 1 >= ERROR_AFTER_ATTEMPT) {
          setError(message);
          setLoading(false);
        }
        if (shouldRetry) {
          const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            if (!mountedRef.current || hasStatusRef.current || reqId !== requestIdRef.current) return;
            fetchStatus(attempt + 1, true, silentInitialRetries);
          }, delay);
        }
        return null;
      }
    },
    [clearRetryTimer],
  );

  const refresh = useCallback(() => {
    return fetchStatus(0, !hasStatusRef.current, false);
  }, [fetchStatus]);

  useEffect(() => {
    mountedRef.current = true;
    fetchStatus(0, true, true);
    return () => {
      mountedRef.current = false;
      clearRetryTimer();
    };
  }, [fetchStatus, clearRetryTimer]);

  return (
    <ModelContext.Provider value={{ status, setStatus, updating, setUpdating, error, loading, refresh }}>
      {children}
    </ModelContext.Provider>
  );
}

export const useModel = () => useContext(ModelContext);
