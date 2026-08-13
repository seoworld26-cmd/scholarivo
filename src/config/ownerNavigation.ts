import {
  Activity, BookOpenCheck, Bug, Database, FileCheck2, Import, LayoutDashboard, Network, RefreshCw, UserRoundCog,
  ScrollText, Settings, SlidersHorizontal, Sparkles, TimerReset, Users, Wrench, type LucideIcon,
} from "lucide-react";

export type OwnerNavigationGroup = "Overview" | "Users" | "Data" | "Moderation" | "System" | "Developer";

export interface OwnerNavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
  group: OwnerNavigationGroup;
}

export const ownerNavigation: OwnerNavigationItem[] = [
  { label: "Platform Overview", href: "/owner", icon: LayoutDashboard, group: "Overview" },
  { label: "Scholars", href: "/owner/scholars", icon: Users, group: "Users" },
  { label: "Plans & Features", href: "/owner/plans", icon: SlidersHorizontal, group: "Users" },
  { label: "ORCID Synchronization", href: "/owner/orcid-sync", icon: RefreshCw, group: "Users" },
  { label: "Dataset Registry", href: "/owner/datasets", icon: Database, group: "Data" },
  { label: "Publication Quality", href: "/owner/publication-quality", icon: BookOpenCheck, group: "Data" },
  { label: "Research Intelligence", href: "/owner/research-intelligence", icon: Sparkles, group: "Data" },
  { label: "Content Review", href: "/owner/content-review", icon: FileCheck2, group: "Moderation" },
  { label: "Network Management", href: "/owner/network", icon: Network, group: "Moderation" },
  { label: "System Logs", href: "/owner/logs", icon: ScrollText, group: "System" },
  { label: "ScholarSync Control", href: "/owner/scholarsync-control", icon: TimerReset, group: "System" },
  { label: "Platform Settings", href: "/owner/settings", icon: Settings, group: "System" },
  { label: "New Scholar Defaults", href: "/owner/settings/new-scholar-defaults", icon: UserRoundCog, group: "System" },
  { label: "Browser Data Migration", href: "/owner/data-migration", icon: Import, group: "System" },
  { label: "Developer Tools", href: "/owner/developer-tools", icon: Wrench, group: "Developer" },
  { label: "Dataset Debugger", href: "/owner/developer-tools/dataset-debugger", icon: Bug, group: "Developer" },
  { label: "Sync Diagnostics", href: "/owner/developer-tools/sync-diagnostics", icon: Activity, group: "Developer" },
];

export const ownerNavigationGroups: OwnerNavigationGroup[] = ["Overview", "Users", "Data", "Moderation", "System", "Developer"];

export function isOwnerNavigationItemActive(pathname: string, href: string): boolean {
  if (href === "/owner") return pathname === href;
  if (href === "/owner/developer-tools") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
