import { companyIdOf, readReportRows } from './reportRows';
import { downloadCsv, printRegister } from './reportOutput';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { companyVehicleService } from '../../services/vehicle_management/company_vehicle/companyVehicleService';
import { vehicleFitnessCertificateService } from '../../services/vehicle_management/vehicle_fitness_certificate/vehicleFitnessCertificateService';
import { vehiclePucService } from '../../services/vehicle_management/vehicle_puc/vehiclePucService';
import { useReportCompany } from './reportScope';

const metrics = [
  ['totalVehicles', 'Vehicles', 'company-wise'],
  ['activeVehicles', 'Active vehicles'],
  ['inactiveVehicles', 'Inactive vehicles'],
  ['totalInsuranceRecords', 'Insurance records', 'insurance'],
  ['totalFitnessRecords', 'Fitness certificates', 'fitness'],
  ['totalEmissionRecords', 'Emission certificates', 'emission'],
];

function Overview({ data }) {
  return (
    <Box
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(210px,100%),1fr))', gap: 2 }}
    >
      {metrics.map(([key, label, path]) => (
        <Paper key={key} variant="outlined" sx={{ p: 2 }}>
          <Typography color="text.secondary">{label}</Typography>
          <Typography variant="h4" component="p" fontWeight={700}>
            {data[key] ?? '—'}
          </Typography>
          {path && (
            <Button component={Link} to={'/vehicle-reports/' + path}>
              View {label.toLowerCase()}
            </Button>
          )}
        </Paper>
      ))}
    </Box>
  );
}

const vehicleIdOf = (row) => row.companyVehicleId ?? row.companyvehicleId ?? row.companyvehicle_id;
const vehicleKey = (row, id) => JSON.stringify([companyIdOf(row), String(id)]);
const companyLabel = (row) =>
  row.companyName || row.company_name || row.companyCode || row.company_code || companyIdOf(row) || '—';
const registration = (row) =>
  row.registrationNumber ||
  row.registration_number ||
  row.keyNumber ||
  row.key_number ||
  vehicleIdOf(row) ||
  '—';

async function readList(service, token, companyId) {
  const { rows, partial } = await readReportRows(service.list, token, companyId);
  return { partial, rows: companyId ? rows.filter((row) => companyIdOf(row) === companyId) : rows };
}

async function getReport(kind, token, companyId) {
  if (kind === 'dashboard') {
    const data = await companyVehicleService.overview(token, companyId);
    if (data?.totalVehicles == null) throw Error('Missing overview');
    return { overview: data };
  }
  const fitness = kind === 'fitness';
  const service = fitness ? vehicleFitnessCertificateService : vehiclePucService;
  const [vehicles, certificates] = await Promise.all([
    readList(companyVehicleService, token, companyId),
    kind === 'company-wise' ? null : readList(service, token, companyId),
  ]);
  if (kind === 'company-wise') {
    return {
      partial: vehicles.partial,
      headers: ['Company', 'Registration', 'Vehicle key', 'Brand', 'Model', 'Status'],
      rows: vehicles.rows.map((v) => {
        const active = v.isActive ?? v.is_active;
        return [
          companyLabel(v),
          registration(v),
          v.keyNumber ?? v.key_number,
          v.companyVehicleManufactureBrand ?? v.companyvehicle_manufacture_brand,
          v.companyVehicleModelName ?? v.companyvehicle_model_name,
          active === true ? 'Active' : active === false ? 'Inactive' : 'Unknown',
        ];
      }),
    };
  }
  const index = new Map();
  for (const vehicle of vehicles.rows) {
    const id = vehicleIdOf(vehicle) ?? vehicle.id;
    if (id != null) index.set(vehicleKey(vehicle, id), vehicle);
  }
  return {
    partial: vehicles.partial || certificates.partial,
    headers: [
      'Company',
      'Vehicle',
      'Certificate',
      'Issued',
      'Expiry',
      'Status',
      ...(fitness ? ['Inspection center', 'Authority'] : ['Test result', 'CO %', 'HC ppm']),
    ],
    rows: certificates.rows.map((item) => {
      const v = index.get(vehicleKey(item, vehicleIdOf(item))) ?? item;
      return [
        companyLabel(v),
        registration(v),
        item.certificateNumber ?? item.certificate_number,
        item.issueDate ?? item.issue_date,
        item.expiryDate ?? item.expiry_date,
        ...(fitness
          ? [
              item.fitnessStatus ?? item.fitness_status,
              item.inspectionCenter ?? item.inspection_center,
              item.issuingAuthority ?? item.issuing_authority,
            ]
          : [
              item.pucStatus ?? item.puc_status,
              item.testResult ?? item.test_result,
              item.coEmissionPercent ?? item.co_emission_percent,
              item.hcEmissionPpm ?? item.hc_emission_ppm,
            ]),
      ];
    }),
  };
}

