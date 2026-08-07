import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, Outlet } from "react-router-dom";
import {
  Eye,
  ChevronLeft,
  ChevronRight,
  Menu,
  ShieldCheck,
  Bookmark,
  LogOut,
  Network,
  LayoutDashboard,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { ScholarBetaBadge } from "@/components/ScholarBetaBadge";
import { useScholarData } from "@/context/ScholarDataContext";
import { canAccessOwnerPanel, useAuthentication, useCurrentUser } from "@/context/CurrentUserContext";
import { isScholarNavigationItemActive, scholarNavigation, scholarNavigationGroups } from "@/config/scholarNavigation";
import { getCanonicalScholarPath } from "@/lib/publicRoutes";
import { getScholarInitials } from "@/lib/scholarIdentity";
import { requiresScholarOnboarding } from "@/lib/onboarding";

function SidebarContent({ collapsed, onItemClick }: { collapsed?: boolean; onItemClick?: () => void }) {
  const location = useLocation();
  const { scholarProfile } = useScholarData();

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className={cn("flex items-center gap-3 px-4 py-5 border-b border-sidebar-border", collapsed && "px-3 justify-center")}>
        <ScholarivoLogo size="sm" showText={!collapsed} showByline={false} variant="sidebar" />
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {scholarNavigationGroups.map((group) => {
          const items = scholarNavigation.filter((i) => i.group === group);
          return (
            <div key={group}>
              {!collapsed && (
                <p className="text-xs font-semibold text-sidebar-foreground/40 uppercase tracking-wider px-2 mb-1">
                  {group}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = isScholarNavigationItemActive(location.pathname, item);
                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      onClick={onItemClick}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all duration-150",
                        collapsed && "justify-center px-2",
                        isActive
                          ? "bg-sidebar-primary/20 text-sidebar-primary font-medium"
                          : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <item.icon className={cn("shrink-0", collapsed ? "h-5 w-5" : "h-4 w-4")} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* User footer */}
      {!collapsed && (
        <div className="px-3 py-4 border-t border-sidebar-border">
          <div className="flex items-center gap-3 px-2">
            <div className="w-8 h-8 rounded-full bg-sidebar-primary/20 flex items-center justify-center text-sidebar-primary text-xs font-bold">
              {(() => {
                const name = scholarProfile.fullName || scholarProfile.name || "Scholar Profile";
                return name.split(" ").filter(Boolean).map(n => n.replace(/\./g, "")[0]).join("").substring(0, 2).toUpperCase();
              })()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-sidebar-foreground truncate">
                {scholarProfile.fullName || scholarProfile.name || "Scholar Profile"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = useCurrentUser();
  const authentication = useAuthentication();
  const { isAuthenticated, isLoading, signOut } = authentication;
  const { dataAuthorityReady, dataAuthorityError, publicIdentity } = useScholarData();
  const publicProfilePath = getCanonicalScholarPath(publicIdentity.publicSlug);
  const accountInitials = getScholarInitials(currentUser.name);
  const requestedRoute = `${location.pathname}${location.search}${location.hash}`;
  const handleSignOut = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  if (isLoading) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Restoring your secure Scholarivo session…</div>;
  if (!isAuthenticated) return <Navigate to={`/auth/signin?returnTo=${encodeURIComponent(requestedRoute)}`} replace/>;
  if (requiresScholarOnboarding({ authenticated: isAuthenticated, role: authentication.accountRole, status: authentication.scholar?.onboardingStatus })) return <Navigate to="/onboarding" replace/>;
  if (dataAuthorityError) return <div className="flex min-h-screen items-center justify-center px-6 text-center text-sm text-destructive">Scholarivo stopped before displaying browser-cached scholar data: {dataAuthorityError}</div>;
  if (!dataAuthorityReady) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading your authoritative scholar workspace…</div>;

  return (
    <div className="flex h-screen bg-muted/20 dark:bg-background">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col h-screen sticky top-0 transition-all duration-300 shrink-0 relative",
          collapsed ? "w-16" : "w-60"
        )}
        style={{ background: "var(--sidebar)" }}
      >
        <SidebarContent collapsed={collapsed} />
        <Button
          variant="ghost"
          size="icon"
          className="absolute -right-3 top-20 w-6 h-6 rounded-full border border-border bg-background shadow-sm hover:bg-accent"
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
        </Button>
      </aside>

      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0 w-60" style={{ background: "var(--sidebar)" }}>
          <SidebarContent onItemClick={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="h-14 border-b border-border bg-background/80 backdrop-blur-sm flex items-center gap-3 px-4 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            {canAccessOwnerPanel(currentUser) && <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs"><Link to="/owner"><ShieldCheck className="h-3.5 w-3.5" />Owner Control Panel</Link></Button>}
            <Link to={publicProfilePath} target="_blank">
              <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                <Eye className="h-3.5 w-3.5" />
                Preview Public Profile
              </Button>
            </Link>
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex min-w-0 flex-col items-end leading-none">
                <span className="hidden max-w-28 truncate text-[11px] font-semibold text-foreground sm:block">{currentUser.name}</span>
                <ScholarBetaBadge className="mt-0.5" />
              </div>
              <DropdownMenu><DropdownMenuTrigger asChild><button className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary" aria-label={`Open account menu for ${currentUser.name}`}>{accountInitials}</button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>{currentUser.name}</DropdownMenuLabel><DropdownMenuSeparator /><DropdownMenuItem asChild><Link to="/admin/dashboard"><LayoutDashboard className="mr-2 h-4 w-4"/>Dashboard</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to={publicProfilePath}><UserRound className="mr-2 h-4 w-4"/>My Profile</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to="/network"><Network className="mr-2 h-4 w-4"/>Scholar Network</Link></DropdownMenuItem><DropdownMenuItem asChild><Link to="/network?tab=saved"><Bookmark className="mr-2 h-4 w-4"/>Saved Scholars</Link></DropdownMenuItem>{canAccessOwnerPanel(currentUser) && <DropdownMenuItem asChild><Link to="/owner"><ShieldCheck className="mr-2 h-4 w-4" />Owner Control Panel</Link></DropdownMenuItem>}<DropdownMenuItem asChild><Link to="/admin/account">Account Settings</Link></DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={() => { void handleSignOut(); }}><LogOut className="mr-2 h-4 w-4"/>Sign Out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
