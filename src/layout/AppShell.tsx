import { useEffect, useMemo, useState, type FormEvent, type PropsWithChildren } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import { verigenceLockup } from '../assets/verigenceLockup';
import '../styles/uc03-p2-data-uploads.css';
import type { OperatingRole, UserRole } from '../domain/models';
import { clearOperationalProject, isShellSwitchableProject, resetOperationalContext, selectOperationalOutlet } from '../features/uc03/projectContext';
import { ANDROID_BACK_EVENT } from '../native/AndroidNativeBridge';
import type { OperationalOutletScope } from '../services/audit-core/uc03';
import { getP2Tasks } from '../services/audit-core/uc03P2';
import { getTmTasks } from '../services/audit-core/taskManager';
import ActivityTracker from '../features/task-manager/ActivityTracker';
import AttendanceTrackingSync from '../features/location-tracking/AttendanceTrackingSync';
import TenantAlertBanner from '../features/tenant-alerts/TenantAlertBanner';
import NotificationBell from '../features/notifications/NotificationBell';
import BulkUploadBanner from '../features/uc03-p2/bulk/BulkUploadBanner';
import { useHrAccess, useLeadsAProject } from '../features/hr/hrQueries';
import { ANALYTICS_REPORTS, reportFromParam } from '../features/insights/reportCatalog';
import { useMyFeatures, visibleNavGroups } from '../features/rollout/featureFlags';
import { useMyHrIdentity } from '../features/hr/myIdentity';
import { chooseDisplayName } from '../features/profile/workContext';
import { isDiTestConsoleAvailable } from '../services/di/testConsole';
import { P2_HOME_PATH, P2_NEW_BOOKING_PATH } from '../features/uc03-p2/newBookingPath';
import { syncDeviceDiagnostics } from '../services/security/deviceDiagnostics';
import { useProjectContextStore } from '../store/projectContextStore';
import { useSessionStore } from '../store/sessionStore';
import { useTrackScreens } from '../components/BackLink';
import { PROJECT_ADMINISTRATION_PATH, PROJECT_ONBOARDING_PATH } from '../features/project-admin/projectAdministrationPaths';

type ShellRole = UserRole | OperatingRole;
// ``children``: a group of screens shown as one entry in the left pane, the screens as tabs across
// the top of each of them (product owner 2026-11-13: "Need to combine tabs on left hand pane").
type NavItem = { to: string; label: string; mark: string; roles?: ShellRole[]; devOnly?: boolean; badge?: number; children?: NavItem[] };
type NavGroup = { key: string; label: string; items: NavItem[] };

const c0OperatingRoles: OperatingRole[] = ['PC', 'TL', 'PM', 'CRM', 'EXECUTIVE'];
const operational: ShellRole[] = [...c0OperatingRoles, 'TENANT_ADMIN', 'SUPER_ADMIN'];
// Who still sees the Phase 1 screens: not PC, TL or PM (2026-10-29).
const legacyRoles: ShellRole[] = ['EXECUTIVE', 'TENANT_ADMIN', 'SUPER_ADMIN'];
const admin: ShellRole[] = ['TENANT_ADMIN', 'SUPER_ADMIN'];
// Analytics is read by a Team Lead and above, over their own outlets (product owner 2026-11-10).
const analyticsRoles: ShellRole[] = ['TL', 'PM', 'EXECUTIVE', ...admin];

// Product owner, 19 Nov 2026: two entries, so SuperAdmin does not get lost. Project Onboarding sets
// a Project up (the eight steps); Project Administration holds its running settings.
const projectOnboardingItem: NavItem = {
  to: PROJECT_ONBOARDING_PATH,
  label: 'Project Onboarding',
  mark: 'PO',
  roles: admin,
};

const projectAdministrationItem: NavItem = {
  to: PROJECT_ADMINISTRATION_PATH,
  label: 'Project Administration',
  mark: 'PA',
  roles: ['SUPER_ADMIN'],
};

const createBookingItem: NavItem = {
  // Booking & Delivery's own capture: the only place in Web that uploads.
  to: P2_NEW_BOOKING_PATH,
  label: 'Capture New Booking',
  mark: 'CB',
  roles: ['PC'],
};

// A Reviewer searches too (product owner 2026-11-04); the search is scoped to
// their outlets on the server, as for every role.
const journeySearchItem: NavItem = {
  to: '/search',
  label: 'Search',
  mark: 'JS',
  roles: ['PC', 'TL', 'PM', 'REVIEWER'],
};


// PC included deliberately -- a PC needs to see exactly this when their own
// booking gets flagged as a duplicate, even when the other side belongs to a
// different dealer they have no other visibility into. Purely informational
// (compare both sides); adjudicating the finding itself still only ever
// happens on the Task Queue. Shared between the full nav groups below and
// the reduced C0-shell workspace list -- confirmed live: the C0 list had its
// own hand-picked item set that predated this feature and never got it
// added, so a PC signed in without a selected project (the c0OperationalShell
// branch) had no way to reach it at all despite the role being explicitly
// intended to.
const duplicateBookingsItem: NavItem = {
  to: '/duplicate-bookings',
  label: 'Duplicate Bookings',
  mark: 'DB',
  roles: legacyRoles,
};

// One entry: the page carries its reports as tabs, so the filters stay as the reader moves between them.
// The Dealer principal view (2026-11-29) is a second page beside it: the same readers, confirmed deliveries only.
const analyticsItems: NavItem[] = [
  { to: '/analytics', label: 'Sales analytics', mark: 'AN', roles: analyticsRoles },
  { to: '/analytics/principal', label: 'Dealer principal view', mark: 'DP', roles: analyticsRoles },
];

// Overview is "what needs me now" (PC and TL each have their own summary page);
// this opens the full Work Queue table so PC, TL and PM can all browse every
// booking and delivery and tab between them. Routed at /work-queue (not
// /dashboard) so it renders the same page for every role, including TL, who
// Overview always sends to SupervisoryDashboardPage instead.
const allJourneysItem: NavItem = {
  to: P2_HOME_PATH,
  label: 'Bookings & Deliveries',
  mark: 'JR',
  roles: ['PC', 'TL', 'PM'],
};


// Three independent sections. New booking and adding/editing documents are
// one screen (Bookings -> New booking or an existing booking).
const p2BookingsItem: NavItem = {
  to: '/p2/bookings',
  label: 'Booking & Delivery',
  mark: 'BK',
  roles: ['PC', 'TL', 'PM'],
};

// A Reviewer's queue carries the Team Lead's tasks of their outlets too (product owner 2026-11-02).
const p2TasksItem: NavItem = {
  to: '/p2/tasks',
  label: 'Task Queue',
  mark: 'TQ',
  roles: ['PC', 'TL', 'PM', 'REVIEWER'],
};

// PC Home (the PC's landing) and a Reviewer's tracker (product owner 2026-11-02).
const p2HomeItem: NavItem = {
  to: '/p2/home',
  label: 'Home',
  mark: 'HM',
  roles: ['PC'],
};
// Bulk upload (product owner 2026-11-03): a PC drops all the files of the selected outlet.
const p2BulkUploadItem: NavItem = {
  to: '/p2/bulk-upload',
  label: 'Bulk upload',
  mark: 'BU',
  roles: ['PC'],
};
// Drive uploads (product owner 2026-11-12): the files PCs keep in the Project's Google Drive,
// one folder per customer; a PC submits, a Team Lead and above takes a day's files on demand.
const p2DriveUploadsItem: NavItem = {
  to: '/p2/drive-uploads',
  label: 'Drive uploads',
  mark: 'DR',
  roles: ['PC', 'TL', 'PM', 'EXECUTIVE', 'REVIEWER'],
};
// My Tracker (product owner 2026-11-03): its own entry for a PC and a Reviewer.
const p2TrackerItem: NavItem = {
  to: '/p2/tracker',
  label: 'My Tracker',
  mark: 'MT',
  roles: ['PC', 'REVIEWER'],
};

