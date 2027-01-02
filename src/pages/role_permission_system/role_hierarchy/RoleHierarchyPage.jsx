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
import { roleHierarchyService } from '../../../services/role_permission_system/role_hierarchy/roleHierarchyService';
import { roleService } from '../../../services/role_permission_system/role/roleService';
import { useAuth } from '../../../app/AuthContext';

const fmt = (v) => (v == null || v === '' ? '-' : String(v));
const fmtDateTime = (v) => {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString();
};

const EMPTY_FORM = {
  parent_role_id: '',
  child_role_id: '',
};

export default function RoleHierarchyPage() {
  const { token } = useAuth();
  const { saving, locked, begin, finish } = useWriteLock();
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [parentRoleSearch, setParentRoleSearch] = useState('');
  const [childRoleSearch, setChildRoleSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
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

  const companyOptions = useMemo(
    () => Array.from(new Set(roles.map((r) => String(r.company_code || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [roles]
  );

  const loadLookups = async () => {
    const roleRows = await roleService.list(token, { sortBy: 'role_name', sortDir: 'asc' });
    setRoles(Array.isArray(roleRows) ? roleRows : []);
  };

  const listParams = useMemo(() => ({
    parent_role_name_like: parentRoleSearch || undefined,
    child_role_name_like: childRoleSearch || undefined,
    parent_company_code: companyFilter || undefined,
    sortBy: sortBy || undefined,
    sortDir: sortDir || undefined,
  }), [parentRoleSearch, childRoleSearch, companyFilter, sortBy, sortDir]);
  const { rows, loading, loadError, reload } = useAccessList(token, roleHierarchyService, listParams);

  useEffect(() => {
    let ignore = false;
    (async () => {
      if (!token) return;
      try {
        await loadLookups();
      } catch (e) {
        if (!ignore) setError(e?.message || 'Failed to load role list');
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
    if (!recordId(row?.hierarchy_id)) return setError('Missing or invalid record ID. Refresh the list.');
    setEditingId(recordId(row?.hierarchy_id));
    setForm({
      parent_role_id: recordId(row?.parent_role_id),
      child_role_id: recordId(row?.child_role_id),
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
    if (!String(form.parent_role_id ?? '').trim() || !String(form.child_role_id ?? '').trim()) {
      setError('Parent Role and Child Role are required');
      return;
    }
    if (form.parent_role_id === form.child_role_id) {
      setError('Parent role and child role cannot be the same');
      return;
    }
    setError('');
    setSuccess('');
    const payload = {
      parent_role_id: form.parent_role_id,
      child_role_id: form.child_role_id,
    };
    if (!token || !begin()) return;
    try {
      if (editingId) {
        await roleHierarchyService.update(token, editingId, payload);
        setSuccess('Role hierarchy updated');
      } else {
        await roleHierarchyService.create(token, payload);
        setSuccess('Role hierarchy created');
      }
      resetDialog();
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to save role hierarchy');
    } finally {
      finish();
    }
  };

  const onDelete = async (row) => {
    const id = recordId(row?.hierarchy_id);
    if (!id) return;
    if (locked.current || !window.confirm('Delete this role hierarchy?')) return;
    if (!token || !begin()) return;
    setError('');
    setSuccess('');
    try {
      await roleHierarchyService.remove(token, id);
      setSuccess('Role hierarchy deleted');
      reload();
    } catch (e) {
      setError(e?.message || 'Failed to delete role hierarchy');
    } finally {
      finish();
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }}>
        <Typography component="h1" variant="h5" fontWeight={700}>Role Hierarchies</Typography>
        <Button variant="contained" disabled={saving || loading || !!loadError} onClick={openAddDialog}>Add Role Hierarchy</Button>
      </Stack>

      {loadError && <Alert severity="warning" action={<Button onClick={reload}>Retry loading</Button>}>{loadError}</Alert>}
      {!dialogOpen && error ? <Alert severity="error">{error}</Alert> : null}
      {success ? <Alert severity="success">{success}</Alert> : null}

      <Paper sx={{ p: 2 }}>
        <Stack sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))' }}>
          <TextField
            size="small"
            label="Parent Role Search"
            value={parentRoleSearch}
            onChange={(e) => setParentRoleSearch(e.target.value)}
          />
          <TextField
            size="small"
            label="Child Role Search"
            value={childRoleSearch}
            onChange={(e) => setChildRoleSearch(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Company"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
          >
            <MenuItem value="">All Companies</MenuItem>
            {companyOptions.map((code) => <MenuItem key={code} value={code}>{code}</MenuItem>)}
          </TextField>
          <TextField
            select
            size="small"
            label="Sort By"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <MenuItem value="created_at">Created At</MenuItem>
            <MenuItem value="parent_role_name">Parent Role</MenuItem>
            <MenuItem value="child_role_name">Child Role</MenuItem>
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

      <TableContainer tabIndex={0} role="region" aria-label="Role Hierarchies records" component={Paper}>
        <Table size="small" aria-label="Role Hierarchies">
          <TableHead>
            <TableRow>
              <TableCell>Parent Role</TableCell>
              <TableCell>Child Role</TableCell>
              <TableCell>Company</TableCell>
              <TableCell>Created At</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.hierarchy_id}>
                <TableCell>{fmt(row.parent_role_name)}</TableCell>
                <TableCell>{fmt(row.child_role_name)}</TableCell>
                <TableCell>{fmt(row.parent_company_code)}</TableCell>
                <TableCell>{fmtDateTime(row.created_at)}</TableCell>
                <TableCell align="right">
                  <IconButton aria-label="Edit" disabled={saving || !recordId(row?.hierarchy_id)} size="small" color="primary" onClick={() => openEditDialog(row)}><EditRoundedIcon fontSize="small" /></IconButton>
                  <IconButton aria-label="Delete" disabled={saving || !recordId(row?.hierarchy_id)} size="small" color="error" onClick={() => onDelete(row)}><DeleteRoundedIcon fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !loadError && rows.length === 0 ? (
              <TableRow><TableCell colSpan={5} align="center">No role hierarchies found</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit Role Hierarchy' : 'Add Role Hierarchy'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Autocomplete disabled={saving}
              options={roleOptions}
              value={roleOptions.find((r) => String(r.value) === String(form.parent_role_id)) || null}
              onChange={(_, next) => setForm((p) => ({ ...p, parent_role_id: next?.value || '' }))}
              getOptionLabel={(o) => o?.label || ''}
              renderInput={(params) => <TextField {...params} size="small" label="Parent Role" />}
              isOptionEqualToValue={(a, b) => String(a?.value || '') === String(b?.value || '')}
            />
            <Autocomplete disabled={saving}
              options={roleOptions}
              value={roleOptions.find((r) => String(r.value) === String(form.child_role_id)) || null}
              onChange={(_, next) => setForm((p) => ({ ...p, child_role_id: next?.value || '' }))}
              getOptionLabel={(o) => o?.label || ''}
              renderInput={(params) => <TextField {...params} size="small" label="Child Role" />}
              isOptionEqualToValue={(a, b) => String(a?.value || '') === String(b?.value || '')}
            />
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
