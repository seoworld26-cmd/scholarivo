import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export const SCHOLARIVO_BETA_MESSAGE =
  "Scholarivo is currently in Beta. We’re continuously improving features based on scholar feedback.";

export function ScholarBetaBadge({ className }: { className?: string }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            className={cn(
              "inline-flex w-fit cursor-help items-center rounded-full border border-blue-200 bg-blue-50 px-1.5 py-px text-[10px] font-bold uppercase leading-3 tracking-[0.08em] text-blue-700 outline-none dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1",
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
