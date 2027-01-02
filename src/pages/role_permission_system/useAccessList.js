import { useEffect, useState } from 'react';

export function accessFlag(value) {
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  if (typeof value === 'string' && /^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
  return null;
}

export function useAccessList(token, service, params) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let ignore = false;
    setRows([]);
    setLoadError('');
    if (!token) return;
    setLoading(true);
    service.list(token, params).then((data) => {
      if (!Array.isArray(data)) throw Error('Unexpected list response.');
      if (!ignore) setRows(data);
    }).catch((error) => {
      if (!ignore) setLoadError(error?.message || 'Could not load records.');
    }).finally(() => {
      if (!ignore) setLoading(false);
    });
    return () => { ignore = true; };
  }, [token, service, params, revision]);

  function reload() {
    setRows([]);
    setRevision((value) => value + 1);
  }
  return { rows, loading, loadError, reload };
}
