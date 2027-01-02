import {
  Alert, Box, Button, Card, CardContent, Chip, IconButton,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import { useState } from 'react';
import { recordId, useWriteLock } from '../components/useWriteLock';
import { accessFlag, useAccessList } from './role_permission_system/useAccessList';
import { useAuth } from '../app/AuthContext';
import { dashboardService } from '../services/dashboardService';

const widgetList = {
  async list(token) {
    const data = await dashboardService.listAll(token);
    const rows = Array.isArray(data) ? data : data?.content ?? data?.rows ?? data?.items;
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object')) throw Error('Unexpected widget list.');
    return rows;
  },
};

const createPayload = { company_id: null, company_code: '', user_id: null, role_id: null, widget_name: '', widget_type: '', widget_title: '', position_x: 0, position_y: 0, width: 4, height: 4, is_visible: true, refresh_interval: 300, config_data: '' };

export default function DashboardConfigPage() {
  const theme = useTheme();
  const { token, auth } = useAuth();
  const { rows, loading, loadError, reload } = useAccessList(token, widgetList);
  const write = useWriteLock();
  const busy = loading || write.saving;
  const [form, setForm] = useState({ ...createPayload, company_code: auth?.companyCode || '' });
  const [error, setError] = useState('');
  const save = async (action, row) => {
    if (busy || write.locked.current) return;
    const id = recordId(row?.config_id);
    if (row && !id) return setError('Missing widget ID. Refresh and try again.');
    if (action === 'delete' && !window.confirm('Delete widget ' + (row.widget_title || row.widget_name || id) + '?')) return;
    if (!write.begin()) return;
    setError('');
    try {
      if (action === 'create') {
        await dashboardService.create(token, form);
        setForm({ ...createPayload, company_code: auth?.companyCode || '' });
      } else if (action === 'toggle') {
        await dashboardService.update(token, id, { is_visible: !accessFlag(row.is_visible), company_code: row.company_code });
      } else if (action === 'delete') {
        await dashboardService.remove(token, id);
      }
      reload();
    } catch (e) {
      setError(e.message || 'Could not save the widget.');
    } finally {
      write.finish();
    }
  };

  const f = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Box sx={{ width: 36, height: 36, borderRadius: 2, background: `linear-gradient(135deg, ${theme.palette.primary.main}, ${theme.palette.secondary.main})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <TuneRoundedIcon sx={{ color: '#fff', fontSize: 20 }} />
          </Box>
          <Box>
            <Typography variant="h5">Dashboard Config</Typography>
            <Typography variant="caption" color="text.secondary">Admin: manage dashboard widgets</Typography>
          </Box>
        </Stack>
        <Tooltip title="Refresh">
          <span><IconButton aria-label="Refresh" disabled={busy} onClick={reload} size="small"><RefreshRoundedIcon /></IconButton></span>
        </Tooltip>
      </Stack>
      {loadError && <Alert severity="error" action={<Button onClick={reload}>Retry loading</Button>}>{loadError}</Alert>}
      {error && <Alert severity="error" sx={{ borderRadius: 2 }}>{error}</Alert>}
      <Card sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
            <AddRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
            <Typography variant="subtitle2" color="text.secondary">Add New Widget</Typography>
          </Stack>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} flexWrap="wrap">
            <TextField disabled={write.saving} label="Company Code" value={form.company_code} onChange={f('company_code')} size="small" sx={{ minWidth: 140 }} />
            <TextField disabled={write.saving} label="User ID (optional)" value={form.user_id || ''} onChange={(e) => setForm((p) => ({ ...p, user_id: e.target.value || null }))} size="small" sx={{ minWidth: 140 }} />
            <TextField disabled={write.saving} label="Role ID (optional)" value={form.role_id || ''} onChange={(e) => setForm((p) => ({ ...p, role_id: e.target.value || null }))} size="small" sx={{ minWidth: 140 }} />
            <TextField disabled={write.saving} label="Widget Name" value={form.widget_name} onChange={f('widget_name')} size="small" sx={{ minWidth: 160 }} />
            <TextField disabled={write.saving} label="Widget Title" value={form.widget_title} onChange={f('widget_title')} size="small" sx={{ minWidth: 160 }} />
            <Button variant="contained" disabled={busy || Boolean(loadError)} onClick={() => save('create')} startIcon={<AddRoundedIcon />} size="small" sx={{ alignSelf: 'flex-end', height: 40 }}>Add Widget</Button>
          </Stack>
        </CardContent>
      </Card>
      <Card sx={{ borderRadius: 3, overflow: 'hidden' }}>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Widget</TableCell><TableCell>Type</TableCell><TableCell>Company</TableCell>
                <TableCell>User</TableCell><TableCell>Role</TableCell><TableCell>Visible</TableCell><TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && !loading && !loadError && (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                  <TuneRoundedIcon sx={{ fontSize: 40, mb: 1, opacity: 0.3, display: 'block', mx: 'auto' }} />
                  No widgets configured
                </TableCell></TableRow>
              )}
              {rows.map((r, index) => (
                <TableRow key={r.config_id ?? 'missing-' + index}>
                  <TableCell sx={{ fontWeight: 500 }}>{r.widget_title || r.widget_name}</TableCell>
                  <TableCell><Chip label={r.widget_type || 'WIDGET'} size="small" sx={{ bgcolor: 'action.selected', color: 'text.primary', fontFamily: 'monospace', fontWeight: 600 }} /></TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{r.company_code}</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{r.user_id || '—'}</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{r.role_id || '—'}</TableCell>
                  <TableCell>
                    <Switch
                      size="small"
                      slotProps={{ input: { 'aria-label': 'Show ' + (r.widget_title || r.widget_name || 'widget') } }}
                      disabled={busy || !recordId(r.config_id) || accessFlag(r.is_visible) === null}
                      checked={accessFlag(r.is_visible) === true}
                      onChange={() => save('toggle', r)}
                    />
                  </TableCell>
                  <TableCell>
                    <Tooltip title="Delete widget">
                      <span>
                        <IconButton aria-label="Delete widget" size="small" disabled={busy || !recordId(r.config_id)}
                          onClick={() => save('delete', r)} sx={{ color: 'error.main' }}>
                          <DeleteRoundedIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Stack>
  );
}
