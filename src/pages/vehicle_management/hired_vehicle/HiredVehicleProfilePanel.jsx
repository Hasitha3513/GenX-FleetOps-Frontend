import { recordId, useWriteLock } from '../../../components/useWriteLock';
import DirectionsCarRoundedIcon from '@mui/icons-material/DirectionsCarRounded';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import BuildRoundedIcon from '@mui/icons-material/BuildRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import NumbersRoundedIcon from '@mui/icons-material/NumbersRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import HandshakeRoundedIcon from '@mui/icons-material/HandshakeRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '@mui/material/styles';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { rowsFrom } from '../../employee_hr_management/shared/hrCrudCommon';
import { hiredVehicleService } from '../../../services/vehicle_management/hired_vehicle/hiredVehicleService';
import { hiredVehicleRegistrationService } from '../../../services/vehicle_management/hired_vehicle_registration/hiredVehicleRegistrationService';
import { hiredVehicleInsuranceService } from '../../../services/vehicle_management/hired_vehicle_insurance/hiredVehicleInsuranceService';
import { hiredVehicleFitnessCertificateService } from '../../../services/vehicle_management/hired_vehicle_fitness_certificate/hiredVehicleFitnessCertificateService';
import { hiredVehiclePucService } from '../../../services/vehicle_management/hired_vehicle_puc/hiredVehiclePucService';

const emptyReg = { registrationNumber: '', registrationDate: '', registrationExpiry: '', rcStatus: 'Valid', notes: '', isCurrent: true };
const emptyIns = { insuranceCompany: '', policyNumber: '', policyStartDate: '', policyExpiryDate: '', insuranceStatus: 'Active', notes: '', isCurrent: true };
const emptyFit = { certificateNumber: '', issueDate: '', expiryDate: '', fitnessStatus: 'Valid', remarks: '', isCurrent: true };
const emptyPuc = { certificateNumber: '', issueDate: '', expiryDate: '', testResult: 'Pass', pucStatus: 'Valid', isCurrent: true };

const documents = {
  registration: { service: hiredVehicleRegistrationService, label: 'Registration' },
  insurance: { service: hiredVehicleInsuranceService, label: 'Insurance' },
  fitness: { service: hiredVehicleFitnessCertificateService, label: 'Fitness certificate' },
  puc: { service: hiredVehiclePucService, label: 'Emission test' },
};

function documentId(type, row) {
  return recordId(row?.[type + 'Id'] ?? row?.[type + '_id'] ?? row?.id);
}

const isCurrent = (row) => ['1', 'true'].includes(String(row.isCurrent ?? row.is_current).toLowerCase());
const vehicleId = (row) => recordId(row?.hiredVehicleId ?? row?.hiredvehicle_id ?? row?.hired_vehicle_id ?? row?.id);
const supplierKey = (row) => recordId(row?.supplierId ?? row?.supplier_id ?? row?.id);

function getv(row, ...keys) {
  for (const k of keys) {
    if (row?.[k] !== undefined && row?.[k] !== null && row?.[k] !== '') return row[k];
  }
  return undefined;
}

