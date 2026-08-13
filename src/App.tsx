import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";

// Public layout + pages
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { MarketingLandingPage } from "@/pages/marketing/MarketingLandingPage";
import { PublicPublications } from "@/pages/public/PublicPublications";
import { PublicProjects } from "@/pages/public/PublicProjects";
import { PublicResearch } from "@/pages/public/PublicResearch";
import { PublicTeaching } from "@/pages/public/PublicTeaching";
import { PublicExperience } from "@/pages/public/PublicExperience";
import { PublicAwards } from "@/pages/public/PublicAwards";
import { PublicContact } from "@/pages/public/PublicContact";
import { PublicGallery } from "@/pages/public/PublicGallery";
import { PublicTimeline } from "@/pages/public/PublicTimeline";
import { PublicNetwork } from "@/pages/public/PublicNetwork";

// Admin pages
import { AdminLogin } from "@/pages/admin/AdminLogin";
import { AcceptInvite, AuthCallback, ForgotPassword, ScholarSignUp, UpdatePassword } from "@/pages/auth/AuthPages";
import { ScholarOnboardingPage } from "@/pages/onboarding/ScholarOnboardingPage";
import { AdminLayout } from "@/pages/admin/AdminLayout";
import { AdminDashboard } from "@/pages/admin/AdminDashboard";
import { AdminProfile } from "@/pages/admin/AdminProfile";
import { AdminPublications } from "@/pages/admin/AdminPublications";
import { AdminProjects } from "@/pages/admin/AdminProjects";
import { AdminTeaching } from "@/pages/admin/AdminTeaching";
import { AdminExperience } from "@/pages/admin/AdminExperience";
import { AdminAwards } from "@/pages/admin/AdminAwards";
import { AdminGallery } from "@/pages/admin/AdminGallery";
import { AdminShareStudio } from "@/pages/admin/AdminShareStudio";
import { AdminBilling } from "@/pages/admin/AdminBilling";
import { AdminMetricsCentre } from "@/pages/admin/AdminMetricsCentre";
import { AdminNetworkCentre } from "@/pages/admin/AdminNetworkCentre";
import { AdminAccountCentre } from "@/pages/admin/AdminAccountCentre";
import { AdminWosEvidenceRequest } from "@/pages/admin/AdminWosEvidenceRequest";

// New modules
import { AdminDownloadStudio } from "@/pages/admin/AdminDownloadStudio";
import { AdminBlogStudio } from "@/pages/admin/AdminBlogStudio";
import { PublicBlog } from "@/pages/public/PublicBlog";
import { PublicBlogPost } from "@/pages/public/PublicBlogPost";
import { ResearchIntelligence } from "@/pages/ResearchIntelligence";
import { AdminResearchIntelligence } from "@/pages/admin/AdminResearchIntelligence";
import { AdminDatasetDebugger } from "@/pages/admin/AdminDatasetDebugger";
import { OwnerLayout } from "@/pages/owner/OwnerLayout";
import {
  OwnerDatasetRegistry, OwnerDeveloperTools, OwnerLogs, OwnerOverview, OwnerPlaceholder, OwnerPlans, OwnerPublicationQuality, OwnerScholars, OwnerSyncDiagnostics,
} from "@/pages/owner/OwnerPages";
import { OwnerWosVerification } from "@/pages/owner/OwnerWosVerification";
import { OwnerJournalMatchReview } from "@/pages/owner/OwnerJournalMatchReview";
import { OwnerPlatformDesignSettings } from "@/pages/owner/OwnerPlatformDesignSettings";
import { OwnerNewScholarDefaults } from "@/pages/owner/OwnerNewScholarDefaults";
import { OwnerScholarNetworkSettings } from "@/pages/owner/OwnerScholarNetworkSettings";
import { OwnerBrowserMigration } from "@/pages/owner/OwnerBrowserMigration";
import { OwnerOrcidSync } from "@/pages/owner/OwnerOrcidSync";
import { OwnerScholarSyncSettings } from "@/pages/owner/OwnerScholarSyncSettings";
import { PublicationQualityColourStyles } from "@/lib/publicationQualityColours";
import { PublicRouteErrorBoundary } from "@/components/publications/PublicRouteErrorBoundary";
import { usePlatformDesign, usePublicDesignStyle } from "@/context/PlatformDesignContext";
import { PublicProfile } from "@/pages/public/PublicProfile";
import { PublicScholarPageGate, PublicScholarProvider } from "@/context/PublicScholarContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { getCanonicalScholarPath } from "@/lib/publicRoutes";
import type { PublicScholarPage } from "@/lib/publicScholarRepository";
import { useAuthentication } from "@/context/CurrentUserContext";

