import { useState } from "react";
import { Database, GripVertical, ChevronUp, ChevronDown, Check, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getResearchIntelligenceSettings, saveResearchIntelligenceSettings } from "../../lib/researchIntelligence";
import { toast } from "sonner";

// Import local SVG icon assets
import journalQualityIcon from "../../assets/research-intelligence/icons/journal-portfolio-quality.svg";
import momentumIcon from "../../assets/research-intelligence/icons/research-momentum.svg";
import projectionIcon from "../../assets/research-intelligence/icons/citation-projection.svg";
import scientistsIcon from "../../assets/research-intelligence/icons/top-2-percent-scientists.svg";
import openBenchmarkIcon from "../../assets/research-intelligence/icons/open-benchmark.svg";
import institutionBenchmarkIcon from "../../assets/research-intelligence/icons/institution-benchmark.svg";
import intelligenceScoreIcon from "../../assets/research-intelligence/icons/research-intelligence-score.svg";
import globalRankIcon from "../../assets/research-intelligence/icons/global-rank.svg";

const DEFAULT_CARD_ORDER = [
  "journal-portfolio-quality",
  "research-momentum",
  "citation-projection",
  "top-2-percent-scientists",
  "open-benchmark",
  "institution-benchmark",
  "scholarivo-research-intelligence-score",
  "global-rank"
];

const CARD_METADATA: Record<string, { title: string; icon: string; isComingSoon: boolean; tileBg: string }> = {
  "journal-portfolio-quality": {
    title: "Journal Portfolio Quality",
    icon: journalQualityIcon,
    isComingSoon: false,
    tileBg: "linear-gradient(145deg, #53D37B 0%, #149D48 100%)",
  },
  "research-momentum": {
    title: "Research Momentum",
    icon: momentumIcon,
    isComingSoon: false,
    tileBg: "linear-gradient(145deg, #A979FF 0%, #6941E8 100%)",
  },
  "citation-projection": {
    title: "Citation Projection",
    icon: projectionIcon,
    isComingSoon: false,
    tileBg: "linear-gradient(145deg, #54D4E5 0%, #08A7C0 100%)",
  },
  "top-2-percent-scientists": {
    title: "Top 2% Scientists",
    icon: scientistsIcon,
    isComingSoon: false,
    tileBg: "linear-gradient(145deg, #FFC95B 0%, #FF950D 100%)",
  },
  "open-benchmark": {
    title: "Open Benchmark",
    icon: openBenchmarkIcon,
    isComingSoon: true,
    tileBg: "linear-gradient(145deg, #66B4FF 0%, #2373E6 100%)",
  },
  "institution-benchmark": {
    title: "Institution Benchmark",
    icon: institutionBenchmarkIcon,
    isComingSoon: true,
    tileBg: "linear-gradient(145deg, #FF9B5E 0%, #F15A24 100%)",
  },
  "scholarivo-research-intelligence-score": {
    title: "Scholarivo Research Intelligence Score",
    icon: intelligenceScoreIcon,
    isComingSoon: true,
    tileBg: "linear-gradient(145deg, #FF75B6 0%, #EC2D83 100%)",
  },
  "global-rank": {
    title: "Global Rank",
    icon: globalRankIcon,
    isComingSoon: true,
    tileBg: "linear-gradient(145deg, #5D92FF 0%, #1B55DD 100%)",
  },
};

