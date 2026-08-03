import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/StatCard";
import { useScholarData } from "@/context/ScholarDataContext";
import {
  User,
  BookOpen,
  FolderOpen,
  Eye,
  Bell,
  TrendingUp,
  Award,
  Users,
  HandshakeIcon,
  BarChart2,
  CheckCircle2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { readPendingExperienceCandidates } from "@/lib/cvParsingService";
import { QuartileBadge } from "@/components/publications/QuartileBadge";
import { usePublicationQuality } from "@/components/journal-quality/usePublicationQuality";
import { derivePublicationQuality } from "@/lib/researchMetricsSelectors";
import { getCanonicalScholarPath } from "@/lib/publicRoutes";
import { useAuthentication } from "@/context/CurrentUserContext";
import { useProfileMedia } from "@/hooks/useProfileMedia";
import { calculateProfileCompleteness } from "@/lib/profileCompleteness";

const finiteCount = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

export function AdminDashboard() {
  const { scholarProfile, experience, researchMetrics, collaborationRequests, publications, projects, publicIdentity } = useScholarData();
  const authentication = useAuthentication();
  const { photoDataUrl } = useProfileMedia();
  const qualityResolutions = usePublicationQuality(publications);
  const publicationQuality = derivePublicationQuality(publications, qualityResolutions);
  const profileCompleteness = calculateProfileCompleteness({
    fullName: scholarProfile.fullName || scholarProfile.name,
    affiliation: scholarProfile.affiliation,
    country: scholarProfile.country,
    affiliationCount: experience.length,
    researchInterests: scholarProfile.researchAreas,
    orcid: scholarProfile.orcid,
    googleScholar: scholarProfile.googleScholar,
    scopus: scholarProfile.scopus,
    hasPortrait: Boolean(photoDataUrl),
    shortBio: scholarProfile.shortBio,
    longBio: scholarProfile.longBio,
  });

  const quickStats = [
    { label: "Total Publications", value: finiteCount(researchMetrics.totalPublications), icon: <BookOpen className="h-4 w-4" /> },
    { label: "Scopus", value: finiteCount(publicationQuality.scopus), icon: <TrendingUp className="h-4 w-4" /> },
    { label: "WoS", value: finiteCount(publicationQuality.wos), icon: <TrendingUp className="h-4 w-4" /> },
    { label: "Q1", value: finiteCount(publicationQuality.q1), icon: <Award className="h-4 w-4" />, accent: true },
    { label: "Q2", value: finiteCount(publicationQuality.q2), icon: <Award className="h-4 w-4" /> },
    { label: "Q3", value: finiteCount(publicationQuality.q3), icon: <Award className="h-4 w-4" /> },
    { label: "Citations", value: finiteCount(researchMetrics.totalCitations), icon: <TrendingUp className="h-4 w-4" />, accent: true },
    { label: "h-index", value: finiteCount(researchMetrics.hIndex), icon: <BarChart2 className="h-4 w-4" /> },
    { label: "i10-index", value: finiteCount(researchMetrics.i10Index), icon: <BarChart2 className="h-4 w-4" /> },
    { label: "Projects", value: finiteCount(researchMetrics.ongoingProjects) + finiteCount(researchMetrics.completedProjects), icon: <FolderOpen className="h-4 w-4" /> },
    { label: "Collab Requests", value: finiteCount(collaborationRequests.length), icon: <HandshakeIcon className="h-4 w-4" /> },
    { label: "Students Supervised", value: finiteCount(researchMetrics.studentsSupervised), icon: <Users className="h-4 w-4" /> },
  ];

  const pendingRequests = collaborationRequests.filter((r) => r.status === "Pending");
  const recentPubs = publications.slice(0, 3);
  const ongoingProjects = projects.filter((p) => p.status === "Ongoing").slice(0, 3);
  const pendingCvRecords = authentication.mode === "local-development"
    ? readPendingExperienceCandidates().filter(item => item.reviewStatus === "pending").length
    : 0;
  const quickActions = [
    { label: "Add Publication", href: "/admin/publications", icon: BookOpen, variant: "outline" as const },
    { label: "Import Records", href: "/admin/publications", icon: BookOpen, variant: "outline" as const },
    { label: "Citation Sync", href: "/admin/metrics?tab=citation-sync", icon: TrendingUp, variant: "outline" as const },
    { label: "Add Project", href: "/admin/projects", icon: FolderOpen, variant: "outline" as const },
    { label: "Upload CV", href: "/admin/profile", icon: User, variant: "outline" as const },
    { label: "Preview Public Profile", href: getCanonicalScholarPath(publicIdentity.publicSlug), icon: Eye, variant: "outline" as const },
  ];

  return (
    <div className="p-6 space-y-8 max-w-7xl">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground mt-0.5">
            Welcome back, {scholarProfile.fullName || scholarProfile.name || "Scholar"}
            {scholarProfile.affiliation ? ` · ${scholarProfile.affiliation}` : ""}
          </p>
        </div>
        {pendingRequests.length > 0 && (
          <Link to="/admin/network?tab=requests">
            <Button variant="outline" size="sm" className="gap-2">
              <Bell className="h-4 w-4 text-amber-500" />
              {pendingRequests.length} pending requests
            </Button>
          </Link>
        )}
      </div>

      {/* Quick Actions */}
      <div>
        <p className="text-sm font-medium text-muted-foreground mb-3">Quick Actions</p>
        <div className="flex flex-wrap gap-2">
          {quickActions.map((action) => (
            <Link key={action.label} to={action.href}>
              <Button variant={action.variant} size="sm" className="gap-1.5">
                <action.icon className="h-4 w-4" />
                {action.label}
              </Button>
            </Link>
          ))}
        </div>
      </div>

      {pendingCvRecords > 0 && <Link to="/admin/experience" className="block rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800"><strong>{pendingCvRecords} CV-extracted experience record(s)</strong> await review.</Link>}

      <Link
        to="/admin/profile"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-label={`Profile completeness ${profileCompleteness.percent} percent`}
      >
        <div>
          <p className="text-sm font-semibold">Profile readiness</p>
          <p className="text-xs text-muted-foreground">Canonical profile details update this score immediately.</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-black text-primary">{profileCompleteness.percent}%</p>
          <p className="text-xs text-muted-foreground">{profileCompleteness.completedCount} of {profileCompleteness.totalCount} equally weighted tasks</p>
        </div>
      </Link>

      {/* Stats Grid */}
      <div>
        <p className="text-sm font-medium text-muted-foreground mb-3">Research Metrics</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {quickStats.map((stat, i) => (
            <StatCard key={stat.label} {...stat} delay={i * 30} />
          ))}
        </div>
      </div>

      {/* Recent activity grid */}
      <div className="grid md:grid-cols-3 gap-6">
        {/* Recent publications */}
        <div className="glass-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Recent Publications</h2>
            <Link to="/admin/publications">
              <Button variant="ghost" size="sm" className="text-xs h-7">View all</Button>
            </Link>
          </div>
          <div className="space-y-3">
            {recentPubs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No recent publications.</p>
            ) : (
              recentPubs.map((pub) => (
                <div key={pub.id} className="space-y-1 border-b border-border pb-3 last:border-0 last:pb-0">
                  <p className="text-sm font-medium line-clamp-2 leading-snug">{pub.title}</p>
                  <div className="flex gap-2">
                    {qualityResolutions.get(pub.id)?.quartile && <QuartileBadge quartile={qualityResolutions.get(pub.id)!.quartile!} title={qualityResolutions.get(pub.id)?.quartileTooltip} />}
                    <span className="text-xs text-muted-foreground">{pub.year}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Ongoing projects */}
        <div className="glass-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Active Projects</h2>
            <Link to="/admin/projects">
              <Button variant="ghost" size="sm" className="text-xs h-7">View all</Button>
            </Link>
          </div>
          <div className="space-y-3">
            {ongoingProjects.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active projects.</p>
            ) : (
              ongoingProjects.map((proj) => (
                <div key={proj.id} className="space-y-2 border-b border-border pb-3 last:border-0 last:pb-0">
                  <p className="text-sm font-medium line-clamp-2 leading-snug">{proj.title}</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-muted rounded-full">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${proj.progress}%` }} />
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">{proj.progress}%</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Collaboration requests */}
        <div className="glass-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Collaboration Inbox</h2>
            <Link to="/admin/network?tab=requests">
              <Button variant="ghost" size="sm" className="text-xs h-7">View all</Button>
            </Link>
          </div>
          <div className="space-y-3">
            {collaborationRequests.length === 0 ? (
              <p className="text-xs text-muted-foreground">No collaboration requests.</p>
            ) : (
              collaborationRequests.slice(0, 3).map((req) => (
                <div key={req.id} className="space-y-1 border-b border-border pb-3 last:border-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{req.name}</p>
                    <Badge
                      variant="outline"
                      className={req.status === "Pending" ? "text-amber-600 border-amber-200 bg-amber-50 text-xs" : "text-green-600 border-green-200 bg-green-50 text-xs"}
                    >
                      {req.status === "Interested" && <CheckCircle2 className="h-3 w-3 mr-1 inline" />}
                      {req.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{req.affiliation}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
