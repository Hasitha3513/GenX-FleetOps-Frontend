import { recordId, useWriteLock } from '../../../components/useWriteLock';
import { accessFlag, useAccessList } from '../useAccessList';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import { roleService } from '../../../services/role_permission_system/role/roleService';
import { organizationService } from '../../../services/organizationService';
import { useAuth } from '../../../app/AuthContext';

const fmt = (v) => (v == null || v === '' ? '-' : String(v));
const fmtDateTime = (v) => {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString();
};

const EMPTY_FORM = {
  company_id: '',
  company_code: '',
  role_code: '',
  role_name: '',
  description: '',
  is_system: false,
  is_active: true,
};

export default function RolePage() {
  const { token } = useAuth();
  const { saving, locked, begin, finish } = useWriteLock();
  const [companies, setCompanies] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [roleNameSearch, setRoleNameSearch] = useState('');
  const [companyCodeFilter, setCompanyCodeFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const companyByCode = useMemo(
    () => Object.fromEntries(companies.map((c) => [String(c.companyCode || ''), c])),
    [companies]
  );

  const loadCompanies = async () => {
    const data = await organizationService.listCompanies(token, { activeOnly: false });
    setCompanies(Array.isArray(data) ? data : []);
  };

  const listParams = useMemo(() => ({
    role_name_like: roleNameSearch || undefined,
    company_code: companyCodeFilter || undefined,
    sortBy: sortBy || undefined,
    sortDir: sortDir || undefined,
  }), [roleNameSearch, companyCodeFilter, sortBy, sortDir]);
  const { rows, loading, loadError, reload } = useAccessList(token, roleService, listParams);

  useEffect(() => {
    let ignore = false;
    (async () => {
      if (!token) return;
      try {
        await loadCompanies();
      } catch (e) {
        if (!ignore) setError(e?.message || 'Failed to load companies');
      }
    })();
    return () => { ignore = true; };
  }, [token]);

  const openAddDialog = () => {
    if (locked.current) return;
    setError('');
    setSuccess('');
    setEditingId('');
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEditDialog = (row) => {
    if (locked.current) return;
    setSuccess('');
    setError('');
    if (!recordId(row?.role_id)) return setError('Missing or invalid record ID. Refresh the list.');
    setEditingId(recordId(row?.role_id));
    setForm({
      company_id: recordId(row?.company_id),
      company_code: String(row?.company_code || ''),
      role_code: String(row?.role_code || ''),
      role_name: String(row?.role_name || ''),
      description: String(row?.description || ''),
      is_system: accessFlag(row?.is_system) ?? false,
      is_active: accessFlag(row?.is_active) ?? true,
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (!locked.current) resetDialog();
  };

  const resetDialog = () => {
    setError('');
    setDialogOpen(false);
    setEditingId('');
    setForm(EMPTY_FORM);
  };

  const onFormChange = (key, value) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'company_code') {
        const company = companyByCode[String(value || '')];
        next.company_id = company?.companyId ? String(company.companyId) : '';
      }
      return next;
    });
  };

  const onSave = async () => {
    if (!String(form.company_code ?? '').trim() || !String(form.role_code ?? '').trim() || !String(form.role_name ?? '').trim()) {
      setError('Company, Role Code and Role Name are required');
      return;
    }
    setError('');
    setSuccess('');
    const payload = {
      company_id: form.company_id || null,
      company_code: form.company_code || null,
      role_code: form.role_code || null,
      role_name: form.role_name || null,
      description: form.description || null,
      is_system: !!form.is_system,
      is_active: !!form.is_active,
    };
    if (!token || !begin()) return;
    try {
      if (editingId) {
        await roleService.update(token, editingId, payload);
        setSuccess('Role updated');
      } else {
        await roleService.create(token, payload);
        setSuccess('Role created');
      }
      resetDialog();
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to save role');
    } finally {
      finish();
    }
  };

  const onDelete = async (row) => {
    const id = recordId(row?.role_id);
    if (!id) return;
    if (locked.current || !window.confirm('Delete this role?')) return;
    if (!token || !begin()) return;
    setError('');
    setSuccess('');
    try {
      await roleService.remove(token, id);
      setSuccess('Role deleted');
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to delete role');
    } finally {
      finish();
    }
  };

  const companyOptions = companies
    .map((c) => ({ value: String(c.companyCode || ''), label: `${c.companyCode || '-'} - ${c.companyName || '-'}` }))
    .filter((x) => x.value);

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }}>
        <Typography component="h1" variant="h5" fontWeight={700}>Roles</Typography>
        <Button variant="contained" disabled={saving || loading || !!loadError} onClick={openAddDialog}>Add Role</Button>
      </Stack>

      {loadError && <Alert severity="warning" action={<Button onClick={reload}>Retry loading</Button>}>{loadError}</Alert>}
      {!dialogOpen && error ? <Alert severity="error">{error}</Alert> : null}
      {success ? <Alert severity="success">{success}</Alert> : null}

      <Paper sx={{ p: 2 }}>
        <Stack sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))' }}>
          <TextField
            size="small"
            label="Role Name Search"
            value={roleNameSearch}
            onChange={(e) => setRoleNameSearch(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Company"
            value={companyCodeFilter}
            onChange={(e) => setCompanyCodeFilter(e.target.value)}
          >
            <MenuItem value="">All Companies</MenuItem>
            {companyOptions.map((x) => <MenuItem key={x.value} value={x.value}>{x.label}</MenuItem>)}
          </TextField>
          <TextField
            select
            size="small"
            label="Sort By"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <MenuItem value="created_at">Created At</MenuItem>
            <MenuItem value="role_name">Role Name</MenuItem>
            <MenuItem value="role_code">Role Code</MenuItem>
            <MenuItem value="company_code">Company</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Sort Dir"
            value={sortDir}
            onChange={(e) => setSortDir(e.target.value)}
          >
            <MenuItem value="asc">ASC</MenuItem>
            <MenuItem value="desc">DESC</MenuItem>
          </TextField>
        </Stack>
      </Paper>

      <TableContainer tabIndex={0} role="region" aria-label="Roles records" component={Paper}>
        <Table size="small" aria-label="Roles">
          <TableHead>
            <TableRow>
              <TableCell>Role Code</TableCell>
              <TableCell>Role Name</TableCell>
              <TableCell>Company</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>System</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Created At</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.role_id}>
                <TableCell>{fmt(row.role_code)}</TableCell>
                <TableCell>{fmt(row.role_name)}</TableCell>
                <TableCell>{fmt(row.company_code)}</TableCell>
                <TableCell>{fmt(row.description)}</TableCell>
                <TableCell><Chip size="small" label={accessFlag(row.is_system) ? 'Yes' : 'No'} color={accessFlag(row.is_system) ? 'info' : 'default'} /></TableCell>
                <TableCell><Chip size="small" label={accessFlag(row.is_active) ? 'Active' : 'Inactive'} color={accessFlag(row.is_active) ? 'success' : 'default'} /></TableCell>
                <TableCell>{fmtDateTime(row.created_at)}</TableCell>
                <TableCell align="right">
                  <IconButton aria-label="Edit" disabled={saving || !recordId(row?.role_id)} size="small" color="primary" onClick={() => openEditDialog(row)}><EditRoundedIcon fontSize="small" /></IconButton>
                  <IconButton aria-label="Delete" disabled={saving || !recordId(row?.role_id)} size="small" color="error" onClick={() => onDelete(row)}><DeleteRoundedIcon fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !loadError && rows.length === 0 ? (
              <TableRow><TableCell colSpan={8} align="center">No roles found</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit Role' : 'Add Role'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField disabled={saving}
              select
              size="small"
              label="Company"
              value={form.company_code}
              onChange={(e) => onFormChange('company_code', e.target.value)}
            >
              {companyOptions.map((x) => <MenuItem key={x.value} value={x.value}>{x.label}</MenuItem>)}
            </TextField>
            <TextField disabled={saving} size="small" label="Role Code" value={form.role_code} onChange={(e) => onFormChange('role_code', e.target.value)} />
            <TextField disabled={saving} size="small" label="Role Name" value={form.role_name} onChange={(e) => onFormChange('role_name', e.target.value)} />
            <TextField disabled={saving} size="small" label="Description" value={form.description} onChange={(e) => onFormChange('description', e.target.value)} multiline minRows={2} />
            <TextField disabled={saving}
              select
              size="small"
              label="System Role"
              value={form.is_system ? 'true' : 'false'}
              onChange={(e) => onFormChange('is_system', e.target.value === 'true')}
            >
              <MenuItem value="false">No</MenuItem>
              <MenuItem value="true">Yes</MenuItem>
            </TextField>
            <TextField disabled={saving}
              select
              size="small"
              label="Status"
              value={form.is_active ? 'true' : 'false'}
              onChange={(e) => onFormChange('is_active', e.target.value === 'true')}
            >
              <MenuItem value="true">Active</MenuItem>
              <MenuItem value="false">Inactive</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={closeDialog}>Cancel</Button>
          <Button disabled={saving} variant="contained" onClick={onSave}>{editingId ? 'Update' : 'Save'}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