export function AdminResearchIntelligence() {
  const [settings, setSettings] = useState(() => getResearchIntelligenceSettings());
  const [cardOrder, setCardOrder] = useState<string[]>(() => settings.cardOrder || DEFAULT_CARD_ORDER);
  const [cardVisibility, setCardVisibility] = useState<Record<string, boolean>>(() => settings.cardVisibility || {});
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const saveChanges = (newOrder: string[], newVisibility: Record<string, boolean>) => {
    const updated = {
      ...settings,
      cardOrder: newOrder,
      cardVisibility: newVisibility
    };
    setSettings(updated);
    saveResearchIntelligenceSettings(updated);
  };

  const handleToggle = (key: keyof typeof settings) => {
    const updated = { ...settings, [key]: !settings[key] };
    setSettings(updated);
    saveResearchIntelligenceSettings(updated);
    toast.success("Intelligence configuration updated!");
  };

  // Drag and Drop Handlers
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const temp = [...cardOrder];
    const item = temp[draggedIndex];
    temp.splice(draggedIndex, 1);
    temp.splice(index, 0, item);
    setCardOrder(temp);
    setDraggedIndex(index);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    saveChanges(cardOrder, cardVisibility);
    toast.success("Card order updated!");
  };

  // Mobile movement handlers
  const moveUp = (index: number) => {
    if (index === 0) return;
    const temp = [...cardOrder];
    const item = temp[index];
    temp.splice(index, 1);
    temp.splice(index - 1, 0, item);
    setCardOrder(temp);
    saveChanges(temp, cardVisibility);
    toast.success("Moved card up");
  };

  const moveDown = (index: number) => {
    if (index === cardOrder.length - 1) return;
    const temp = [...cardOrder];
    const item = temp[index];
    temp.splice(index, 1);
    temp.splice(index + 1, 0, item);
    setCardOrder(temp);
    saveChanges(temp, cardVisibility);
    toast.success("Moved card down");
  };

  const toggleVisibility = (id: string) => {
    const updatedVisibility = {
      ...cardVisibility,
      [id]: cardVisibility[id] === false ? true : false
    };
    setCardVisibility(updatedVisibility);
    saveChanges(cardOrder, updatedVisibility);
    toast.success("Card visibility updated!");
  };

  const resetOrder = () => {
    if (window.confirm("Reset Research Intelligence cards to the default Scholarivo order?")) {
      setCardOrder(DEFAULT_CARD_ORDER);
      saveChanges(DEFAULT_CARD_ORDER, cardVisibility);
      toast.success("Card order reset to default!");
    }
  };

  const statusList = [
    { name: "Google Scholar data", status: "Available", date: "Jul 2026", color: "bg-emerald-50 text-emerald-700 border-emerald-100" },
    { name: "Scopus data", status: "Available", date: "Jul 2026", color: "bg-emerald-50 text-emerald-700 border-emerald-100" },
    { name: "SCImago database", status: "Available", date: "Jun 2026", color: "bg-emerald-50 text-emerald-700 border-emerald-100" },
    { name: "Scopus source database", status: "Available", date: "May 2026", color: "bg-emerald-50 text-emerald-700 border-emerald-100" },
    { name: "Top 2 Percent Scientists dataset", status: "Missing", date: "—", color: "bg-rose-50 text-rose-700 border-rose-100" },
    { name: "Global benchmark dataset", status: "Missing", date: "—", color: "bg-rose-50 text-rose-700 border-rose-100" },
    { name: "Country benchmark dataset", status: "Missing", date: "—", color: "bg-rose-50 text-rose-700 border-rose-100" },
    { name: "Institution benchmark dataset", status: "Missing", date: "—", color: "bg-rose-50 text-rose-700 border-rose-100" },
    { name: "Field benchmark dataset", status: "Missing", date: "—", color: "bg-rose-50 text-rose-700 border-rose-100" },
  ];

  return (
    <div className="space-y-6 select-none max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-800">
          Research Intelligence Manager
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Configure visibility, benchmark datasets, formulas, and sharing settings for SRIS.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        {/* Card Settings (2 cols wide) */}
        <div className="md:col-span-2 space-y-6">
          
          {/* Card Reordering and Visibility Section */}
          <div className="glass-card rounded-xl p-5 border border-slate-200/80 bg-white shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4 border-b pb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
                  Card Order and Visibility
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Drag cards to control their order on the public Research Intelligence page.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={resetOrder}
                className="h-8 px-2.5 text-xs font-bold gap-1 border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg shrink-0"
              >
                <RefreshCw className="h-3 w-3" />
                Reset to Default Order
              </Button>
            </div>

            {/* Draggable List */}
            <div className="space-y-2">
              {cardOrder.map((id, index) => {
                const meta = CARD_METADATA[id];
                if (!meta) return null;
                const isVisible = cardVisibility[id] !== false;

                return (
                  <div
                    key={id}
                    draggable
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    className={`flex items-center justify-between p-3 border rounded-xl bg-slate-50 transition-all select-none gap-4 ${
                      draggedIndex === index ? "opacity-40 border-blue-400" : "border-slate-100 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Drag Handle */}
                      <div className="cursor-grab text-slate-400 hover:text-slate-600 active:cursor-grabbing shrink-0 p-1">
                        <GripVertical className="h-4 w-4" />
                      </div>

                      {/* Position Label */}
                      <span className="text-[11px] font-bold text-slate-400 shrink-0 w-4">
                        {index + 1}
                      </span>

                      {/* Small Icon Tile */}
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-xs"
                        style={{ background: meta.tileBg }}
                      >
                        <img src={meta.icon} className="w-4 h-4" alt="" />
                      </div>

                      {/* Title & Badge */}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">
                          {meta.title}
                        </p>
                        <Badge
                          variant="outline"
                          className={`text-[8px] font-bold py-px px-1.5 rounded-md mt-0.5 ${
                            meta.isComingSoon
                              ? "bg-slate-100 border-slate-200 text-slate-600"
                              : "bg-blue-50 border-blue-100 text-blue-700"
                          }`}
                        >
                          {meta.isComingSoon ? "Coming Soon" : "Active"}
                        </Badge>
                      </div>
                    </div>

                    {/* Actions (Toggle & Movement buttons) */}
                    <div className="flex items-center gap-2 shrink-0">
                      {/* Move Up Button */}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => moveUp(index)}
                        disabled={index === 0}
                        className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </Button>

                      {/* Move Down Button */}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => moveDown(index)}
                        disabled={index === cardOrder.length - 1}
                        className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </Button>

                      {/* Visibility Checkbox */}
                      <button
                        onClick={() => toggleVisibility(id)}
                        className={`flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
                          isVisible
                            ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700"
                            : "bg-white text-slate-300 border-slate-200 hover:border-slate-400"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Visibility Toggles */}
          <div className="glass-card rounded-xl p-5 border border-slate-200/80 bg-white shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide border-b pb-2">
              Page Visibility & Display Settings
            </h3>
            
            <div className="space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showPublicly}
                  onChange={() => handleToggle("showPublicly")}
                  className="rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Show Research Intelligence publicly</p>
                  <p className="text-slate-400">Enables the /research-intelligence route for visitors and connects it to navigation links.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showImpactScore}
                  onChange={() => handleToggle("showImpactScore")}
                  className="rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Show Research Impact Score</p>
                  <p className="text-slate-400">Calculates and renders the Scholarivo Calculated Impact Score card publicly.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showProjection}
                  onChange={() => handleToggle("showProjection")}
                  className="rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Show Citation Projection</p>
                  <p className="text-slate-400">Displays 1-year and 3-year projection calculations publicly.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showUnavailable}
                  onChange={() => handleToggle("showUnavailable")}
                  className="rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Show unavailable metric cards</p>
                  <p className="text-slate-400">If disabled, benchmarks without uploaded datasets will remain hidden on public views.</p>
                </div>
              </label>
            </div>
          </div>

          {/* Sharing Settings */}
          <div className="glass-card rounded-xl p-5 border border-slate-200/80 bg-white shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide border-b pb-2">
              Sharing Controls & PDF Exports
            </h3>

            <div className="space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowShareLinks}
                  onChange={() => handleToggle("allowShareLinks")}
                  className="rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Allow public share links</p>
                  <p className="text-slate-400">Generates custom share links targeting the public username paths.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowImageDownload}
                  onChange={() => handleToggle("allowImageDownload")}
                  className="rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Allow social image downloads</p>
                  <p className="text-slate-400">Generates a visual social card preview in modal screens.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowPdfDownload}
                  onChange={() => handleToggle("allowPdfDownload")}
                  className="rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Allow PDF downloads</p>
                  <p className="text-slate-400">Enables printable styling templates in public views.</p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Intelligence Data & Benchmark Status (Sidebar) */}
        <div className="space-y-6">
          <div className="glass-card rounded-xl p-5 border border-slate-200/80 bg-white shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide border-b pb-2 flex items-center gap-2">
              <Database className="h-4 w-4 text-blue-600 shrink-0" />
              Dataset Status
            </h3>

            <div className="space-y-3">
              {statusList.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center text-xs gap-3">
                  <span className="font-semibold text-slate-700 truncate">{item.name}</span>
                  <Badge variant="outline" className={`text-[10px] font-bold py-0.5 px-2 shrink-0 ${item.color}`}>
                    {item.status}
                  </Badge>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t text-[10px] text-slate-400">
              Only superadmin accounts can upload approved platform benchmark datasets. Upload controls reside in the Platform Data Centre.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
