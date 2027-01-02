export const companyIdOf = (row) => String(row?.companyId ?? row?.company_id ?? '').trim();
const normalize = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

export function matchingCompany(rows, id, code) {
  const matches = rows.filter((row) =>
    id
      ? companyIdOf(row) === id
      : normalize(code) && normalize(row?.companyCode ?? row?.company_code) === normalize(code),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function matchesScope(row, id, code) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
  if (!id) return true;
  const rowId = companyIdOf(row);
  const rowCode = normalize(row.companyCode ?? row.company_code);
  if (rowId && rowId !== id) return false;
  if (rowCode && normalize(code)) return rowCode === normalize(code);
  return !!rowId || !rowCode;
}

function reportBatch(result) {
  const batch = Array.isArray(result) ? result : (result?.content ?? result?.items ?? result?.data);
  if (!Array.isArray(batch)) throw Error('Invalid list');
  if (batch.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw Error('Invalid report row');
  }
  return batch;
}

// These endpoints supply a single complete data set for the summary and print totals.
export function summaryRows(result, id, code) {
  const rows = reportBatch(result);
  if (
    result.last === false ||
    result.totalPages > 1 ||
    result.number > 0 ||
    result.totalElements > rows.length
  ) {
    throw Error('Incomplete report. Narrow the filters and try again.');
  }
  return rows.filter((row) => matchesScope(row, id, code));
}

export async function readReportRows(list, token, companyId) {
  const params = companyId ? { companyId } : {};
  const rows = [];
  let totalPages = 0;
  let totalElements = 0;
  // Follow only confirmed zero-based pages. Bound requests if the server ignores pagination.
  for (let page = 0; page < 10; page++) {
    const result = await list(token, page ? { ...params, page } : params);
    const batch = reportBatch(result);
    if ((page || result.number != null) && result.number !== page) break;
    totalPages = Math.max(totalPages, Number(result.totalPages) || 0);
    totalElements = Math.max(totalElements, Number(result.totalElements) || 0);
    for (const row of batch) rows.push(row);
    const more = result.last === false || totalPages > page + 1 || totalElements > rows.length;
    if (!more) return { rows, partial: false };
    if (result.number !== page || !batch.length || result.last === true) break;
  }
  return { rows, partial: true };
}
