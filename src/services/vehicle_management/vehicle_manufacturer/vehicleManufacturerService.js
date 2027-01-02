import { apiFetch, exportExcel } from '../../apiClient';

export const vehicleManufacturerService = {
  list: (t, p) => apiFetch('/api/v1/vehicles/manufacturers', { token: t, params: p, skipCache: true }),
  getById: (t, id) => apiFetch(`/api/v1/vehicles/manufacturers/${id}`, { token: t }),
  create: (t, b) => apiFetch('/api/v1/vehicles/manufacturers', { method: 'POST', token: t, body: b }),
  update: (t, id, b) => apiFetch(`/api/v1/vehicles/manufacturers/${id}`, { method: 'PUT', token: t, body: b }),
  delete: (t, id) => apiFetch(`/api/v1/vehicles/manufacturers/${id}`, { method: 'DELETE', token: t }),
  exportExcel: (token, params) => exportExcel('/api/v1/vehicles/manufacturers/export/excel', token, params, 'vehicle-manufacturers.xlsx'),
};
