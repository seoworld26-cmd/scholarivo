import type { ComponentProps, ReactNode } from "react";
import { Award, BarChart3, BookOpen, Download, ExternalLink, FolderOpen, Mail, MapPin, User } from "lucide-react";
import { Link as RouterLink } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePlatformDesign } from "@/context/PlatformDesignContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { getPublishedPublications } from "@/lib/publicPublicationSelectors";
import { getCardAnimationClass, getCardDesignStyle } from "@/lib/platformDesignSettings";
import { cn } from "@/lib/utils";
import { useOptionalPublicScholar } from "@/context/PublicScholarContext";
import type { PublicScholarPage } from "@/lib/publicScholarRepository";
import { useAuthentication } from "@/context/CurrentUserContext";

type ProfileLink = { key: string; label: string; href: string; mark: string; external?: boolean };
const SCOPED_PROFILE_LINKS: Record<string, PublicScholarPage> = { "/metrics": "metrics", "/publications": "publications", "/projects": "projects", "/awards": "awards", "/contact": "contact" };

function Link({ to, ...props }: ComponentProps<typeof RouterLink>) {
  const viewed = useOptionalPublicScholar();
  const page = typeof to === "string" ? SCOPED_PROFILE_LINKS[to] : undefined;
  return <RouterLink to={page && viewed?.identity ? viewed.pagePath(page) : to} {...props}/>;
}

const safeExternalUrl = (value: unknown) => {
  const candidate = String(value || "").trim();
  if (!candidate) return "";
  try { const url = new URL(candidate); return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : ""; }
  catch { return ""; }
};

const identityLinks = (profile: any, visibility: Record<string, boolean>): ProfileLink[] => [
  { key: "googleScholar", label: "Google Scholar", href: safeExternalUrl(profile.googleScholar), mark: "GS" },
  { key: "orcid", label: "ORCID", href: safeExternalUrl(profile.orcid), mark: "iD" },
  { key: "scopus", label: "Scopus", href: safeExternalUrl(profile.scopus), mark: "S" },
  { key: "wos", label: "Web of Science", href: safeExternalUrl(profile.wos), mark: "W" },
].filter(item => item.href && visibility[item.key] !== false);

const socialLinks = (profile: any, visibility: Record<string, boolean>): ProfileLink[] => {
  const whatsapp = String(profile.whatsapp || "").replace(/\D/g, "");
  return [
    { key: "linkedin", label: "LinkedIn", href: safeExternalUrl(profile.linkedin), mark: "in", external: true },
    { key: "email", label: "Email", href: profile.email ? `mailto:${profile.email}` : "", mark: "@" },
    { key: "facebook", label: "Facebook", href: safeExternalUrl(profile.facebook), mark: "f", external: true },
    { key: "whatsapp", label: "WhatsApp", href: whatsapp ? `https://wa.me/${whatsapp}` : "", mark: "WA", external: true },
    { key: "xProfile", label: "X", href: safeExternalUrl(profile.xProfile), mark: "X", external: true },
    { key: "researchGate", label: "ResearchGate", href: safeExternalUrl(profile.researchGate), mark: "RG", external: true },
    { key: "website", label: "Website", href: safeExternalUrl(profile.personalWebsite), mark: "www", external: true },
  ].filter(item => item.href && visibility[item.key] !== false);
};

function LinkGroup({ title, links, dark = false }: { title: string; links: ProfileLink[]; dark?: boolean }) {
  if (!links.length) return null;
  return <div><p className={cn("mb-2 text-[10px] font-bold uppercase tracking-[0.16em]", dark ? "text-white/55" : "text-[var(--scholarivo-text-muted)]")}>{title}</p><div className="flex flex-wrap gap-2">{links.map(item => <a key={item.key} href={item.href} target={item.external === false || item.href.startsWith("mailto:") ? undefined : "_blank"} rel={item.href.startsWith("mailto:") ? undefined : "noopener noreferrer"} aria-label={item.label} title={item.label} className={cn("group inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition-colors", dark ? "border-white/20 bg-white/10 text-white hover:bg-white/20" : "border-[var(--scholarivo-border)] bg-[var(--scholarivo-surface)] text-[var(--scholarivo-text-primary)] hover:border-[var(--scholarivo-accent)]")}><span aria-hidden="true" className={cn("flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[9px] font-black", dark ? "bg-white text-[#06224A]" : "bg-[var(--scholarivo-accent)] text-white")}>{item.mark}</span>{item.label}<ExternalLink className="h-3 w-3 opacity-60"/></a>)}</div></div>;
}