// The situation of the whole Project for a day, week or calendar month: gate pass,
// files uploaded, files closed, tasks and recurring tasks, by dealership, outlet and
// PC (product owner 2026-11-07).
const p2ProjectTrackerItem: NavItem = {
  to: '/p2/project-tracker',
  label: 'Project Tracker',
  mark: 'PT',
  roles: ['TL', 'PM', 'EXECUTIVE'],
};

// How the system handled each PC's day: uploads, pages, documents read and
// waiting, time taken, re-attempts, re-syncs and night corrections.
// No menu item of its own any more: it is a tab of the Project Tracker (2026-11-09),
// and /p2/reports/daily opens that tab.

// The PC uploads the day's gate pass; TL, PM and Executive see the calendar
// of deliveries against delivery files and the tasks raised from it.
// TL, PM and Executive have it as a tab of the Project Tracker (2026-11-09).
const p2GatePassItem: NavItem = {
  to: '/p2/gate-pass',
  label: 'Daily gate pass',
  mark: 'GP',
  roles: ['PC'],
};

// Documents still missing on the journeys that have deliveries, day by day
// (product owner 2026-11-02): a PC their outlets, TL / PM / Executive the Project;
// a Reviewer the outlets they are mapped to (2026-12-17).
const p2MissingDocumentsItem: NavItem = {
  to: '/p2/missing-documents',
  label: 'Missing documents',
  mark: 'MI',
  roles: ['PC', 'TL', 'PM', 'EXECUTIVE', 'REVIEWER'],
};

// Bookings a Team Lead or Reviewer checked against their papers, and whether the
// system still shows them the same (product owner 2026-11-17).
const p2VerifiedBookingsItem: NavItem = {
  to: '/p2/verified-bookings',
  label: 'Verified bookings',
  mark: 'VB',
  roles: ['TL', 'REVIEWER', 'PM', 'EXECUTIVE'],
};

// Tasks not tied to a booking, recurring tasks and the daily gate pass task
// (product owner 2026-10-26). Every operating role receives tasks here.
const taskManagerItem: NavItem = {
  to: '/p2/task-manager',
  label: 'Task Manager',
  mark: 'WK',
  roles: ['PC', 'TL', 'PM', 'CRM', 'REVIEWER', 'EXECUTIVE'],
};

// Per-person output and time on Verigence: Executive only (and Superadmin
// from its own view).
const utilisationItem: NavItem = {
  to: '/p2/reports/utilisation',
  label: 'Employee engagement',
  mark: 'EE',
  roles: ['EXECUTIVE'],
};

// Every journey as Excel for a date range, dealer or outlet: Team Leads and
// above (product owner 2026-11-06). Its own item so TL and Executive reach it
// (7 Nov: it sat only on Booking & Delivery, which TL and Executive never open).
// The Reviewer too, over their mapped outlets (product owner 2026-12-17).
const p2JourneyExportItem: NavItem = {
  to: '/p2/reports/journey-export',
  label: 'Export to Excel',
  mark: 'XL',
  roles: ['TL', 'PM', 'EXECUTIVE', 'REVIEWER'],
};

// Where each PC was when DealGuard checked their location: Executive only
// (product owner 2026-11-06; SuperAdmin from Reports).
const p2LocationChecksItem: NavItem = {
  to: '/p2/reports/location-checks',
  label: 'Location checks',
  mark: 'LC',
  roles: ['EXECUTIVE'],
};

// Document Intelligence dashboard, moved out of Daily processing (product
// owner 2026-10-27): Executive only (and Superadmin from its own view).
const diDashboardItem: NavItem = {
  to: '/p2/reports/di',
  label: 'DI dashboard',
  mark: 'DI',
  roles: ['EXECUTIVE'],
};

const p2DuplicatesItem: NavItem = {
  to: '/p2/duplicate-bookings',
  label: 'Duplicate bookings',
  mark: 'DB',
  roles: ['PC', 'TL', 'PM'],
};

// A Reviewer's own board, instead of the PC's Booking & Delivery list: the
// same journeys, but split by dealership and outlet because one Reviewer
// covers several at once, and carrying the claim and the reviewed marks.
const p2ReviewBoardItem: NavItem = {
  to: '/p2/review',
  label: 'Document Review',
  mark: 'DR',
  roles: ['REVIEWER'],
};

// Their own daily and weekly counts. Team Leads and Project Managers see it
// too, since they are the ones who ask how the review queue is going.
// The Reviewer's journey closures: the TL decides them; TL, PM and Executive
// see the ones accepted automatically after 96 hours (product owner 2026-11-04).
const p2ClosureApprovalsItem: NavItem = {
  to: '/p2/closures',
  label: 'Closure approvals',
  mark: 'CA',
  roles: ['TL', 'PM', 'EXECUTIVE'],
};

const p2ReviewActivityItem: NavItem = {
  to: '/p2/review/activity',
  label: 'Review Activity',
  mark: 'RA',
  roles: ['REVIEWER', 'TL', 'PM'],
};

// Reviewers check a figure against its source as part of correcting it, so
// they get the two reference tabs as well. Both are read-only.
// Discounts on the invoice that are not what the booking was entitled to --
// invoice figures only, never the booking (product owner, 2026-10-24).
const p2DiscountVarianceItem: NavItem = {
  to: '/p2/discount-variance',
  label: 'Excess discount',
  mark: 'XD',
  roles: ['TL', 'PM', 'REVIEWER'],
};

// The vehicles that are not settled: several options, no price available, no
// usable booking date, or a price that contradicts the SKU set. A Team Lead
// and a Reviewer both see it and both can set the SKU from it (product owner,
// 2026-10-24) -- they hold the same read permission and write through the same
// confirm-sku endpoint a PC uses.
const p2SkuWorkItem: NavItem = {
  to: '/p2/sku-work',
  label: 'SKU work',
  mark: 'SK',
  roles: ['TL', 'PM', 'REVIEWER'],
};

const p2PriceMastersItem: NavItem = {
  to: '/p2/price-masters',
  label: 'Price Masters',
  mark: 'PM',
  roles: ['PC', 'TL', 'PM', 'REVIEWER'],
};

const p2MasterDocumentsItem: NavItem = {
  to: '/p2/master-documents',
  label: 'Master Documents',
  mark: 'MD',
  roles: ['PC', 'TL', 'PM', 'REVIEWER'],
};

// The documents that come daily / weekly / monthly, first the dealers' DMS booking and delivery
// dumps (product owner 2026-11-13): a Team Lead or Reviewer uploads, PM and Executive read.
const p2DataUploadsItem: NavItem = {
  to: '/p2/data-uploads',
  label: 'Data uploads',
  mark: 'DU',
  roles: ['TL', 'PM', 'EXECUTIVE', 'REVIEWER'],
};

// The PC marks the DMS dump rows intimated to them (product owner 2026-11-18).
const p2BookingIntimationItem: NavItem = {
  to: '/p2/dms-intimations?kind=BOOKING',
  label: 'Booking Intimation',
  mark: 'BI',
  roles: ['PC'],
};

const p2DeliveryIntimationItem: NavItem = {
  to: '/p2/dms-intimations?kind=DELIVERY',
  label: 'Delivery Intimation',
  mark: 'DI',
  roles: ['PC'],
};

// The DMS report, generated and kept in Reports by the Reviewer and above (product owner 2026-11-18).
const p2DmsReportItem: NavItem = {
  to: '/p2/reports/dms',
  label: 'DMS report',
  mark: 'DR',
  roles: ['TL', 'PM', 'EXECUTIVE', 'REVIEWER'],
};

