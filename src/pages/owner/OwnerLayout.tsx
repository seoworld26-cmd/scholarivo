import { useState, type ReactNode } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Menu, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ScholarivoLogo } from "@/components/ScholarivoLogo";
import { ScholarBetaBadge } from "@/components/ScholarBetaBadge";
import { cn } from "@/lib/utils";
import { canAccessOwnerPanel, useAuthentication, useCurrentUser } from "@/context/CurrentUserContext";
import { isOwnerNavigationItemActive, ownerNavigation, ownerNavigationGroups } from "@/config/ownerNavigation";

export function OwnerOnlyRoute({ children }: { children: ReactNode }) {
  const location = useLocation();
  const currentUser = useCurrentUser();
  const { isAuthenticated, isLoading } = useAuthentication();
  if (isLoading) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Verifying platform-owner access…</div>;
  const requestedRoute = `${location.pathname}${location.search}${location.hash}`;
  return isAuthenticated && canAccessOwnerPanel(currentUser) ? children : <Navigate to={`/auth/signin?returnTo=${encodeURIComponent(requestedRoute)}`} replace />;
}

function OwnerSidebar({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const location = useLocation();
  return <div className="flex h-full flex-col bg-slate-950 text-slate-100"><div className={cn("relative border-b border-white/10 px-4 py-5", collapsed && "px-2")}><ScholarivoLogo size="sm" showText={!collapsed} showByline={false} variant="sidebar" />{!collapsed && <><ScholarBetaBadge compact className="absolute right-2 top-8"/><div className="mt-3 flex items-center gap-2 rounded-lg border border-blue-400/20 bg-blue-400/10 px-2.5 py-2 text-xs font-semibold text-blue-200"><ShieldCheck className="h-4 w-4" />Platform Owner</div></>}</div><nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3">{ownerNavigationGroups.map(group => <div key={group}>{!collapsed && <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{group}</p>}<div className="space-y-0.5">{ownerNavigation.filter(item => item.group === group).map(item => { const active = isOwnerNavigationItemActive(location.pathname, item.href); return <Link key={item.href} to={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors", collapsed && "justify-center px-2", active ? "bg-blue-500/20 font-medium text-blue-200" : "text-slate-400 hover:bg-white/5 hover:text-white")}><item.icon className="h-4 w-4 shrink-0" />{!collapsed && <span>{item.label}</span>}</Link>; })}</div></div>)}</nav>{!collapsed && <div className="border-t border-white/10 p-3"><Button asChild variant="outline" className="w-full border-white/20 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white"><Link to="/admin/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Scholar Workspace</Link></Button></div>}</div>;
}

export function OwnerLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentUser = useCurrentUser();
  const authentication = useAuthentication();
  return <OwnerOnlyRoute><div className="flex h-screen bg-slate-50 dark:bg-background"><aside className={cn("relative hidden h-screen shrink-0 flex-col transition-all lg:flex", collapsed ? "w-16" : "w-64")}><OwnerSidebar collapsed={collapsed} /><Button variant="outline" size="icon" className="absolute -right-3 top-20 h-6 w-6 rounded-full" onClick={() => setCollapsed(value => !value)}>{collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}</Button></aside><Sheet open={mobileOpen} onOpenChange={setMobileOpen}><SheetContent side="left" className="w-64 p-0"><OwnerSidebar onNavigate={() => setMobileOpen(false)} /></SheetContent></Sheet><div className="flex min-w-0 flex-1 flex-col overflow-hidden"><header className="flex h-14 shrink-0 items-center gap-3 border-b bg-white/90 px-4 backdrop-blur dark:bg-background/90"><Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="h-5 w-5" /></Button><div className="flex-1"><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Owner Control Panel</p></div><div className="text-right"><p className="text-xs font-semibold">{currentUser.name}</p><p className="text-[10px] text-muted-foreground">{authentication.mode === "supabase" ? "Supabase authenticated identity" : "Local prototype identity"}</p></div></header><main className="flex-1 overflow-y-auto"><Outlet /></main></div></div></OwnerOnlyRoute>;
}
