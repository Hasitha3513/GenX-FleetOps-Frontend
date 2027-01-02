import { recordId, useWriteLock } from '../../../components/useWriteLock';
import { useAccessList } from '../useAccessList';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Button,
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
import { rolePermissionService } from '../../../services/role_permission_system/role_permission/rolePermissionService';
import { roleService } from '../../../services/role_permission_system/role/roleService';
import { permissionService } from '../../../services/role_permission_system/permission/permissionService';
import { useAuth } from '../../../app/AuthContext';

const fmt = (v) => (v == null || v === '' ? '-' : String(v));
const EMPTY_FORM = {
  role_id: '',
  permission_id: '',
  grant_type: 'GRANT',
};

export default function RolePermissionPage() {
  const { token } = useAuth();
  const { saving, locked, begin, finish } = useWriteLock();
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [roleNameSearch, setRoleNameSearch] = useState('');
  const [permissionCodeSearch, setPermissionCodeSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [grantTypeFilter, setGrantTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('role_name');
  const [sortDir, setSortDir] = useState('asc');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingKey, setEditingKey] = useState({ role_id: '', permission_id: '' });
  const [form, setForm] = useState(EMPTY_FORM);

  const roleOptions = useMemo(
    () => roles
      .map((r) => ({
        value: recordId(r.role_id),
        label: `${r.role_name || '-'} (${r.role_code || '-'}) - ${r.company_code || '-'}`,
      }))
      .filter((x) => x.value),
    [roles]
  );

  const permissionOptions = useMemo(
    () => permissions
      .map((p) => ({
        value: recordId(p.permission_id),
        label: `${p.permission_code || '-'} (${p.module_name || '-'})`,
      }))
      .filter((x) => x.value),
    [permissions]
  );

  const loadLookups = async () => {
    const [roleRows, permissionRows] = await Promise.all([
      roleService.list(token, { sortBy: 'role_name', sortDir: 'asc' }),
      permissionService.list(token, { sortBy: 'permission_code', sortDir: 'asc' }),
    ]);
    setRoles(Array.isArray(roleRows) ? roleRows : []);
    setPermissions(Array.isArray(permissionRows) ? permissionRows : []);
  };

  const listParams = useMemo(() => ({
    role_name_like: roleNameSearch || undefined,
    permission_code_like: permissionCodeSearch || undefined,
    module_name: moduleFilter || undefined,
    grant_type: grantTypeFilter || undefined,
    sortBy: sortBy || undefined,
    sortDir: sortDir || undefined,
  }), [roleNameSearch, permissionCodeSearch, moduleFilter, grantTypeFilter, sortBy, sortDir]);
  const { rows, loading, loadError, reload } = useAccessList(token, rolePermissionService, listParams);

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
    setEditingKey({ role_id: '', permission_id: '' });
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEditDialog = (row) => {
    if (locked.current) return;
    setSuccess('');
    setError('');
    if (!recordId(row?.role_id) || !recordId(row?.permission_id)) return setError('Missing or invalid record ID. Refresh the list.');
    setEditingKey({ role_id: recordId(row?.role_id), permission_id: recordId(row?.permission_id) });
    setForm({
      role_id: recordId(row?.role_id),
      permission_id: recordId(row?.permission_id),
      grant_type: String(row?.grant_type || ''),
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (!locked.current) resetDialog();
  };

  const resetDialog = () => {
    setError('');
    setDialogOpen(false);
    setEditingKey({ role_id: '', permission_id: '' });
    setForm(EMPTY_FORM);
  };

  const onSave = async () => {
    if (!['GRANT', 'DENY'].includes(form.grant_type)) return setError('Choose a grant type.');
    if (!String(form.role_id ?? '').trim() || !String(form.permission_id ?? '').trim()) {
      setError('Role and Permission are required');
      return;
    }
    setError('');
    setSuccess('');
    const payload = {
      role_id: form.role_id,
      permission_id: form.permission_id,
      grant_type: form.grant_type,
    };
    if (!token || !begin()) return;
    try {
      if (editingKey.role_id && editingKey.permission_id) {
        await rolePermissionService.update(token, editingKey.role_id, editingKey.permission_id, payload);
        setSuccess('Role permission updated');
      } else {
        await rolePermissionService.create(token, payload);
        setSuccess('Role permission created');
      }
      resetDialog();
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to save role permission');
    } finally {
      finish();
    }
  };

  const onDelete = async (row) => {
    const roleId = recordId(row?.role_id);
    const permissionId = recordId(row?.permission_id);
    if (!roleId || !permissionId) return;
    if (locked.current || !window.confirm('Delete this role permission?')) return;
    if (!token || !begin()) return;
    setError('');
    setSuccess('');
    try {
      await rolePermissionService.remove(token, roleId, permissionId);
      setSuccess('Role permission deleted');
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to delete role permission');
    } finally {
      finish();
    }
  };

  const moduleOptions = Array.from(new Set(rows.map((r) => String(r.module_name || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }}>
        <Typography component="h1" variant="h5" fontWeight={700}>Role Permissions</Typography>
        <Button variant="contained" disabled={saving || loading || !!loadError} onClick={openAddDialog}>Add Role Permission</Button>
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
            size="small"
            label="Permission Code Search"
            value={permissionCodeSearch}
            onChange={(e) => setPermissionCodeSearch(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
          >
            <MenuItem value="">All Modules</MenuItem>
            {moduleOptions.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
          </TextField>
          <TextField
            select
            size="small"
            label="Grant Type"
            value={grantTypeFilter}
            onChange={(e) => setGrantTypeFilter(e.target.value)}
          >
            <MenuItem value="">All</MenuItem>
            <MenuItem value="GRANT">GRANT</MenuItem>
            <MenuItem value="DENY">DENY</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Sort By"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <MenuItem value="role_name">Role Name</MenuItem>
            <MenuItem value="permission_code">Permission Code</MenuItem>
            <MenuItem value="module_name">Module</MenuItem>
            <MenuItem value="grant_type">Grant Type</MenuItem>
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

      <TableContainer tabIndex={0} role="region" aria-label="Role Permissions records" component={Paper}>
        <Table size="small" aria-label="Role Permissions">
          <TableHead>
            <TableRow>
              <TableCell>Role</TableCell>
              <TableCell>Company</TableCell>
              <TableCell>Permission Code</TableCell>
              <TableCell>Module</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Grant Type</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={`${row.role_id}-${row.permission_id}`}>
                <TableCell>{fmt(row.role_name)}</TableCell>
                <TableCell>{fmt(row.role_company_code)}</TableCell>
                <TableCell>{fmt(row.permission_code)}</TableCell>
                <TableCell>{fmt(row.module_name)}</TableCell>
                <TableCell>{fmt(row.permission_description)}</TableCell>
                <TableCell>{fmt(row.grant_type)}</TableCell>
                <TableCell align="right">
                  <IconButton aria-label="Edit" disabled={saving || !recordId(row?.role_id) || !recordId(row?.permission_id)} size="small" color="primary" onClick={() => openEditDialog(row)}><EditRoundedIcon fontSize="small" /></IconButton>
                  <IconButton aria-label="Delete" disabled={saving || !recordId(row?.role_id) || !recordId(row?.permission_id)} size="small" color="error" onClick={() => onDelete(row)}><DeleteRoundedIcon fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !loadError && rows.length === 0 ? (
              <TableRow><TableCell colSpan={7} align="center">No role permissions found</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{editingKey.role_id && editingKey.permission_id ? 'Edit Role Permission' : 'Add Role Permission'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Autocomplete disabled={saving}
              options={roleOptions}
              value={roleOptions.find((r) => String(r.value) === String(form.role_id)) || null}
              onChange={(_, next) => setForm((p) => ({ ...p, role_id: next?.value || '' }))}
              getOptionLabel={(o) => o?.label || ''}
              renderInput={(params) => <TextField {...params} size="small" label="Role" />}
              isOptionEqualToValue={(a, b) => String(a?.value || '') === String(b?.value || '')}
            />
            <Autocomplete disabled={saving}
              options={permissionOptions}
              value={permissionOptions.find((p) => String(p.value) === String(form.permission_id)) || null}
              onChange={(_, next) => setForm((p) => ({ ...p, permission_id: next?.value || '' }))}
              getOptionLabel={(o) => o?.label || ''}
              renderInput={(params) => <TextField {...params} size="small" label="Permission" />}
              isOptionEqualToValue={(a, b) => String(a?.value || '') === String(b?.value || '')}
            />
            <TextField disabled={saving}
              select
              size="small"
              label="Grant Type"
              value={form.grant_type}
              onChange={(e) => setForm((p) => ({ ...p, grant_type: e.target.value }))}
            >
              <MenuItem value="GRANT">GRANT</MenuItem>
              <MenuItem value="DENY">DENY</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={closeDialog}>Cancel</Button>
          <Button disabled={saving} variant="contained" onClick={onSave}>{editingKey.role_id && editingKey.permission_id ? 'Update' : 'Save'}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
