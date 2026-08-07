import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export const SCHOLARIVO_BETA_MESSAGE =
  "Scholarivo is currently in beta. We’re continuously improving profile, publication, and research-impact features.";

export function ScholarBetaBadge({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            className={cn(
              "inline-flex w-fit cursor-help items-center rounded-full border border-blue-200 bg-blue-50 font-bold uppercase tracking-[0.08em] text-blue-700 outline-none dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
              compact ? "px-1 py-0 text-[9px] leading-[11px]" : "px-1.5 py-px text-[10px] leading-3",
              className,
            )}
          >
            Beta
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} className="max-w-[280px] text-center leading-5">
          {SCHOLARIVO_BETA_MESSAGE}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
