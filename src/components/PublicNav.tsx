import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Bell, ChevronDown, Menu, Sun, User, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { ScholarBetaBadge } from "@/components/ScholarBetaBadge";
import { usePlatformDesign } from "@/context/PlatformDesignContext";
import { useScholarData } from "@/context/ScholarDataContext";
import { getCanonicalPublicProfilePath, getScholarPagePath, PUBLIC_PROFILE_ROUTE } from "@/lib/publicRoutes";
import { useOptionalPublicScholar } from "@/context/PublicScholarContext";
import type { PublicScholarPage } from "@/lib/publicScholarRepository";
import { useAuthentication } from "@/context/CurrentUserContext";
import { readNetworkFlags } from "@/lib/scholarNetworkGateway";
import { allocatePublicNavigation } from "@/lib/publicNavigation";
import { ensureReadableTextColour } from "@/lib/platformDesignSettings";

const ROUTES: Record<string, string> = { Profile: PUBLIC_PROFILE_ROUTE, Metrics: "/metrics", Publications: "/publications", Projects: "/projects", Network: "/network", "Research Intelligence": "/research-intelligence", Teaching: "/teaching", Awards: "/awards", Experience: "/experience", Blog: "/blog" };
const NAV_PAGE: Partial<Record<string, PublicScholarPage>> = { Profile: "home", Metrics: "metrics", Publications: "publications", Projects: "projects", "Research Intelligence": "sris", Teaching: "teaching", Awards: "awards", Experience: "experience", Blog: "blog" };

type HeaderMode = "compact-on-scroll" | "always-sticky" | "smart-hide" | "always-compact" | "static";

const transitionDuration = { none: 0, fast: 160, smooth: 220, relaxed: 320 } as const;
const compactHeight = { compact: "h-12", balanced: "h-[52px]", spacious: "h-14" } as const;
const compactGap = { tight: "gap-0", balanced: "gap-0.5", current: "gap-1" } as const;

