import { useRef, useState } from "react";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface OrcidSyncStatusSnapshot {
  worksFound: number;
  worksAdded: number;
  worksMatched: number;
  worksUpdated: number;
  worksRequiringReview: number;
  failedItems?: number;
}

const dateTime = (value?: string | null) => {
  if (!value) return "Not synchronized yet";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not synchronized yet" : date.toLocaleString();
};

export function OrcidSyncStatusPopover({
  lastSuccessfulSyncAt,
  result,
  automaticSyncEnabled,
  nextSyncAt,
}: {
  lastSuccessfulSyncAt?: string | null;
  result?: OrcidSyncStatusSnapshot | null;
  automaticSyncEnabled: boolean;
  nextSyncAt?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 160);
  };

  const rows = [
    ["Works found", result?.worksFound],
    ["Publications added", result?.worksAdded],
    ["Publications matched", result?.worksMatched],
    ["Publications updated", result?.worksUpdated],
    ["Requiring review", result?.worksRequiringReview],
  ] as const;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span className="inline-flex" onMouseEnter={() => { cancelClose(); setOpen(true); }} onMouseLeave={scheduleClose}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex h-9 w-8 items-center justify-center rounded-r-md border border-l-0 border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="View ORCID synchronization status"
          >
            <Info className="h-4 w-4" />
          </button>
        </PopoverTrigger>
      </span>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))] p-4"
        onMouseEnter={cancelClose}
        onMouseLeave={scheduleClose}
      >
        <div className="space-y-3 text-sm">
          <div>
            <p className="font-semibold text-foreground">ORCID synchronization</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Last successful sync: {dateTime(lastSuccessfulSyncAt)}</p>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-xs">
            {rows.map(([label, value]) => (
              <div className="contents" key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold text-foreground">{value ?? "—"}</dd>
              </div>
            ))}
            {(result?.failedItems ?? 0) > 0 && <>
              <dt className="text-rose-700 dark:text-rose-300">Failed items</dt>
              <dd className="font-semibold text-rose-700 dark:text-rose-300">{result?.failedItems}</dd>
            </>}
          </dl>
          <div className="border-t border-border pt-2 text-xs">
            <p><span className="text-muted-foreground">Automatic synchronization:</span> <strong>{automaticSyncEnabled ? "Enabled" : "Off"}</strong></p>
            {automaticSyncEnabled && nextSyncAt && <p className="mt-1"><span className="text-muted-foreground">Next synchronization:</span> <strong>{dateTime(nextSyncAt)}</strong></p>}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
