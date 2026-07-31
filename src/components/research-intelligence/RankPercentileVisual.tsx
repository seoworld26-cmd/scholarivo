import { Star, ShieldAlert } from "lucide-react";
import type { IntelligenceMetric } from "../../types/researchIntelligence";

interface RankPercentileProps {
  metric: IntelligenceMetric;
}

export function RankPercentileVisual({ metric }: RankPercentileProps) {
  const isAvailable = metric.status !== "Data unavailable" && metric.percentile !== null;
  const percentile = metric.percentile ?? 0;
  
  // Calculate SVG stroke offset for ring gauge: circumference = 2 * PI * r
  const radius = 54;
  const strokeWidth = 8;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentile / 100) * circumference;

  return (
    <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 flex flex-col items-center justify-center min-h-[220px]">
      {isAvailable ? (
        <div className="flex flex-col items-center text-center space-y-3.5 w-full">
          <div className="relative flex items-center justify-center">
            {/* Circle Ring Progress Gauge */}
            <svg width="128" height="128" className="transform -rotate-90">
              <circle
                cx="64"
                cy="64"
                r={radius}
                className="text-slate-200"
                strokeWidth={strokeWidth}
                stroke="currentColor"
                fill="transparent"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                className="text-blue-600 transition-all duration-700 ease-out"
                strokeWidth={strokeWidth}
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                stroke="currentColor"
                fill="transparent"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-black text-slate-800 leading-none">
                {percentile}
              </span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                Percentile
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1 text-slate-700">
              <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500 shrink-0" />
              <span className="text-xs font-bold leading-none">
                {metric.value ? `Rank #${metric.value.toLocaleString()}` : "Not ranked"}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium">
              Compared worldwide using benchmarking databases.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center max-w-[220px] p-2">
          <div className="p-3 bg-slate-100 rounded-full text-slate-400 mb-3 animate-pulse">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold text-slate-600 leading-normal">
            A benchmark dataset is required to calculate this result
          </p>
          <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
            Please import global percentile and rank databases in the Admin configuration center.
          </p>
        </div>
      )}
    </div>
  );
}
