import { Fragment, lazy, Suspense, useState } from 'react';
import { reportURL } from '../../fleetops/src/enterprise/reporting.ts';
function VehicleReport({ path, children }) {
  const { auth } = useAuth();
  const [embedded, setEmbedded] = useState(false);
  const report = <Fragment key={JSON.stringify([auth?.companyId, auth?.companyCode, auth?.superAdmin])}>{children}</Fragment>;
  const url = reportURL(path, window.location.search);
  if (new URLSearchParams(window.location.search).get('legacy') === '1') return report;
  return <section>
    <p>
      <a href={url}>Open FleetOps preview with browser-local data</a>{' '}
      <button type="button" aria-expanded={embedded} onClick={() => setEmbedded(!embedded)}>
        {embedded ? 'Hide preview' : 'Show preview here'}
      </button>
    </p>
    {embedded && <iframe title="FleetOps report" src={url} style={{ width: '100%', height: '80vh', border: 0 }} />}
    {report}
  </section>;
}
import { Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from '../layout/MainLayout';
const AdminApiConsolePage = lazy(() => import('../pages/AdminApiConsolePage'));
const EnumLookupTablesPage = lazy(() => import('../pages/EnumLookupTablesPage'));
const BranchesPage = lazy(() => import('../pages/BranchesPage'));
const CompaniesPage = lazy(() => import('../pages/CompaniesPage'));
const DashboardConfigPage = lazy(() => import('../pages/DashboardConfigPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const DepartmentsPage = lazy(() => import('../pages/DepartmentsPage'));
const EmployeeGradePage = lazy(() => import('../pages/employee_hr_management/employee_grade/EmployeeGradePage'));
const EmployeeViewDetailsPage = lazy(() => import('../pages/employee_hr_management/employee/EmployeeViewDetailsPage'));
const EmployeeDetailsPage = lazy(() => import('../pages/employee_hr_management/employee/EmployeeDetailsPage'));
const EmployeeSkillPage = lazy(() => import('../pages/employee_hr_management/employee_skill/EmployeeSkillPage'));
const EmployeeTrainingPage = lazy(() => import('../pages/employee_hr_management/employee_training/EmployeeTrainingPage'));
const AttendancePage = lazy(() => import('../pages/employee_hr_management/attendance/AttendancePage'));
const OvertimeRequestPage = lazy(() => import('../pages/employee_hr_management/overtime_request/OvertimeRequestPage'));
const LeaveTypePage = lazy(() => import('../pages/employee_hr_management/leave_type/LeaveTypePage'));
const LeaveApplicationPage = lazy(() => import('../pages/employee_hr_management/leave_application/LeaveApplicationPage'));
const RationPolicyPage = lazy(() => import('../pages/employee_hr_management/ration_policy/RationPolicyPage'));
const RationDistributionPage = lazy(() => import('../pages/employee_hr_management/ration_distribution/RationDistributionPage'));
const EmployeeAdvancePage = lazy(() => import('../pages/employee_hr_management/employee_advance/EmployeeAdvancePage'));
const PayrollPage = lazy(() => import('../pages/employee_hr_management/payroll/PayrollPage'));
const PayrollDeductionPage = lazy(() => import('../pages/employee_hr_management/payroll_deduction/PayrollDeductionPage'));
const ProjectsPage = lazy(() => import('../pages/ProjectsPage'));
const WorkshopsPage = lazy(() => import('../pages/WorkshopsPage'));
const ProfileSettingsPage = lazy(() => import('../pages/ProfileSettingsPage'));
const PermissionPage = lazy(() => import('../pages/role_permission_system/permission/PermissionPage'));
const RoleHierarchyPage = lazy(() => import('../pages/role_permission_system/role_hierarchy/RoleHierarchyPage'));
const RolePage = lazy(() => import('../pages/role_permission_system/role/RolePage'));
const RolePermissionPage = lazy(() => import('../pages/role_permission_system/role_permission/RolePermissionPage'));
const RoleServicePermissionPage = lazy(() => import('../pages/role_permission_system/role_service_permission/RoleServicePermissionPage'));
const SystemModulePage = lazy(() => import('../pages/role_permission_system/system_module/SystemModulePage'));
const SystemServicePage = lazy(() => import('../pages/role_permission_system/system_service/SystemServicePage'));
const UserDataScopePage = lazy(() => import('../pages/role_permission_system/user_data_scope/UserDataScopePage'));
const UserPermissionPage = lazy(() => import('../pages/role_permission_system/user_permission/UserPermissionPage'));
const UserRolePage = lazy(() => import('../pages/role_permission_system/user_role/UserRolePage'));
const UserServiceAccessPage = lazy(() => import('../pages/role_permission_system/user_service_acces/UserServiceAccessPage'));
const AppUserPage = lazy(() => import('../pages/role_permission_system/app_user/AppUserPage'));
const UserSessionPage = lazy(() => import('../pages/role_permission_system/user_session/UserSessionPage'));
const LoginHistoryPage = lazy(() => import('../pages/role_permission_system/login_history/LoginHistoryPage'));
const UserHistoryPage = lazy(() => import('../pages/role_permission_system/user_history/UserHistoryPage'));
const VehicleDetailsPage = lazy(() => import('../pages/VehicleDetailsPage'));
const VehicleCategoryPage = lazy(() => import('../pages/vehicle_management/vehicle_category/VehicleCategoryPage'));
const VehicleTypePage = lazy(() => import('../pages/vehicle_management/vehicle_type/VehicleTypePage'));
const VehicleManufacturerPage = lazy(() => import('../pages/vehicle_management/vehicle_manufacturer/VehicleManufacturerPage'));
const DistributorPage = lazy(() => import('../pages/vehicle_management/distributor/DistributorPage'));
const ManufacturerCategoryPage = lazy(() => import('../pages/vehicle_management/manufacturer_category/ManufacturerCategoryPage'));
const VehicleModelPage = lazy(() => import('../pages/vehicle_management/vehicle_model/VehicleModelPage'));
const VehicleModelVariantPage = lazy(() => import('../pages/vehicle_management/vehicle_model_variant/VehicleModelVariantPage'));
const CompanyVehiclePage = lazy(() => import('../pages/vehicle_management/company_vehicle/CompanyVehiclePage'));
const CompanyVehicleQrDetailsPage = lazy(() => import('../pages/vehicle_management/company_vehicle/CompanyVehicleQrDetailsPage'));
const HiredVehiclePage = lazy(() => import('../pages/vehicle_management/hired_vehicle/HiredVehiclePage'));
const HiredVehicleIdTypePage = lazy(() => import('../pages/vehicle_management/hired_vehicle_id_type/HiredVehicleIdTypePage'));
const CompanyVehicleIdTypePage = lazy(() => import('../pages/vehicle_management/company_vehicle_id_type/CompanyVehicleIdTypePage'));
const VehicleDailyActivityPage = lazy(() => import('../pages/vehicle_management/vehicle_daily_activity/VehicleDailyActivityPage'));
const VehicleRunningLogPage = lazy(() => import('../pages/vehicle_management/vehicle_running_log/VehicleRunningLogPage'));
const VehicleDailySummaryPage = lazy(() => import('../pages/vehicle_management/vehicle_daily_summary/VehicleDailySummaryPage'));
const VehicleOperatingCostPage = lazy(() => import('../pages/vehicle_management/vehicle_operating_cost/VehicleOperatingCostPage'));
const VehicleTransferPage = lazy(() => import('../pages/vehicle_management/vehicle_transfer/VehicleTransferPage'));
const MaintenanceManagementPage = lazy(() => import('../pages/vehicle_management/MaintenanceManagementPage'));
const BreakdownRecordPage = lazy(() => import('../pages/vehicle_management/breakdown_record/BreakdownRecordPage'));
const MaintenanceAssignmentPage = lazy(() => import('../pages/vehicle_management/maintenance_assignment/MaintenanceAssignmentPage'));
const MaintenancePlanPage = lazy(() => import('../pages/vehicle_management/maintenance_plan/MaintenancePlanPage'));
const MaintenancePlanItemPage = lazy(() => import('../pages/vehicle_management/maintenance_plan_item/MaintenancePlanItemPage'));
const MaintenanceProgramPage = lazy(() => import('../pages/vehicle_management/maintenance_program/MaintenanceProgramPage'));
const MaintenanceProgramTemplatePage = lazy(() => import('../pages/vehicle_management/maintenance_program_template/MaintenanceProgramTemplatePage'));
const MaintenanceRecordPage = lazy(() => import('../pages/vehicle_management/maintenance_record/MaintenanceRecordPage'));
const MaintenanceSchedulePage = lazy(() => import('../pages/vehicle_management/maintenance_schedule/MaintenanceSchedulePage'));
const MaintenanceStandardPage = lazy(() => import('../pages/vehicle_management/maintenance_standard/MaintenanceStandardPage'));
const MaintenanceStrategyPage = lazy(() => import('../pages/vehicle_management/maintenance_strategy/MaintenanceStrategyPage'));
const RepairJobPage = lazy(() => import('../pages/vehicle_management/repair_job/RepairJobPage'));
const VehicleMaintenanceProgramPage = lazy(() => import('../pages/vehicle_management/vehicle_maintenance_program/VehicleMaintenanceProgramPage'));
const VehicleMaintenanceProgramAssignmentPage = lazy(() => import('../pages/vehicle_management/vehicle_maintenance_program_assignment/VehicleMaintenanceProgramAssignmentPage'));
const VehicleFilterTypePage = lazy(() => import('../pages/vehicle_management/vehicle_filter_type/VehicleFilterTypePage'));
const VehicleFilterPage = lazy(() => import('../pages/vehicle_management/vehicle_filter/VehicleFilterPage'));
const SupplierManagementPage = lazy(() => import('../pages/supplier_management/SupplierManagementPage'));
const VehicleReportDashboardPage = lazy(() => import('../pages/vehicle_reports/VehicleReportDashboardPage'));
const VehicleLicenseReportPage = lazy(() => import('../pages/vehicle_reports/VehicleLicenseReportPage'));
const VehicleInsuranceReportPage = lazy(() => import('../pages/vehicle_reports/VehicleInsuranceReportPage'));
const VehicleFitnessReportPage = lazy(() => import('../pages/vehicle_reports/VehicleFitnessReportPage'));
const VehicleEmissionReportPage = lazy(() => import('../pages/vehicle_reports/VehicleEmissionReportPage'));
const CompanyWiseVehicleReportPage = lazy(() => import('../pages/vehicle_reports/CompanyWiseVehicleReportPage'));
const ProjectWiseVehicleReportPage = lazy(() => import('../pages/vehicle_reports/ProjectWiseVehicleReportPage'));
const VehicleRunningDetailReportPage = lazy(() => import('../pages/vehicle_reports/VehicleRunningDetailReportPage'));
const VehicleAbnormalDetectionReportPage = lazy(() => import('../pages/vehicle_reports/VehicleAbnormalDetectionReportPage'));
import { useAuth } from './AuthContext';

function AdminOnly({ children }) {
  const { auth } = useAuth();
  if (!(auth?.superAdmin || auth?.companyAdmin)) return <Navigate to="/" replace />;
  return children;
}

export default function AppRoutes() {
  return (
    <MainLayout>
      <Suspense fallback={<p role="status">Loading page…</p>}>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/companies" element={<CompaniesPage />} />
        <Route path="/branches" element={<BranchesPage />} />
        <Route path="/departments" element={<DepartmentsPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/workshops" element={<WorkshopsPage />} />
        <Route path="/employee-grades" element={<EmployeeGradePage />} />
        <Route path="/employee-view-details" element={<EmployeeViewDetailsPage />} />
        <Route path="/employees" element={<EmployeeDetailsPage />} />
        <Route path="/employee-skills" element={<EmployeeSkillPage />} />
        <Route path="/employee-trainings" element={<EmployeeTrainingPage />} />
        <Route path="/attendances" element={<AttendancePage />} />
        <Route path="/overtime-requests" element={<OvertimeRequestPage />} />
        <Route path="/leave-types" element={<LeaveTypePage />} />
        <Route path="/leave-applications" element={<LeaveApplicationPage />} />
        <Route path="/ration-policies" element={<RationPolicyPage />} />
        <Route path="/ration-distributions" element={<RationDistributionPage />} />
        <Route path="/employee-advances" element={<EmployeeAdvancePage />} />
        <Route path="/payrolls" element={<PayrollPage />} />
        <Route path="/payroll-deductions" element={<PayrollDeductionPage />} />
        <Route path="/system-modules" element={<AdminOnly><SystemModulePage /></AdminOnly>} />
        <Route path="/permissions" element={<AdminOnly><PermissionPage /></AdminOnly>} />
        <Route path="/roles" element={<AdminOnly><RolePage /></AdminOnly>} />
        <Route path="/role-permissions" element={<AdminOnly><RolePermissionPage /></AdminOnly>} />
        <Route path="/role-service-permissions" element={<AdminOnly><RoleServicePermissionPage /></AdminOnly>} />
        <Route path="/role-hierarchies" element={<AdminOnly><RoleHierarchyPage /></AdminOnly>} />
        <Route path="/user-roles" element={<AdminOnly><UserRolePage /></AdminOnly>} />
        <Route path="/user-permissions" element={<AdminOnly><UserPermissionPage /></AdminOnly>} />
        <Route path="/user-service-access" element={<AdminOnly><UserServiceAccessPage /></AdminOnly>} />
        <Route path="/user-data-scopes" element={<AdminOnly><UserDataScopePage /></AdminOnly>} />
        <Route path="/app-users" element={<AdminOnly><AppUserPage /></AdminOnly>} />
        <Route path="/user-sessions" element={<AdminOnly><UserSessionPage /></AdminOnly>} />
        <Route path="/login-histories" element={<AdminOnly><LoginHistoryPage /></AdminOnly>} />
        <Route path="/user-histories" element={<AdminOnly><UserHistoryPage /></AdminOnly>} />
        <Route path="/system-services" element={<AdminOnly><SystemServicePage /></AdminOnly>} />
        <Route path="/vehicles" element={<VehicleDetailsPage />} />
        <Route path="/vehicle-categories" element={<VehicleCategoryPage />} />
        <Route path="/vehicle-types" element={<VehicleTypePage />} />
        <Route path="/vehicle-manufacturers" element={<VehicleManufacturerPage />} />
        <Route path="/distributors" element={<DistributorPage />} />
        <Route path="/manufacturer-categories" element={<ManufacturerCategoryPage />} />
        <Route path="/vehicle-models" element={<VehicleModelPage />} />
        <Route path="/vehicle-model-variants" element={<VehicleModelVariantPage />} />
        <Route path="/company-vehicles" element={<CompanyVehiclePage />} />
        <Route path="/vehicle-qr-details" element={<CompanyVehicleQrDetailsPage />} />
        <Route path="/hired-vehicles" element={<HiredVehiclePage />} />
        <Route path="/hired-vehicle-types" element={<HiredVehicleIdTypePage />} />
        <Route path="/company-vehicle-types" element={<CompanyVehicleIdTypePage />} />
        <Route path="/vehicle-daily-activities" element={<VehicleDailyActivityPage />} />
        <Route path="/vehicle-running-logs" element={<VehicleRunningLogPage />} />
        <Route path="/vehicle-daily-summaries" element={<VehicleDailySummaryPage />} />
        <Route path="/vehicle-operating-costs" element={<VehicleOperatingCostPage />} />
        <Route path="/vehicle-transfers" element={<VehicleTransferPage />} />
        <Route path="/maintenance-management" element={<MaintenanceManagementPage />} />
        <Route path="/breakdown-records" element={<BreakdownRecordPage />} />
        <Route path="/maintenance-assignments" element={<MaintenanceAssignmentPage />} />
        <Route path="/maintenance-plans" element={<MaintenancePlanPage />} />
        <Route path="/maintenance-plan-items" element={<MaintenancePlanItemPage />} />
        <Route path="/maintenance-programs" element={<MaintenanceProgramPage />} />
        <Route path="/maintenance-program-templates" element={<MaintenanceProgramTemplatePage />} />
        <Route path="/maintenance-records" element={<MaintenanceRecordPage />} />
        <Route path="/maintenance-schedules" element={<MaintenanceSchedulePage />} />
        <Route path="/maintenance-standards" element={<MaintenanceStandardPage />} />
        <Route path="/maintenance-strategies" element={<MaintenanceStrategyPage />} />
        <Route path="/repair-jobs" element={<RepairJobPage />} />
        <Route path="/vehicle-maintenance-programs" element={<VehicleMaintenanceProgramPage />} />
        <Route path="/vehicle-maintenance-program-assignments" element={<VehicleMaintenanceProgramAssignmentPage />} />
        <Route path="/vehicle-filter-types" element={<VehicleFilterTypePage />} />
        <Route path="/vehicle-filters" element={<VehicleFilterPage />} />
        <Route path="/suppliers" element={<SupplierManagementPage />} />
        <Route path="/suppliers/details" element={<SupplierManagementPage />} />
        <Route path="/vehicle-reports/dashboard" element={<VehicleReport key="dashboard" path="dashboard"><VehicleReportDashboardPage /></VehicleReport>} />
        <Route path="/vehicle-reports/license" element={<VehicleReport key="license" path="license"><VehicleLicenseReportPage /></VehicleReport>} />
        <Route path="/vehicle-reports/insurance" element={<VehicleReport key="insurance" path="insurance"><VehicleInsuranceReportPage /></VehicleReport>} />
        <Route path="/vehicle-reports/fitness" element={<VehicleReport key="fitness" path="fitness"><VehicleFitnessReportPage /></VehicleReport>} />
        <Route path="/vehicle-reports/emission" element={<VehicleReport key="emission" path="emission"><VehicleEmissionReportPage /></VehicleReport>} />
        <Route path="/vehicle-reports/company-wise" element={<VehicleReport key="company-wise" path="company-wise"><CompanyWiseVehicleReportPage /></VehicleReport>} />
        <Route path="/vehicle-reports/project-wise" element={<VehicleReport key="project-wise" path="project-wise"><ProjectWiseVehicleReportPage projectsOnly /></VehicleReport>} />
        <Route path="/vehicle-reports/location-wise" element={<VehicleReport key="location-wise" path="location-wise"><ProjectWiseVehicleReportPage /></VehicleReport>} />
        <Route path="/vehicle-reports/running-details" element={<VehicleReport key="running-details" path="running-details"><VehicleRunningDetailReportPage /></VehicleReport>} />
        <Route path="/vehicle-reports/abnormal-detections" element={<VehicleReport key="abnormal-detections" path="abnormal-detections"><VehicleAbnormalDetectionReportPage /></VehicleReport>} />
        <Route path="/dashboard-config" element={<AdminOnly><DashboardConfigPage /></AdminOnly>} />
        <Route path="/admin-console" element={<AdminOnly><AdminApiConsolePage /></AdminOnly>} />
        <Route path="/enum-lookup-tables" element={<AdminOnly><EnumLookupTablesPage /></AdminOnly>} />
        <Route path="/profile-settings" element={<ProfileSettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </MainLayout>
  );
}
