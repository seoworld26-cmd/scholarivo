import { useEffect, useState } from "react";
import type { PublicPublicationQualitySummary } from "@/lib/publicPublicationSelectors";
import type { PlatformDesignSettings } from "@/lib/platformDesignSettings";

const SEGMENTS = [
  ["Q1", "q1Count", "q1"], ["Q2", "q2Count", "q2"], ["Q3", "q3Count", "q3"],
  ["Q4", "q4Count", "q4"], ["No SJR Quartile", "noSjrQuartileCount", "other"],
] as const;

export function getQualityBarSegments(summary: PublicPublicationQualitySummary) {
  return SEGMENTS.map(([label, field, colour]) => {
    const count = summary[field];
    const percentage = summary.totalPublications ? count / summary.totalPublications * 100 : 0;
    return { label, count, percentage, colour };
  });
}

export function PublicationQualityBar({ summary, preview = false, animated = true, showCounts = true, showPercentages = true, design }: { summary: PublicPublicationQualitySummary; preview?: boolean; animated?: boolean; showCounts?: boolean; showPercentages?: boolean; design?: PlatformDesignSettings["publications"]["qualityBar"] }) {
  const animationStyle = animated ? design?.animationStyle || "reveal" : "none";
  const [revealed, setRevealed] = useState(preview || animationStyle === "none");
  useEffect(() => {
    if (preview || animationStyle === "none") { setRevealed(true); return; }
    const frame = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, [animationStyle, preview]);
  const segments = getQualityBarSegments(summary);
  const duration = design?.animationDuration === "fast" ? 400 : design?.animationDuration === "slow" ? 1600 : 1000;
  const radius = design?.outerRadius === "small" ? 6 : design?.outerRadius === "large" ? 16 : 8;
  const divider = design?.dividerSoftness === "none" ? "transparent" : design?.dividerSoftness === "visible" ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.3)";

  return <div className="w-full" aria-label="SJR publication quartile distribution">
    <div className={`${design?.height === "compact" ? "h-9" : "h-12"} overflow-hidden`} style={{ borderRadius: radius, backgroundColor: design?.backgroundColour || "#F1F5F9" }} role="img" aria-label={segments.map(segment => `${segment.label}: ${segment.count} publications, ${Math.round(segment.percentage)} percent`).join("; ")}>
      <div className={`flex h-full origin-left ease-out ${design?.respectReducedMotion === false ? "" : "motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:transition-none"}`} style={{ transform: animationStyle === "reveal" && !revealed ? "scaleX(0)" : "scaleX(1)", opacity: animationStyle === "fade" && !revealed ? 0 : 1, transition: animationStyle === "none" ? "none" : `${animationStyle === "fade" ? "opacity" : "transform"} ${duration}ms ease-out` }}>
        {segments.filter(segment => segment.count > 0).map(segment => (
          <div
            key={segment.label}
            className="flex min-w-0 items-center justify-center overflow-hidden border-r px-1 last:border-r-0"
            style={{ width: `${segment.percentage}%`, backgroundColor: `var(--quartile-${segment.colour}-bg)`, color: `var(--quartile-${segment.colour}-text)`, borderColor: divider }}
            title={`${segment.label}: ${segment.count} publications, ${Math.round(segment.percentage)} percent`}
            aria-label={`${segment.label}: ${segment.count} publications, ${Math.round(segment.percentage)} percent`}
          >
            <span className={`truncate text-center text-[10px] leading-tight transition-opacity delay-500 duration-300 motion-reduce:transition-none sm:text-xs ${revealed ? "opacity-100" : "opacity-0"}`} style={{ fontFamily: design?.segmentFontFamily, fontWeight: design?.segmentFontWeight }}>
              {segment.percentage >= 8 ? <>{design?.showQuartileLabels !== false && (segment.label !== "No SJR Quartile" || design?.showNoQuartileLabel !== false) && <><span className="sm:hidden">{segment.label === "No SJR Quartile" ? "Unranked" : segment.label}</span><span className="hidden sm:inline">{segment.label}</span></>}{(showCounts || showPercentages) && <span className="block font-medium">{showCounts ? segment.count : ""}{showCounts && showPercentages ? " · " : ""}{showPercentages ? `${Math.round(segment.percentage)}%` : ""}</span>}</> : segment.percentage >= 4 && design?.showQuartileLabels !== false ? (segment.label === "No SJR Quartile" ? "Unranked" : segment.label) : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  </div>;
}
