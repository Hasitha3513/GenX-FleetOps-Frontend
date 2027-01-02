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
import { permissionService } from '../../../services/role_permission_system/permission/permissionService';
import { systemModuleService } from '../../../services/role_permission_system/system_module/systemModuleService';
import { useAuth } from '../../../app/AuthContext';

const fmt = (v) => (v == null || v === '' ? '-' : String(v));
const EMPTY_FORM = {
  permission_code: '',
  module_id: '',
  description: '',
  is_active: true,
};

export default function PermissionPage() {
  const { token } = useAuth();
  const { saving, locked, begin, finish } = useWriteLock();
  const [modules, setModules] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [permissionSearch, setPermissionSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('permission_code');
  const [sortDir, setSortDir] = useState('asc');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  const moduleOptions = useMemo(
    () => modules.map((m) => ({ value: recordId(m.module_id), label: `${m.module_name || '-'} (${m.module_code || '-'})` })).filter((x) => x.value),
    [modules]
  );

  const loadLookups = async () => {
    const moduleRows = await systemModuleService.list(token, { sortBy: 'display_order', sortDir: 'asc' });
    setModules(Array.isArray(moduleRows) ? moduleRows : []);
  };

  const listParams = useMemo(() => ({
    permission_code_like: permissionSearch || undefined,
    module_name: moduleFilter || undefined,
    is_active: statusFilter || undefined,
    sortBy: sortBy || undefined,
    sortDir: sortDir || undefined,
  }), [permissionSearch, moduleFilter, statusFilter, sortBy, sortDir]);
  const { rows, loading, loadError, reload } = useAccessList(token, permissionService, listParams);

  useEffect(() => {
    let ignore = false;
    (async () => {
      if (!token) return;
      try {
        await loadLookups();
      } catch (e) {
        if (!ignore) setError(e?.message || 'Failed to load module list');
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
    if (!recordId(row?.permission_id)) return setError('Missing or invalid record ID. Refresh the list.');
    setEditingId(recordId(row?.permission_id));
    setForm({
      permission_code: String(row?.permission_code || ''),
      module_id: recordId(row?.module_id),
      description: String(row?.description || ''),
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

  const onSave = async () => {
    if (!String(form.permission_code ?? '').trim() || !String(form.module_id ?? '').trim()) {
      setError('Permission Code and Module are required');
      return;
    }
    setError('');
    setSuccess('');
    const payload = {
      permission_code: form.permission_code || null,
      module_id: form.module_id || null,
      description: form.description || null,
      is_active: !!form.is_active,
    };
    if (!token || !begin()) return;
    try {
      if (editingId) {
        await permissionService.update(token, editingId, payload);
        setSuccess('Permission updated');
      } else {
        await permissionService.create(token, payload);
        setSuccess('Permission created');
      }
      resetDialog();
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to save permission');
    } finally {
      finish();
    }
  };

  const onDelete = async (row) => {
    const id = recordId(row?.permission_id);
    if (!id) return;
    if (locked.current || !window.confirm('Delete this permission?')) return;
    if (!token || !begin()) return;
    setError('');
    setSuccess('');
    try {
      await permissionService.remove(token, id);
      setSuccess('Permission deleted');
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to delete permission');
    } finally {
      finish();
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }}>
        <Typography component="h1" variant="h5" fontWeight={700}>Permissions</Typography>
        <Button variant="contained" disabled={saving || loading || !!loadError} onClick={openAddDialog}>Add Permission</Button>
      </Stack>

      {loadError && <Alert severity="warning" action={<Button onClick={reload}>Retry loading</Button>}>{loadError}</Alert>}
      {!dialogOpen && error ? <Alert severity="error">{error}</Alert> : null}
      {success ? <Alert severity="success">{success}</Alert> : null}

      <Paper sx={{ p: 2 }}>
        <Stack sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))' }}>
          <TextField
            size="small"
            label="Permission Code Search"
            value={permissionSearch}
            onChange={(e) => setPermissionSearch(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
          >
            <MenuItem value="">All Modules</MenuItem>
            {[...new Set(rows.map((r) => String(r.module_name || '').trim()).filter(Boolean))].map((name) => (
              <MenuItem key={name} value={name}>{name}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <MenuItem value="">All</MenuItem>
            <MenuItem value="true">Active</MenuItem>
            <MenuItem value="false">Inactive</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Sort By"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <MenuItem value="permission_code">Permission Code</MenuItem>
            <MenuItem value="module_name">Module</MenuItem>
            <MenuItem value="description">Description</MenuItem>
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

      <TableContainer tabIndex={0} role="region" aria-label="Permissions records" component={Paper}>
        <Table size="small" aria-label="Permissions">
          <TableHead>
            <TableRow>
              <TableCell>Permission Code</TableCell>
              <TableCell>Module</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.permission_id}>
                <TableCell>{fmt(row.permission_code)}</TableCell>
                <TableCell>{fmt(row.module_name)}</TableCell>
                <TableCell>{fmt(row.description)}</TableCell>
                <TableCell><Chip size="small" label={accessFlag(row.is_active) ? 'Active' : 'Inactive'} color={accessFlag(row.is_active) ? 'success' : 'default'} /></TableCell>
                <TableCell align="right">
                  <IconButton aria-label="Edit" disabled={saving || !recordId(row?.permission_id)} size="small" color="primary" onClick={() => openEditDialog(row)}><EditRoundedIcon fontSize="small" /></IconButton>
                  <IconButton aria-label="Delete" disabled={saving || !recordId(row?.permission_id)} size="small" color="error" onClick={() => onDelete(row)}><DeleteRoundedIcon fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !loadError && rows.length === 0 ? (
              <TableRow><TableCell colSpan={5} align="center">No permissions found</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit Permission' : 'Add Permission'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField disabled={saving} size="small" label="Permission Code" value={form.permission_code} onChange={(e) => setForm((p) => ({ ...p, permission_code: e.target.value }))} />
            <Autocomplete disabled={saving}
              options={moduleOptions}
              value={moduleOptions.find((m) => String(m.value) === String(form.module_id)) || null}
              onChange={(_, next) => setForm((p) => ({ ...p, module_id: next?.value || '' }))}
              getOptionLabel={(o) => o?.label || ''}
              renderInput={(params) => <TextField {...params} size="small" label="Module" />}
              isOptionEqualToValue={(a, b) => String(a?.value || '') === String(b?.value || '')}
            />
            <TextField disabled={saving} size="small" label="Description" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} multiline minRows={2} />
            <TextField disabled={saving}
              select
              size="small"
              label="Status"
              value={form.is_active ? 'true' : 'false'}
              onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.value === 'true' }))}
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
