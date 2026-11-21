import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getStatus } from '../mock/api.js';

const ModelContext = createContext(null);

export function ModelProvider({ children }) {
  const [status, setStatus] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');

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
