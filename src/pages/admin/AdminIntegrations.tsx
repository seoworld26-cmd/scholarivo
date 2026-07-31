import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertCircle, CheckCircle2, Link2, Info, Database, Share2, Sparkles } from "lucide-react";

type IntegrationStatus = "Public API Available" | "Link Only" | "Requires Key" | "Restricted API" | "Direct Sharing Only" | "Active (Standard)" | "Optional Key";

interface Integration {
  name: string;
  description: string;
  status: IntegrationStatus;
  note?: string;
}

const ACADEMIC_DATA: Integration[] = [
  {
    name: "Scopus",
    description: "Publication indexing and citation metadata from Elsevier.",
    status: "Requires Key",
    note: "Institutional API key required for automatic fetching.",
  },
  {
    name: "Google Scholar",
    description: "Public citation profile linking.",
    status: "Link Only",
    note: "Display profile link. Auto-sync is not supported due to lack of official Google Scholar API.",
  },
  {
    name: "ORCID",
    description: "Academic researcher identity and publications registry.",
    status: "Public API Available",
    note: "Public profiles can be imported using your ORCID iD.",
  },
  {
    name: "Web of Science",
    description: "Indexed publication history and global citations.",
    status: "Requires Key",
    note: "Requires institutional WoS subscription API credentials.",
  },
  {
    name: "Crossref",
    description: "DOI metadata lookup and publication fetching.",
    status: "Public API Available",
    note: "Free public metadata fetch via DOI lookup in publications form.",
  },
  {
    name: "OpenAlex",
    description: "Open scholarly web works catalog and citation network.",
    status: "Public API Available",
    note: "Comprehensive open science metadata API integration.",
  },
];

const SOCIAL_SHARING: Integration[] = [
  {
    name: "LinkedIn",
    description: "Announcements sharing to your professional feed.",
    status: "Restricted API",
    note: "Automated API publishing requires user-approved token handshake.",
  },
  {
    name: "Facebook",
    description: "Announcements sharing on personal timelines or groups.",
    status: "Direct Sharing Only",
    note: "Launches native Facebook sharing sheet via public URL.",
  },
  {
    name: "WhatsApp",
    description: "Announcements sharing directly to chats or status.",
    status: "Direct Sharing Only",
    note: "Uses standard web/mobile sharing protocols.",
  },
];

const AI_PROVIDERS: Integration[] = [
  {
    name: "Scholarivo AI",
    description: "Built-in summaries and social post draft generator.",
    status: "Active (Standard)",
    note: "Standard AI prompts enabled for all dashboard users.",
  },
  {
    name: "OpenAI API",
    description: "Bring your own GPT key for custom prompt tuning.",
    status: "Optional Key",
    note: "Paste custom OpenAI API keys in advanced settings.",
  },
  {
    name: "Anthropic API",
    description: "Bring your own Claude key for long-form summaries.",
    status: "Optional Key",
    note: "Paste custom Anthropic API keys in advanced settings.",
  },
];

const STATUS_CONFIG: Record<IntegrationStatus, { color: string; icon: React.ReactNode }> = {
  "Public API Available": { color: "text-green-600 border-green-200 bg-green-50 dark:text-green-400 dark:border-green-900/30 dark:bg-green-950/20", icon: <CheckCircle2 className="h-3 w-3" /> },
  "Link Only": { color: "text-blue-600 border-blue-200 bg-blue-50 dark:text-blue-400 dark:border-blue-900/30 dark:bg-blue-950/20", icon: <Link2 className="h-3 w-3" /> },
  "Requires Key": { color: "text-amber-600 border-amber-200 bg-amber-50 dark:text-amber-400 dark:border-amber-900/30 dark:bg-amber-950/20", icon: <AlertCircle className="h-3 w-3" /> },
  "Restricted API": { color: "text-amber-600 border-amber-200 bg-amber-50 dark:text-amber-400 dark:border-amber-900/30 dark:bg-amber-950/20", icon: <AlertCircle className="h-3 w-3" /> },
  "Direct Sharing Only": { color: "text-gray-500 border-gray-200 bg-gray-50 dark:text-gray-400 dark:border-gray-800 dark:bg-gray-900/20", icon: <Share2 className="h-3 w-3" /> },
  "Active (Standard)": { color: "text-green-600 border-green-200 bg-green-50 dark:text-green-400 dark:border-green-900/30 dark:bg-green-950/20", icon: <CheckCircle2 className="h-3 w-3" /> },
  "Optional Key": { color: "text-gray-500 border-gray-200 bg-gray-50 dark:text-gray-400 dark:border-gray-800 dark:bg-gray-900/20", icon: <Link2 className="h-3 w-3" /> },
};

export function AdminIntegrations() {
  const renderGroup = (title: string, icon: React.ReactNode, list: Integration[]) => (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-border pb-2">
        {icon}
        <h2 className="text-base font-bold text-foreground">{title}</h2>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {list.map((item) => {
          const config = STATUS_CONFIG[item.status];
          return (
            <div key={item.name} className="glass-card rounded-lg p-4 flex flex-col justify-between border border-border/80 min-h-[140px] space-y-2">
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-xs leading-tight">{item.name}</h3>
                  <Badge variant="outline" className={`text-[9px] px-1.5 py-0.5 shrink-0 flex items-center gap-1 font-medium ${config.color}`}>
                    {config.icon}
                    {item.status}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground leading-normal">{item.description}</p>
              </div>

              <div className="space-y-2">
                {item.note && (
                  <p className="text-[10px] text-muted-foreground/80 leading-snug italic border-l border-primary/20 pl-1.5">{item.note}</p>
                )}
                <div className="flex gap-1.5 pt-1.5 border-t border-border/40 justify-end">
                  <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] gap-1 font-semibold" disabled>
                    Configure
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="p-6 max-w-7xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Integrations & Data Sources</h1>
        <p className="text-muted-foreground mt-0.5">Manage connections, sharing endpoints, and citation metadata sources</p>
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-blue-50/50 border border-blue-100 p-3 dark:bg-blue-950/10 dark:border-blue-900/30">
        <Info className="h-4 w-4 text-blue-600 mt-0.5 shrink-0 dark:text-blue-400" />
        <p className="text-xs text-blue-700 dark:text-blue-300 leading-normal">
          Scholarivo connects directly with public open metadata APIs like Crossref and OpenAlex. Restrictive commercial or proprietary APIs require credentials or run manually.
        </p>
      </div>

      {renderGroup("Academic Data", <Database className="h-4 w-4 text-primary" />, ACADEMIC_DATA)}
      {renderGroup("Social & Sharing", <Share2 className="h-4 w-4 text-primary" />, SOCIAL_SHARING)}
      {renderGroup("AI Providers", <Sparkles className="h-4 w-4 text-primary" />, AI_PROVIDERS)}
    </div>
  );
}
