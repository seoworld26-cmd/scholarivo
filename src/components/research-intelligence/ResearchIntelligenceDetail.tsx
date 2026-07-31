import { useState } from "react";
import { Info, HelpCircle, ShieldAlert, TrendingUp, Sparkles as SparkleIcon, ArrowUpRight } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import type { IntelligenceMetric } from "../../types/researchIntelligence";

interface ResearchIntelligenceDetailProps {
  metric: IntelligenceMetric;
  googleScholarGrowth: any;
  scopusGrowth: any;
}

export function ResearchIntelligenceDetail({
  metric,
  googleScholarGrowth,
  scopusGrowth,
}: ResearchIntelligenceDetailProps) {
  const [scenarioYears, setScenarioYears] = useState(3);
  const [scenarioCitesPerYear, setScenarioCitesPerYear] = useState(10);
  const [activeTab, setActiveTab] = useState<"projection" | "whatif">("projection");

  const isAvailable = metric.status !== "Data unavailable";

  // Build chart projection data
  const projectionData: any[] = [];
  const startYear = new Date().getFullYear();

  if (metric.id === "citations_growth_gs" && googleScholarGrowth) {
    const rate = googleScholarGrowth.growthRate || 0;
    const current = googleScholarGrowth.currentCitations || 0;
    for (let i = 0; i <= 5; i++) {
      projectionData.push({
        year: startYear + i,
        "Projected Citations": Math.round(current + rate * i),
      });
    }
  } else if (metric.id === "citations_growth_scopus" && scopusGrowth) {
    const rate = scopusGrowth.growthRate || 0;
    const current = scopusGrowth.currentCitations || 0;
    for (let i = 0; i <= 5; i++) {
      projectionData.push({
        year: startYear + i,
        "Projected Citations": Math.round(current + rate * i),
      });
    }
  }

  // Build what-if data
  const whatIfData: any[] = [];
  const currentVal =
    metric.id === "citations_growth_gs"
      ? googleScholarGrowth?.currentCitations || 0
      : scopusGrowth?.currentCitations || 0;

  for (let i = 0; i <= scenarioYears; i++) {
    whatIfData.push({
      year: startYear + i,
      "What-If Projection": currentVal + scenarioCitesPerYear * i,
    });
  }

  const handleInfoHover = () => {};

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-bold text-slate-800 tracking-tight uppercase">
              {metric.title}
            </h3>
            <button
              onClick={handleInfoHover}
              className="text-slate-400 hover:text-slate-600 transition-colors"
              title="Metric details"
            >
              <Info className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Dataset Source: {metric.source || "Scholarivo Database"} · Updated: {metric.lastUpdated || "Recently"}
          </p>
        </div>

        {isAvailable && (
          <div className="flex items-center bg-slate-50 border border-slate-100 rounded-xl p-0.5">
            <button
              onClick={() => setActiveTab("projection")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
                activeTab === "projection"
                  ? "bg-white text-blue-600 shadow-xs border border-slate-200/40"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
              Trend Projection
            </button>
            <button
              onClick={() => setActiveTab("whatif")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 ${
                activeTab === "whatif"
                  ? "bg-white text-blue-600 shadow-xs border border-slate-200/40"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <SparkleIcon className="h-3.5 w-3.5 shrink-0" />
              What-If Scenario
            </button>
          </div>
        )}
      </div>

      {!isAvailable ? (
        <div className="flex flex-col items-center justify-center text-center py-10 px-4 min-h-[260px] bg-slate-50 border border-slate-100 border-dashed rounded-xl">
          <div className="p-3 bg-slate-100 rounded-full text-slate-400 mb-3 animate-pulse">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h4 className="text-xs font-bold text-slate-700">A benchmark dataset is required to calculate this result</h4>
          <p className="text-[10px] text-slate-400 max-w-sm mt-1 leading-relaxed">
            Metric projections and calculations depend on platform metrics. Please scan and sync your Google Scholar or Scopus data to view comparisons.
          </p>
        </div>
      ) : activeTab === "projection" ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 bg-blue-50/50 border border-blue-100/50 rounded-xl p-3 text-xs text-blue-800 leading-relaxed font-medium">
            <ArrowUpRight className="h-4 w-4 text-blue-600 shrink-0" />
            <span>
              <strong>Estimate Projection:</strong> These values are estimated based on your average growth rate from the last 3 active publication years. Actual values may vary.
            </span>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={projectionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", borderRadius: "10px", border: "none", color: "#fff" }}
                  labelStyle={{ fontWeight: "bold", fontSize: "11px", marginBottom: "4px" }}
                  itemStyle={{ fontSize: "11px" }}
                />
                <Line
                  type="monotone"
                  dataKey="Projected Citations"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  activeDot={{ r: 6 }}
                  dot={{ stroke: "#2563eb", strokeWidth: 2, r: 3, fill: "#fff" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between gap-2">
                <span>Target Projection Period: {scenarioYears} Years</span>
                <span title="Number of years in the hypothetical scenario">
                  <HelpCircle className="h-3 w-3 text-slate-400 shrink-0" />
                </span>
              </label>
              <input
                type="range"
                min="1"
                max="10"
                value={scenarioYears}
                onChange={(e) => setScenarioYears(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between gap-2">
                <span>Hypothetical Citations per Year: {scenarioCitesPerYear}</span>
                <span title="Expected new citations you receive each year">
                  <HelpCircle className="h-3 w-3 text-slate-400 shrink-0" />
                </span>
              </label>
              <input
                type="range"
                min="0"
                max="100"
                value={scenarioCitesPerYear}
                onChange={(e) => setScenarioCitesPerYear(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={whatIfData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", borderRadius: "10px", border: "none", color: "#fff" }}
                  labelStyle={{ fontWeight: "bold", fontSize: "11px", marginBottom: "4px" }}
                  itemStyle={{ fontSize: "11px" }}
                />
                <Line
                  type="monotone"
                  dataKey="What-If Projection"
                  stroke="#8b5cf6"
                  strokeWidth={2.5}
                  activeDot={{ r: 6 }}
                  dot={{ stroke: "#8b5cf6", strokeWidth: 2, r: 3, fill: "#fff" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
