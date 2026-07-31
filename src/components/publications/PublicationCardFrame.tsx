import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { formatPublicationSequenceNumber } from "@/lib/publicationSequence";

export function PublicationCardFrame({ publicationId, sequenceNumber, totalPublications, showSequenceNumber = true, className, style, children }: { publicationId?: string | number; sequenceNumber: unknown; totalPublications: number; showSequenceNumber?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  const label = formatPublicationSequenceNumber(sequenceNumber, totalPublications);
  if (!showSequenceNumber) return <article data-publication-id={publicationId == null ? undefined : String(publicationId)} className={cn("min-w-0 w-full", className)} style={style}>{children}</article>;
  return <div className="flex min-w-0 items-stretch gap-2 sm:gap-3">
    <div className="hidden w-11 shrink-0 items-center justify-center sm:flex md:w-12" aria-label={`Publication ${label}`}>
      <span className="select-none whitespace-nowrap text-sm font-bold text-slate-800">{label}</span>
    </div>
    <article data-publication-id={publicationId == null ? undefined : String(publicationId)} className={cn("min-w-0 flex-1", className)} style={style}>
      <span className="mb-2 block select-none text-xs font-bold text-slate-800 sm:hidden" aria-label={`Publication ${label}`}>{label}</span>
      {children}
    </article>
  </div>;
}
