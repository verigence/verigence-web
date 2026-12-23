import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { IonApp } from '@ionic/react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import AppGate from './features/announcements/AppGate';
import AppUpdateGate from './features/appVersion/AppUpdateGate';
import { useHrAccess } from './features/hr/hrQueries';
import { landingDecision } from './features/rollout/landing';
import { useMyFeatures } from './features/rollout/featureFlags';

import { verigenceLockup } from './assets/verigenceLockup';
import { ErrorBoundary, STALE_CHUNK_RELOAD_FLAG } from './components/ErrorBoundary';
import ProjectContextGate from './components/ProjectContextGate';
import SessionRenewalGate from './components/SessionRenewalGate';
import ProjectAdminOutletLocationEnhancer from './features/project-admin/ProjectAdminOutletLocationEnhancer';
import ProjectMasterActionOverlay from './features/project-admin/ProjectMasterActionOverlay';
import ReviewReadinessWatcher from './features/uc03/ReviewReadinessWatcher';
import AccessLocationReporter from './features/dealguard-presence/AccessLocationReporter';
import DealGuardPresence from './features/dealguard-presence/DealGuardPresence';
import NightControlBridge from './features/night-control/NightControlBridge';
import NightModeGate from './features/night-control/NightModeGate';
import AppShell from './layout/AppShell';
import AndroidNativeBridge from './native/AndroidNativeBridge';
import { UC03_PRIMARY_WORK_QUEUE_SETTLED_EVENT } from './services/audit-core/uc03';
import { useProjectContextStore } from './store/projectContextStore';
import { useSessionStore } from './store/sessionStore';
import { PROJECT_ADMINISTRATION_PATH, PROJECT_ONBOARDING_PATH } from './features/project-admin/projectAdministrationPaths';
import { P2_NEW_BOOKING_PATH } from './features/uc03-p2/newBookingPath';
import { dashboardEntryFor, homePathFor } from './features/uc03-p2/dashboard/supervisoryDashboard';

const loadDashboardPage = () => import('./pages/DashboardPage');
const loadAuditReviewPage = () => import('./pages/AuditReviewPage');