/** One left-pane entry for several screens (product owner 2026-11-13). */
function hub(label: string, mark: string, children: NavItem[]): NavItem {
  return { to: children[0]?.to ?? '', label, mark, children };
}

/** Every screen of a list of entries, groups opened. */
function flatItems(items: NavItem[]): NavItem[] {
  return items.flatMap((item) => (item.children ? item.children : [item]));
}

/** Screens about the sales price book and discounts; a service audit Project has none. */
const SALES_AUDIT_ONLY_PATHS = new Set(['/p2/price-masters', '/p2/master-documents', '/p2/discount-variance', '/p2/sku-work']);

const p2Group: NavGroup = {
  key: 'phase2',
  label: 'DealGuard',
  // Journey 360 is reached from each journey's card, not a list of its own.
  items: [
    p2BookingsItem,
    p2ReviewBoardItem,
    p2TasksItem,
    p2DuplicatesItem,
    p2ReviewActivityItem,
    p2DiscountVarianceItem,
    p2SkuWorkItem,
    p2PriceMastersItem,
    p2MasterDocumentsItem,
  ],
};

const groups: NavGroup[] = [
  { key: 'workspace', label: 'Workspace', items: [
    { to: '/dashboard', label: 'Overview', mark: 'OV', roles: operational },
    journeySearchItem,
  ] },
  { key: 'operations', label: 'Operations & Assurance', items: [
    // The Phase 1 screens are off for PC, TL and PM (2026-10-29); they use
    // Booking & Delivery's Task Queue and Duplicate bookings.
    { to: '/reviews', label: 'Task Queue', mark: 'TQ', roles: legacyRoles },
    duplicateBookingsItem,
    { to: '/rule-catalog', label: 'Rule Catalog', mark: 'RC', roles: legacyRoles },
    { to: '/daily-ops', label: 'Daily Operations', mark: 'DO', roles: ['PC', 'TL', 'PM', ...admin] },
  ] },
  p2Group,
  { key: 'insights', label: 'Analytics', items: analyticsItems },
  { key: 'administration', label: 'Administration', items: [
    { to: '/admin/document-intelligence', label: 'Document Intelligence', mark: 'DC', roles: ['SUPER_ADMIN'] },
    { to: '/admin/housekeeping', label: 'Housekeeping', mark: 'HK', roles: ['SUPER_ADMIN'] },
    { to: '/admin/hr-housekeeping', label: 'HR Housekeeping', mark: 'HH', roles: ['SUPER_ADMIN'] },
    { to: '/admin/sku-resolution', label: 'SKU Resolution', mark: 'SR', roles: ['SUPER_ADMIN'] },
    { to: '/admin/feedback', label: 'User Feedback', mark: 'FB', roles: ['SUPER_ADMIN'] },
    { to: '/admin/di-test', label: 'DI Test Console', mark: 'DI', roles: ['SUPER_ADMIN'], devOnly: true },
    { to: '/admin/users', label: 'Users', mark: 'US', roles: ['SUPER_ADMIN'] },
    { to: '/admin/features', label: 'Feature Rollout', mark: 'FR', roles: ['SUPER_ADMIN'] },
    { to: '/admin/night-control', label: 'Night Control', mark: 'NC', roles: ['SUPER_ADMIN'] },
    { to: '/admin/announcements', label: 'Announcements', mark: 'AN', roles: ['SUPER_ADMIN'] },
    { to: '/admin/diagnostics', label: 'Device Diagnostics', mark: 'DD', roles: ['SUPER_ADMIN'] },
    { to: '/admin/login-activity', label: 'Login Activity', mark: 'LA', roles: ['SUPER_ADMIN'] },
    { to: '/admin/usage-detail', label: 'Usage Detail', mark: 'UD', roles: ['SUPER_ADMIN'] },
    { to: '/admin/oem-masters', label: 'OEM Masters', mark: 'OM', roles: ['SUPER_ADMIN'] },
    { to: '/admin/reports', label: 'Reports', mark: 'RP', roles: ['SUPER_ADMIN'] },
    { to: '/admin/task-manager', label: 'Task Manager', mark: 'WK', roles: ['SUPER_ADMIN'] },
    { to: '/admin/system-health', label: 'System health', mark: 'SH', roles: ['SUPER_ADMIN'] },
    { to: '/admin/system-shutdown', label: 'System shutdown', mark: 'SD', roles: ['SUPER_ADMIN', 'EXECUTIVE'] },
    projectOnboardingItem,
    projectAdministrationItem,
  ] },
];

const routeLabels: Record<string, string> = {
  '/dashboard': 'Overview', '/work-queue': 'Bookings & Deliveries', '/search': 'Search',
  '/feedback': 'Feedback & Support', '/hr/support': 'Feedback & Support', '/hr/support/new': 'Raise a ticket',
  '/reviews': 'Task Queue', '/duplicate-bookings': 'Duplicate Bookings', '/rule-catalog': 'Rule Catalog', '/rule-catalog/new': 'Author a Rule', '/findings': 'Findings',
  '/daily-ops': 'Daily Operations',
  '/analytics': 'Analytics', '/analytics/principal': 'Analytics · Dealer principal view', '/p2/bookings': 'Booking & Delivery', '/p2/tasks': 'Task Queue', '/p2/duplicate-bookings': 'Duplicate bookings', '/p2/reports/daily': 'Daily processing', '/p2/project-tracker': 'Project Tracker', '/p2/data-uploads': 'Data uploads', '/p2/dms-intimations': 'Intimation', '/p2/reports/dms': 'DMS report', '/p2/gate-pass': 'Daily gate pass', '/p2/missing-documents': 'Missing documents', '/p2/task-manager': 'Task Manager', '/p2/reports/utilisation': 'Employee engagement', '/p2/reports/di': 'DI dashboard', '/p2/reports/location-checks': 'Location checks', '/p2/reports/journey-export': 'Export to Excel', '/admin/task-manager': 'Task Manager', '/admin/engagement': 'Employee engagement', '/admin/di-dashboard': 'DI dashboard', '/admin/system-health': 'System health', '/admin/document-intelligence': 'Document Intelligence Configuration',
  '/admin/housekeeping': 'Housekeeping', '/admin/sku-resolution': 'SKU Resolution', '/admin/hr-housekeeping': 'HR Housekeeping', '/admin/feedback': 'User Feedback', '/admin/di-test': 'DI Test Console', '/admin/users': 'Users', '/admin/features': 'Feature Rollout', '/admin/night-control': 'Night Control', '/admin/system-shutdown': 'System shutdown', '/admin/announcements': 'Announcements', '/admin/diagnostics': 'Device Diagnostics', '/admin/login-activity': 'Login Activity', '/admin/usage-detail': 'Usage Detail',
  '/admin/users/pending': 'Pending Approvals',
  '/admin/oem-masters': 'OEM Masters', '/admin/reports': 'Reports', [PROJECT_ONBOARDING_PATH]: 'Project Onboarding', [PROJECT_ADMINISTRATION_PATH]: 'Project Administration', '/profile': 'Profile',
  '/hr/employees': 'Employees', '/hr/employees/new': 'Add Employee', '/hr/employees/import': 'Import Employees', '/hr/employees/designation-salary-import': 'Import Designation and Salary', '/hr/me': 'My Employee Profile',
  '/p2/home': 'Home', '/p2/tracker': 'My Tracker', '/p2/bulk-upload': 'Bulk upload', '/p2/drive-uploads': 'Drive uploads', '/hr/attendance': 'Attendance', '/hr/attendance/team': 'Team Attendance', '/hr/attendance/daily': 'Daily Attendance', '/hr/attendance/overview': 'Attendance Overview', '/hr/registers': 'Attendance & Reimbursement Register', '/hr/assignments': 'Project Assignments', '/hr/leave': 'Leave', '/hr/requests': 'My Requests', '/hr/leave/overview': 'Leave Overview', '/hr/oversight': 'Team Lead Approvals',
  '/hr/claims': 'Reimbursements', '/hr/claims/new': 'New Claim', '/hr/claims/all': 'All Claims', '/hr/approvals': 'Approvals',
  '/hr/payslips': 'Payslips', '/hr/salary': 'My Salary', '/hr/messages': 'Employee Messages', '/hr/payroll': 'Payroll', '/hr/payroll/salaries': 'Salaries', '/hr/payroll/settings': 'Payroll Settings', '/hr/settings': 'HR Settings',
};

