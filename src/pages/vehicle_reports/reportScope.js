import { useEffect, useMemo, useState } from 'react';
import { organizationService } from '../../services/organizationService';
import { companyIdOf, matchingCompany, readReportRows, matchesScope } from './reportRows';

const scopeError = 'Could not verify the company for this report. Check your session and reload.';

export function useReportCompany(token, auth, includeHeader = false) {
  const [lookup, setLookup] = useState(null);
  const id = companyIdOf(auth);
  const code = String(auth?.companyCode ?? '').trim();
  useEffect(() => {
    if (!token || (id ? !includeHeader : !code)) return;
    let active = true;
    const companies = (session, page) =>
      organizationService.listCompanies(session, { activeOnly: false, companyCode_like: code, ...page });
    readReportRows(companies, token)
      .then(({ rows, partial }) => {
        const company = partial ? undefined : matchingCompany(rows, id, code);
        if (active) setLookup({ token, code, id, company });
      })
      .catch(() => {
        if (active) setLookup({ token, code, id });
      });
    return () => {
      active = false;
    };
  }, [token, id, code, includeHeader]);

  const resolved = lookup?.token === token && lookup?.code === code && lookup?.id === id;
  if (id) return { companyId: id, company: resolved ? lookup.company : undefined };
  if (!code) return auth?.superAdmin === true ? { companyId: '' } : { companyId: null, error: scopeError };
  if (!resolved) return { companyId: null };
  const companyId = companyIdOf(lookup.company);
  return companyId ? { companyId, company: lookup.company } : { companyId: null, error: scopeError };
}

// Older license and insurance rows can omit company fields. Always scope the request first.
export function useDocumentReport(token, auth, list) {
  const { companyId, company, error } = useReportCompany(token, auth, true);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const code = auth?.companyCode || company?.companyCode || company?.company_code;
  useEffect(() => {
    if (!token || companyId === null) return;
    let active = true;
    const request = { token, companyId, attempt };
    const fetchPage = (session, params) => list(session, params, attempt > 0);
    readReportRows(fetchPage, token, companyId)
      .then((data) => {
        if (active) setResult({ ...request, ...data });
      })
      .catch(() => {
        if (active) setResult({ ...request, error: 'Could not load the report.' });
      });
    return () => {
      active = false;
    };
  }, [token, companyId, list, attempt]);

  const current = result?.token === token && result?.companyId === companyId && result?.attempt === attempt;
  const rows = useMemo(
    () => (current && result.rows ? result.rows.filter((row) => matchesScope(row, companyId, code)) : []),
    [current, result, companyId, code],
  );
  return {
    company,
    rows,
    loading: !error && !current,
    error: error || (current && result.error),
    partial: current && result.partial,
    retry: error ? undefined : () => setAttempt((n) => n + 1),
  };
}