export default function HiredVehicleProfilePanel({ token, suppliers }) {
  const theme = useTheme();
  const [innerTab, setInnerTab] = useState(0);
  const [supplierId, setSupplierId] = useState('');
  const [hiredVehicleId, setHiredVehicleId] = useState('');
  const [hiredVehicleRows, setHiredVehicleRows] = useState([]);
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(false);

  const { saving, locked, begin, finish } = useWriteLock();
  const [history, setHistory] = useState({});
  const [revision, setRevision] = useState(0);
  const [vehicleError, setVehicleError] = useState('');
  const [profileError, setProfileError] = useState('');
  const [vehicleRetry, setVehicleRetry] = useState(0);
  const { registration: registrationRows, insurance: insuranceRows, fitness: fitnessRows, puc: pucRows } = history;
  const reload = () => setRevision((value) => value + 1);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [dialog, setDialog] = useState({ type: '', mode: '', id: '' });
  const [regForm, setRegForm] = useState(emptyReg);
  const [insForm, setInsForm] = useState(emptyIns);
  const [fitForm, setFitForm] = useState(emptyFit);
  const [pucForm, setPucForm] = useState(emptyPuc);

  const isViewMode = dialog.mode === 'view';

  useEffect(() => {
    if (!suppliers.some((s) => supplierKey(s) === supplierId)) {
      setSupplierId(supplierKey(suppliers[0]));
      setHiredVehicleId('');
    }
  }, [suppliers, supplierId]);

  useEffect(() => {
    let ignore = false;
    setHiredVehicleRows([]);
    setVehicleError('');
    if (!token || !supplierId) return;
    hiredVehicleService.list(token, { supplierId }).then((data) => {
      if (ignore) return;
      const rows = rowsFrom(data).filter((row) => {
        const owner = row.supplierId ?? row.supplier_id;
        return vehicleId(row) && (owner == null || recordId(owner) === supplierId);
      });
      setHiredVehicleRows(rows);
      setHiredVehicleId(vehicleId(rows[0]));
    }).catch(() => {
      if (!ignore) setVehicleError('Could not load hired vehicles.');
    });
    return () => { ignore = true; };
  }, [token, supplierId, vehicleRetry]);

  useEffect(() => {
    setError('');
    setSuccess('');
    setDialog({ type: '', mode: '', id: '' });
  }, [token, supplierId, hiredVehicleId]);

  useEffect(() => {
    let ignore = false;
    setProfileData(null);
    setHistory({});
    setProfileError('');
    setLoading(false);
    if (!token || !supplierId || !hiredVehicleId) return;
    const inScope = (row) => {
      const owner = row?.supplierId ?? row?.supplier_id;
      const vehicle = row?.hiredVehicleId ?? row?.hiredvehicle_id ?? row?.hired_vehicle_id;
      return (owner == null || recordId(owner) === supplierId)
        && (vehicle == null || recordId(vehicle) === hiredVehicleId);
    };
    setLoading(true);
    hiredVehicleService.getProfileById(token, hiredVehicleId, { skipCache: true }).then((data) => {
      if (!data || !inScope(data)) throw Error();
      if (!ignore) setProfileData(data);
    }).catch(() => {
      if (!ignore) setProfileError('Could not load this vehicle profile.');
    }).finally(() => {
      if (!ignore) setLoading(false);
    });

    // One unavailable document history must not block the other three.
    for (const [type, { service }] of Object.entries(documents)) {
      service.list(token, { hiredVehicleId }, { skipCache: true }).then((data) => {
        if (![data, data?.content, data?.items, data?.data].some(Array.isArray)) throw Error('Invalid history.');
        const rows = rowsFrom(data).filter(inScope);
        if (!ignore) setHistory((prev) => ({ ...prev, [type]: rows }));
      }).catch(() => {
        if (!ignore) setHistory((prev) => ({ ...prev, [type]: null }));
      });
    }
    return () => { ignore = true; };
  }, [token, supplierId, hiredVehicleId, revision]);

  const supplierOptions = useMemo(
    () => suppliers.map((s) => ({
      id: supplierKey(s),
      label: `${s.supplierName || s.supplier_name || '-'} (${s.supplierCode || s.supplier_code || '-'})`,
    })),
    [suppliers]
  );

  const vehicleOptions = useMemo(
    () => hiredVehicleRows.map((r) => ({
      id: vehicleId(r),
      label: `${r?.keyNumber || '-'} | ${r?.registrationNumber || '-'} | ${r?.hiredVehicleModelName || '-'}`,
    })),
    [hiredVehicleRows]
  );

  const current = (rows) => rows?.find(isCurrent)
    ?? rows?.find((row) => (row.isCurrent ?? row.is_current) == null);
  const currentReg = current(registrationRows);
  const currentIns = current(insuranceRows);
  const currentFit = current(fitnessRows);
  const currentPuc = current(pucRows);

  // Profile view computed values
  const profileView = useMemo(() => {
    if (!profileData) return null;
    return {
      keyNumber: getv(profileData, 'keyNumber', 'key_number') || '-',
      registrationNumber: getv(profileData, 'registrationNumber', 'registration_number') || '-',
      chassisNumber: getv(profileData, 'chassisNumber', 'chassis_number') || '-',
      engineNumber: getv(profileData, 'engineNumber', 'engine_number') || '-',
      supplierName: getv(profileData, 'supplierName', 'supplier_name') || '-',
      supplierCode: getv(profileData, 'supplierCode', 'supplier_code') || '-',
      vehicleType: getv(profileData, 'hiredVehicleTypeName', 'hiredVehicleType', 'hired_vehicle_type_name') || '-',
      category: getv(profileData, 'categoryName', 'category_name', 'categoryId', 'category_id') || '-',
      brand: getv(profileData, 'hiredVehicleManufactureBrand', 'hired_vehicle_manufacture_brand') || '-',
      model: getv(profileData, 'hiredVehicleModelName', 'hired_vehicle_model_name') || '-',
      manufactureYear: getv(profileData, 'manufactureYear', 'manufacture_year') || '-',
      color: getv(profileData, 'color') || '-',
      vehicleImage: getv(profileData, 'vehicleImage', 'vehicle_image') || '-',
      ownershipType: getv(profileData, 'ownershipTypeName', 'ownership_type_name', 'ownershipTypeId', 'ownership_type_id') || '-',
      currentOwnership: getv(profileData, 'currentOwnership', 'current_ownership') || '-',
      distributor: getv(profileData, 'distributorName', 'distributor_name', 'distributorId', 'distributor_id') || '-',
      previousOwners: getv(profileData, 'previousOwnersCount', 'previous_owners_count') || '0',
      vehicleCondition: getv(profileData, 'vehicleCondition', 'vehicle_condition') || '-',
      operationalStatus: getv(profileData, 'operationalStatusName', 'operational_status_name', 'operationalStatusId', 'operational_status_id') || '-',
      initialOdometer: getv(profileData, 'initialOdometerKm', 'initial_odometer_km') || '0',
      odometer: getv(profileData, 'currentOdometerKm', 'current_odometer_km') || '0',
      engineHours: getv(profileData, 'totalEngineHours', 'total_engine_hours') || '0',
      consumptionMethod: getv(profileData, 'consumptionMethodName', 'consumption_method_name', 'consumptionMethodId', 'consumption_method_id') || '-',
      ratedEfficiency: getv(profileData, 'ratedEfficiencyKmpl', 'rated_efficiency_kmpl') || '-',
      ratedConsumption: getv(profileData, 'ratedConsumptionLph', 'rated_consumption_lph') || '-',
      isActive: getv(profileData, 'isActive', 'is_active'),
      notes: getv(profileData, 'notes') || '-',
    };
  }, [profileData]);

  const regView = useMemo(() => {
    if (!currentReg) return null;
    return {
      registrationNumber: getv(currentReg, 'registrationNumber', 'registration_number') || '-',
      registrationDate: getv(currentReg, 'registrationDate', 'registration_date') || '-',
      registrationExpiry: getv(currentReg, 'registrationExpiry', 'registration_expiry') || '-',
      rcStatus: getv(currentReg, 'rcStatus', 'rc_status') || '-',
      notes: getv(currentReg, 'notes') || '-',
      isCurrent: (getv(currentReg, 'isCurrent', 'is_current') === false) ? 'No' : 'Yes',
    };
  }, [currentReg]);

  const insView = useMemo(() => {
    if (!currentIns) return null;
    return {
      insuranceCompany: getv(currentIns, 'insuranceCompany', 'insurance_company') || '-',
      policyNumber: getv(currentIns, 'policyNumber', 'policy_number') || '-',
      policyStartDate: getv(currentIns, 'policyStartDate', 'policy_start_date') || '-',
      policyExpiryDate: getv(currentIns, 'policyExpiryDate', 'policy_expiry_date') || '-',
      insuranceStatus: getv(currentIns, 'insuranceStatus', 'insurance_status') || '-',
      notes: getv(currentIns, 'notes') || '-',
      isCurrent: (getv(currentIns, 'isCurrent', 'is_current') === false) ? 'No' : 'Yes',
    };
  }, [currentIns]);

  const fitView = useMemo(() => {
    if (!currentFit) return null;
    return {
      certificateNumber: getv(currentFit, 'certificateNumber', 'certificate_number') || '-',
      issueDate: getv(currentFit, 'issueDate', 'issue_date') || '-',
      expiryDate: getv(currentFit, 'expiryDate', 'expiry_date') || '-',
      fitnessStatus: getv(currentFit, 'fitnessStatus', 'fitness_status') || '-',
      remarks: getv(currentFit, 'remarks') || '-',
      isCurrent: (getv(currentFit, 'isCurrent', 'is_current') === false) ? 'No' : 'Yes',
    };
  }, [currentFit]);

  const pucView = useMemo(() => {
    if (!currentPuc) return null;
    return {
      certificateNumber: getv(currentPuc, 'certificateNumber', 'certificate_number') || '-',
      issueDate: getv(currentPuc, 'issueDate', 'issue_date') || '-',
      expiryDate: getv(currentPuc, 'expiryDate', 'expiry_date') || '-',
      testResult: getv(currentPuc, 'testResult', 'test_result') || '-',
      pucStatus: getv(currentPuc, 'pucStatus', 'puc_status') || '-',
      isCurrent: (getv(currentPuc, 'isCurrent', 'is_current') === false) ? 'No' : 'Yes',
    };
  }, [currentPuc]);

  const openCreate = (type) => {
    if (locked.current || !history[type]) return;
    setDialog({ type, mode: 'create', id: '' });
    setError('');
    setSuccess('');
    if (type === 'registration') setRegForm(emptyReg);
    if (type === 'insurance') setInsForm(emptyIns);
    if (type === 'fitness') setFitForm(emptyFit);
    if (type === 'puc') setPucForm(emptyPuc);
  };

  const openRecord = (type, row, mode = 'edit') => {
    const id = documentId(type, row);
    if (locked.current || (mode === 'edit' && !id)) return;
    setError('');
    setSuccess('');
    setDialog({ type, mode, id });
    if (type === 'registration') setRegForm({
      registrationNumber: row?.registrationNumber || row?.registration_number || '',
      registrationDate: row?.registrationDate || row?.registration_date || '',
      registrationExpiry: row?.registrationExpiry || row?.registration_expiry || '',
      rcStatus: row?.rcStatus || row?.rc_status || 'Valid',
      notes: row?.notes || '',
      isCurrent: (row.isCurrent ?? row.is_current) == null || isCurrent(row),
    });
    if (type === 'insurance') setInsForm({
      insuranceCompany: row?.insuranceCompany || row?.insurance_company || '',
      policyNumber: row?.policyNumber || row?.policy_number || '',
      policyStartDate: row?.policyStartDate || row?.policy_start_date || '',
      policyExpiryDate: row?.policyExpiryDate || row?.policy_expiry_date || '',
      insuranceStatus: row?.insuranceStatus || row?.insurance_status || 'Active',
      notes: row?.notes || '',
      isCurrent: (row.isCurrent ?? row.is_current) == null || isCurrent(row),
    });
    if (type === 'fitness') setFitForm({
      certificateNumber: row?.certificateNumber || row?.certificate_number || '',
      issueDate: row?.issueDate || row?.issue_date || '',
      expiryDate: row?.expiryDate || row?.expiry_date || '',
      fitnessStatus: row?.fitnessStatus || row?.fitness_status || 'Valid',
      remarks: row?.remarks || '',
      isCurrent: (row.isCurrent ?? row.is_current) == null || isCurrent(row),
    });
    if (type === 'puc') setPucForm({
      certificateNumber: row?.certificateNumber || row?.certificate_number || '',
      issueDate: row?.issueDate || row?.issue_date || '',
      expiryDate: row?.expiryDate || row?.expiry_date || '',
      testResult: row?.testResult || row?.test_result || 'Pass',
      pucStatus: row?.pucStatus || row?.puc_status || 'Valid',
      isCurrent: (row.isCurrent ?? row.is_current) == null || isCurrent(row),
    });
  };

  const closeDialog = () => {
    if (locked.current) return;
    setError('');
    setDialog({ type: '', mode: '', id: '' });
  };

  const write = async (action, message) => {
    if (!token || !supplierId || !hiredVehicleId || !begin()) return;
    setError('');
    setSuccess('');
    try {
      await action();
      setDialog({ type: '', mode: '', id: '' });
      setSuccess(message);
      setHistory({});
      reload();
    } catch (e) {
      setError(e?.message || 'Could not complete this change.');
    } finally {
      finish();
    }
  };

  const submitDialog = () => {
    const { type, mode, id } = dialog;
    if (!history[type] || isViewMode || (mode === 'edit' && !id)) return;
    const { service, label } = documents[type];
    const form = { registration: regForm, insurance: insForm, fitness: fitForm, puc: pucForm }[type];
    const number = form.registrationNumber ?? form.policyNumber ?? form.certificateNumber;
    if (!String(number ?? '').trim()) return setError('Enter the document number.');
    if (type === 'insurance' && !String(form.insuranceCompany ?? '').trim()) return setError('Enter the insurance company.');
    const start = form.registrationDate ?? form.policyStartDate ?? form.issueDate;
    const end = form.registrationExpiry ?? form.policyExpiryDate ?? form.expiryDate;
    if (type !== 'registration' && (!start || !end)) return setError('Enter both dates.');
    if (start && end && end < start) return setError('Expiry cannot be earlier than the start date.');
    const payload = { hiredVehicleId, supplierId, ...form };
    return write(
      () => mode === 'edit' ? service.update(token, id, payload) : service.create(token, payload),
      label + (mode === 'edit' ? ' updated successfully.' : ' saved successfully.'),
    );
  };

  const deleteRow = (type, id) => {
    if (locked.current || !id || !history[type] || !window.confirm('Delete selected record?')) return;
    return write(() => documents[type].service.delete(token, id), 'Record deleted successfully.');
  };

  const historyStatus = (rows) => {
    if (!hiredVehicleId) return 'Select a hired vehicle.';
    if (rows === undefined) return 'Loading history…';
    if (rows === null) return (
      <Alert severity="warning" action={<Button disabled={saving} onClick={reload}>Retry loading</Button>}>
        Could not load history.
      </Alert>
    );
    return 'No records found.';
  };

  const renderHistoryTable = (type, rows, config) => (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Stack direction="row" justifyContent="space-between" sx={{ mb: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 800 }}>{config.title}</Typography>
        <Button variant="contained" disabled={saving || !rows || !hiredVehicleId} onClick={() => openCreate(type)}>{config.addLabel}</Button>
      </Stack>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              {config.headers.map((h) => <TableCell key={h}>{h}</TableCell>)}
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {!rows?.length ? (
              <TableRow>
                <TableCell colSpan={config.headers.length + 1} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                  {historyStatus(rows)}
                </TableCell>
              </TableRow>
            ) : rows.map((r, i) => (
              <TableRow key={String(r?.id || r?.registrationId || r?.insuranceId || r?.fitnessId || r?.pucId || i)} hover>
                {config.render(r).map((v, idx) => <TableCell key={`${idx}`}>{v}</TableCell>)}
                <TableCell align="right">
                  <Stack direction="row" spacing={1} justifyContent="flex-end">
                    <Button size="small" variant="outlined" disabled={saving} onClick={() => openRecord(type, r, 'view')}>View</Button>
                    <Button size="small" variant="outlined" disabled={saving || !documentId(type, r)} onClick={() => openRecord(type, r, 'edit')}>Edit</Button>
                    <Button size="small" color="error" variant="outlined" disabled={saving || !documentId(type, r)} onClick={() => deleteRow(type, documentId(type, r))}>Delete</Button>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );

  return (
    <Box>
      {vehicleError && <Alert severity="error" action={<Button onClick={() => setVehicleRetry((n) => n + 1)}>Retry vehicles</Button>}>{vehicleError}</Alert>}
      {profileError && innerTab === 0 && <Alert severity="error">{profileError}</Alert>}
      {!dialog.type && error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
      {success ? <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert> : null}

      {/* ── Inner Tabs ── */}
      <Paper variant="outlined" sx={{ p: 1, mb: 2, borderRadius: 2 }}>
        <Tabs value={innerTab} onChange={(_, v) => setInnerTab(v)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
          <Tab label="Vehicle Profile" />
          <Tab label="Registration" />
          <Tab label="Insurance" />
          <Tab label="Fitness Certificate" />
          <Tab label="Emission Test" />
        </Tabs>
      </Paper>

      {/* ── TAB 0: Vehicle Profile ── */}
      {innerTab === 0 && (
        <>
          {/* Selector + Refresh */}
          <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={5}>
                <FormControl fullWidth>
                  <InputLabel id="profile-supplier-label">Supplier</InputLabel>
                  <Select labelId="profile-supplier-label" value={supplierId} label="Supplier" disabled={saving} onChange={(e) => {
                    if (supplierId === e.target.value) return;
                    setHiredVehicleRows([]);
                    setHiredVehicleId('');
                    setSupplierId(e.target.value);
                  }}>
                    {supplierOptions.map((s) => <MenuItem key={s.id} value={s.id}>{s.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={7}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <FormControl fullWidth disabled={!supplierId || saving}>
                    <InputLabel id="profile-hired-vehicle-label">Hired Vehicle</InputLabel>
                    <Select labelId="profile-hired-vehicle-label" value={hiredVehicleId} label="Hired Vehicle" onChange={(e) => setHiredVehicleId(String(e.target.value || ''))}>
                      {vehicleOptions.map((v) => <MenuItem key={v.id} value={v.id}>{v.label}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <Button size="small" startIcon={<RefreshRoundedIcon />} disabled={saving || !hiredVehicleId} onClick={reload} sx={{ whiteSpace: 'nowrap' }}>
                    Refresh
                  </Button>
                </Stack>
              </Grid>
            </Grid>
          </Paper>

          {/* Loading state */}
          {loading && (
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <CircularProgress size={20} />
                <Typography variant="body2">Loading hired vehicle profile...</Typography>
              </Stack>
            </Paper>
          )}

          {/* No vehicle selected */}
          {!loading && !hiredVehicleId && (
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Typography variant="body2" color="text.secondary">No hired vehicle selected.</Typography>
            </Paper>
          )}

          {/* Profile content */}
          {!loading && profileData && profileView && (
            <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems="flex-start">

              {/* ── LEFT PANEL ── */}
              <Box sx={{ width: { xs: '100%', lg: 300 }, minWidth: { xs: '100%', lg: 300 }, flexShrink: 0 }}>

                {/* Vehicle Avatar */}
                <Paper
                  variant="outlined"
                  sx={{
                    p: 3,
                    mb: 2,
                    borderRadius: 3,
                    background: `linear-gradient(160deg, ${theme.palette.primary.main}18, ${theme.palette.secondary.main}14)`,
                    textAlign: 'center',
                  }}
                >
                  <Avatar
                    sx={{
                      width: 96,
                      height: 96,
                      mx: 'auto',
                      mb: 2,
                      background: `linear-gradient(135deg, ${theme.palette.primary.main}, ${theme.palette.secondary.main})`,
                      boxShadow: `0 4px 20px ${theme.palette.primary.main}44`,
                    }}
                  >
                    <LocalShippingRoundedIcon sx={{ fontSize: 52, color: '#fff' }} />
                  </Avatar>
                  <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                    {profileView.keyNumber}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                    {profileView.brand}&nbsp;·&nbsp;{profileView.model}
                  </Typography>
                  <Stack spacing={0.75}>
                    <Chip
                      size="small"
                      color={profileView.isActive ? 'success' : 'default'}
                      label={profileView.isActive ? 'Active' : 'Inactive'}
                      sx={{ fontWeight: 700 }}
                    />
                    <Chip
                      size="small"
                      variant="outlined"
                      color="primary"
                      label={`Type: ${profileView.vehicleType}`}
                    />
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`Supplier: ${profileView.supplierName}`}
                    />
                  </Stack>
                </Paper>

                {/* Identity */}
                <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <BadgeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Identity</Typography>
                  </Stack>
                  <Divider sx={{ mb: 1.5 }} />
                  {[
                    { label: 'Key Number', value: profileView.keyNumber },
                    { label: 'Register No', value: profileView.registrationNumber },
                    { label: 'Chassis No', value: profileView.chassisNumber },
                    { label: 'Engine No', value: profileView.engineNumber },
                  ].map(({ label, value }) => (
                    <Box key={label} sx={{ mb: 1.25 }}>
                      <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-all' }}>{value || '-'}</Typography>
                    </Box>
                  ))}
                </Paper>

                {/* Metrics */}
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <SpeedRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Metrics</Typography>
                  </Stack>
                  <Divider sx={{ mb: 1.5 }} />
                  <Stack direction="row" spacing={1.5} sx={{ mb: 1 }}>
                    <Box sx={{ flex: 1, textAlign: 'center', p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                      <Typography variant="caption" color="text.secondary" display="block">Odometer</Typography>
                      <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{profileView.odometer}</Typography>
                      <Typography variant="caption" color="text.secondary">KM</Typography>
                    </Box>
                    <Box sx={{ flex: 1, textAlign: 'center', p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                      <Typography variant="caption" color="text.secondary" display="block">Engine Hrs</Typography>
                      <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{profileView.engineHours}</Typography>
                      <Typography variant="caption" color="text.secondary">hrs</Typography>
                    </Box>
                  </Stack>
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="caption" color="text.secondary" display="block">Ownership</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{profileView.currentOwnership}</Typography>
                  </Box>
                </Paper>
              </Box>

              {/* ── RIGHT PANEL ── */}
              <Box sx={{ flex: 1, minWidth: 0 }}>

                {/* Supplier & Assignment */}
                <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <HandshakeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Supplier & Assignment</Typography>
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  <Grid container spacing={2}>
                    {[
                      { label: 'Supplier', value: profileView.supplierName, icon: <HandshakeRoundedIcon fontSize="small" /> },
                      { label: 'Current Ownership', value: profileView.currentOwnership, icon: <BadgeRoundedIcon fontSize="small" /> },
                    ].map(({ label, value, icon }) => (
                      <Grid item xs={12} sm={6} key={label}>
                        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                          <Box sx={{ color: 'primary.main', mt: 0.25, flexShrink: 0 }}>{icon}</Box>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{value || '-'}</Typography>
                          </Box>
                        </Box>
                      </Grid>
                    ))}
                  </Grid>
                </Paper>

                {/* Vehicle Specifications */}
                <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <DirectionsCarRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Vehicle Specifications</Typography>
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  <Grid container spacing={2}>
                    {[
                      { label: 'Vehicle Type', value: profileView.vehicleType, icon: <DirectionsCarRoundedIcon fontSize="small" /> },
                      { label: 'Brand', value: profileView.brand, icon: <NumbersRoundedIcon fontSize="small" /> },
                      { label: 'Model', value: profileView.model, icon: <BuildRoundedIcon fontSize="small" /> },
                      { label: 'Manufacture Year', value: profileView.manufactureYear, icon: <CalendarMonthRoundedIcon fontSize="small" /> },
                      { label: 'Color', value: profileView.color, icon: <BadgeRoundedIcon fontSize="small" /> },
                    ].map(({ label, value, icon }) => (
                      <Grid item xs={12} sm={6} md={4} key={label}>
                        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                          <Box sx={{ color: 'secondary.main', mt: 0.25, flexShrink: 0 }}>{icon}</Box>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{value || '-'}</Typography>
                          </Box>
                        </Box>
                      </Grid>
                    ))}
                  </Grid>
                </Paper>

                {/* Complete Vehicle Details */}
                <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <BadgeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Complete Vehicle Details</Typography>
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  <Grid container spacing={2}>
                    {[
                      { label: 'Supplier', value: profileView.supplierName },
                      { label: 'Supplier Code', value: profileView.supplierCode },
                      { label: 'Vehicle Type', value: profileView.vehicleType },
                      { label: 'Vehicle Category', value: profileView.category },
                      { label: 'Manufacture Brand', value: profileView.brand },
                      { label: 'Vehicle Model', value: profileView.model },
                      { label: 'Register Number', value: profileView.registrationNumber },
                      { label: 'Chassis Number', value: profileView.chassisNumber },
                      { label: 'Engine Number', value: profileView.engineNumber },
                      { label: 'Identification Code', value: profileView.keyNumber },
                      { label: 'Vehicle Image URL', value: profileView.vehicleImage },
                      { label: 'Manufacture Year', value: profileView.manufactureYear },
                      { label: 'Color', value: profileView.color },
                      { label: 'Ownership Type', value: profileView.ownershipType },
                      { label: 'Current Ownership', value: profileView.currentOwnership },
                      { label: 'Distributor', value: profileView.distributor },
                      { label: 'Previous Owners', value: profileView.previousOwners },
                      { label: 'Vehicle Condition', value: profileView.vehicleCondition },
                      { label: 'Operational Status', value: profileView.operationalStatus },
                      { label: 'Initial Odometer KM', value: profileView.initialOdometer },
                      { label: 'Current Odometer KM', value: profileView.odometer },
                      { label: 'Total Engine Hours', value: profileView.engineHours },
                      { label: 'Consumption Method', value: profileView.consumptionMethod },
                      { label: 'Rated Efficiency (KMPL)', value: profileView.ratedEfficiency },
                      { label: 'Rated Consumption (LPH)', value: profileView.ratedConsumption },
                      { label: 'Is Active', value: profileView.isActive ? 'true' : 'false' },
                      { label: 'Notes', value: profileView.notes },
                    ].map(({ label, value }) => (
                      <Grid item xs={12} sm={6} md={4} key={label}>
                        <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                          <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{value || '-'}</Typography>
                        </Box>
                      </Grid>
                    ))}
                  </Grid>
                </Paper>

                {/* Vehicle Registration */}
                <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <BadgeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Vehicle Registration</Typography>
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  {!registrationRows ? historyStatus(registrationRows) : !regView ? (
                    <Typography variant="body2" color="text.secondary">No registration data found.</Typography>
                  ) : (
                    <Grid container spacing={2}>
                      {[
                        { label: 'Registration Number', value: regView.registrationNumber },
                        { label: 'Registration Date', value: regView.registrationDate },
                        { label: 'Registration Expiry', value: regView.registrationExpiry },
                        { label: 'RC Status', value: regView.rcStatus },
                        { label: 'Notes', value: regView.notes },
                        { label: 'Is Current', value: regView.isCurrent },
                      ].map(({ label, value }) => (
                        <Grid item xs={12} sm={6} md={4} key={label}>
                          <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{value || '-'}</Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Paper>

                {/* Vehicle Insurance */}
                <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <BadgeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Vehicle Insurance</Typography>
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  {!insuranceRows ? historyStatus(insuranceRows) : !insView ? (
                    <Typography variant="body2" color="text.secondary">No insurance data found.</Typography>
                  ) : (
                    <Grid container spacing={2}>
                      {[
                        { label: 'Insurance Company', value: insView.insuranceCompany },
                        { label: 'Policy Number', value: insView.policyNumber },
                        { label: 'Policy Start', value: insView.policyStartDate },
                        { label: 'Policy Expiry', value: insView.policyExpiryDate },
                        { label: 'Status', value: insView.insuranceStatus },
                        { label: 'Is Current', value: insView.isCurrent },
                      ].map(({ label, value }) => (
                        <Grid item xs={12} sm={6} md={4} key={label}>
                          <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{value || '-'}</Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Paper>

                {/* Vehicle Fitness Certificate */}
                <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <BadgeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Vehicle Fitness Certificate</Typography>
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  {!fitnessRows ? historyStatus(fitnessRows) : !fitView ? (
                    <Typography variant="body2" color="text.secondary">No fitness certificate data found.</Typography>
                  ) : (
                    <Grid container spacing={2}>
                      {[
                        { label: 'Certificate Number', value: fitView.certificateNumber },
                        { label: 'Issue Date', value: fitView.issueDate },
                        { label: 'Expiry Date', value: fitView.expiryDate },
                        { label: 'Status', value: fitView.fitnessStatus },
                        { label: 'Remarks', value: fitView.remarks },
                        { label: 'Is Current', value: fitView.isCurrent },
                      ].map(({ label, value }) => (
                        <Grid item xs={12} sm={6} md={4} key={label}>
                          <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{value || '-'}</Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Paper>

                {/* Vehicle Emission Test */}
                <Paper variant="outlined" sx={{ p: 2.5, mb: 2, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <BadgeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Vehicle Emission Test</Typography>
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  {!pucRows ? historyStatus(pucRows) : !pucView ? (
                    <Typography variant="body2" color="text.secondary">No emission test data found.</Typography>
                  ) : (
                    <Grid container spacing={2}>
                      {[
                        { label: 'Certificate Number', value: pucView.certificateNumber },
                        { label: 'Issue Date', value: pucView.issueDate },
                        { label: 'Expiry Date', value: pucView.expiryDate },
                        { label: 'Test Result', value: pucView.testResult },
                        { label: 'Status', value: pucView.pucStatus },
                        { label: 'Is Current', value: pucView.isCurrent },
                      ].map(({ label, value }) => (
                        <Grid item xs={12} sm={6} md={4} key={label}>
                          <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
                            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{value || '-'}</Typography>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Paper>

                {/* Notes */}
                <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                    <BadgeRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Notes</Typography>
                  </Stack>
                  <Divider sx={{ mb: 1.5 }} />
                  <Typography variant="body2" color={profileView.notes === '-' ? 'text.secondary' : 'text.primary'}>
                    {profileView.notes || 'No notes available.'}
                  </Typography>
                </Paper>
              </Box>
            </Stack>
          )}
        </>
      )}

      {/* ── TAB 1: Registration History ── */}
      {innerTab === 1 && renderHistoryTable('registration', registrationRows, {
        title: 'Hired Vehicle Registration History',
        addLabel: 'Add Registration',
        headers: ['Registration Number', 'Registration Date', 'Expiry Date', 'RC Status'],
        render: (r) => [r?.registrationNumber || r?.registration_number || '-', r?.registrationDate || r?.registration_date || '-', r?.registrationExpiry || r?.registration_expiry || '-', r?.rcStatus || r?.rc_status || '-'],
      })}

      {/* ── TAB 2: Insurance History ── */}
      {innerTab === 2 && renderHistoryTable('insurance', insuranceRows, {
        title: 'Hired Vehicle Insurance History',
        addLabel: 'Add Insurance',
        headers: ['Insurance Company', 'Policy Number', 'Policy Start', 'Policy Expiry', 'Status'],
        render: (r) => [r?.insuranceCompany || r?.insurance_company || '-', r?.policyNumber || r?.policy_number || '-', r?.policyStartDate || r?.policy_start_date || '-', r?.policyExpiryDate || r?.policy_expiry_date || '-', r?.insuranceStatus || r?.insurance_status || '-'],
      })}

      {/* ── TAB 3: Fitness Certificate History ── */}
      {innerTab === 3 && renderHistoryTable('fitness', fitnessRows, {
        title: 'Hired Vehicle Fitness Certificate History',
        addLabel: 'Add Fitness Certificate',
        headers: ['Certificate Number', 'Issue Date', 'Expiry Date', 'Status'],
        render: (r) => [r?.certificateNumber || r?.certificate_number || '-', r?.issueDate || r?.issue_date || '-', r?.expiryDate || r?.expiry_date || '-', r?.fitnessStatus || r?.fitness_status || '-'],
      })}

      {/* ── TAB 4: Emission Test History ── */}
      {innerTab === 4 && renderHistoryTable('puc', pucRows, {
        title: 'Hired Vehicle Emission Test History',
        addLabel: 'Add Emission Test',
        headers: ['Certificate Number', 'Issue Date', 'Expiry Date', 'Result', 'Status'],
        render: (r) => [r?.certificateNumber || r?.certificate_number || '-', r?.issueDate || r?.issue_date || '-', r?.expiryDate || r?.expiry_date || '-', r?.testResult || r?.test_result || '-', r?.pucStatus || r?.puc_status || '-'],
      })}

      {/* ── Edit / Create / View Dialog ── */}
      <Dialog open={!!dialog.type} onClose={closeDialog} fullWidth maxWidth="sm">
        <DialogTitle>{isViewMode ? 'View' : (dialog.mode === 'edit' ? 'Edit' : 'Add')} {dialog.type || ''}</DialogTitle>
        <DialogContent dividers>
          {error && <Alert severity="error">{error}</Alert>}
          {dialog.type === 'registration' && (
            <Grid container spacing={2} sx={{ mt: 0.2 }}>
              <Grid item xs={12}><TextField disabled={saving || isViewMode} fullWidth size="small" label="Registration Number" value={regForm.registrationNumber} onChange={(e) => setRegForm((p) => ({ ...p, registrationNumber: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Registration Date" InputLabelProps={{ shrink: true }} value={regForm.registrationDate} onChange={(e) => setRegForm((p) => ({ ...p, registrationDate: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Expiry Date" InputLabelProps={{ shrink: true }} value={regForm.registrationExpiry} onChange={(e) => setRegForm((p) => ({ ...p, registrationExpiry: e.target.value }))} /></Grid>
              <Grid item xs={12}><FormControl fullWidth size="small" disabled={saving || isViewMode}><InputLabel id="registration-rc-status-label">RC Status</InputLabel><Select labelId="registration-rc-status-label" value={regForm.rcStatus} label="RC Status" onChange={(e) => setRegForm((p) => ({ ...p, rcStatus: e.target.value }))}><MenuItem value="Valid">Valid</MenuItem><MenuItem value="Expired">Expired</MenuItem><MenuItem value="Suspended">Suspended</MenuItem></Select></FormControl></Grid>
              <Grid item xs={12}><TextField disabled={saving || isViewMode} fullWidth size="small" label="Notes" value={regForm.notes} onChange={(e) => setRegForm((p) => ({ ...p, notes: e.target.value }))} /></Grid>
            </Grid>
          )}
          {dialog.type === 'insurance' && (
            <Grid container spacing={2} sx={{ mt: 0.2 }}>
              <Grid item xs={12}><TextField disabled={saving || isViewMode} fullWidth size="small" label="Insurance Company" value={insForm.insuranceCompany} onChange={(e) => setInsForm((p) => ({ ...p, insuranceCompany: e.target.value }))} /></Grid>
              <Grid item xs={12}><TextField disabled={saving || isViewMode} fullWidth size="small" label="Policy Number" value={insForm.policyNumber} onChange={(e) => setInsForm((p) => ({ ...p, policyNumber: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Policy Start" InputLabelProps={{ shrink: true }} value={insForm.policyStartDate} onChange={(e) => setInsForm((p) => ({ ...p, policyStartDate: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Policy Expiry" InputLabelProps={{ shrink: true }} value={insForm.policyExpiryDate} onChange={(e) => setInsForm((p) => ({ ...p, policyExpiryDate: e.target.value }))} /></Grid>
              <Grid item xs={12}><FormControl fullWidth size="small" disabled={saving || isViewMode}><InputLabel id="insurance-status-label">Status</InputLabel><Select labelId="insurance-status-label" value={insForm.insuranceStatus} label="Status" onChange={(e) => setInsForm((p) => ({ ...p, insuranceStatus: e.target.value }))}><MenuItem value="Active">Active</MenuItem><MenuItem value="Expired">Expired</MenuItem><MenuItem value="Cancelled">Cancelled</MenuItem></Select></FormControl></Grid>
            </Grid>
          )}
          {dialog.type === 'fitness' && (
            <Grid container spacing={2} sx={{ mt: 0.2 }}>
              <Grid item xs={12}><TextField disabled={saving || isViewMode} fullWidth size="small" label="Certificate Number" value={fitForm.certificateNumber} onChange={(e) => setFitForm((p) => ({ ...p, certificateNumber: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Issue Date" InputLabelProps={{ shrink: true }} value={fitForm.issueDate} onChange={(e) => setFitForm((p) => ({ ...p, issueDate: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Expiry Date" InputLabelProps={{ shrink: true }} value={fitForm.expiryDate} onChange={(e) => setFitForm((p) => ({ ...p, expiryDate: e.target.value }))} /></Grid>
              <Grid item xs={12}><FormControl fullWidth size="small" disabled={saving || isViewMode}><InputLabel id="fitness-status-label">Status</InputLabel><Select labelId="fitness-status-label" value={fitForm.fitnessStatus} label="Status" onChange={(e) => setFitForm((p) => ({ ...p, fitnessStatus: e.target.value }))}><MenuItem value="Valid">Valid</MenuItem><MenuItem value="Expired">Expired</MenuItem></Select></FormControl></Grid>
            </Grid>
          )}
          {dialog.type === 'puc' && (
            <Grid container spacing={2} sx={{ mt: 0.2 }}>
              <Grid item xs={12}><TextField disabled={saving || isViewMode} fullWidth size="small" label="Certificate Number" value={pucForm.certificateNumber} onChange={(e) => setPucForm((p) => ({ ...p, certificateNumber: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Issue Date" InputLabelProps={{ shrink: true }} value={pucForm.issueDate} onChange={(e) => setPucForm((p) => ({ ...p, issueDate: e.target.value }))} /></Grid>
              <Grid item xs={6}><TextField disabled={saving || isViewMode} fullWidth size="small" type="date" label="Expiry Date" InputLabelProps={{ shrink: true }} value={pucForm.expiryDate} onChange={(e) => setPucForm((p) => ({ ...p, expiryDate: e.target.value }))} /></Grid>
              <Grid item xs={6}><FormControl fullWidth size="small" disabled={saving || isViewMode}><InputLabel id="puc-result-label">Result</InputLabel><Select labelId="puc-result-label" value={pucForm.testResult} label="Result" onChange={(e) => setPucForm((p) => ({ ...p, testResult: e.target.value }))}><MenuItem value="Pass">Pass</MenuItem><MenuItem value="Fail">Fail</MenuItem></Select></FormControl></Grid>
              <Grid item xs={6}><FormControl fullWidth size="small" disabled={saving || isViewMode}><InputLabel id="puc-status-label">Status</InputLabel><Select labelId="puc-status-label" value={pucForm.pucStatus} label="Status" onChange={(e) => setPucForm((p) => ({ ...p, pucStatus: e.target.value }))}><MenuItem value="Valid">Valid</MenuItem><MenuItem value="Expired">Expired</MenuItem></Select></FormControl></Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={closeDialog}>Close</Button>
          {isViewMode ? (
            <>
              <Button variant="outlined" disabled={saving || !dialog.id} onClick={() => setDialog((p) => ({ ...p, mode: 'edit' }))}>Edit</Button>
              <Button color="error" variant="outlined" disabled={saving || !dialog.id} onClick={() => deleteRow(dialog.type, dialog.id)}>Delete</Button>
            </>
          ) : (
            <Button variant="contained" disabled={saving} onClick={submitDialog}>{dialog.mode === 'edit' ? 'Update' : 'Save'}</Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
}
