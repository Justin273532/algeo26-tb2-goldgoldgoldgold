import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getStatus } from '../api.js';

const ModelContext = createContext(null);

export function ModelProvider({ children }) {
  const [status, setStatusRaw] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');

  const setStatus = useCallback((next) => {
    setStatusRaw(next);
    setError('');
  }, []);

  const refresh = useCallback(async () => {
    try {
      setStatus(await getStatus());
      setError('');
    } catch (e) {
      setError(e.message || 'Model belum siap digunakan.');
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <ModelContext.Provider value={{ status, setStatus, updating, setUpdating, error, refresh }}>
      {children}
    </ModelContext.Provider>
  );
}

export const useModel = () => useContext(ModelContext);