export function PublicProfile() {
  const { scholarProfile, publications, projects, awards, researchMetrics, citationGrowthGS, activeProfileId, demonstrationFallbackUsed } = useScholarData();
  const viewedScholar = useOptionalPublicScholar();
  const authentication = useAuthentication();
  const { settings } = usePlatformDesign();
  const profile = settings.profile;
  const cardStyle = getCardDesignStyle(profile, settings.general);
  const cardClass = cn("scholarivo-design-card border p-5 transition-all", getCardAnimationClass(profile));
  const photoUrl = viewedScholar?.bundle?.portraitUrl ||
    (authentication.mode === "local-development" ? localStorage.getItem("scholarivo_profile_photo") : null);
  const pagePath = (page: "metrics" | "publications" | "projects" | "awards" | "contact") => viewedScholar?.identity ? viewedScholar.pagePath(page) : `/${page}`;
  const name = scholarProfile.fullName || scholarProfile.name || "Scholar Profile";
  const published = getPublishedPublications(publications);
  const classic = profile.heroLayout === "classic-dark";
  const alignment = profile.heroLayout === "centred" || profile.profilePhotoPosition === "centre" ? "items-center text-center" : profile.profilePhotoPosition === "right" || profile.heroLayout === "photo-right" ? "items-end text-right" : "items-start text-left";
  const photoFirst = profile.heroLayout !== "photo-right" && profile.profilePhotoPosition !== "right";
  const sectionTitleClass = profile.sectionHeadingAlignment === "centre" ? "text-center" : "text-left";
  const identities = identityLinks(scholarProfile, profile.identityVisibility);
  const socials = socialLinks(scholarProfile, profile.identityVisibility);
  const sectionAllowed = (section: Parameters<NonNullable<typeof viewedScholar>["canViewSection"]>[0]) => !viewedScholar || viewedScholar.canViewSection(section);

  const metricValues: Record<string, { label: string; value: number | null; icon: typeof BookOpen }> = {
    publications: { label: "Publications", value: published.length, icon: BookOpen },
    citations: { label: "Citations", value: Number(researchMetrics.googleScholarTotalCitations ?? researchMetrics.totalCitations), icon: BarChart3 },
    hIndex: { label: "h-index", value: Number(researchMetrics.googleScholarHIndex ?? researchMetrics.hIndex), icon: Award },
    i10Index: { label: "i10-index", value: Number(researchMetrics.googleScholarI10Index ?? researchMetrics.i10Index), icon: BarChart3 },
    scopusPublications: { label: "Scopus publications", value: Number(researchMetrics.scopusPublications), icon: BookOpen },
    q1: { label: "Q1", value: Number(researchMetrics.q1Publications), icon: Award }, q2: { label: "Q2", value: Number(researchMetrics.q2Publications), icon: Award }, q3: { label: "Q3", value: Number(researchMetrics.q3Publications), icon: Award }, q4: { label: "Q4", value: Number(researchMetrics.q4Publications), icon: Award },
  };
  const visibleMetrics = profile.impactMetricOrder.map(key => ({ key, ...metricValues[key] })).filter(item => item.label && profile.impactMetricVisibility[item.key] !== false && Number.isFinite(item.value));

  const ImpactSection = () => sectionAllowed("researchImpact") && profile.showResearchImpactCards && profile.researchImpactPlacement !== "hidden" && visibleMetrics.length ? <section data-profile-section="research-impact"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className={cn("text-xl font-bold", sectionTitleClass)}>Research impact</h2>{(!viewedScholar || viewedScholar.canViewPage("metrics")) && <Link to="/metrics" className="text-sm font-semibold text-[var(--scholarivo-link)]">View all metrics</Link>}</div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{visibleMetrics.map(({ key, label, value, icon: Icon }) => <div key={key} className={cardClass} style={cardStyle}><Icon className={cn("h-5 w-5 text-[var(--scholarivo-accent)]", profile.iconPosition === "top-right" && "ml-auto")}/><strong className="mt-4 block text-3xl">{value!.toLocaleString()}</strong><span className="text-sm text-[var(--scholarivo-text-muted)]">{label}</span></div>)}</div>{profile.showCitationGrowthChart && citationGrowthGS.length > 0 && <div className={cn(cardClass, "mt-4")} style={cardStyle}><h3 className="font-semibold">Citation growth</h3><div className="mt-4 flex h-32 items-end gap-1" aria-label="Google Scholar citation growth chart">{citationGrowthGS.slice(-10).map(item => { const max = Math.max(...citationGrowthGS.map(row => Number(row.citations) || 0), 1); return <div key={item.year} className="flex flex-1 flex-col items-center gap-1"><div className="w-full rounded-t bg-[var(--scholarivo-accent)]" style={{ height: `${Math.max(4, (Number(item.citations) || 0) / max * 100)}%` }} title={`${item.year}: ${item.citations}`} /><span className="text-[9px] text-[var(--scholarivo-text-muted)]">{String(item.year).slice(-2)}</span></div>; })}</div></div>}</section> : null;

  const ctaRoutes = { publications: pagePath("publications"), projects: pagePath("projects"), contact: pagePath("contact") } as const;
  const ctaIcons = { publications: BookOpen, projects: FolderOpen, contact: Mail };
  const visibleCtas = sectionAllowed("heroCtas") ? profile.heroCtas.order.filter(key => profile.heroCtas.visibility[key] && (!viewedScholar || viewedScholar.canViewPage(key))) : [];
  const ctaAlignment = profile.heroCtas.alignment === "centre" ? "justify-center" : profile.heroCtas.alignment === "right" ? "justify-end" : "justify-start";
  const Ctas = () => visibleCtas.length ? <div className={cn("flex flex-wrap gap-3 pt-2", ctaAlignment)}>{visibleCtas.map((key, index) => { const Icon = ctaIcons[key]; const primary = profile.heroCtas.appearance === "solid" || (profile.heroCtas.appearance === "classic" && index === 0); return <Button key={key} asChild variant={primary ? "default" : "outline"} className={cn(classic && primary && "bg-white text-[#06224A] hover:bg-white/90", classic && !primary && "border-white/30 bg-transparent text-white hover:bg-white/10")}><Link to={ctaRoutes[key]}><Icon className="mr-2 h-4 w-4"/>{profile.heroCtas.labels[key]}</Link></Button>; })}</div> : null;

  const sections: Record<string, ReactNode> = {
    biography: sectionAllowed("biography") && profile.showBiography && (scholarProfile.longBio || scholarProfile.shortBio) ? <section className={cardClass} style={cardStyle}><h2 className={cn("text-xl font-bold", sectionTitleClass)}>Biography</h2><p className="mt-3 whitespace-pre-line leading-7 text-[var(--scholarivo-text-secondary)]">{scholarProfile.longBio || scholarProfile.shortBio}</p></section> : null,
    researchIdentity: sectionAllowed("researchIdentity") && !classic && profile.showIdentityLinks && identities.length ? <section className={cardClass} style={cardStyle}><LinkGroup title={profile.identityGroupLabel} links={identities}/></section> : null,
    researchInterests: sectionAllowed("researchInterests") && profile.showResearchInterests && scholarProfile.researchAreas?.length ? <section className={cardClass} style={cardStyle}><h2 className={cn("text-xl font-bold", sectionTitleClass)}>Research interests</h2><div className="mt-4 flex flex-wrap gap-2">{scholarProfile.researchAreas.map(area => <Badge key={area} variant="secondary">{area}</Badge>)}</div></section> : null,
    researchImpact: profile.researchImpactPlacement === "standard" ? <ImpactSection/> : null,
    featuredPublications: sectionAllowed("featuredPublications") && published.length ? <section className={cardClass} style={cardStyle}><div className="flex items-center justify-between"><h2 className={cn("text-xl font-bold", sectionTitleClass)}>Featured publications</h2>{(!viewedScholar || viewedScholar.canViewPage("publications")) && <Link to="/publications" className="text-sm font-semibold text-[var(--scholarivo-link)]">View all</Link>}</div><div className="mt-3 divide-y">{published.filter(item => item.featured).slice(0, 3).concat(published.filter(item => !item.featured).slice(0, 3)).slice(0, 3).map(item => <article key={item.id} className="py-3"><h3 className="font-semibold">{item.title || "Untitled publication"}</h3><p className="mt-1 text-sm text-[var(--scholarivo-text-muted)]">{item.journal || item.source || item.publicationName || item.year || item.publicationYear}</p></article>)}</div></section> : null,
    projects: sectionAllowed("featuredProjects") && projects.length ? <section className={cardClass} style={cardStyle}><div className="flex items-center justify-between"><h2 className={cn("text-xl font-bold", sectionTitleClass)}>Projects</h2>{(!viewedScholar || viewedScholar.canViewPage("projects")) && <Link to="/projects" className="text-sm font-semibold text-[var(--scholarivo-link)]">View all</Link>}</div><div className="mt-3 grid gap-3 sm:grid-cols-2">{projects.slice(0, 4).map((item: any) => <div key={item.id || item.title} className="rounded-lg border p-3"><h3 className="font-semibold">{item.title}</h3><p className="mt-1 text-xs text-[var(--scholarivo-text-muted)]">{item.status || item.category}</p></div>)}</div></section> : null,
    awards: sectionAllowed("awardsSummary") && awards.length ? <section className={cardClass} style={cardStyle}><div className="flex items-center justify-between"><h2 className={cn("text-xl font-bold", sectionTitleClass)}>Awards</h2>{(!viewedScholar || viewedScholar.canViewPage("awards")) && <Link to="/awards" className="text-sm font-semibold text-[var(--scholarivo-link)]">View all</Link>}</div><div className="mt-3 space-y-2">{awards.slice(0, 4).map((item: any) => <div key={item.id || item.title || item.name} className="flex gap-3 rounded-lg border p-3"><Award className="h-5 w-5 text-amber-600"/><div><h3 className="font-semibold">{item.title || item.name}</h3><p className="text-xs text-[var(--scholarivo-text-muted)]">{item.year || item.issuer}</p></div></div>)}</div></section> : null,
    contact: sectionAllowed("contact") ? <section className={cardClass} style={cardStyle}><h2 className={cn("text-xl font-bold", sectionTitleClass)}>Contact</h2>{sectionAllowed("contactSocial") && !classic && profile.showSocialLinks && socials.length > 0 && <div className="mt-4"><LinkGroup title={profile.socialGroupLabel} links={socials}/></div>}<div className="mt-4 flex flex-wrap gap-2">{profile.showContactButton && (!viewedScholar || viewedScholar.canViewPage("contact")) && <Button asChild><Link to="/contact"><Mail className="mr-2 h-4 w-4"/>Contact</Link></Button>}{sectionAllowed("cvDownload") && profile.showDownloadCvButton && (scholarProfile as any).cvUrl && <Button asChild variant="outline"><a href={(scholarProfile as any).cvUrl} download><Download className="mr-2 h-4 w-4"/>Download CV</a></Button>}</div></section> : null,
  };

  const photo = profile.showProfilePhoto ? <div className={cn(classic ? "h-36 w-36 lg:h-44 lg:w-44" : "h-32 w-32", "shrink-0 overflow-hidden border-4 border-white/20 bg-white/10", profile.profilePhotoShape === "circle" ? "rounded-full" : "rounded-2xl")}>{photoUrl ? <img src={photoUrl} alt={`${name} profile`} className="h-full w-full object-cover"/> : <User className="h-full w-full p-8 text-white/70"/>}</div> : null;

  return <div data-active-profile-id={activeProfileId} data-demo-fallback={demonstrationFallbackUsed ? "true" : "false"} className="mx-auto w-full max-w-[1440px] px-4 py-10 md:px-6 xl:px-8">
    <section data-profile-hero={profile.heroLayout} className={cn("mb-8 rounded-2xl bg-gradient-to-r from-[#06224A] to-[#073B77] p-6 text-white shadow-lg md:p-8", classic ? "lg:p-10" : "grid gap-6", !classic && profile.heroLayout === "centred" ? "place-items-center text-center" : !classic && "md:grid-cols-[auto_1fr]", !classic && profile.heroLayout === "photo-right" && "md:grid-cols-[1fr_auto]")}>
      {classic ? <div className="flex flex-col gap-8 lg:flex-row lg:items-start">{photo}<div className="min-w-0 flex-1 space-y-5"><div><h1 className="text-3xl font-black md:text-5xl">{name}</h1>{profile.showProfessionalTitle && scholarProfile.designation && <p className="mt-2 text-lg text-blue-100">{scholarProfile.designation}</p>}{profile.showInstitution && scholarProfile.affiliation && <p className="mt-1 text-sm text-blue-100/90">{scholarProfile.affiliation}</p>}{profile.showLocation && scholarProfile.country && <p className="mt-2 flex items-center gap-1.5 text-sm text-blue-100/80"><MapPin className="h-4 w-4"/>{scholarProfile.country}</p>}</div>{sectionAllowed("biography") && profile.showBiography && scholarProfile.shortBio && <p className="max-w-3xl text-sm leading-6 text-white/85">{scholarProfile.shortBio}</p>}{sectionAllowed("researchInterests") && profile.showResearchInterests && scholarProfile.researchAreas?.length > 0 && <div className="flex flex-wrap gap-2">{scholarProfile.researchAreas.map(area => <Badge key={area} className="border-white/20 bg-white/10 text-white hover:bg-white/20">{area}</Badge>)}</div>}<div className="grid gap-5 xl:grid-cols-2">{sectionAllowed("researchIdentity") && profile.showIdentityLinks && <LinkGroup title={profile.identityGroupLabel} links={identities} dark/>}{sectionAllowed("contactSocial") && profile.showSocialLinks && <LinkGroup title={profile.socialGroupLabel} links={socials} dark/>}</div><Ctas/></div></div> : <>{photoFirst && photo}<div className={cn("flex min-w-0 flex-col justify-center", alignment)}><h1 className="text-3xl font-black md:text-4xl">{name}</h1>{profile.showProfessionalTitle && <p className="mt-2 text-lg text-blue-100">{scholarProfile.designation}</p>}{profile.showInstitution && <p className="mt-1 text-sm text-blue-100/90">{scholarProfile.affiliation}</p>}{profile.showLocation && scholarProfile.country && <p className="mt-2 flex items-center gap-1.5 text-sm text-blue-100/80"><MapPin className="h-4 w-4"/>{scholarProfile.country}</p>}{sectionAllowed("biography") && profile.showBiography && scholarProfile.shortBio && <p className="mt-4 max-w-3xl text-sm leading-6 text-white/85">{scholarProfile.shortBio}</p>}<Ctas/></div>{!photoFirst && photo}</>}
    </section>
    {profile.researchImpactPlacement === "below-hero" && <div className="mb-6"><ImpactSection/></div>}
    <div className="space-y-6">{profile.sectionOrder.map(key => sections[key] ? <div key={key}>{sections[key]}</div> : null)}</div>
  </div>;
}
