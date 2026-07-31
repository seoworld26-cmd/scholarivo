import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function QuartileBadge({ quartile, className, title, displayLabel }: { quartile: string; className?: string; title?: string; displayLabel?: string }) {
  const normalized = ["Q1", "Q2", "Q3", "Q4"].includes(String(quartile).toUpperCase()) ? String(quartile).toUpperCase() : "Other";
  const key = normalized.toLowerCase();
  return <Badge
    data-quartile-badge="true"
    variant="outline"
    className={cn("border-transparent text-xs font-bold", className)}
    style={{ backgroundColor: `var(--quartile-${key}-bg)`, color: `var(--quartile-${key}-text)` }}
    title={title}
  >{displayLabel || normalized}</Badge>;
}
