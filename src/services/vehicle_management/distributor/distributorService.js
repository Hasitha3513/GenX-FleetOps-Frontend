import { apiFetch, exportExcel } from '../../apiClient';

export const distributorService = {
  list: (t, p) => apiFetch('/api/v1/vehicles/distributors', { token: t, params: p }),
  getById: (t, id) => apiFetch(`/api/v1/vehicles/distributors/${id}`, { token: t }),
  create: (t, b) => apiFetch('/api/v1/vehicles/distributors', { method: 'POST', token: t, body: b }),
  update: (t, id, b) => apiFetch(`/api/v1/vehicles/distributors/${id}`, { method: 'PUT', token: t, body: b }),
  delete: (t, id) => apiFetch(`/api/v1/vehicles/distributors/${id}`, { method: 'DELETE', token: t }),
  exportExcel: (token, params) => exportExcel('/api/v1/vehicles/distributors/export/excel', token, params, 'distributors.xlsx'),
};
