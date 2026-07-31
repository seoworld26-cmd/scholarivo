import {
  BarChart2, BookOpen, Briefcase, CreditCard, FileDown, FolderOpen, GraduationCap,
  Images, LayoutDashboard, Network, Newspaper, Settings, Share2, Trophy, User,
  type LucideIcon,
} from "lucide-react";

export type NavigationGroup = "Overview" | "Content" | "Network" | "Tools" | "Account";

export interface NavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
  group: NavigationGroup;
  aliases?: string[];
}

export const scholarNavigation: NavigationItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, group: "Overview", aliases: ["/admin"] },
  { label: "Profile & Bio", href: "/admin/profile", icon: User, group: "Content" },
  { label: "Research Metrics", href: "/admin/metrics", icon: BarChart2, group: "Content", aliases: ["/admin/performance", "/admin/research-metrics"] },
  { label: "Publications", href: "/admin/publications", icon: BookOpen, group: "Content" },
  { label: "Projects & Innovations", href: "/admin/projects", icon: FolderOpen, group: "Content", aliases: ["/admin/innovations"] },
  { label: "Teaching", href: "/admin/teaching", icon: GraduationCap, group: "Content" },
  { label: "Experience", href: "/admin/experience", icon: Briefcase, group: "Content" },
  { label: "Awards", href: "/admin/awards", icon: Trophy, group: "Content" },
  { label: "Gallery", href: "/admin/gallery", icon: Images, group: "Content" },
  { label: "Discover Scholars", href: "/network", icon: Network, group: "Network" },
  { label: "Network Profile", href: "/admin/network", icon: Network, group: "Network", aliases: ["/admin/collaborations", "/admin/collaboration-requests", "/admin/connected-scholars"] },
  { label: "Share Studio", href: "/admin/share-studio", icon: Share2, group: "Tools" },
  { label: "Download Studio", href: "/admin/download-studio", icon: FileDown, group: "Tools" },
  { label: "Blog Studio", href: "/admin/blog-studio", icon: Newspaper, group: "Tools" },
  { label: "Plans & Billing", href: "/admin/billing", icon: CreditCard, group: "Account" },
  { label: "Account Settings", href: "/admin/account", icon: Settings, group: "Account", aliases: ["/admin/settings", "/admin/account-settings", "/admin/integrations", "/admin/theme"] },
];

export const scholarNavigationGroups: NavigationGroup[] = ["Overview", "Content", "Network", "Tools", "Account"];

export function isScholarNavigationItemActive(pathname: string, item: NavigationItem): boolean {
  const paths = [item.href, ...(item.aliases || [])];
  return paths.some(path => pathname === path || (path !== "/admin" && pathname.startsWith(`${path}/`)));
}