function PublicLayout({ children }: { children: React.ReactNode }) {
  const { settings } = usePlatformDesign();
  const style = usePublicDesignStyle();
  return (
    <div className={`scholarivo-public scholarivo-appearance-${settings.general.appearance} scholarivo-motion-${settings.general.animationMode} min-h-screen flex flex-col`} style={style}>
      <PublicNav />
      <main className="flex-1"><PublicRouteErrorBoundary routeName="public application layout">{children}</PublicRouteErrorBoundary></main>
      <PublicFooter />
    </div>
  );
}

function LegacyProfileRoute() {
  const { publicIdentity } = useScholarData();
  const { isAuthenticated } = useAuthentication();
  return isAuthenticated && publicIdentity?.publicSlug ? <Navigate to={getCanonicalScholarPath(publicIdentity.publicSlug)} replace/> : <div className="mx-auto max-w-xl p-10 text-center"><h1 className="text-2xl font-bold">Scholar profile not found</h1><p className="mt-3 text-muted-foreground">Sign in to open your own public profile or use Scholarivo Network to discover a scholar.</p></div>;
}

function LegacyScholarPageRoute({ page }: { page: Exclude<PublicScholarPage, "home"> }) {
  const { publicIdentity } = useScholarData();
  const { isAuthenticated } = useAuthentication();
  return isAuthenticated && publicIdentity?.publicSlug ? <Navigate to={`/${publicIdentity.publicSlug}/${page}`} replace/> : <LegacyProfileRoute/>;
}

function LegacyBlogPostRoute() {
  const { slug = "" } = useParams(); const { publicIdentity } = useScholarData(); const { isAuthenticated } = useAuthentication();
  return isAuthenticated && publicIdentity?.publicSlug ? <Navigate to={`/${publicIdentity.publicSlug}/blog/${slug}`} replace/> : <LegacyProfileRoute/>;
}

function ScholarPublicRoute({ page, children }: { page: PublicScholarPage; children: React.ReactNode }) {
  const { publicSlug = "" } = useParams();
  return <PublicScholarProvider publicSlug={publicSlug} page={page}><PublicLayout><PublicScholarPageGate>{children}</PublicScholarPageGate></PublicLayout></PublicScholarProvider>;
}

function ScholarResearchIntelligenceRoute() {
  const { username = "" } = useParams();
  return <PublicScholarProvider publicSlug={username} page="sris"><PublicLayout><PublicScholarPageGate><ResearchIntelligence /></PublicScholarPageGate></PublicLayout></PublicScholarProvider>;
}

