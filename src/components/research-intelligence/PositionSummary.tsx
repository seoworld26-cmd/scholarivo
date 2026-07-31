import { Globe, Flag, Landmark, BookOpen, Users, Compass } from "lucide-react";
import type { ResearchIntelligenceData } from "../../types/researchIntelligence";

interface PositionSummaryProps {
  data: ResearchIntelligenceData;
  scholarProfile: any;
}

export function PositionSummary({ data, scholarProfile }: PositionSummaryProps) {
  const getPercentileStr = (metric: any) => {
    if (!metric || metric.status === "Data unavailable" || metric.percentile === null) {
      return "Not available";
    }
    return `${metric.percentile}th`;
  };

  const rows = [
    {
      label: "Worldwide Percentile",
      value: getPercentileStr(data.globalRank),
      icon: Globe,
      iconColor: "text-blue-500 bg-blue-50",
    },
    {
      label: "Country Percentile",
      value: getPercentileStr((data as any).countryRank),
      icon: Flag,
      iconColor: "text-purple-500 bg-purple-50",
    },
    {
      label: "Institution Percentile",
      value: getPercentileStr((data as any).institutionRank),
      icon: Landmark,
      iconColor: "text-amber-500 bg-amber-50",
    },
    {
      label: "Field Percentile",
      value: getPercentileStr((data as any).fieldRank),
      icon: BookOpen,
      iconColor: "text-green-500 bg-green-50",
    },
    {
      label: "Career Stage",
      value: scholarProfile?.designation?.toLowerCase().includes("professor") ? "Senior Scholar" : "Mid Career",
      icon: Users,
      iconColor: "text-rose-500 bg-rose-50",
    },
    {
      label: "Research Impact Score",
      value: data.scholarivoResearchIntelligenceScore?.status !== "Data unavailable" && data.scholarivoResearchIntelligenceScore?.value !== "Coming soon"
        ? `${data.scholarivoResearchIntelligenceScore.value} /100` 
        : "Not available",
      icon: Compass,
      iconColor: "text-cyan-500 bg-cyan-50",
    },
  ];

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-4">
      <h3 className="text-sm font-bold text-slate-800 tracking-tight border-b border-slate-100 pb-2.5 uppercase">
        Your Position Summary
      </h3>

      <div className="space-y-3.5">
        {rows.map((row, idx) => {
          const Icon = row.icon;
          const isNotAvailable = row.value === "Not available";
          return (
            <div key={idx} className="flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-1.5 rounded-lg shrink-0 ${row.iconColor}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <span className="font-medium text-slate-500 truncate leading-none">
                  {row.label}
                </span>
              </div>
              <span
                className={`font-bold text-right shrink-0 ${
                  isNotAvailable ? "text-slate-400 font-normal italic" : "text-slate-800"
                }`}
              >
                {row.value}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