function Results({ report, title }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState({ column: 0, direction: 'asc' });
  const [blocked, setBlocked] = useState(false);
  const sorted = useMemo(() => {
    const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
    return [...report.rows].sort(
      (a, b) =>
        collator.compare(a[sort.column] ?? '', b[sort.column] ?? '') * (sort.direction === 'asc' ? 1 : -1),
    );
  }, [report, sort]);
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? sorted.filter((row) =>
          row.some((value) =>
            String(value ?? '')
              .toLowerCase()
              .includes(query),
          ),
        )
      : sorted;
  }, [sorted, search]);
  const unavailable = report.partial || !rows.length;
  return (
    <>
      {report.partial && (
        <Alert severity="warning">
          Only part of the register was returned. Search and counts cover the loaded records. CSV and print
          require a complete register.
        </Alert>
      )}
      <TextField
        label="Search report"
        type="search"
        size="small"
        value={search}
        onChange={(event) => {
          setPage(0);
          setSearch(event.target.value);
        }}
      />
      <Stack direction="row" spacing={1}>
        <Button disabled={unavailable} onClick={() => downloadCsv(title, report.headers, rows)}>
          CSV
        </Button>
        <Button
          disabled={unavailable}
          onClick={() => setBlocked(!printRegister(title, report.headers, rows))}
        >
          Print
        </Button>
      </Stack>
      {blocked && <Alert severity="warning">Allow pop-ups to print the report.</Alert>}
      <Paper variant="outlined">
        <TableContainer tabIndex={0} role="region" aria-label={title}>
          <Table size="small" aria-label={title}>
            <TableHead>
              <TableRow>
                {report.headers.map((name, column) => (
                  <TableCell key={name} sortDirection={column === sort.column ? sort.direction : false}>
                    <TableSortLabel
                      active={column === sort.column}
                      direction={column === sort.column ? sort.direction : 'asc'}
                      onClick={() => {
                        setPage(0);
                        setSort({
                          column,
                          direction: column === sort.column && sort.direction === 'asc' ? 'desc' : 'asc',
                        });
                      }}
                    >
                      {name}
                    </TableSortLabel>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.slice(page * 25, page * 25 + 25).map((row, i) => (
                <TableRow key={i} hover>
                  {row.map((value, j) => (
                    <TableCell key={j}>{value == null || value === '' ? '—' : String(value)}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {!rows.length && (
          <Typography role="status" sx={{ p: 2 }}>
            {search ? 'No matching records.' : 'No records available.'}
          </Typography>
        )}
        <TablePagination
          component="div"
          count={rows.length}
          page={page}
          rowsPerPage={25}
          rowsPerPageOptions={[]}
          onPageChange={(_, n) => setPage(n)}
        />
      </Paper>
    </>
  );
}

export default function VehicleRegisterReport({ title, kind }) {
  const { token, auth } = useAuth();
  const { companyId, error } = useReportCompany(token, auth);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!token || companyId === null) return;
    let active = true;
    setResult(null);
    getReport(kind, token, companyId)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setResult({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [kind, token, companyId, retry]);
  return (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Typography variant="h5" fontWeight={700}>
        {title}
      </Typography>
      {error ? (
        <Alert severity="error">{error}</Alert>
      ) : !result ? (
        <Typography role="status">Loading report…</Typography>
      ) : result.failed ? (
        <Alert severity="error" action={<Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>}>
          Could not load the report.
        </Alert>
      ) : result.overview ? (
        <Overview data={result.overview} />
      ) : (
        <Results title={title} report={result} />
      )}
    </Stack>
  );
}