export function App() {
  return (
    <BrowserRouter>
      <PublicationQualityColourStyles />
      <Routes>
        {/* Public Website */}
        <Route
          path="/"
          element={<MarketingLandingPage />}
        />
        <Route
          path="/profile"
          element={<LegacyProfileRoute />}
        />
        <Route
          path="/metrics"
          element={<LegacyScholarPageRoute page="metrics" />}
        />
        <Route
          path="/research-intelligence"
          element={<LegacyScholarPageRoute page="sris" />}
        />
        <Route
          path="/:username/sris"
          element={<ScholarResearchIntelligenceRoute />}
        />
        <Route
          path="/:username/sris/:metric"
          element={<ScholarResearchIntelligenceRoute />}
        />
        <Route path="/research" element={<Navigate to="/metrics" replace />} />
        <Route
          path="/publications"
          element={<LegacyScholarPageRoute page="publications" />}
        />
        <Route
          path="/projects"
          element={<LegacyScholarPageRoute page="projects" />}
        />
        <Route path="/innovations" element={<Navigate to="/projects" replace />} />
        <Route
          path="/teaching"
          element={<LegacyScholarPageRoute page="teaching" />}
        />
        <Route
          path="/experience"
          element={<LegacyScholarPageRoute page="experience" />}
        />
        <Route
          path="/awards"
          element={<LegacyScholarPageRoute page="awards" />}
        />
        <Route
          path="/gallery"
          element={<LegacyScholarPageRoute page="gallery" />}
        />
        <Route
          path="/timeline"
          element={<LegacyScholarPageRoute page="timeline" />}
        />
        <Route
          path="/network"
          element={
            <PublicLayout>
              <PublicNetwork />
            </PublicLayout>
          }
        />
        <Route
          path="/contact"
          element={<LegacyScholarPageRoute page="contact" />}
        />
        <Route
          path="/blog"
          element={<LegacyScholarPageRoute page="blog" />}
        />
        <Route
          path="/blog/:slug"
          element={<LegacyBlogPostRoute />}
        />

        {/* Admin */}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/auth/signin" element={<AdminLogin />} />
        <Route path="/auth/signup" element={<ScholarSignUp />} />
        <Route path="/signup" element={<Navigate to="/auth/signup" replace />} />
        <Route path="/auth/forgot-password" element={<ForgotPassword />} />
        <Route path="/auth/update-password" element={<UpdatePassword />} />
        <Route path="/auth/accept-invite" element={<AcceptInvite />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/onboarding" element={<ScholarOnboardingPage />} />
        <Route path="/auth/onboarding" element={<Navigate to="/onboarding" replace />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="profile" element={<AdminProfile />} />
          <Route path="links" element={<Navigate to="/admin/profile" replace />} />
          <Route path="metrics" element={<AdminMetricsCentre />} />
          <Route path="performance" element={<Navigate to="/admin/metrics" replace />} />
          <Route path="research-metrics" element={<Navigate to="/admin/metrics" replace />} />
          <Route path="publications" element={<AdminPublications />} />
          <Route path="projects" element={<AdminProjects />} />
          <Route path="innovations" element={<Navigate to="/admin/projects?tab=innovations" replace />} />
          <Route path="teaching" element={<AdminTeaching />} />
          <Route path="experience" element={<AdminExperience />} />
          <Route path="awards" element={<AdminAwards />} />
          <Route path="gallery" element={<AdminGallery />} />
          <Route path="timeline" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="share-studio" element={<AdminShareStudio />} />
          <Route path="collaborations" element={<Navigate to="/admin/network?tab=requests" replace />} />
          <Route path="collaboration-requests" element={<Navigate to="/admin/network?tab=requests" replace />} />
          <Route path="integrations" element={<Navigate to="/admin/account" replace />} />
          <Route path="theme" element={<Navigate to="/admin/account?tab=appearance" replace />} />
          <Route path="theme-visibility" element={<Navigate to="/admin/account?tab=appearance" replace />} />
          <Route path="billing" element={<AdminBilling />} />
          <Route path="plans-billing" element={<AdminBilling />} />
          <Route path="account" element={<AdminAccountCentre />} />
          <Route path="settings" element={<Navigate to="/admin/account" replace />} />
          <Route path="account-settings" element={<Navigate to="/admin/account" replace />} />
          <Route path="network" element={<AdminNetworkCentre />} />
          <Route path="import-metrics" element={<Navigate to="/admin/metrics?tab=citation-sync&section=sync" replace />} />
          <Route path="import-research-metrics" element={<Navigate to="/admin/metrics?tab=citation-sync&section=sync" replace />} />
          <Route path="download-studio" element={<AdminDownloadStudio />} />
          <Route path="blog-studio" element={<AdminBlogStudio />} />
          <Route path="citation-sync" element={<Navigate to="/admin/metrics?tab=citation-sync" replace />} />
          <Route path="journal-rankings" element={<Navigate to="/owner/datasets?source=journal-quality" replace />} />
          <Route path="publications/wos-verification-request" element={<AdminWosEvidenceRequest />} />
          <Route path="research-intelligence" element={<Navigate to="/owner/research-intelligence" replace />} />
          <Route path="datasets" element={<Navigate to="/owner/datasets" replace />} />
          <Route path="developer/dataset-debugger" element={<Navigate to="/owner/developer-tools/dataset-debugger" replace />} />
          <Route path="connected-scholars" element={<Navigate to="/admin/network?tab=connected" replace />} />
        </Route>

        <Route path="/owner" element={<OwnerLayout />}>
          <Route index element={<OwnerOverview />} />
          <Route path="scholars" element={<OwnerScholars />} />
          <Route path="orcid-sync" element={<OwnerOrcidSync />} />
          <Route path="plans" element={<OwnerPlans />} />
          <Route path="datasets" element={<OwnerDatasetRegistry />} />
          <Route path="publication-quality" element={<OwnerPublicationQuality />} />
          <Route path="publication-quality/wos-verification" element={<OwnerWosVerification />} />
          <Route path="publication-quality/journal-matches" element={<OwnerJournalMatchReview />} />
          <Route path="research-intelligence" element={<AdminResearchIntelligence />} />
          <Route path="content-review" element={<OwnerPlaceholder title="Content Review" description="Future authenticated moderation queue; no synthetic content is shown." />} />
          <Route path="network" element={<OwnerScholarNetworkSettings />} />
          <Route path="data-migration" element={<OwnerBrowserMigration />} />
          <Route path="logs" element={<OwnerLogs />} />
          <Route path="scholarsync-control" element={<OwnerScholarSyncSettings />} />
          <Route path="settings" element={<OwnerPlatformDesignSettings />} />
          <Route path="settings/new-scholar-defaults" element={<OwnerNewScholarDefaults />} />
          <Route path="settings/publication-quality-colours" element={<Navigate to="/owner/settings?tab=publication-quality&section=colours" replace />} />
          <Route path="settings/publication-quality-resolution" element={<Navigate to="/owner/settings?tab=publication-quality&section=resolution" replace />} />
          <Route path="settings/diagnostics" element={<Navigate to="/owner/settings?tab=diagnostics" replace />} />
          <Route path="developer-tools" element={<OwnerDeveloperTools />} />
          <Route path="developer-tools/dataset-debugger" element={<AdminDatasetDebugger />} />
          <Route path="developer-tools/sync-diagnostics" element={<OwnerSyncDiagnostics />} />
        </Route>

        {/* Collision-safe scholar websites. Every static/system route remains declared above. */}
        <Route path="/:publicSlug" element={<ScholarPublicRoute page="home"><PublicProfile /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/metrics" element={<ScholarPublicRoute page="metrics"><PublicResearch /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/publications" element={<ScholarPublicRoute page="publications"><PublicRouteErrorBoundary routeName="Publications"><PublicPublications /></PublicRouteErrorBoundary></ScholarPublicRoute>} />
        <Route path="/:publicSlug/projects" element={<ScholarPublicRoute page="projects"><PublicProjects /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/network" element={<Navigate to="/network" replace/>} />
        <Route path="/:publicSlug/awards" element={<ScholarPublicRoute page="awards"><PublicAwards /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/experience" element={<ScholarPublicRoute page="experience"><PublicExperience /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/teaching" element={<ScholarPublicRoute page="teaching"><PublicTeaching /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/blog" element={<ScholarPublicRoute page="blog"><PublicBlog /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/blog/:slug" element={<ScholarPublicRoute page="blog"><PublicBlogPost /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/contact" element={<ScholarPublicRoute page="contact"><PublicContact /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/gallery" element={<ScholarPublicRoute page="gallery"><PublicGallery /></ScholarPublicRoute>} />
        <Route path="/:publicSlug/timeline" element={<ScholarPublicRoute page="timeline"><PublicTimeline /></ScholarPublicRoute>} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  );
}
