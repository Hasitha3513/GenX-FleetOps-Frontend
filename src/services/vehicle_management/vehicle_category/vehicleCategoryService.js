import { apiFetch, exportExcel } from '../../apiClient';

export const vehicleCategoryService = {
  list: (t, p) => apiFetch('/api/v1/vehicles/categories', { token: t, params: p }),
  getById: (t, id) => apiFetch(`/api/v1/vehicles/categories/${id}`, { token: t }),
  create: (t, b) => apiFetch('/api/v1/vehicles/categories', { method: 'POST', token: t, body: b }),
  update: (t, id, b) => apiFetch(`/api/v1/vehicles/categories/${id}`, { method: 'PUT', token: t, body: b }),
  delete: (t, id) => apiFetch(`/api/v1/vehicles/categories/${id}`, { method: 'DELETE', token: t }),
  exportExcel: (token, params) => exportExcel('/api/v1/vehicles/categories/export/excel', token, params, 'vehicle-categories.xlsx'),
};
