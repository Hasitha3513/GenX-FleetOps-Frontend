import { escapeText } from '../../vehicle_reports/reportOutput';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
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
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../app/AuthContext';
import { vehicleTransferService } from '../../../services/vehicle_management/vehicle_transfer/vehicleTransferService';

export default function VehicleTransferPage() {
  const { token, auth } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);
  const [commentById, setCommentById] = useState({});
  const writing = useRef(false);
  const latest = useRef(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [readFailed, setReadFailed] = useState(false);
  const [statusFilter, setStatusFilter] = useState('PENDING');

  const loadRows = async () => {
    if (!token) return;
    const request = ++latest.current;
    setLoading(true);
    setRows([]);
    setReadFailed(false);
    setError('');
    try {
      const payload = await vehicleTransferService.list(token, { status: statusFilter });
      if (request !== latest.current) return;
      const list = Array.isArray(payload) ? payload : payload?.data ?? payload?.content ?? payload?.items;
      if (!Array.isArray(list)) throw Error('Could not read transfer requests.');
      setRows(list);
    } catch (e) {
      if (request !== latest.current) return;
      setReadFailed(true);
      setError(e?.message || 'Failed to load transfer requests');
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };

  useEffect(() => {
    void loadRows();
  }, [token, statusFilter]);

  const pendingCount = useMemo(
    () => rows.filter((x) => String(x?.status || '').toUpperCase() === 'PENDING').length,
    [rows]
  );

  const printTransferDocument = (row) => {
    const companyHeader = row?.companyName || 'Company';
    const content = `
      <html>
      <head>
        <title>Vehicle Transfer Document</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
          h1 { margin: 0; text-align: center; font-size: 22px; }
          h2 { margin: 8px 0 8px; text-align: center; font-size: 18px; }
          .meta { color: #4b5563; margin-bottom: 14px; font-size: 13px; }
          .section { margin-top: 14px; font-size: 14px; font-weight: 700; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          td { border: 1px solid #d1d5db; padding: 8px; vertical-align: top; }
          .label { width: 220px; font-weight: 700; background: #f9fafb; }
        </style>
      </head>
      <body>
        <h1>${escapeText(companyHeader)}</h1>
        <h2>Vehicle Transfer Document</h2>
        <div class="meta">Generated at: ${new Date().toLocaleString()}</div>
        <div class="section">Transfer Summary</div>
        <table>
          <tr><td class="label">Status</td><td>${escapeText(row?.status || '-')}</td></tr>
          <tr><td class="label">Vehicle</td><td>${escapeText(row?.identifyCode || '-')} | ${escapeText(row?.registrationNumber || '-')} | ${escapeText(row?.chassisNumber || '-')}</td></tr>
          <tr><td class="label">Current Location</td><td>${escapeText(row?.currentLocationName || '-')}</td></tr>
          <tr><td class="label">Requested Base Type</td><td>${escapeText(row?.requestedBaseLocationType || '-')}</td></tr>
          <tr><td class="label">Requested Location Type</td><td>${escapeText(row?.requestedLocationType || '-')}</td></tr>
          <tr><td class="label">Requested Location</td><td>${escapeText(row?.requestedLocationName || '-')}</td></tr>
          <tr><td class="label">Requested At</td><td>${escapeText(row?.requestedAt || '-')}</td></tr>
          <tr><td class="label">Requested By</td><td>${escapeText(row?.requestedByUsername || '-')}</td></tr>
          <tr><td class="label">Approved At</td><td>${escapeText(row?.approvedAt || '-')}</td></tr>
          <tr><td class="label">Approved By</td><td>${escapeText(row?.approvedByUsername || '-')}</td></tr>
          <tr><td class="label">Manager Comment</td><td>${escapeText(row?.managerComment || '-')}</td></tr>
        </table>
      </body>
      </html>
    `;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    win.document.open();
    win.document.write(content);
    win.document.close();
    win.focus();
    win.print();
  };

  const decide = async (transferId, comment, approve) => {
    if (!token || !transferId || writing.current) return;
    writing.current = true;
    setSaving(true);
    setError('');
    setSaved('');
    try {
      const submit = approve ? vehicleTransferService.approve : vehicleTransferService.reject;
      await submit(token, transferId, {
        managerUserId: auth?.userId || null,
        managerComment: comment || null,
      });
      setSaved(approve ? 'Transfer approved.' : 'Transfer rejected.');
      setCommentById((current) => {
        const next = { ...current };
        delete next[transferId];
        return next;
      });
      await loadRows();
    } catch (e) {
      setError(e?.message || 'Could not save the transfer decision.');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  return (
    <Box sx={{ p: 2 }}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1.2} alignItems="center" sx={{ mb: 2 }}>
          <SwapHorizRoundedIcon color="primary" />
          <Typography variant="h6" sx={{ fontWeight: 800 }}>Vehicle Transfer</Typography>
          <Chip label={`Pending ${pendingCount}`} color="warning" size="small" />
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel id="status-label">Status</InputLabel>
            <Select labelId="status-label"
              label="Status"
              disabled={saving}
              value={statusFilter}
              onChange={(e) => { setSaved(''); setStatusFilter(e.target.value); }}
            >
              <MenuItem value="PENDING">Pending</MenuItem>
              <MenuItem value="APPROVED">Approved</MenuItem>
              <MenuItem value="REJECTED">Rejected</MenuItem>
            </Select>
          </FormControl>
        </Stack>

        {saved && <Alert severity="success" sx={{ mb: 2 }}>{saved}</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }} action={readFailed && <Button onClick={loadRows}>Retry list</Button>}>{error}</Alert>}
        {loading ? (
          <Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={18} /><Typography>Loading...</Typography></Stack>
        ) : null}

        {!loading && !error && !rows.length ? <Alert severity="info">No transfer requests found.</Alert> : null}

        {rows.length ? (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Vehicle</TableCell>
                  <TableCell>Current Location</TableCell>
                  <TableCell>Requested Base Type</TableCell>
                      <TableCell>Requested Location</TableCell>
                      <TableCell>Requested At</TableCell>
                      <TableCell>Requested By</TableCell>
                      <TableCell>Manager Comment</TableCell>
                      <TableCell>Approved By</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((x, idx) => {
                  const transferId = String(x.transferId ?? x.transfer_id ?? '').trim();
                  const comment = commentById[transferId] ?? x.managerComment ?? '';
                  const vehicleLabel = `${x?.identifyCode || '-'} | ${x?.registrationNumber || '-'} | ${x?.chassisNumber || '-'}`;
                  return (
                    <TableRow key={transferId || idx}>
                      <TableCell>{vehicleLabel}</TableCell>
                      <TableCell>{x?.currentLocationName || '-'}</TableCell>
                      <TableCell>{x?.requestedBaseLocationType || '-'}</TableCell>
                      <TableCell>{x?.requestedLocationName || '-'}</TableCell>
                      <TableCell>{x?.requestedAt || '-'}</TableCell>
                      <TableCell>{x?.requestedByUsername || '-'}</TableCell>
                      <TableCell sx={{ minWidth: 220 }}>
                        <TextField
                          size="small"
                          fullWidth
                          placeholder="Manager comment"
                          inputProps={{ 'aria-label': 'Manager comment' }}
                          value={comment}
                          onChange={(e) => setCommentById((prev) => ({ ...prev, [transferId]: e.target.value }))}
                          disabled={saving || !transferId || String(x?.status || '').toUpperCase() !== 'PENDING'}
                        />
                      </TableCell>
                      <TableCell>{x?.approvedByUsername || '-'}</TableCell>
                      <TableCell>{x?.status || '-'}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1}>
                          {!transferId && <Typography color="error">Missing transfer ID</Typography>}
                          {String(x?.status || '').toUpperCase() === 'PENDING' ? (
                            <>
                              <Button
                                size="small"
                                variant="contained"
                                onClick={() => decide(transferId, comment, true)}
                                disabled={saving || !transferId}
                              >
                                Approve
                              </Button>
                              <Button
                                size="small"
                                color="error"
                                variant="outlined"
                                onClick={() => decide(transferId, comment, false)}
                                disabled={saving || !transferId}
                              >
                                Reject
                              </Button>
                            </>
                          ) : null}
                          {String(x?.status || '').toUpperCase() === 'APPROVED' ? (
                            <Button size="small" variant="outlined" onClick={() => printTransferDocument(x)}>
                              Print
                            </Button>
                          ) : null}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        ) : null}
      </Paper>
    </Box>
  );
}