const dynamicRouteLabels: Array<[string, string]> = [
  ['/p2/journeys/', 'Booking'],
  ['/bookings/', 'Booking'],
  ['/deliveries/', 'Delivery'],
  ['/audit/', 'Audit Review'],
  ['/customers/', 'Customer'],
  ['/journeys/', 'Journey'],
  ['/evidence/', 'Evidence'],
  ['/findings/', 'Finding'],
  ['/reviews/', 'Review'],
  ['/tasks/', 'Work Item'],
  ['/hr/employees/', 'Employee'],
  ['/hr/claims/', 'Claim'],
  ['/hr/payroll/runs/', 'Payroll Run'],
];

const roleLabels: Record<ShellRole, string> = {
  PC: 'Process Coordinator', TL: 'Team Lead', PM: 'Project Manager', CRM: 'CRM', EXECUTIVE: 'Executive',
  REVIEWER: 'Reviewer',
  TENANT_ADMIN: 'Tenant Admin', SUPER_ADMIN: 'SuperAdmin',
};

function initials(name: string): string {
  const tokens = name.trim().split(/\s+/).filter(Boolean);
  if (tokens.length >= 2) return `${tokens[0][0]}${tokens[1][0]}`.toUpperCase();
  return (tokens[0] || 'U').slice(0, 2).toUpperCase();
}

function NavIcon({ mark }: { mark: string }) {
  let glyph;
  switch (mark) {
    case 'OV': glyph = <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>; break;
    case 'JS': glyph = <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>; break;
    case 'AD': glyph = <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2M8 3v3m8-3v3" /></>; break;
    case 'CU': glyph = <><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.6-3.2 2.5-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="17" cy="9" r="2" /><path d="M15.5 14.5c2.7-.4 4.5 1 5 3.5" /></>; break;
    case 'JR': glyph = <><circle cx="6" cy="7" r="2" /><circle cx="18" cy="17" r="2" /><path d="M8 7h3c4 0 4 4 4 5s0 5 3 5" /></>; break;
    case 'WK': glyph = <><rect x="5" y="4" width="14" height="16" rx="2" /><path d="M9 4.5h6M8 10l2 2 4-4M8 16h6" /></>; break;
    case 'FB': glyph = <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>; break;
    case 'RV': glyph = <><path d="M3 12s3.5-5 9-5 9 5 9 5-3.5 5-9 5-9-5-9-5Z" /><circle cx="12" cy="12" r="2.5" /></>; break;
    case 'EV': glyph = <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h5M9 14l2 2 4-4" /></>; break;
    case 'PY': glyph = <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" /></>; break;
    case 'FN': glyph = <><path d="M5 21V4m0 1h10l-1 4 1 4H5" /></>; break;
    case 'DO': glyph = <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16M8 14h3m2 0h3m-8 3h3" /></>; break;
    case 'AT': glyph = <><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></>; break;
    case 'PT': glyph = <><path d="M4 20V10m6 10V4m6 16v-7m4 7H3" /></>; break;
    case 'CR': glyph = <><path d="M5 5h14v10H9l-4 4z" /><path d="M8 9h8m-8 3h5" /></>; break;
    case 'ES': glyph = <><path d="M12 3 22 20H2Z" /><path d="M12 9v5m0 3h.01" /></>; break;
    case 'AN': glyph = <><path d="M4 20V10h4v10m4 0V5h4v15m4 0V13h-4" /></>; break;
    case 'EN': glyph = <><rect x="3" y="7" width="18" height="12" rx="2" /><path d="M9 7V5h6v2m-12 5h18M10 12v2h4v-2" /></>; break;
    case 'DC': glyph = <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h5M9 12h6m-6 4h6" /></>; break;
    case 'HK': glyph = <><path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-3 3-3-3z" /></>; break;
    case 'DI': glyph = <><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /><path d="M8 12h8M12 8v8" /></>; break;
    case 'AN': glyph = <><path d="M4 10v4h3l5 4V6L7 10H4z" /><path d="M16 9a4 4 0 0 1 0 6" /></>; break;
    case 'FR': glyph = <><rect x="3" y="8" width="18" height="8" rx="4" /><circle cx="16" cy="12" r="2.5" /></>; break;
    case 'US': glyph = <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2" /><path d="M3 19c.7-3.2 2.7-5 6-5s5.3 1.8 6 5M15 14c2.9 0 4.7 1.3 5.5 4" /></>; break;
    case 'UA': glyph = <><path d="M3 12h4l2-4 4 8 2-4h6" /></>; break;
    case 'RP': glyph = <><path d="M12 3 19 6v5c0 4.4-2.6 7.5-7 10-4.4-2.5-7-5.6-7-10V6z" /><path d="m9 12 2 2 4-4" /></>; break;
    case 'AR': glyph = <><path d="M4 7h10M18 7h2M4 12h2m4 0h10M4 17h7m4 0h5" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="13" cy="17" r="2" /></>; break;
    case 'AW': glyph = <><circle cx="5" cy="6" r="2" /><circle cx="19" cy="6" r="2" /><circle cx="12" cy="18" r="2" /><path d="M7 6h10M6.5 7.5 11 16m6.5-8.5L13 16" /></>; break;
    case 'NS': glyph = <><path d="M6 16h12l-1.5-2v-4a4.5 4.5 0 0 0-9 0v4z" /><path d="M10 19h4" /></>; break;
    case 'PA': glyph = <><path d="M4 20h16M6 20V8l6-4 6 4v12M9 11h2m2 0h2M9 15h2m2 0h2" /></>; break;
    case 'HE': glyph = <><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.6-3.2 2.5-5 5.5-5s4.9 1.8 5.5 5" /><rect x="15" y="6" width="6" height="8" rx="1" /><path d="M17 9h2m-2 3h2" /></>; break;
    case 'HP': glyph = <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-4 3.4-6 7-6s6.2 2 7 6" /></>; break;
    case 'HA': glyph = <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></>; break;
    case 'HL': glyph = <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16" /></>; break;
    case 'HR': glyph = <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6m-6 4h6" /></>; break;
    case 'HV': glyph = <><circle cx="12" cy="12" r="8" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>; break;
    case 'HT': glyph = <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2" /><path d="M3 19c.7-3.2 2.7-5 6-5s5.3 1.8 6 5" /></>; break;
    case 'HY': glyph = <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>; break;
    case 'HM': glyph = <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>; break;
    case 'HS': glyph = <><circle cx="12" cy="12" r="3" /><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1" /></>; break;
    case 'MI': glyph = <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h5M12 11v4m0 3h.01" /></>; break;
    case 'XL': glyph = <><path d="M12 4v10" /><path d="m8 10 4 4 4-4" /><path d="M5 18h14" /></>; break;
    case 'LC': glyph = <><path d="M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21Z" /><circle cx="12" cy="10.5" r="2.2" /></>; break;
    case 'DU': glyph = <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h5M12 18v-6m-3 3 3-3 3 3" /></>; break;
    case 'CB': glyph = <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" /></>; break;
    default: glyph = <circle cx="12" cy="12" r="7" />;
  }
  return <svg className="enterprise-nav__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{glyph}</svg>;
}