export function PublicNav() {
  const { pathname } = useLocation();
  const { scholarProfile } = useScholarData(); const authentication = useAuthentication();
  const viewedScholar = useOptionalPublicScholar();
  const { settings } = usePlatformDesign();
  const navigation = settings.navigation;
  const behavior = navigation.headerBehavior;
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrollState, setScrollState] = useState({ scrolled: false, hidden: false });
  const [viewportWidth, setViewportWidth] = useState(() => typeof window === "undefined" ? 1440 : window.innerWidth);
  const [networkEnabled, setNetworkEnabled] = useState(() => authentication.mode === "local-development");
  const [headerFocused, setHeaderFocused] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const lastScrollRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const isScholarPage = pathname !== "/" && !pathname.startsWith("/admin") && !pathname.startsWith("/owner");

  useEffect(() => {
    setShowMoreMenu(false);
    setMobileOpen(false);
    setScrollState({ scrolled: window.scrollY > behavior.scrollThreshold, hidden: false });
    lastScrollRef.current = window.scrollY;
  }, [pathname, behavior.scrollThreshold]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => { if (event.key === "Escape") { setShowMoreMenu(false); setMobileOpen(false); } };
    const pointer = (event: MouseEvent) => { const target = event.target as Node; if (!moreRef.current?.contains(target)) setShowMoreMenu(false); };
    document.addEventListener("keydown", keydown);
    document.addEventListener("mousedown", pointer);
    return () => { document.removeEventListener("keydown", keydown); document.removeEventListener("mousedown", pointer); };
  }, []);

  useEffect(() => {
    let active = true;
    readNetworkFlags()
      .then(flags => { if (active) setNetworkEnabled(flags.networkEnabled); })
      .catch(() => { if (active) setNetworkEnabled(false); });
    return () => { active = false; };
  }, [authentication.mode]);

  useEffect(() => {
    if (!isScholarPage) return;
    const update = () => {
      frameRef.current = null;
      const current = window.scrollY;
      setViewportWidth(previous => previous === window.innerWidth ? previous : window.innerWidth);
      const isMobile = window.matchMedia("(max-width: 1023px)").matches;
      let mode: HeaderMode = behavior.mode;
      if (isMobile && behavior.mobileOverride !== "inherit") mode = behavior.mobileOverride === "compact-sticky" ? "always-compact" : behavior.mobileOverride === "smart-hide" ? "smart-hide" : "static";
      const scrolled = current > behavior.scrollThreshold;
      const movingDown = current > lastScrollRef.current + 3;
      const hidden = mode === "smart-hide" && scrolled && movingDown && !mobileOpen && !headerFocused;
      setScrollState(previous => previous.scrolled === scrolled && previous.hidden === hidden ? previous : { scrolled, hidden });
      lastScrollRef.current = current;
    };
    const schedule = () => { if (frameRef.current === null) frameRef.current = window.requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => { window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current); };
  }, [behavior, headerFocused, isScholarPage, mobileOpen]);

  if (!isScholarPage) return <header id="HomepageHeader" className="sticky top-0 z-50 w-full overflow-x-hidden border-b border-[#e5eaf1] bg-white"><div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-4 md:px-6 xl:px-8"><Link to="/" className="flex items-center"><ScholarivoLogo size="sm" showText showByline={false}/></Link><Button asChild className="h-10 rounded-[10px] bg-[#06224a] px-[18px] font-bold text-white hover:bg-[#0c3974]"><Link to="/auth/signup">Get Started <ArrowRight className="ml-1.5 h-4 w-4"/></Link></Button></div></header>;

  const isMobile = typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;
  let resolvedMode: HeaderMode = behavior.mode;
  if (isMobile && behavior.mobileOverride !== "inherit") resolvedMode = behavior.mobileOverride === "compact-sticky" ? "always-compact" : behavior.mobileOverride === "smart-hide" ? "smart-hide" : "static";
  const compact = resolvedMode === "always-compact" || (resolvedMode === "compact-on-scroll" && scrollState.scrolled);
  const sticky = resolvedMode !== "static";
  const hidden = resolvedMode === "smart-hide" && scrollState.hidden && !mobileOpen && !headerFocused;
  const viewedReady = viewedScholar?.status === "ready";
  const scholarName = viewedScholar ? viewedReady ? viewedScholar.identity?.displayName || "Scholar Profile" : "Scholarivo" : scholarProfile.fullName || scholarProfile.name || "Scholar Profile";
  const shortName = scholarName.split(" ").slice(0, 2).join(" ");
  const photoUrl = viewedScholar
    ? viewedReady ? viewedScholar.bundle?.portraitUrl || null : null
    : authentication.mode === "local-development" ? localStorage.getItem("scholarivo_profile_photo") : null;
  const viewerIsNetworkMember = viewedScholar ? viewedScholar.viewerIsNetworkMember : authentication.isScholarNetworkMember; const networkMember = networkEnabled && viewerIsNetworkMember;
  const routeFor = (label: string) => { if (label === "Network") return "/network"; const page = NAV_PAGE[label]; if (viewedScholar && !viewedReady) return "/"; return viewedScholar?.identity && page ? getScholarPagePath(viewedScholar.identity.publicSlug, page) : label === "Profile" ? getCanonicalPublicProfilePath() : ROUTES[label]; };
  const visible = (label: string) => { if (label === "Network") return networkMember; if (viewedScholar && !viewedReady) return false; const page = NAV_PAGE[label]; return !viewedScholar?.identity || !page || viewedScholar.canViewPage(page); };
  const navLabel = (label: string) => { const page = NAV_PAGE[label]; return page && viewedScholar?.identity ? viewedScholar.identity.visibility.pageLabels?.[page] || (page === "home" ? "Home" : label) : label; };
  const scholarPrimaryItems = navigation.primaryItems.filter(item => item !== "Network").filter(visible); const scholarOverflowItems = navigation.moreMenuItems.filter(item => item !== "Network").filter(visible); const { directItems: primaryItems, overflowItems: moreItems, mobileItems } = allocatePublicNavigation({ visibleScholarPrimaryItems: scholarPrimaryItems, visibleScholarOverflowItems: scholarOverflowItems, showNetwork: networkMember, reducedDesktop: viewportWidth < 1280 });
  const active = (label: string) => pathname === routeFor(label);
  const systemDark = settings.general.appearance === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const menuBackground = settings.general.appearance === "dark" || systemDark ? "#020617" : "#FFFFFF";
  const readableNavText = ensureReadableTextColour(navigation.navBackground, navigation.navTextColour);
  const readableMenuText = ensureReadableTextColour(menuBackground, navigation.navTextColour);
  const activeStyle = (label: string, background = navigation.navBackground, normalText = readableNavText): React.CSSProperties => {
    if (!active(label)) return { color: normalText };
    const activeBackground = navigation.activeItemStyle === "filled" || navigation.activeItemStyle === "current"
      ? navigation.activeItemBackground
      : background;
    const activeColour = ensureReadableTextColour(activeBackground, navigation.activeItemColour);
    if (navigation.activeItemStyle === "underline") return { color: activeColour, borderBottom: `2px solid ${activeColour}`, borderRadius: 0 };
    if (navigation.activeItemStyle === "outline") return { color: activeColour, border: `1px solid ${activeColour}` };
    return { color: activeColour, background: navigation.activeItemBackground };
  };
  const normalHeight = navigation.compactHeader ? "h-14" : "h-16";
  const height = compact ? compactHeight[behavior.compactHeight] : normalHeight;
  const duration = transitionDuration[behavior.transition];
  const scrolledBackground = !scrollState.scrolled || behavior.scrolledBackground === "inherit" ? navigation.navBackground : behavior.scrolledBackground === "solid" ? navigation.navBackground : `color-mix(in srgb, ${navigation.navBackground} ${behavior.scrolledBackground === "soft-translucent" ? 92 : 82}%, transparent)`;
  const shadow = scrollState.scrolled && behavior.scrolledShadow !== "none" ? behavior.scrolledShadow === "medium" ? "0 8px 24px rgba(15,23,42,.14)" : "0 4px 14px rgba(15,23,42,.08)" : "none";

  return <header
    data-testid="shared-public-header"
    data-header-mode={resolvedMode}
    data-header-state={hidden ? "hidden" : compact ? "compact" : scrollState.scrolled ? "scrolled" : "top"}
    className={`${sticky ? "sticky" : "relative"} top-0 z-50 w-full border-b select-none ${behavior.scrolledBackground === "blurred-translucent" && scrollState.scrolled ? "backdrop-blur-md" : ""}`}
    style={{ background: scrolledBackground, borderColor: navigation.navBorderColour, boxShadow: shadow, transform: hidden ? "translateY(calc(-100% + 6px))" : "translateY(0)", transition: duration ? `height ${duration}ms ease, transform ${duration}ms ease, background ${duration}ms ease, box-shadow ${duration}ms ease` : "none" }}
    onFocusCapture={() => setHeaderFocused(true)}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeaderFocused(false); }}
  ><div className={`relative mx-auto flex ${height} w-full max-w-[1440px] items-center justify-between gap-3 px-4 md:px-6`} style={{ transition: duration ? `height ${duration}ms ease` : "none" }}>
    <Link to={routeFor("Profile")} className="flex shrink-0 items-center" aria-label={viewedScholar && !viewedReady ? "Open Scholarivo" : "Open scholar profile"}><span style={{ display: "inline-flex", transform: compact ? `scale(${behavior.logoScale / 100})` : "scale(1)", transformOrigin: "left center", transition: duration ? `transform ${duration}ms ease` : "none" }}><ScholarivoLogo size="sm" showText={navigation.showLogoText} showByline={false}/></span></Link>
    <nav className={`hidden items-center ${compact ? compactGap[behavior.horizontalSpacing] : "gap-1"} lg:flex`} aria-label="Scholar navigation" style={{ fontSize: `${navigation.navTextSize * (compact ? behavior.navTextScale / 100 : 1)}px`, fontWeight: navigation.navFontWeight }}>{primaryItems.map(label => <Link key={label} to={routeFor(label)} className={`whitespace-nowrap rounded-lg py-1.5 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${compact ? "px-2" : "px-3"}`} style={activeStyle(label)}>{navLabel(label)}</Link>)}{moreItems.length > 0 && <div ref={moreRef} className="relative"><button type="button" onClick={() => setShowMoreMenu(value => !value)} aria-expanded={showMoreMenu} aria-haspopup="menu" className={`flex items-center gap-1 rounded-lg py-1.5 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${compact ? "px-2" : "px-3"}`} style={moreItems.some(active) ? activeStyle(moreItems.find(active) || "") : { color: readableNavText }}>More<ChevronDown className="h-3 w-3"/></button>{showMoreMenu && <div role="menu" className="absolute right-0 mt-2 flex w-52 flex-col rounded-xl border py-1.5 shadow-lg" style={{ background: menuBackground, borderColor: navigation.navBorderColour, fontSize: `${navigation.navTextSize}px`, fontWeight: navigation.navFontWeight }}>{moreItems.map(label => <Link role="menuitem" key={label} to={routeFor(label)} onClick={() => setShowMoreMenu(false)} className="px-4 py-2.5 hover:bg-slate-100/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600" style={activeStyle(label, menuBackground, readableMenuText)}>{navLabel(label)}</Link>)}</div>}</div>}</nav>
    <div className="flex shrink-0 items-center gap-1.5 md:gap-2">{navigation.showThemeToggle && <Button aria-label="Toggle theme" variant="ghost" size="icon" className="h-9 w-9 rounded-full" onClick={() => toast.info(`Public appearance is controlled by the ${settings.general.appearance} design setting.`)}><Sun className="h-4 w-4"/></Button>}{navigation.showNotifications && <Button aria-label="Notifications" variant="ghost" size="icon" className="h-9 w-9 rounded-full" onClick={() => toast.info("No public notifications.")}><Bell className="h-4 w-4"/></Button>}{(!viewedScholar || viewedReady) && (navigation.showScholarAvatar || navigation.showScholarName) && <div className="flex min-w-0 items-center gap-1"><Link to={routeFor("Profile")} aria-label={`Open ${scholarName}'s profile`} className="flex min-h-10 min-w-0 items-center gap-2 rounded-xl p-1.5 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{navigation.showScholarAvatar && <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-slate-100">{photoUrl ? <img src={photoUrl} alt={`${scholarName} profile portrait`} className="h-full w-full object-cover"/> : <User className="h-4 w-4" aria-hidden="true"/>}</div>}{navigation.showScholarName && <span className="hidden max-w-[120px] truncate text-xs font-bold text-slate-700 md:inline">{shortName}</span>}</Link>{authentication.isAuthenticated && <ScholarBetaBadge />}</div>}<Button aria-label={mobileOpen ? "Close navigation" : "Open navigation"} variant="ghost" size="icon" className="min-h-10 min-w-10 lg:hidden" onClick={() => setMobileOpen(value => !value)}>{mobileOpen ? <X className="h-5 w-5"/> : <Menu className="h-5 w-5"/>}</Button></div>
    {mobileOpen && <nav aria-label="Mobile scholar navigation" className="absolute left-3 right-3 top-full mt-2 max-h-[75vh] overflow-y-auto rounded-xl border p-2 shadow-xl lg:hidden" style={{ background: menuBackground, borderColor: navigation.navBorderColour, fontSize: `${Math.max(14, navigation.navTextSize)}px`, fontWeight: navigation.navFontWeight }}>{mobileItems.map(label => <Link key={label} to={routeFor(label)} className="block rounded-lg px-3 py-3 hover:bg-slate-100/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600" style={activeStyle(label, menuBackground, readableMenuText)}>{navLabel(label)}</Link>)}</nav>}
  </div></header>;
}