const LoginPage = lazy(() => import('./pages/LoginPage'));
const AppSignInPage = lazy(() => import('./pages/AppSignInPage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const AppDownloadPage = lazy(() => import('./pages/AppDownloadPage'));
const ApprovalQueuePage = lazy(() => import('./pages/ApprovalQueuePage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const HrEmployeesPage = lazy(() => import('./pages/hr/HrEmployeesPage'));
const HrEmployeeCreatePage = lazy(() => import('./pages/hr/HrEmployeeCreatePage'));
const HrEmployeeImportPage = lazy(() => import('./pages/hr/HrEmployeeImportPage'));
const HrEmployeeDetailPage = lazy(() => import('./pages/hr/HrEmployeeDetailPage'));
const HrMyProfilePage = lazy(() => import('./pages/hr/HrMyProfilePage'));
const HrAttendancePage = lazy(() => import('./pages/hr/HrAttendancePage'));
const HrTeamAttendancePage = lazy(() => import('./pages/hr/HrTeamAttendancePage'));
const HrTeamOverviewPage = lazy(() => import('./pages/hr/HrTeamOverviewPage'));
const HrRegistersPage = lazy(() => import('./pages/hr/HrRegistersPage'));
const HrLeavePage = lazy(() => import('./pages/hr/HrLeavePage'));
const HrMyRequestsPage = lazy(() => import('./pages/hr/HrMyRequestsPage'));
const HrLeaveOverviewPage = lazy(() => import('./pages/hr/HrLeaveOverviewPage'));
const HrApproverOversightPage = lazy(() => import('./pages/hr/HrApproverOversightPage'));
const HrClaimsPage = lazy(() => import('./pages/hr/HrClaimsPage'));
const HrClaimNewPage = lazy(() => import('./pages/hr/HrClaimNewPage'));
const HrClaimsAllPage = lazy(() => import('./pages/hr/HrClaimsAllPage'));
const HrClaimDetailPage = lazy(() => import('./pages/hr/HrClaimDetailPage'));
const HrApprovalsPage = lazy(() => import('./pages/hr/HrApprovalsPage'));
const HrPayslipsPage = lazy(() => import('./pages/hr/HrPayslipsPage'));
const HrDailyAttendancePage = lazy(() => import('./pages/hr/HrDailyAttendancePage'));
const HrAssignmentsPage = lazy(() => import('./pages/hr/HrAssignmentsPage'));
const HrDesignationSalaryImportPage = lazy(() => import('./pages/hr/HrDesignationSalaryImportPage'));
const AdminFeatureRolloutPage = lazy(() => import('./pages/AdminFeatureRolloutPage'));
const AdminAnnouncementsPage = lazy(() => import('./pages/AdminAnnouncementsPage'));
const AdminDeviceDiagnosticsPage = lazy(() => import('./pages/AdminDeviceDiagnosticsPage'));
const AdminLoginActivityPage = lazy(() => import('./pages/AdminLoginActivityPage'));
const AdminUsageDetailPage = lazy(() => import('./pages/AdminUsageDetailPage'));
const AdminNightControlPage = lazy(() => import('./pages/AdminNightControlPage'));
const AdminSystemShutdownPage = lazy(() => import('./pages/AdminSystemShutdownPage'));
const HrHousekeepingPage = lazy(() => import('./pages/HrHousekeepingPage'));
const HrMySalaryPage = lazy(() => import('./pages/hr/HrMySalaryPage'));
const HrPayrollPage = lazy(() => import('./pages/hr/HrPayrollPage'));
const HrSalariesPage = lazy(() => import('./pages/hr/HrSalariesPage'));
const HrPayrollSettingsPage = lazy(() => import('./pages/hr/HrPayrollSettingsPage'));
const HrPayrollRunPage = lazy(() => import('./pages/hr/HrPayrollRunPage'));
const HrSettingsPage = lazy(() => import('./pages/hr/HrSettingsPage'));
const HrMessagesPage = lazy(() => import('./pages/hr/HrMessagesPage'));
const AdminHousekeepingPage = lazy(() => import('./pages/AdminHousekeepingPage'));
const AdminSkuResolutionPage = lazy(() => import('./pages/AdminSkuResolutionPage'));
const AdminReportsPage = lazy(() => import('./pages/AdminReportsPage'));
const AdminLandingPage = lazy(() => import('./pages/AdminLandingPage'));
const AdminFeedbackPage = lazy(() => import('./pages/AdminFeedbackPage'));
const OemMastersPage = lazy(() => import('./pages/AdminOemMastersPage'));
const DiTestConsolePage = lazy(() => import('./pages/DiTestConsolePage'));
const DocumentIntelligenceConfigurationPage = lazy(() => import('./pages/DocumentIntelligenceConfigurationPage'));
const DashboardPage = lazy(loadDashboardPage);
const SupervisoryDashboardPage = lazy(() => import('./pages/SupervisoryDashboardPage'));
const TeamLeadReviewPage = lazy(() => import('./pages/TeamLeadReviewPage'));
const AuditReviewPage = lazy(loadAuditReviewPage);
const JourneySearchPage = lazy(() => import('./pages/JourneySearchPage'));
const ComplianceReportPage = lazy(() => import('./pages/ComplianceReportPage'));
const ReviewQueuePage = lazy(() => import('./pages/ReviewQueuePage'));
const DuplicateBookingsPage = lazy(() => import('./pages/DuplicateBookingsPage'));
const RuleCatalogPage = lazy(() => import('./pages/RuleCatalogPage'));
const RuleAuthoringPage = lazy(() => import('./pages/RuleAuthoringPage'));
const DailyOpsPage = lazy(() => import('./pages/DailyOpsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const DealerPrincipalPage = lazy(() => import('./pages/DealerPrincipalPage'));
const HrSupportPage = lazy(() => import('./pages/hr/HrSupportPage'));
const HrSupportNewPage = lazy(() => import('./pages/hr/HrSupportNewPage'));
const HrSupportTicketPage = lazy(() => import('./pages/hr/HrSupportTicketPage'));
const ProjectOnboardingPage = lazy(() => import('./pages/ProjectOnboardingPage'));
const ProjectAdministrationPage = lazy(() => import('./pages/ProjectAdministrationPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const P2JourneyListPage = lazy(() => import('./pages/P2JourneyListPage'));
const P2DiscountVariancePage = lazy(() => import('./pages/P2DiscountVariancePage'));
const P2JourneyOverviewPage = lazy(() => import('./pages/P2JourneyOverviewPage'));
const P2JourneyWorkspacePage = lazy(() => import('./pages/P2JourneyWorkspacePage'));
const P2TasksPage = lazy(() => import('./pages/P2TasksPage'));
const P2ComplianceReportPage = lazy(() => import('./pages/P2ComplianceReportPage'));
const P2DuplicateBookingsPage = lazy(() => import('./pages/P2DuplicateBookingsPage'));
const P2PriceMastersPage = lazy(() => import('./pages/P2PriceMastersPage'));
const P2SkuWorkPage = lazy(() => import('./pages/P2SkuWorkPage'));
const P2MasterDocumentsPage = lazy(() => import('./pages/P2MasterDocumentsPage'));
const P2ReviewBoardPage = lazy(() => import('./pages/P2ReviewBoardPage'));
const P2ClosureApprovalsPage = lazy(() => import('./pages/P2ClosureApprovalsPage'));
const P2ReviewActivityPage = lazy(() => import('./pages/P2ReviewActivityPage'));
const P2DailyProcessingReportPage = lazy(() => import('./pages/P2DailyProcessingReportPage'));
const P2ProjectTrackerPage = lazy(() => import('./pages/P2ProjectTrackerPage'));
const P2GatePassPage = lazy(() => import('./pages/P2GatePassPage'));
const P2MissingDocumentsPage = lazy(() => import('./pages/P2MissingDocumentsPage'));
const P2VerifiedBookingsPage = lazy(() => import('./pages/P2VerifiedBookingsPage'));
const P2DmsIntimationsPage = lazy(() => import('./pages/P2DmsIntimationsPage'));
const P2DmsReportsPage = lazy(() => import('./pages/P2DmsReportsPage'));
const P2TaskManagerPage = lazy(() => import('./pages/P2TaskManagerPage'));
const P2UtilisationPage = lazy(() => import('./pages/P2UtilisationPage'));
const P2DiDashboardPage = lazy(() => import('./pages/P2DiDashboardPage'));
const P2LocationChecksPage = lazy(() => import('./pages/P2LocationChecksPage'));
const P2JourneyExportPage = lazy(() => import('./pages/P2JourneyExportPage'));
// PC Home and the Tracker tab for PCs and Reviewers (product owner 2026-11-02).
const P2MyWorkPage = lazy(() => import('./pages/P2MyWorkPage'));
const P2MyTrackerPage = lazy(() => import('./pages/P2MyTrackerPage'));
const P2BulkUploadPage = lazy(() => import('./pages/P2BulkUploadPage'));
const P2DriveUploadsPage = lazy(() => import('./pages/P2DriveUploadsPage'));
const P2DataUploadsPage = lazy(() => import('./pages/P2DataUploadsPage'));
const AdminSystemHealthPage = lazy(() => import('./pages/AdminSystemHealthPage'));
const AdminTaskManagerPage = lazy(() => import('./pages/AdminTaskManagerPage'));

const routerBase = import.meta.env.BASE_URL === '/' ? undefined : import.meta.env.BASE_URL.replace(/\/$/, '');

/*
 * ── PC home ───────────────────────────────────────────────────────────────────
 * A PC's home is Booking & Delivery (/p2/bookings). The Phase 1 PC Overview
 * page, with its own "Capture new booking", was removed on 2026-10-20.
 */

function PcJourneyRoutePreloader() {
  const signedIn = useSessionStore((state) => state.signedIn);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDashboardPage();
    }, 250);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!signedIn) return undefined;
    let started = false;
    let preloadTimer: number | undefined;
    let fallbackTimer: number | undefined;

    const preloadJourneys = () => {
      if (started) return;
      started = true;
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      preloadTimer = window.setTimeout(() => {
        void Promise.allSettled([
          loadAuditReviewPage(),
        ]);
      }, 150);
    };

    window.addEventListener(UC03_PRIMARY_WORK_QUEUE_SETTLED_EVENT, preloadJourneys);
    fallbackTimer = window.setTimeout(preloadJourneys, 30_000);

    return () => {
      window.removeEventListener(UC03_PRIMARY_WORK_QUEUE_SETTLED_EVENT, preloadJourneys);
      if (preloadTimer !== undefined) window.clearTimeout(preloadTimer);
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    };
  }, [signedIn]);

  return null;
}

function Authenticated({ children }: { children: ReactNode }) {
  const signedIn = useSessionStore((state) => state.signedIn);
  const accessToken = useSessionStore((state) => state.accessToken);
  if (!signedIn || !accessToken) return <Navigate to="/login" replace />;
  return children;
}

function AppDistributionRoute() {
  const signedIn = useSessionStore((state) => state.signedIn);
  const accessToken = useSessionStore((state) => state.accessToken);
  if (!signedIn || !accessToken) return <Navigate to="/login?returnTo=%2Fapps" replace />;
  // Intentionally no role, project, workspace, or operating-persona gate here.
  // Any authenticated Verigence USER may download an approved mobile release.
  return <AppDownloadPage />;
}

function PrivatePage({ children }: { children: ReactNode }) {
  return <Authenticated><AppShell>{children}</AppShell></Authenticated>;
}

function SuperAdminPage({ children }: { children: ReactNode }) {
  const role = useSessionStore((state) => state.role);
  if (role !== 'SUPER_ADMIN') return <Navigate to="/dashboard" replace />;
  return <PrivatePage>{children}</PrivatePage>;
}

/** System shutdown: Super Admin and Executive only (product owner, 21 Nov 2026). Security checks it again. */
function ShutdownSwitchPage({ children }: { children: ReactNode }) {
  const role = useSessionStore((state) => state.role);
  const executive = useProjectContextStore((state) => state.projects.some((project) => String(project.operatingRole ?? '').toUpperCase() === 'EXECUTIVE'));
  if (role !== 'SUPER_ADMIN' && !executive) return <Navigate to="/dashboard" replace />;
  return <PrivatePage>{children}</PrivatePage>;
}

/** The old address of the eight steps, with whatever step it asked for. */
function ToProjectOnboarding() {
  const { search } = useLocation();
  return <Navigate to={`${PROJECT_ONBOARDING_PATH}${search}`} replace />;
}

function ProjectAdminPage({ children }: { children: ReactNode }) {
  const role = useSessionStore((state) => state.role);
  if (role !== 'SUPER_ADMIN' && role !== 'TENANT_ADMIN') return <Navigate to="/dashboard" replace />;
  return <PrivatePage>{children}</PrivatePage>;
}

/** The plain landing: people without the Audit switch who have HR go to HR. Everyone else, and any failure, gets the page as before. */
function HrLanding({ children }: { children: ReactNode }) {
  const [searchParams] = useSearchParams();
  const myFeatures = useMyFeatures();
  const hr = useHrAccess();
  const decision = landingDecision({
    features: { status: myFeatures.status, audit: myFeatures.features?.AUDIT },
    hr: { loading: hr.loading, available: hr.available, isEmployee: hr.isEmployee, canReadEmployees: hr.canReadEmployees },
    searchParams,
  });
  if (decision.kind === 'wait') return <Loading />;
  if (decision.kind === 'go') return <Navigate to={decision.to} replace />;
  return children;
}

function DashboardEntry() {
  const role = useSessionStore((state) => state.role);
  const selectedProject = useProjectContextStore((state) => state.selectedProject);
  if (role === 'SUPER_ADMIN' && !selectedProject) return <PrivatePage><AdminLandingPage /></PrivatePage>;
  // Team Lead, Project Manager and Executive: the supervisory dashboard (the TL's,
  // for PM and Executive too since 2026-11-09). A PC never sees the Phase 1
  // Overview (and its "Capture new booking") -- see P2DocumentsRedirect; their
  // home is PC Home (product owner 2026-11-02).
  const entry = dashboardEntryFor(selectedProject?.operatingRole);
  if (entry === 'supervisory') return <OperationalPage><SupervisoryDashboardPage /></OperationalPage>;
  if (entry === 'pcHome') return <Navigate to="/p2/home" replace />;

  return <OperationalPage><DashboardPage /></OperationalPage>;
}

/** The Phase 1 work queue: PC, TL and PM use Booking & Delivery instead. */
function WorkQueueEntry() {
  const operatingRole = useProjectContextStore((state) => state.selectedProject?.operatingRole);
  if (operatingRole === 'PC' || operatingRole === 'TL' || operatingRole === 'PM') {
    return <Navigate to="/p2/bookings" replace />;
  }
  return <OperationalPage><DashboardPage /></OperationalPage>;
}

// DealGuardPresence: a PC's random location checks and the late-evening note
// (product owner 2026-11-05) run on the DealGuard screens only, never on My HR.
function OperationalPage({ children }: { children: ReactNode }) {
  return (
    <Authenticated>
      <ProjectContextGate>
        <AppShell>
          <ReviewReadinessWatcher />
          <DealGuardPresence />
          <AccessLocationReporter />
          {children}
        </AppShell>
      </ProjectContextGate>
    </Authenticated>
  );
}

function OperationalShellPage({ children }: { children: ReactNode }) {
  return <Authenticated><ProjectContextGate><AppShell><DealGuardPresence />{children}</AppShell></ProjectContextGate></Authenticated>;
}

/** Where a signed-in user lands (supervisoryDashboard.homePathFor): a PC on PC
 * Home, a TL on Booking & Delivery, a Reviewer on their own board (the only
 * surface they have), a PM and an Executive on the supervisory dashboard
 * (2026-11-09), everyone else on /dashboard. */
function HomeEntry() {
  const selectedProject = useProjectContextStore((state) => state.selectedProject);
  const home = homePathFor(selectedProject?.operatingRole);
  // People without the Audit switch who have HR land on My HR, as the plain landing page does.
  return <Authenticated><ProjectContextGate><HrLanding><Navigate to={home} replace /></HrLanding></ProjectContextGate></Authenticated>;
}


/** The Phase 1 capture screens are gone (2026-10-20). Found live on 19 Oct:
 * a PC reached the old Overview (Verigence logo / outlet switch / mobile
 * bottom bar all pointed at /dashboard), pressed its "Capture new booking",
 * and /v2/bookings/new created the Journey and uploaded a 5-page PDF as ONE
 * document -- never split into pages, so its PAN and Aadhaar were never read
 * and the customer was never named. Every old Booking / Delivery / Documents
 * address now opens the one Booking & Delivery screen; there is no other
 * place in Web that uploads. */
function P2DocumentsRedirect() {
  const { journeyId = '' } = useParams();
  return <Navigate to={journeyId ? `/p2/journeys/${journeyId}/documents` : '/p2/bookings'} replace />;
}

function P2OverviewRedirect() {
  const { journeyId = '' } = useParams();
  return <Navigate to={journeyId ? `/p2/journeys/${journeyId}/overview` : '/p2/bookings'} replace />;
}

/** The Phase 1 screens are off for PC, TL and PM (product owner 2026-10-29):
 * their old addresses (bookmarks, old links) open the Booking & Delivery
 * equivalent. Everyone else (admins, Executive) still gets the old page. */
function LegacyScreen({ to, children }: { to: (journeyId: string) => string; children: ReactNode }) {
  const { journeyId = '' } = useParams();
  const operatingRole = useProjectContextStore((state) => state.selectedProject?.operatingRole);
  if (operatingRole === 'PC' || operatingRole === 'TL' || operatingRole === 'PM') {
    return <Navigate to={to(journeyId)} replace />;
  }
  return <OperationalPage>{children}</OperationalPage>;
}



function Loading() {
  return <div className="app-loading"><img src={verigenceLockup} alt="Verigence" /><span>Loading Verigence…</span></div>;
}

export default function App() {
  // Proves this boot actually got past ErrorBoundary's own stale-chunk
  // auto-reload (see there) -- clearing it here, not right after that
  // reload fires, is what lets a LATER deploy get its own one free reload
  // in the same tab instead of being silently suppressed by a flag left
  // over from hours earlier.
  useEffect(() => {
    try {
      sessionStorage.removeItem(STALE_CHUNK_RELOAD_FLAG);
    } catch {
      // sessionStorage unavailable -- nothing to clear.
    }
  }, []);

  return (
    <ErrorBoundary>
      <IonApp>
        <BrowserRouter basename={routerBase}>
          <SessionRenewalGate />
          <PcJourneyRoutePreloader />
          <AndroidNativeBridge />
          {/* Night control (product owner 2026-11-06): the one download guard and its "Night Mode On" notice. */}
          <NightControlBridge />
          <ProjectAdminOutletLocationEnhancer />
          <ProjectMasterActionOverlay />
          <AppUpdateGate>
          <AppGate>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/app-sign-in" element={<AppSignInPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/apps" element={<AppDistributionRoute />} />
              <Route path="/download" element={<Navigate to="/apps" replace />} />
              <Route path="/home" element={<Authenticated><HrLanding><HomeEntry /></HrLanding></Authenticated>} />
              <Route path="/dashboard" element={<Authenticated><HrLanding><DashboardEntry /></HrLanding></Authenticated>} />
              {/* Dedicated "Bookings & Deliveries" sidebar destination — renders the
                  Work Queue table directly for every operating role (PC, TL, PM),
                  independent of DashboardEntry's Overview role-branching (which
                  would otherwise always send TL to SupervisoryDashboardPage). */}
              <Route path="/work-queue" element={<Authenticated><ProjectContextGate><WorkQueueEntry /></ProjectContextGate></Authenticated>} />
              <Route path="/search" element={<OperationalPage><JourneySearchPage /></OperationalPage>} />
              {/* Old Phase 1 journey addresses (bookmarks, history, old links)
                  all open the Booking & Delivery screens -- see P2DocumentsRedirect. */}
              <Route path="/journeys/:journeyId/overview" element={<P2OverviewRedirect />} />
              <Route path="/journeys/:journeyId/documents" element={<P2DocumentsRedirect />} />
              <Route path="/journeys/:journeyId/compliance-report" element={<LegacyScreen to={(id) => `/p2/journeys/${id}/compliance-report`}><NightModeGate><ComplianceReportPage /></NightModeGate></LegacyScreen>} />
              <Route path="/tl/cases/:journeyId/review" element={<LegacyScreen to={(id) => `/p2/journeys/${id}/documents`}><NightModeGate><TeamLeadReviewPage /></NightModeGate></LegacyScreen>} />
              <Route path="/bookings/:journeyId" element={<P2DocumentsRedirect />} />
              <Route path="/bookings/:journeyId/review" element={<P2DocumentsRedirect />} />
              <Route path="/v2/bookings/new" element={<Navigate to={P2_NEW_BOOKING_PATH} replace />} />
              <Route path="/v2/bookings/:journeyId" element={<P2DocumentsRedirect />} />
              <Route path="/v2/bookings/:journeyId/details" element={<P2OverviewRedirect />} />
              <Route path="/v2/bookings/:journeyId/review" element={<P2DocumentsRedirect />} />
              <Route path="/deliveries/:journeyId" element={<P2DocumentsRedirect />} />
              <Route path="/v2/deliveries/:journeyId" element={<P2DocumentsRedirect />} />
              <Route path="/v2/deliveries/:journeyId/review" element={<P2DocumentsRedirect />} />
              <Route path="/audit/:journeyId" element={<LegacyScreen to={(id) => `/p2/journeys/${id}/overview`}><NightModeGate><AuditReviewPage /></NightModeGate></LegacyScreen>} />
              <Route path="/feedback" element={<Navigate to="/hr/support" replace />} />
              <Route path="/reviews" element={<LegacyScreen to={() => '/p2/tasks'}><ReviewQueuePage /></LegacyScreen>} />
              <Route path="/duplicate-bookings" element={<LegacyScreen to={() => '/p2/duplicate-bookings'}><DuplicateBookingsPage /></LegacyScreen>} />
              <Route path="/rule-catalog" element={<LegacyScreen to={() => '/p2/bookings'}><RuleCatalogPage /></LegacyScreen>} />
              <Route path="/rule-catalog/new" element={<LegacyScreen to={() => '/p2/bookings'}><RuleAuthoringPage /></LegacyScreen>} />
              <Route path="/daily-ops" element={<OperationalShellPage><DailyOpsPage /></OperationalShellPage>} />
              <Route path="/analytics" element={<OperationalShellPage><AnalyticsPage /></OperationalShellPage>} />
              <Route path="/analytics/principal" element={<OperationalShellPage><DealerPrincipalPage /></OperationalShellPage>} />

              {/* Phase 2 is additive. Existing links/routes above remain unchanged. */}
              <Route path="/p2/home" element={<OperationalPage><P2MyWorkPage /></OperationalPage>} />
              <Route path="/p2/tracker" element={<OperationalPage><P2MyTrackerPage /></OperationalPage>} />
              <Route path="/p2/bulk-upload" element={<OperationalPage><P2BulkUploadPage /></OperationalPage>} />
              <Route path="/p2/drive-uploads" element={<OperationalPage><P2DriveUploadsPage /></OperationalPage>} />
              <Route path="/p2/data-uploads" element={<OperationalPage><P2DataUploadsPage /></OperationalPage>} />
              <Route path="/p2/bookings" element={<OperationalPage><P2JourneyListPage /></OperationalPage>} />
              <Route path="/p2/journey-360" element={<Navigate to="/p2/bookings" replace />} />
              <Route path="/p2/work-queue" element={<Navigate to="/p2/bookings" replace />} />
              <Route path="/p2/tasks" element={<OperationalPage><P2TasksPage /></OperationalPage>} />
              <Route path="/p2/duplicate-bookings" element={<OperationalPage><P2DuplicateBookingsPage /></OperationalPage>} />
              <Route path="/p2/discount-variance" element={<OperationalPage><P2DiscountVariancePage /></OperationalPage>} />
              <Route path="/p2/sku-work" element={<OperationalPage><P2SkuWorkPage /></OperationalPage>} />
              <Route path="/p2/price-masters" element={<OperationalPage><P2PriceMastersPage /></OperationalPage>} />
              <Route path="/p2/master-documents" element={<OperationalPage><P2MasterDocumentsPage /></OperationalPage>} />
              <Route path="/p2/review" element={<OperationalPage><P2ReviewBoardPage /></OperationalPage>} />
              <Route path="/p2/closures" element={<OperationalPage><P2ClosureApprovalsPage /></OperationalPage>} />
              <Route path="/p2/review/activity" element={<OperationalPage><P2ReviewActivityPage /></OperationalPage>} />
              <Route path="/p2/reports/daily" element={<OperationalPage><P2DailyProcessingReportPage /></OperationalPage>} />
              <Route path="/p2/project-tracker" element={<OperationalPage><P2ProjectTrackerPage /></OperationalPage>} />
              <Route path="/p2/gate-pass" element={<OperationalPage><P2GatePassPage /></OperationalPage>} />
              <Route path="/p2/missing-documents" element={<OperationalPage><P2MissingDocumentsPage /></OperationalPage>} />
              <Route path="/p2/verified-bookings" element={<OperationalPage><P2VerifiedBookingsPage /></OperationalPage>} />
              <Route path="/p2/dms-intimations" element={<OperationalPage><P2DmsIntimationsPage /></OperationalPage>} />
              <Route path="/p2/reports/dms" element={<OperationalPage><P2DmsReportsPage /></OperationalPage>} />
              <Route path="/p2/task-manager" element={<OperationalPage><P2TaskManagerPage /></OperationalPage>} />
              <Route path="/p2/reports/utilisation" element={<OperationalPage><P2UtilisationPage /></OperationalPage>} />
              <Route path="/p2/reports/di" element={<OperationalPage><P2DiDashboardPage /></OperationalPage>} />
              <Route path="/p2/reports/location-checks" element={<OperationalPage><P2LocationChecksPage /></OperationalPage>} />
              <Route path="/p2/reports/journey-export" element={<OperationalPage><P2JourneyExportPage /></OperationalPage>} />
              <Route path="/p2/journeys/:journeyId/compliance-report" element={<OperationalPage><NightModeGate><P2ComplianceReportPage /></NightModeGate></OperationalPage>} />
              <Route path="/p2/journeys/:journeyId/overview" element={<OperationalPage><NightModeGate><P2JourneyOverviewPage /></NightModeGate></OperationalPage>} />
              <Route path="/p2/journeys/:journeyId/documents" element={<OperationalPage><NightModeGate><P2JourneyWorkspacePage /></NightModeGate></OperationalPage>} />
              <Route path="/p2/journeys/:journeyId/documents/:documentId" element={<OperationalPage><NightModeGate><P2JourneyWorkspacePage /></NightModeGate></OperationalPage>} />
              <Route path="/p2/journeys/:journeyId/tasks" element={<OperationalPage><NightModeGate><P2TasksPage /></NightModeGate></OperationalPage>} />
              <Route path="/admin/document-intelligence" element={<SuperAdminPage><DocumentIntelligenceConfigurationPage /></SuperAdminPage>} />
              <Route path="/admin/housekeeping" element={<SuperAdminPage><AdminHousekeepingPage /></SuperAdminPage>} />
              <Route path="/admin/sku-resolution" element={<SuperAdminPage><AdminSkuResolutionPage /></SuperAdminPage>} />
              <Route path="/admin/reports" element={<SuperAdminPage><AdminReportsPage /></SuperAdminPage>} />
              <Route path="/admin/task-manager" element={<SuperAdminPage><AdminTaskManagerPage /></SuperAdminPage>} />
              <Route path="/admin/engagement" element={<Navigate to="/admin/reports?tab=engagement" replace />} />
              <Route path="/admin/di-dashboard" element={<Navigate to="/admin/reports?tab=di" replace />} />
              <Route path="/admin/system-health" element={<SuperAdminPage><AdminSystemHealthPage /></SuperAdminPage>} />
              <Route path="/admin/feedback" element={<SuperAdminPage><AdminFeedbackPage /></SuperAdminPage>} />
              <Route path="/admin/di-test" element={<SuperAdminPage><DiTestConsolePage /></SuperAdminPage>} />
              <Route path="/admin/users" element={<SuperAdminPage><AdminUsersPage /></SuperAdminPage>} />
              <Route path="/admin/features" element={<SuperAdminPage><AdminFeatureRolloutPage /></SuperAdminPage>} />
              <Route path="/admin/announcements" element={<SuperAdminPage><AdminAnnouncementsPage /></SuperAdminPage>} />
              <Route path="/admin/diagnostics" element={<SuperAdminPage><AdminDeviceDiagnosticsPage /></SuperAdminPage>} />
              <Route path="/admin/login-activity" element={<SuperAdminPage><AdminLoginActivityPage /></SuperAdminPage>} />
              <Route path="/admin/usage-detail" element={<SuperAdminPage><AdminUsageDetailPage /></SuperAdminPage>} />
              <Route path="/admin/night-control" element={<SuperAdminPage><AdminNightControlPage /></SuperAdminPage>} />
              <Route path="/admin/system-shutdown" element={<ShutdownSwitchPage><AdminSystemShutdownPage /></ShutdownSwitchPage>} />
              <Route path="/admin/hr-housekeeping" element={<SuperAdminPage><HrHousekeepingPage /></SuperAdminPage>} />
              <Route path="/admin/users/pending" element={<SuperAdminPage><ApprovalQueuePage /></SuperAdminPage>} />
              <Route path="/admin/oem-masters" element={<SuperAdminPage><OemMastersPage /></SuperAdminPage>} />
              {/* Product owner, 19 Nov 2026: Project Onboarding sets a Project up; Project Administration holds
                  its running settings. /admin/project was the eight steps and still opens them. */}
              <Route path={PROJECT_ONBOARDING_PATH} element={<ProjectAdminPage><ProjectOnboardingPage /></ProjectAdminPage>} />
              <Route path={PROJECT_ADMINISTRATION_PATH} element={<SuperAdminPage><ProjectAdministrationPage /></SuperAdminPage>} />
              <Route path="/admin/project" element={<ToProjectOnboarding />} />
              <Route path="/approvals" element={<Navigate to="/admin/users/pending" replace />} />
              <Route path="/admin/project-provisioning" element={<Navigate to={PROJECT_ONBOARDING_PATH} replace />} />
              <Route path="/admin/organization" element={<Navigate to={`${PROJECT_ONBOARDING_PATH}?step=2`} replace />} />
              <Route path="/admin/team" element={<Navigate to={`${PROJECT_ONBOARDING_PATH}?step=5`} replace />} />
              <Route path="/admin/masters" element={<Navigate to={`${PROJECT_ONBOARDING_PATH}?step=6`} replace />} />
              <Route path="/profile" element={<PrivatePage><ProfilePage /></PrivatePage>} />
              {/* HR is company-level: no project or outlet is needed, and every call is checked by the HR service. */}
              <Route path="/hr/me" element={<PrivatePage><HrMyProfilePage /></PrivatePage>} />
              <Route path="/hr/employees" element={<PrivatePage><HrEmployeesPage /></PrivatePage>} />
              <Route path="/hr/employees/new" element={<PrivatePage><HrEmployeeCreatePage /></PrivatePage>} />
              <Route path="/hr/employees/import" element={<PrivatePage><HrEmployeeImportPage /></PrivatePage>} />
              <Route path="/hr/employees/designation-salary-import" element={<PrivatePage><HrDesignationSalaryImportPage /></PrivatePage>} />
              <Route path="/hr/employees/:employeeId" element={<PrivatePage><HrEmployeeDetailPage /></PrivatePage>} />
              <Route path="/hr/attendance" element={<PrivatePage><HrAttendancePage /></PrivatePage>} />
              <Route path="/hr/attendance/team" element={<PrivatePage><HrTeamAttendancePage /></PrivatePage>} />
              <Route path="/hr/attendance/daily" element={<PrivatePage><HrDailyAttendancePage /></PrivatePage>} />
              <Route path="/hr/attendance/overview" element={<PrivatePage><HrTeamOverviewPage /></PrivatePage>} />
              <Route path="/hr/registers" element={<PrivatePage><HrRegistersPage /></PrivatePage>} />
              <Route path="/hr/assignments" element={<PrivatePage><HrAssignmentsPage /></PrivatePage>} />
              <Route path="/hr/leave" element={<PrivatePage><HrLeavePage /></PrivatePage>} />
              <Route path="/hr/requests" element={<PrivatePage><HrMyRequestsPage /></PrivatePage>} />
              <Route path="/hr/leave/overview" element={<PrivatePage><HrLeaveOverviewPage /></PrivatePage>} />
              <Route path="/hr/oversight" element={<PrivatePage><HrApproverOversightPage /></PrivatePage>} />
              <Route path="/hr/claims" element={<PrivatePage><HrClaimsPage /></PrivatePage>} />
              <Route path="/hr/claims/new" element={<PrivatePage><HrClaimNewPage /></PrivatePage>} />
              <Route path="/hr/claims/all" element={<PrivatePage><HrClaimsAllPage /></PrivatePage>} />
              <Route path="/hr/claims/:claimId" element={<PrivatePage><HrClaimDetailPage /></PrivatePage>} />
              <Route path="/hr/approvals" element={<PrivatePage><HrApprovalsPage /></PrivatePage>} />
              <Route path="/hr/payslips" element={<PrivatePage><HrPayslipsPage /></PrivatePage>} />
              <Route path="/hr/salary" element={<PrivatePage><HrMySalaryPage /></PrivatePage>} />
              <Route path="/hr/payroll" element={<PrivatePage><HrPayrollPage /></PrivatePage>} />
              <Route path="/hr/payroll/salaries" element={<PrivatePage><HrSalariesPage /></PrivatePage>} />
              <Route path="/hr/payroll/settings" element={<PrivatePage><HrPayrollSettingsPage /></PrivatePage>} />
              <Route path="/hr/payroll/runs/:runId" element={<PrivatePage><HrPayrollRunPage /></PrivatePage>} />
              <Route path="/hr/settings" element={<PrivatePage><HrSettingsPage /></PrivatePage>} />
              <Route path="/hr/messages" element={<PrivatePage><HrMessagesPage /></PrivatePage>} />
              <Route path="/hr/support" element={<PrivatePage><HrSupportPage /></PrivatePage>} />
              <Route path="/hr/support/new" element={<PrivatePage><HrSupportNewPage /></PrivatePage>} />
              <Route path="/hr/support/:ticketId" element={<PrivatePage><HrSupportTicketPage /></PrivatePage>} />
              <Route path="/workspace" element={<Navigate to="/home" replace />} />
              <Route path="/" element={<Navigate to="/login" replace />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </Suspense>
          </AppGate>
          </AppUpdateGate>
        </BrowserRouter>
      </IonApp>
    </ErrorBoundary>
  );
}