export default function AppShell({ children }: PropsWithChildren) {
  useTrackScreens();
  const sessionRole = useSessionStore((state) => state.role);
  const displayName = useSessionStore((state) => state.displayName);
  const outletId = useSessionStore((state) => state.outletId);
  const signOut = useSessionStore((state) => state.signOut);
  const selectedProject = useProjectContextStore((state) => state.selectedProject);
  const projects = useProjectContextStore((state) => state.projects);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const accessToken = useSessionStore((state) => state.accessToken);
  useEffect(() => { if (accessToken) void syncDeviceDiagnostics(accessToken); }, [accessToken]);
  const role: ShellRole = selectedProject?.operatingRole ?? sessionRole;
  const c0OperationalShell = Boolean(selectedProject);

  // The Audit group's Task Queue badge: open Phase 2 tasks for this role.
  const p2TaskSummary = useQuery({
    queryKey: ['p2-tasks-badge', selectedProject?.tenantId, role],
    queryFn: () => getP2Tasks(selectedProject!.tenantId, accessToken, undefined, { view: 'open', role: String(role) }),
    enabled: Boolean(selectedProject?.tenantId && accessToken && ['PC', 'TL', 'PM', 'REVIEWER'].includes(String(role))),
    refetchInterval: 120_000,
    staleTime: 60_000,
  });
  const p2TaskCount = p2TaskSummary.data?.total?.open ?? p2TaskSummary.data?.counts?.ALL ?? p2TaskSummary.data?.items.length ?? 0;
  // Task Manager badge: my open tasks plus what waits for my review.
  const tmSummary = useQuery({
    queryKey: ['tm-badge', selectedProject?.tenantId, role],
    queryFn: () => getTmTasks('project', selectedProject!.tenantId, 'mine', 'open', accessToken),
    enabled: Boolean(selectedProject?.tenantId && accessToken
      && ['PC', 'TL', 'PM', 'CRM', 'REVIEWER', 'EXECUTIVE'].includes(String(role))),
    refetchInterval: 120_000,
    staleTime: 60_000,
  });
  const tmCount = tmSummary.data?.counts?.ACTION ?? 0;
  const diTestAvailable = isDiTestConsoleAvailable();
  const createBookingMode = location.pathname === P2_NEW_BOOKING_PATH;
  const baseGroups = useMemo<NavGroup[]>(() => {
    if (!c0OperationalShell) return groups;
    const auditRole = role === 'PC' || role === 'TL' || role === 'PM';
    const dailyOpsItem: NavItem = { to: '/daily-ops', label: 'Daily Operations', mark: 'DO', roles: ['PC'] };
    // The Phase 2 Audit group is the main one (2026-09-30): the day's work
    // (bookings, tasks, attendance, daily operations, feedback) lives there.
    const tasksBadge = { ...p2TasksItem, badge: p2TaskCount + tmCount };
    const mastersHub = hub('Masters', 'PM', [p2PriceMastersItem, p2MasterDocumentsItem]);
    const phase2Group: NavGroup | null = auditRole
      ? {
          ...p2Group,
          items: role === 'PC'
            ? [
                p2HomeItem,
                p2TrackerItem,
                p2BookingsItem,
                hub('Uploads', 'BU', [p2BulkUploadItem, p2DriveUploadsItem]),
                // Journey tasks and Task Manager tasks are the two classifications of the Task Queue.
                hub('Tasks', 'TQ', [tasksBadge, p2DuplicatesItem]),
                // Daily processing and the supervisor's Daily gate pass are tabs of the
                // Project Tracker (product owner 2026-11-09); the PC keeps Daily gate pass.
                hub('Daily duties', 'DO', [dailyOpsItem, p2GatePassItem]),
                hub('Intimations', 'IN', [p2BookingIntimationItem, p2DeliveryIntimationItem]),
                mastersHub,
              ]
            : [
                // A Team Lead's Booking & Delivery is the TL overview (Dealer
                // Operations), not the PC's working list (decision 2026-10-20).
                role === 'TL' ? { ...p2BookingsItem, to: '/dashboard' } : p2BookingsItem,
                hub('Uploads', 'DR', [p2DriveUploadsItem, p2DataUploadsItem]),
                hub('Tasks & approvals', 'TQ', [tasksBadge, p2ClosureApprovalsItem]),
                // Discounts on the invoice that differ from the entitlement, and duplicate bookings.
                hub('Exceptions', 'XD', [p2DiscountVarianceItem, p2DuplicatesItem]),
                p2ProjectTrackerItem,
                hub('Reports', 'XL', [p2JourneyExportItem, p2DmsReportItem, p2MissingDocumentsItem, p2VerifiedBookingsItem, p2LocationChecksItem]),
                mastersHub,
              ],
        }
      : role === 'EXECUTIVE'
        ? { ...p2Group, items: [
            p2ProjectTrackerItem,
            hub('Uploads', 'DR', [p2DriveUploadsItem, p2DataUploadsItem]),
            hub('Tasks & approvals', 'WK', [{ ...taskManagerItem, badge: tmCount }, p2ClosureApprovalsItem]),
            hub('Reports', 'XL', [p2JourneyExportItem, p2DmsReportItem, p2MissingDocumentsItem, p2VerifiedBookingsItem, p2LocationChecksItem, utilisationItem, diDashboardItem]),
          ] }
        // A Reviewer's whole surface (2026-10-23: inside a Project the group was
        // built for PC / TL / PM only, so a Reviewer saw none of it, not even
        // Document Review, which is their home page).
        : role === 'REVIEWER'
          ? { ...p2Group, items: [
              hub('Review', 'RV', [p2ReviewBoardItem, p2ReviewActivityItem, p2VerifiedBookingsItem]),
              p2TrackerItem,
              hub('Uploads', 'DR', [p2DriveUploadsItem, p2DataUploadsItem]),
              tasksBadge,
              p2DiscountVarianceItem,
              // Reports as the Team Lead has them, over the Reviewer's mapped outlets
              // (product owner 2026-12-17); Verified bookings stays under Review.
              hub('Reports', 'XL', [p2JourneyExportItem, p2DmsReportItem, p2MissingDocumentsItem]),
              mastersHub,
            ] }
          // A CRM receives and raises tasks (to TL / PM) in the Task Manager.
          : role === 'CRM'
            ? { ...p2Group, items: [{ ...taskManagerItem, badge: tmCount }] }
            : null;
    const workspaceItems: NavItem[] = [
      { to: '/dashboard', label: 'Overview', mark: 'OV', roles: c0OperatingRoles },
    ];
    if (auditRole) {
      // A Team Lead's bookings are the TL overview, already "Overview" here.
      if (role !== 'TL') workspaceItems.push(allJourneysItem);
      workspaceItems.push(journeySearchItem);
    } else if (role === 'REVIEWER') {
      workspaceItems.push(journeySearchItem);
    }
    if (role === 'PC') {
      workspaceItems.push(createBookingItem);
    }
    // The Phase 1 Task Queue is off for PC, TL and PM (2026-10-29): their Task
    // Queue is the Booking & Delivery one in the group above.
    const workspaceGroup: NavGroup = {
      key: 'workspace',
      label: 'Workspace',
      items: workspaceItems,
    };
    const analyticsGroup: NavGroup = {
      key: 'insights',
      label: 'Analytics',
      items: analyticsItems,
    };
    // A service audit has no sales price, discount or SKU masters (product owner 2026-11-05).
    const service = selectedProject?.auditType === 'SERVICE';
    const shownPhase2Group = phase2Group && service
      ? { ...phase2Group, items: phase2Group.items
          .map((item) => (item.children
            ? hub(item.label, item.mark, item.children.filter((child) => !SALES_AUDIT_ONLY_PATHS.has(child.to)))
            : item))
          .filter((item) => (item.children ? item.children.length > 0 : !SALES_AUDIT_ONLY_PATHS.has(item.to))) }
      : phase2Group;
    // Analytics reports vehicle sales; a service audit Project has none.
    const insightGroups = selectedProject?.auditType === 'SERVICE' ? [] : [analyticsGroup];
    const operationalGroups = shownPhase2Group
      ? [shownPhase2Group, workspaceGroup, ...insightGroups]
      : [workspaceGroup, ...insightGroups];
    if (sessionRole !== 'TENANT_ADMIN') return operationalGroups;
    return [
      ...operationalGroups,
      { key: 'administration', label: 'Administration', items: [projectOnboardingItem] },
    ];
  }, [c0OperationalShell, role, sessionRole, p2TaskCount, tmCount]);

  // HR is company-level and appears only for people the HR service says have an HR role or an
  // employee record. If HR cannot be reached the group is simply absent.
  const hrAccess = useHrAccess();
  const myIdentity = useMyHrIdentity();
  const isExecutive = useMemo(() => projects.some((project) => String(project.operatingRole ?? '').toUpperCase() === 'EXECUTIVE'), [projects]);
  const isLead = useLeadsAProject();
  const hrGroup = useMemo<NavGroup | null>(() => {
    // Product owner, 22 Dec 2026: no HR record, no My HR. A Project role alone (Team Lead, Project Manager,
    // Executive) does not bring it. Only the people who run HR (HR, Finance, CEO, SuperAdmin) keep it without one.
    if (!hrAccess.available) return null;
    const items: NavItem[] = [];
    const can = hrAccess.can;
    const anyOf = (...keys: string[]) => keys.some((key) => can(key));
    if (hrAccess.isEmployee) {
      items.push({ to: '/hr/attendance', label: 'Attendance', mark: 'HA' });
      items.push({ to: '/hr/requests', label: 'My Requests', mark: 'CR' });
      items.push({ to: '/hr/leave', label: 'Leave', mark: 'HL' });
      items.push({ to: '/hr/claims', label: 'Reimbursements', mark: 'HR' });
      items.push({ to: '/hr/approvals', label: 'Approvals', mark: 'HV' });
      items.push({ to: '/hr/payslips', label: 'Payslips', mark: 'HY' });
      items.push({ to: '/hr/salary', label: 'My Salary', mark: 'MS' });
      items.push({ to: '/hr/me', label: 'My Employee Profile', mark: 'HP' });
    }
    if (hrAccess.isEmployee || can('hr.support.manage')) items.push({ to: '/hr/support', label: 'Feedback & Support', mark: 'FB' });
    if (hrAccess.canReadEmployees) items.push({ to: '/hr/employees', label: 'Employees', mark: 'HE' });
    if (hrAccess.canReadEmployees) items.push({ to: '/hr/assignments', label: 'Project Assignments', mark: 'HJ' });
    if (can('hr.attendance.read_all')) items.push({ to: '/hr/attendance/team', label: 'Team Attendance', mark: 'HT' });
    if (can('hr.attendance.read_all')) items.push({ to: '/hr/attendance/daily', label: 'Daily Attendance', mark: 'HD' });
    // Team Leads, Project Managers and Executives (their projects), HR and the CEO (all): the day or the
    // week of everyone, project by project, with hours (product owner, 6 Nov 2026).
    if (can('hr.attendance.read_all') || isLead) items.push({ to: '/hr/attendance/overview', label: 'Attendance Overview', mark: 'HO' });
    // Attendance and reimbursement registers for a week, month or chosen dates (product owner, 2 Dec 2026):
    // Team Leads, Project Managers and Executives see their projects, HR and System Admin everyone. A Project
    // Manager, Executive, HR and System Admin can download; the page asks the server, which decides.
    if (can('hr.attendance.read_all') || can('hr.claim.review') || isLead) items.push({ to: '/hr/registers', label: 'Attendance & Reimbursement Register', mark: 'RG' });
    if (can('hr.leave.review')) items.push({ to: '/hr/leave/overview', label: 'Leave Overview', mark: 'HL' });
    // Team Lead approvals: the server allows an Executive (their projects), HR and the CEO. An Executive
    // is known here from their Project assignments; HR and the CEO hold hr.attendance.read_all.
    if (can('hr.attendance.read_all') || isExecutive) items.push({ to: '/hr/oversight', label: 'Team Lead Approvals', mark: 'HV' });
    if (anyOf('hr.claim.review', 'hr.claim.review_finance', 'hr.payroll.approve')) items.push({ to: '/hr/claims/all', label: 'All Claims', mark: 'HR' });
    if (can('hr.payroll.read')) items.push({ to: '/hr/payroll', label: 'Payroll', mark: 'HY' });
    if (anyOf('hr.salary.propose', 'hr.salary.approve', 'hr.payroll.read')) items.push({ to: '/hr/payroll/salaries', label: 'Salaries', mark: 'HY' });
    if (anyOf('hr.salary.propose', 'hr.salary.approve', 'hr.payroll.read', 'hr.settings.manage')) items.push({ to: '/hr/payroll/settings', label: 'Payroll Settings', mark: 'HS' });
    if (can('hr.employee.manage')) items.push({ to: '/hr/messages', label: 'Employee Messages', mark: 'HM' });
    if (can('hr.settings.manage')) items.push({ to: '/hr/settings', label: 'HR Settings', mark: 'HS' });
    return items.length ? { key: 'hr', label: 'My HR', items } : null;
  }, [hrAccess.available, hrAccess.can, hrAccess.canReadEmployees, hrAccess.isEmployee, isExecutive, isLead]);
  // The old Workspace group is retired, and Audit / Analytics show only where switched on for this person.
  const myFeatures = useMyFeatures();
  const navGroups = useMemo<NavGroup[]>(
    () => (hrGroup ? [...baseGroups, hrGroup] : baseGroups),
    [baseGroups, hrGroup],
  );
  const visibleGroups = useMemo<NavGroup[]>(() => visibleNavGroups(navGroups, myFeatures.features), [navGroups, myFeatures.features]);

  const activeGroupKey = useMemo(() => {
    return visibleGroups.find((group) => flatItems(group.items).some((item) => {
      const itemPath = item.to.split('?')[0];
      return location.pathname === itemPath || location.pathname.startsWith(`${itemPath}/`);
    }))?.key
      ?? visibleGroups[0]?.key
      ?? 'workspace';
  }, [location.pathname, visibleGroups]);
  const [openGroup, setOpenGroup] = useState(activeGroupKey);

  useEffect(() => {
    setMobileMenuOpen(false);
    setOpenGroup(activeGroupKey);
  }, [activeGroupKey, location.pathname, location.search]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileMenuOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const onAndroidBack = (event: Event) => {
      if (!mobileMenuOpen) return;
      event.preventDefault();
      setMobileMenuOpen(false);
    };
    window.addEventListener(ANDROID_BACK_EVENT, onAndroidBack);
    return () => window.removeEventListener(ANDROID_BACK_EVENT, onAndroidBack);
  }, [mobileMenuOpen]);

  const handleSignOut = () => { resetOperationalContext(queryClient); signOut('USER'); navigate('/login'); };
  const handleSwitchProject = () => {
    clearOperationalProject(queryClient);
    setMobileMenuOpen(false);
    navigate('/dashboard', { replace: true });
  };

  // A Process Coordinator works a Dealership with one or more Outlets under it,
  // and may hold Outlets in more than one Dealership. Every Outlet assigned to
  // the signed-in person is offered here, across all of them, so switching is
  // in place (2026-09 decision) rather than through the selection gate -- which
  // previously meant clearing the whole context and choosing again.
  //
  // Built from `projects`, not from the selected Project alone: that is what
  // makes the Outlets of a second Dealership reachable. Project-wide roles
  // (TL, PM, Executive) carry no Outlet rows and so get no list, exactly as
  // before; they keep the role label. A Reviewer is left out too, even though
  // it does carry Outlet rows: it covers all of them at once, so marking one
  // "Current" and offering to switch off it would misstate the role.
  const outletChoices = useMemo(
    () => projects
      .filter(isShellSwitchableProject)
      .flatMap((project) => project.scope.outlets.map((outlet) => ({ project, outlet }))),
    [projects],
  );
  // Switching through the gate means dropping the whole context and choosing
  // again, so it is offered only where it reaches something the Outlet list
  // above cannot: a Reviewer or a Project-wide assignment. When every
  // assignment is in that list the gate also re-opens the first Project by
  // itself (autoSelectableProject), which would make this button a no-op.
  const gateReachesMore = useMemo(
    () => projects.length > 1 && !projects.every(isShellSwitchableProject),
    [projects],
  );
  const activeChoice = outletChoices.find((choice) => choice.outlet.outletId === outletId);
  const currentDealerName = activeChoice?.outlet.dealerName ?? outletChoices[0]?.outlet.dealerName;
  // Name the Dealership on each row only when the person holds Outlets in more
  // than one, so a single-Dealership PC sees the list exactly as before.
  const manyDealers = useMemo(
    () => new Set(outletChoices.map((choice) => choice.outlet.dealerName)).size > 1,
    [outletChoices],
  );
  const handleSwitchOutlet = (choice: { project: typeof projects[number]; outlet: OperationalOutletScope }) => {
    if (choice.outlet.outletId === outletId) return;
    // One call: it moves the Project too when the Outlet sits under a different
    // one, and clears the Tenant-scoped caches once rather than twice.
    selectOperationalOutlet(choice.project, choice.outlet, queryClient);
    setMobileMenuOpen(false);
    navigate('/dashboard', { replace: true });
  };
  // A Team Lead's and a PM's landing page (the Dealer Operations Overview) carries the journey list's
  // own search -- suggestions as you type, within the month and filters picked -- so a second bar
  // above it only repeated it (product owner 2026-11-14: "there are two search bars on TL dealership
  // overview"). The shell's bar stays only where the page has no search of its own.
  const showLandingSearch = (location.pathname === '/dashboard' || location.pathname === '/work-queue')
    && !createBookingMode
    && role === 'PC';
  const handleLandingSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const query = String(formData.get('q') || '').trim();
    navigate(query ? `/search?q=${encodeURIComponent(query)}` : '/search');
  };

  const dynamicLabel = dynamicRouteLabels.find(([prefix]) => location.pathname.startsWith(prefix))?.[1];
  const analyticsReport = reportFromParam(new URLSearchParams(location.search).get('report'));
  const currentLabel = createBookingMode
    ? 'Capture New Booking'
    : location.pathname === '/analytics'
      ? `Analytics · ${ANALYTICS_REPORTS[analyticsReport].label}`
      : routeLabels[location.pathname]
        ?? dynamicLabel
        ?? 'Workspace';
  const visibleName = chooseDisplayName(myIdentity.fullName, displayName) || 'User';
  const roleLabel = roleLabels[role];
  const avatarText = initials(visibleName);

  const canSeeItem = (item: NavItem) => {
    if (item.devOnly && !diTestAvailable) return false;
    if (!item.roles) return true;
    if (item.to === PROJECT_ONBOARDING_PATH && sessionRole === 'TENANT_ADMIN') return true;
    return item.roles.includes(role);
  };

  /** A group's entry as this person sees it: its visible screens; one screen is shown as itself. */
  const shownItem = (item: NavItem): NavItem | null => {
    if (!item.children) return canSeeItem(item) ? item : null;
    const children = item.children.filter(canSeeItem);
    if (children.length === 0) return null;
    if (children.length === 1) return children[0];
    const badge = children.reduce((sum, child) => sum + (child.badge ?? 0), 0);
    return { ...item, to: children[0].to, children, badge: badge || undefined };
  };
  const onPath = (to: string) => {
    const path = to.split('?')[0];
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };
  // The group the open screen belongs to, for the tab strip across the top.
  const activeHub = visibleGroups.flatMap((group) => group.items)
    .map(shownItem)
    .find((item): item is NavItem => Boolean(item?.children && item.children.some((child) => onPath(child.to))));

  const isNavItemActive = (item: NavItem, isActive: boolean) => {
    if (item.children) return item.children.some((child) => onPath(child.to));
    if (item.to === createBookingItem.to) return createBookingMode;
    if (item.to === '/dashboard') return isActive && !createBookingMode;
    // Sales analytics and the Dealer principal view are two pages; the second's path nests in the first's.
    if (item.to === '/analytics') return location.pathname === '/analytics';
    if (item.to.startsWith('/p2/dms-intimations?')) {
      // Booking and Delivery Intimation are one screen; the kind tells them apart.
      const kind = new URLSearchParams(location.search).get('kind') === 'DELIVERY' ? 'DELIVERY' : 'BOOKING';
      return location.pathname === '/p2/dms-intimations' && item.to.endsWith(`kind=${kind}`);
    }
    if (item.to.startsWith('/hr/')) {
      // HR paths nest (claims/all inside claims, payroll/salaries inside payroll): match each item exactly,
      // except that a claim or a payroll run belongs to its own list.
      const path = location.pathname;
      if (item.to === '/hr/claims') return path === '/hr/claims' || path === '/hr/claims/new' || (path.startsWith('/hr/claims/') && path !== '/hr/claims/all');
      if (item.to === '/hr/payroll') return path === '/hr/payroll' || path.startsWith('/hr/payroll/runs/');
      if (item.to === '/hr/employees') return isActive;
      return path === item.to;
    }
    return isActive;
  };

  // Mobile bottom bar -- fast access to the handful of items a PC (or TL/PM)
  // actually reaches for on a phone: Bookings & Deliveries, Capture New
  // Booking, Daily Operations, falling back to Task Queue for a role
  // without Daily Operations. Sourced from the same, already role-filtered
  // Workspace group -- no separate role logic to keep in sync, and every
  // icon here already exists in NavIcon (no new glyphs to draw).
  // Daily Operations now sits in the Audit group, so look across both.
  // Taken from the full list: the bottom bar keeps working whatever the sidebar shows.
  const bottomNavWorkspaceItems = navGroups
    .filter((group) => group.key === 'workspace' || group.key === 'phase2')
    .flatMap((group) => flatItems(group.items))
    .filter(canSeeItem);
  const bottomNavByPath = (to: string) => bottomNavWorkspaceItems.find((item) => item.to === to);
  // My HR sits in the bar for every employee. Bookings is left out where Capture is there, since a booking starts from Capture.
  const myHrItem: NavItem | null = hrAccess.isEmployee ? { to: '/hr/attendance', label: 'My HR', mark: 'HP' } : null;
  const hasCapture = Boolean(bottomNavByPath(createBookingItem.to));
  // These shortcuts open Audit work, so they follow the Audit switch like the sidebar group does.
  const bottomNavItems = myFeatures.features?.AUDIT === true
    ? [
        hasCapture ? undefined : bottomNavByPath(allJourneysItem.to),
        bottomNavByPath(createBookingItem.to),
        bottomNavByPath('/daily-ops'),
        bottomNavByPath(p2TasksItem.to),
      ].filter((item): item is NavItem => Boolean(item)).slice(0, myHrItem ? 2 : 3)
    : [];
  // Without Audit shortcuts the bar is simply My HR and More, so people without Audit access still have it.
  const showBottomNav = (c0OperationalShell && bottomNavItems.length > 0) || (bottomNavItems.length === 0 && myHrItem !== null);

  const bottomNavLabels: Record<string, string> = {
    [allJourneysItem.to]: 'Bookings',
    [createBookingItem.to]: 'Capture',
    '/daily-ops': 'Daily Ops',
    [p2TasksItem.to]: 'Tasks',
  };

  return (
    <div className={`enterprise-shell enterprise-shell--approved-nav${mobileMenuOpen ? ' enterprise-shell--menu-open' : ''}`}>
      <button type="button" className="enterprise-mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} />
      <ActivityTracker />
      {/* The phone's location from check-in to check-out (Android app, 2026-11-16). */}
      <AttendanceTrackingSync />
      {/* Project-wide alerts for every role (2026-10-31): the same file uploaded again. */}
      <TenantAlertBanner />
      <BulkUploadBanner />

      <header className="enterprise-topbar enterprise-topbar--global">
        <div className="enterprise-topbar__start">
          <button type="button" className="enterprise-menu-button" aria-label="Open navigation" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}><span aria-hidden="true">☰</span></button>
          <NavLink className="enterprise-global-brand" to="/dashboard" aria-label="Verigence home" onClick={() => setMobileMenuOpen(false)}><img src={verigenceLockup} alt="Verigence" /></NavLink>
          <div className="enterprise-topbar__trail"><strong>{currentLabel}</strong></div>
        </div>
        <div className="enterprise-topbar__actions">
          {selectedProject && gateReachesMore && <button type="button" className="uc03-switch-project-topbar" onClick={handleSwitchProject}>Switch Dealership</button>}
          {selectedProject && <NotificationBell />}
          <NavLink to="/profile" className="enterprise-topbar__identity" aria-label="Open profile">
            <span className="enterprise-topbar__avatar">{myIdentity.photoUrl ? <img className="enterprise-topbar__avatar-photo" src={myIdentity.photoUrl} alt="" /> : avatarText}</span>
            <span className="enterprise-topbar__identity-copy"><strong>{visibleName}</strong><small>{(myIdentity.hasRecord && myIdentity.designation) || roleLabel}</small></span>
          </NavLink>
          <button type="button" className="user-menu-button" onClick={handleSignOut}>Sign Out</button>
        </div>
      </header>

      <aside className={`enterprise-sidebar${mobileMenuOpen ? ' enterprise-sidebar--open' : ''}`} aria-label="Application navigation">
        <div className="enterprise-sidebar__mobile-head">
          <strong>Navigation</strong>
          <button type="button" className="enterprise-sidebar__close" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)}>×</button>
        </div>
        {selectedProject && (
          <div className="uc03-shell-project">
            <span>Current Dealership</span>
            <strong>{currentDealerName ?? roleLabel}</strong>
            {outletChoices.length > 0 && (
              <ul className="pcov-outlets" aria-label="Outlets assigned to you">
                {outletChoices.map((choice) => {
                  const active = choice.outlet.outletId === outletId;
                  return (
                    <li key={choice.outlet.outletId}>
                      <button
                        type="button"
                        className={`pcov-outlets__item${active ? ' is-active' : ''}`}
                        aria-current={active ? 'true' : undefined}
                        disabled={active}
                        onClick={() => handleSwitchOutlet(choice)}
                      >
                        <span>
                          {choice.outlet.outletName}
                          {manyDealers && <small className="pcov-outlets__dealer">{choice.outlet.dealerName}</small>}
                        </span>
                        <small>{active ? 'Current' : 'Switch'}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {gateReachesMore && <button type="button" onClick={handleSwitchProject}>Switch Dealership</button>}
          </div>
        )}
        <nav className="enterprise-nav enterprise-nav--accordion" aria-label="Primary navigation">
          {visibleGroups.map((group) => {
            const items = group.items.map(shownItem).filter((item): item is NavItem => item !== null);
            if (items.length === 0) return null;
            const expanded = openGroup === group.key;
            return (
              <div className={`enterprise-nav__group enterprise-nav__group--accordion${expanded ? ' is-open' : ''}`} key={group.key}>
                <button
                  type="button"
                  className="enterprise-nav__group-toggle"
                  aria-expanded={expanded}
                  onClick={() => setOpenGroup((current) => current === group.key ? '' : group.key)}
                >
                  <span>{group.label}</span><span className="enterprise-nav__chevron" aria-hidden="true">⌄</span>
                </button>
                <div className="enterprise-nav__group-items" hidden={!expanded}>
                  {items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) => `enterprise-nav__item${isNavItemActive(item, isActive) ? ' enterprise-nav__item--active' : ''}`}
                    >
                      <span className="enterprise-nav__mark"><NavIcon mark={item.mark} /></span>
                      <span>{item.label}</span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span className="enterprise-nav__badge" aria-label={`${item.badge} waiting`}>
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="enterprise-main">
        <main className="enterprise-content">
          {activeHub?.children ? (
            <nav className="p2du-hubtabs" aria-label={activeHub.label}>
              {activeHub.children.map((child) => (
                <NavLink key={child.to} to={child.to} className={() => (onPath(child.to) ? 'is-active' : '')}>
                  {child.label}
                  {typeof child.badge === 'number' && child.badge > 0 ? (
                    <span className="enterprise-nav__badge" aria-label={`${child.badge} waiting`}>{child.badge > 99 ? '99+' : child.badge}</span>
                  ) : null}
                </NavLink>
              ))}
            </nav>
          ) : null}
          {showLandingSearch ? (
            <div className="screen-stack journey-search-page">
              <form className="journey-search-input-wrap" role="search" onSubmit={handleLandingSearch}>
                <span className="journey-search-input-wrap__icon" aria-hidden="true">⌕</span>
                <input
                  type="search"
                  name="q"
                  placeholder="Search customer, mobile, booking no., VIN, registration…"
                  aria-label="Search"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button type="submit" className="journey-search-clear">Search</button>
              </form>
              {children}
            </div>
          ) : children}
        </main>
      </div>

      {/* Mobile-only (hidden on desktop via CSS) -- the sidebar drawer above
          remains the full navigation; this is just fast, thumb-reach access
          to the few things a PC opens constantly on a phone. "More" reuses
          the exact same drawer the hamburger button already opens. */}
      {showBottomNav && (
        <nav className="enterprise-bottom-nav" aria-label="Quick navigation">
          {bottomNavItems.length > 0 && (
            <NavLink
              to="/dashboard"
              className={`enterprise-bottom-nav__item${
                (location.pathname === '/dashboard' || location.pathname === P2_HOME_PATH) && !createBookingMode
                  ? ' enterprise-bottom-nav__item--active'
                  : ''
              }`}
            >
              <span className="enterprise-bottom-nav__mark"><NavIcon mark="OV" /></span>
              <span>Home</span>
            </NavLink>
          )}
          {bottomNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `enterprise-bottom-nav__item${
                isNavItemActive(item, isActive) ? ' enterprise-bottom-nav__item--active' : ''
              }${item.to === createBookingItem.to ? ' enterprise-bottom-nav__item--capture' : ''}`}
            >
              <span className="enterprise-bottom-nav__mark"><NavIcon mark={item.mark} /></span>
              <span>{bottomNavLabels[item.to] ?? item.label}</span>
            </NavLink>
          ))}
          {myHrItem && (
            <NavLink
              to={myHrItem.to}
              className={() => `enterprise-bottom-nav__item${location.pathname.startsWith('/hr') ? ' enterprise-bottom-nav__item--active' : ''}`}
            >
              <span className="enterprise-bottom-nav__mark"><NavIcon mark={myHrItem.mark} /></span>
              <span>{myHrItem.label}</span>
            </NavLink>
          )}
          <button
            type="button"
            className="enterprise-bottom-nav__item"
            aria-label="Open navigation"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
          >
            <span className="enterprise-bottom-nav__mark" aria-hidden="true">☰</span>
            <span>More</span>
          </button>
        </nav>
      )}
    </div>
  );
}
