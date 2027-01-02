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
import { userPermissionService } from '../../../services/role_permission_system/user_permission/userPermissionService';
import { appUserService } from '../../../services/role_permission_system/app_user/appUserService';
import { permissionService } from '../../../services/role_permission_system/permission/permissionService';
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
  permission_id: '',
  grant_type: 'GRANT',
};

export default function UserPermissionPage() {
  const { token, auth } = useAuth();
  const { saving, locked, begin, finish } = useWriteLock();
  const [users, setUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [usernameSearch, setUsernameSearch] = useState('');
  const [companyCodeFilter, setCompanyCodeFilter] = useState('');
  const [permissionCodeSearch, setPermissionCodeSearch] = useState('');
  const [grantTypeFilter, setGrantTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('assigned_at');
  const [sortDir, setSortDir] = useState('desc');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const userOptions = useMemo(
    () => users
      .map((u) => ({
        value: recordId(u.user_id),
        label: `${u.username || '-'} (${u.company_code || '-'})`,
      }))
      .filter((x) => x.value),
    [users]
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

  const companyOptions = useMemo(
    () => companies
      .map((c) => ({ value: String(c.companyCode || ''), label: `${c.companyCode || '-'} - ${c.companyName || '-'}` }))
      .filter((x) => x.value),
    [companies]
  );

  const loadLookups = async () => {
    const [userRows, permissionRows, companyRows] = await Promise.all([
      appUserService.list(token, {}),
      permissionService.list(token, { sortBy: 'permission_code', sortDir: 'asc' }),
      organizationService.listCompanies(token, { activeOnly: false }),
    ]);
    setUsers(Array.isArray(userRows) ? userRows : []);
    setPermissions(Array.isArray(permissionRows) ? permissionRows : []);
    setCompanies(Array.isArray(companyRows) ? companyRows : []);
  };

  const listParams = useMemo(() => ({
    username_like: usernameSearch || undefined,
    company_code: companyCodeFilter || undefined,
    permission_code_like: permissionCodeSearch || undefined,
    grant_type: grantTypeFilter || undefined,
    sortBy: sortBy || undefined,
    sortDir: sortDir || undefined,
  }), [usernameSearch, companyCodeFilter, permissionCodeSearch, grantTypeFilter, sortBy, sortDir]);
  const { rows, loading, loadError, reload } = useAccessList(token, userPermissionService, listParams);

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

  const openEditDialog = (row) => {
    if (locked.current) return;
    setSuccess('');
    setError('');
    if (!recordId(row?.user_permission_id)) return setError('Missing or invalid record ID. Refresh the list.');
    setEditingId(recordId(row?.user_permission_id));
    setForm({
      user_id: recordId(row?.user_id),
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
    setEditingId('');
    setForm(EMPTY_FORM);
  };

  const onSave = async () => {
    if (!['GRANT', 'DENY'].includes(form.grant_type)) return setError('Choose a grant type.');
    if (!String(form.user_id ?? '').trim() || !String(form.permission_id ?? '').trim()) {
      setError('User and Permission are required');
      return;
    }
    setError('');
    setSuccess('');
    const payload = {
      user_id: form.user_id,
      permission_id: form.permission_id,
      grant_type: form.grant_type,
      assigned_by: auth?.userId || null,
    };
    if (!token || !begin()) return;
    try {
      if (editingId) {
        await userPermissionService.update(token, editingId, payload);
        setSuccess('User permission updated');
      } else {
        await userPermissionService.create(token, payload);
        setSuccess('User permission created');
      }
      resetDialog();
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to save user permission');
    } finally {
      finish();
    }
  };

  const onDelete = async (row) => {
    const id = recordId(row?.user_permission_id);
    if (!id) return;
    if (locked.current || !window.confirm('Delete this user permission?')) return;
    if (!token || !begin()) return;
    setError('');
    setSuccess('');
    try {
      await userPermissionService.remove(token, id);
      setSuccess('User permission deleted');
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to delete user permission');
    } finally {
      finish();
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }}>
        <Typography component="h1" variant="h5" fontWeight={700}>User Permissions</Typography>
        <Button variant="contained" disabled={saving || loading || !!loadError} onClick={openAddDialog}>Add User Permission</Button>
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
            size="small"
            label="Permission Code Search"
            value={permissionCodeSearch}
            onChange={(e) => setPermissionCodeSearch(e.target.value)}
          />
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
            <MenuItem value="assigned_at">Assigned At</MenuItem>
            <MenuItem value="username">Username</MenuItem>
            <MenuItem value="permission_code">Permission Code</MenuItem>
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

      <TableContainer tabIndex={0} role="region" aria-label="User Permissions records" component={Paper}>
        <Table size="small" aria-label="User Permissions">
          <TableHead>
            <TableRow>
              <TableCell>Username</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Company</TableCell>
              <TableCell>Permission Code</TableCell>
              <TableCell>Module</TableCell>
              <TableCell>Grant Type</TableCell>
              <TableCell>Assigned By</TableCell>
              <TableCell>Assigned At</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.user_permission_id}>
                <TableCell>{fmt(row.username)}</TableCell>
                <TableCell>{fmt(row.email)}</TableCell>
                <TableCell>{fmt(row.company_code)}</TableCell>
                <TableCell>{fmt(row.permission_code)}</TableCell>
                <TableCell>{fmt(row.module_name)}</TableCell>
                <TableCell>{fmt(row.grant_type)}</TableCell>
                <TableCell>{fmt(row.assigned_by_name)}</TableCell>
                <TableCell>{fmtDateTime(row.assigned_at)}</TableCell>
                <TableCell align="right">
                  <IconButton aria-label="Edit" disabled={saving || !recordId(row?.user_permission_id)} size="small" color="primary" onClick={() => openEditDialog(row)}><EditRoundedIcon fontSize="small" /></IconButton>
                  <IconButton aria-label="Delete" disabled={saving || !recordId(row?.user_permission_id)} size="small" color="error" onClick={() => onDelete(row)}><DeleteRoundedIcon fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !loadError && rows.length === 0 ? (
              <TableRow><TableCell colSpan={9} align="center">No user permissions found</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit User Permission' : 'Add User Permission'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Autocomplete disabled={saving}
              options={userOptions}
              value={userOptions.find((u) => String(u.value) === String(form.user_id)) || null}
              onChange={(_, next) => setForm((p) => ({ ...p, user_id: next?.value || '' }))}
              getOptionLabel={(o) => o?.label || ''}
              renderInput={(params) => <TextField {...params} size="small" label="User" />}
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
          <Button disabled={saving} variant="contained" onClick={onSave}>{editingId ? 'Update' : 'Save'}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
