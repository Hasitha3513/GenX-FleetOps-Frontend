import { recordId, useWriteLock } from '../../../components/useWriteLock';
import { accessFlag, useAccessList } from '../useAccessList';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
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
import { userRoleService } from '../../../services/role_permission_system/user_role/userRoleService';
import { appUserService } from '../../../services/role_permission_system/app_user/appUserService';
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
  user_id: '',
  role_id: '',
  company_id: '',
  company_code: '',
  expires_at: '',
  is_active: true,
};

function localExpiry(value) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function UserRolePage() {
  const { token, auth } = useAuth();
  const { saving, locked, begin, finish } = useWriteLock();
  const [companies, setCompanies] = useState([]);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [usernameSearch, setUsernameSearch] = useState('');
  const [companyCodeFilter, setCompanyCodeFilter] = useState('');
  const [roleNameFilter, setRoleNameFilter] = useState('');
  const [sortBy, setSortBy] = useState('assigned_at');
  const [sortDir, setSortDir] = useState('desc');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const companyByCode = useMemo(
    () => Object.fromEntries(companies.map((c) => [String(c.companyCode || ''), c])),
    [companies]
  );

  const loadLookups = async () => {
    const [companyRows, userRows, roleRows] = await Promise.all([
      organizationService.listCompanies(token, { activeOnly: false }),
      appUserService.list(token, {}),
      roleService.list(token, {}),
    ]);
    setCompanies(Array.isArray(companyRows) ? companyRows : []);
    setUsers(Array.isArray(userRows) ? userRows : []);
    setRoles(Array.isArray(roleRows) ? roleRows : []);
  };

  const listParams = useMemo(() => ({
    username_like: usernameSearch || undefined,
    company_code: companyCodeFilter || undefined,
    role_name: roleNameFilter || undefined,
    sortBy: sortBy || undefined,
    sortDir: sortDir || undefined,
  }), [usernameSearch, companyCodeFilter, roleNameFilter, sortBy, sortDir]);
  const { rows, loading, loadError, reload } = useAccessList(token, userRoleService, listParams);

  useEffect(() => {
    let ignore = false;
    (async () => {
      if (!token) return;
      try {
        await loadLookups();
      } catch (e) {
        if (!ignore) setError(e?.message || 'Failed to load dropdown data');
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

  const openEditDialog = async (row) => {
    if (locked.current) return;
    setSuccess('');
    setError('');
    if (!recordId(row?.user_role_id)) return setError('Missing or invalid record ID. Refresh the list.');
    const id = recordId(row.user_role_id);
    if (!('branch_id' in row) || !('department_id' in row)) {
      if (!begin()) return;
      try {
        const detail = await userRoleService.getById(token, id);
        if (recordId(detail?.user_role_id) !== id
            || ['user_id', 'role_id', 'company_id', 'company_code'].some((key) =>
              row[key] != null && String(row[key]) !== String(Object.hasOwn(detail, key) ? detail[key] : row[key]))) {
          throw Error('Cannot verify the selected assignment.');
        }
        row = { ...row, ...detail };
      } catch (e) {
        setError(e?.message || 'Could not load the assignment.');
        return;
      } finally {
        finish();
      }
    }
    if (row.branch_id === undefined || row.department_id === undefined
        || !recordId(row.user_id) || !recordId(row.role_id) || accessFlag(row.is_active) == null) {
      return setError('Cannot verify the assignment scope or status. Reload before editing.');
    }
    setEditingId(id);
    setForm({
      user_id: recordId(row?.user_id),
      role_id: recordId(row?.role_id),
      company_id: recordId(row?.company_id),
      company_code: String(row?.company_code || ''),
      branch_id: row.branch_id,
      department_id: row.department_id,
      originalExpiry: row.expires_at ?? null,
      originalCompany: String(row.company_code ?? ''),
      expires_at: localExpiry(row.expires_at),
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
    setForm(EMPTY_FORM);
    setEditingId('');
  };

  const onFormChange = (key, value) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'company_code') {
        const company = companyByCode[String(value || '')];
        next.company_id = company?.companyId ? String(company.companyId) : '';
      }
      if (key === 'user_id') {
        const user = users.find((u) => recordId(u.user_id) === String(value || ''));
        if (user?.company_code) {
          next.company_code = String(user.company_code);
          const company = companyByCode[String(user.company_code)];
          next.company_id = recordId(company?.companyId);
        }
      }
      return next;
    });
  };

  const onSave = async () => {
    if (editingId && (form.branch_id != null || form.department_id != null) && form.company_code !== form.originalCompany) {
      return setError('A scoped role cannot move to another company. Create a separate assignment.');
    }
    if (form.expires_at && !localExpiry(form.expires_at)) return setError('Enter a valid expiry date.');
    if (!String(form.user_id ?? '').trim() || !String(form.role_id ?? '').trim() || !String(form.company_code ?? '').trim()) {
      setError('User, Role and Company are required');
      return;
    }
    setError('');
    setSuccess('');
    const payload = {
      user_id: form.user_id,
      role_id: form.role_id,
      company_id: form.company_id || null,
      company_code: form.company_code || null,
      branch_id: editingId ? form.branch_id : null,
      department_id: editingId ? form.department_id : null,
      assigned_by: auth?.userId || null,
      expires_at: form.expires_at === localExpiry(form.originalExpiry)
        ? form.originalExpiry ?? null
        : (form.expires_at ? new Date(form.expires_at).toISOString() : null),
      is_active: !!form.is_active,
    };
    if (!token || !begin()) return;
    try {
      if (editingId) {
        await userRoleService.update(token, editingId, payload);
        setSuccess('User role updated');
      } else {
        await userRoleService.create(token, payload);
        setSuccess('User role created');
      }
      resetDialog();
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to save user role');
    } finally {
      finish();
    }
  };

  const onDelete = async (row) => {
    const id = recordId(row?.user_role_id);
    if (!id) return;
    if (locked.current || !window.confirm('Delete this user role?')) return;
    if (!token || !begin()) return;
    setError('');
    setSuccess('');
    try {
      await userRoleService.remove(token, id);
      setSuccess('User role deleted');
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to delete user role');
    } finally {
      finish();
    }
  };

  const companyOptions = companies
    .map((c) => ({ value: String(c.companyCode || ''), label: `${c.companyCode || '-'} - ${c.companyName || '-'}` }))
    .filter((x) => x.value);
  const roleNameOptions = Array.from(new Set(roles.map((r) => String(r.role_name || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }}>
        <Typography component="h1" variant="h5" fontWeight={700}>User Roles</Typography>
        <Button variant="contained" disabled={saving || loading || !!loadError} onClick={openAddDialog}>Add User Role</Button>
      </Stack>

      {loadError && <Alert severity="warning" action={<Button onClick={reload}>Retry loading</Button>}>{loadError}</Alert>}
      {!dialogOpen && error ? <Alert severity="error">{error}</Alert> : null}
      {success ? <Alert severity="success">{success}</Alert> : null}

      <Paper sx={{ p: 2 }}>
        <Stack sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))' }}>
          <TextField
            size="small"
            label="Username Search"
            value={usernameSearch}
            onChange={(e) => setUsernameSearch(e.target.value)}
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
            label="Role Type"
            value={roleNameFilter}
            onChange={(e) => setRoleNameFilter(e.target.value)}
          >
            <MenuItem value="">All Roles</MenuItem>
            {roleNameOptions.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
          </TextField>
          <TextField
            select
            size="small"
            label="Sort By"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <MenuItem value="assigned_at">Assigned At</MenuItem>
            <MenuItem value="username">Username</MenuItem>
            <MenuItem value="role_name">Role Name</MenuItem>
            <MenuItem value="company_name">Company</MenuItem>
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

      <TableContainer tabIndex={0} role="region" aria-label="User Roles records" component={Paper}>
        <Table size="small" aria-label="User Roles">
          <TableHead>
            <TableRow>
              <TableCell>Username</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Company</TableCell>
              <TableCell>Assigned By</TableCell>
              <TableCell>Assigned At</TableCell>
              <TableCell>Expires At</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.user_role_id}>
                <TableCell>{fmt(row.username)}</TableCell>
                <TableCell>{fmt(row.email)}</TableCell>
                <TableCell>{fmt(row.role_name)}</TableCell>
                <TableCell>{fmt(row.company_name)}</TableCell>
                <TableCell>{fmt(row.assigned_by_name)}</TableCell>
                <TableCell>{fmtDateTime(row.assigned_at)}</TableCell>
                <TableCell>{fmtDateTime(row.expires_at)}</TableCell>
                <TableCell>
                  <Chip size="small" label={accessFlag(row.is_active) ? 'Active' : 'Inactive'} color={accessFlag(row.is_active) ? 'success' : 'default'} />
                </TableCell>
                <TableCell align="right">
                  <IconButton aria-label="Edit" disabled={saving || !recordId(row?.user_role_id)} size="small" color="primary" onClick={() => openEditDialog(row)}><EditRoundedIcon fontSize="small" /></IconButton>
                  <IconButton aria-label="Delete" disabled={saving || !recordId(row?.user_role_id)} size="small" color="error" onClick={() => onDelete(row)}><DeleteRoundedIcon fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !loadError && rows.length === 0 ? (
              <TableRow><TableCell colSpan={9} align="center">No user roles found</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit User Role' : 'Add User Role'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Autocomplete disabled={saving}
              options={users}
              value={users.find((u) => String(u.user_id) === String(form.user_id)) || null}
              onChange={(_, next) => onFormChange('user_id', recordId(next?.user_id))}
              getOptionLabel={(u) => u ? `${u.username || '-'} (${u.company_code || '-'})` : ''}
              renderInput={(params) => <TextField {...params} label="User" size="small" />}
              isOptionEqualToValue={(a, b) => recordId(a?.user_id) === recordId(b?.user_id)}
            />
            <Autocomplete disabled={saving}
              options={roles}
              value={roles.find((r) => String(r.role_id) === String(form.role_id)) || null}
              onChange={(_, next) => onFormChange('role_id', recordId(next?.role_id))}
              getOptionLabel={(r) => r ? `${r.role_name || '-'} (${r.role_code || '-'})` : ''}
              renderInput={(params) => <TextField {...params} label="Role Type" size="small" />}
              isOptionEqualToValue={(a, b) => recordId(a?.role_id) === recordId(b?.role_id)}
            />
            <TextField disabled={saving}
              select
              label="Company"
              size="small"
              value={form.company_code}
              onChange={(e) => onFormChange('company_code', e.target.value)}
            >
              {companyOptions.map((x) => <MenuItem key={x.value} value={x.value}>{x.label}</MenuItem>)}
            </TextField>
            <TextField disabled={saving}
              label="Expires At"
              size="small"
              type="datetime-local"
              value={form.expires_at}
              onChange={(e) => onFormChange('expires_at', e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
            <TextField disabled={saving}
              select
              label="Status"
              size="small"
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
