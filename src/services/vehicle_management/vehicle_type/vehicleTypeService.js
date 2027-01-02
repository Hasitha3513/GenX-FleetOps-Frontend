import { apiFetch, exportExcel } from '../../apiClient';

export const vehicleTypeService = {
  // Vehicle type list is heavily filter-driven in UI; bypass short-term cache to avoid stale filter results.
  list: (t, p) => apiFetch('/api/v1/vehicles/types', { token: t, params: p, skipCache: true }),
  getById: (t, id) => apiFetch(`/api/v1/vehicles/types/${id}`, { token: t }),
  create: (t, b) => apiFetch('/api/v1/vehicles/types', { method: 'POST', token: t, body: b }),
  update: (t, id, b) => apiFetch(`/api/v1/vehicles/types/${id}`, { method: 'PUT', token: t, body: b }),
  delete: (t, id) => apiFetch(`/api/v1/vehicles/types/${id}`, { method: 'DELETE', token: t }),
  exportExcel: (token, params) => exportExcel('/api/v1/vehicles/types/export/excel', token, params, 'vehicle-types.xlsx'),
};
