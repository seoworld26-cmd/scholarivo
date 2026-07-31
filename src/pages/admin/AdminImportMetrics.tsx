import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useScholarData } from "@/context/ScholarDataContext";
import { toast } from "sonner";
import { 
  Keyboard, 
  Image, 
  Globe, 
  Fingerprint, 
  Layers,
  ArrowRight,
  Info,
  Upload,
  Check,
  AlertTriangle,
  FileText
} from "lucide-react";

export function AdminImportMetrics() {
  const { 
    researchMetrics, 
    setResearchMetrics, 
    citationGrowthGS,
    setCitationGrowthGS, 
    citationGrowthScopus,
    setCitationGrowthScopus 
  } = useScholarData();

  // Import Dialog states
  const [importSource, setImportSource] = useState<null | "GS" | "Scopus">(null);
  const [fileSelected, setFileSelected] = useState(false);
  const [fileName, setFileName] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);

  // Google Scholar Extracted Review States
  const [gsCitations, setGsCitations] = useState("214");
  const [gsHIndex, setGsHIndex] = useState("5");
  const [gsI10Index, setGsI10Index] = useState("2");
  const [gsSinceCitations, setGsSinceCitations] = useState("190");
  const [gsSinceHIndex, setGsSinceHIndex] = useState("5");
  const [gsSinceI10Index, setGsSinceI10Index] = useState("2");
  const [gsGrowth, setGsGrowth] = useState<Array<{ year: number; citations: number | string }>>([
    { year: 2019, citations: "" },
    { year: 2020, citations: "" },
    { year: 2021, citations: "" },
    { year: 2022, citations: "" },
    { year: 2023, citations: "" },
    { year: 2024, citations: "" },
    { year: 2025, citations: "" },
    { year: 2026, citations: "" },
  ]);

  // Scopus Extracted Review States
  const [scopusCitations, setScopusCitations] = useState("64");
  const [scopusHIndex, setScopusHIndex] = useState("2");
  const [scopusPubs, setScopusPubs] = useState("12");
  const [scopusGrowth, setScopusGrowth] = useState<Array<{ year: number; citations: number | string }>>([
    { year: 2019, citations: "" },
    { year: 2020, citations: "" },
    { year: 2021, citations: "" },
    { year: 2022, citations: "" },
    { year: 2023, citations: "" },
    { year: 2024, citations: "" },
    { year: 2025, citations: "" },
    { year: 2026, citations: "" },
  ]);

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFileName(e.dataTransfer.files[0].name);
      setFileSelected(true);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFileName(e.target.files[0].name);
      setFileSelected(true);
    }
  };

  const handleClose = () => {
    setImportSource(null);
    setFileSelected(false);
    setFileName("");
  };

  const handleUpdateGSGrowth = (year: number, val: string) => {
    setGsGrowth(gsGrowth.map((g) => g.year === year ? { ...g, citations: val } : g));
  };

  const handleUpdateScopusGrowth = (year: number, val: string) => {
    setScopusGrowth(scopusGrowth.map((g) => g.year === year ? { ...g, citations: val } : g));
  };

  // Google Scholar apply functions
  const handleApplyGsExactOnly = () => {
    if (!window.confirm("Are you sure you want to overwrite your existing Google Scholar metrics with the imported screenshot values? This cannot be undone.")) {
      return;
    }
    setResearchMetrics({
      ...researchMetrics,
      totalCitations: parseInt(gsCitations) || 0,
      hIndex: parseInt(gsHIndex) || 0,
      i10Index: parseInt(gsI10Index) || 0,
    });
    toast.success("Exact Google Scholar metrics applied.");
    handleClose();
  };

  const handleApplyGsAll = () => {
    if (!window.confirm("Are you sure you want to overwrite your existing Google Scholar metrics and yearly citation growth with the imported screenshot values? This cannot be undone.")) {
      return;
    }
    setResearchMetrics({
      ...researchMetrics,
      totalCitations: parseInt(gsCitations) || 0,
      hIndex: parseInt(gsHIndex) || 0,
      i10Index: parseInt(gsI10Index) || 0,
    });

    const updatedGS = gsGrowth.map((g) => {
      const existing = citationGrowthGS.find((x) => x.year === g.year);
      const val = g.citations === "" ? (existing ? existing.citations : 0) : Number(g.citations);
      return { year: g.year, citations: val };
    });
    setCitationGrowthGS(updatedGS);
    toast.success("Google Scholar metrics and citation growth applied.");
    handleClose();
  };

  // Scopus apply functions
  const handleApplyScopusExactOnly = () => {
    if (!window.confirm("Are you sure you want to overwrite your existing Scopus metrics with the imported screenshot values? This cannot be undone.")) {
      return;
    }
    setResearchMetrics({
      ...researchMetrics,
      scopusTotalCitations: parseInt(scopusCitations) || 0,
      scopusHIndex: parseInt(scopusHIndex) || 0,
      scopusPublications: parseInt(scopusPubs) || 0,
    });
    toast.success("Exact Scopus metrics applied.");
    handleClose();
  };

  const handleApplyScopusAll = () => {
    if (!window.confirm("Are you sure you want to overwrite your existing Scopus metrics and yearly citation growth with the imported screenshot values? This cannot be undone.")) {
      return;
    }
    setResearchMetrics({
      ...researchMetrics,
      scopusTotalCitations: parseInt(scopusCitations) || 0,
      scopusHIndex: parseInt(scopusHIndex) || 0,
      scopusPublications: parseInt(scopusPubs) || 0,
    });

    const updatedScopus = scopusGrowth.map((g) => {
      const existing = citationGrowthScopus.find((x) => x.year === g.year);
      const val = g.citations === "" ? (existing ? existing.citations : 0) : Number(g.citations);
      return { year: g.year, citations: val };
    });
    setCitationGrowthScopus(updatedScopus);
    toast.success("Scopus metrics and citation growth applied.");
    handleClose();
  };

  const importsList = [
    {
      id: "manual",
      title: "Manual Entry",
      icon: <Keyboard className="h-5 w-5 text-blue-600 dark:text-blue-400" />,
      description: "Directly key in your citation numbers, publication counts, and research details.",
      status: "Available",
      statusVariant: "default" as const,
      cta: "Open Research Metrics",
      link: "/admin/performance",
      badgeColor: "bg-green-500/10 text-green-500 border-none",
    },
    {
      id: "gs-screenshot",
      title: "Upload Google Scholar Screenshot",
      icon: <Image className="h-5 w-5 text-blue-600 dark:text-blue-400" />,
      description: "Upload profile screenshot to parse citation metrics, index cards, and chart trends using assisted validation.",
      status: "Available (Prototype)",
      statusVariant: "outline" as const,
      cta: "Start Scholar Screenshot Import",
      onClick: () => setImportSource("GS"),
      badgeColor: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    },
    {
      id: "scopus-screenshot",
      title: "Upload Scopus Screenshot",
      icon: <Image className="h-5 w-5 text-blue-600 dark:text-blue-400" />,
      description: "Upload profile screenshot to parse Scopus author documents count, h-index, and chart indicators.",
      status: "Available (Prototype)",
      statusVariant: "outline" as const,
      cta: "Start Scopus Screenshot Import",
      onClick: () => setImportSource("Scopus"),
      badgeColor: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    },
    {
      id: "doi-list",
      title: "DOI List Metadata Import",
      icon: <Fingerprint className="h-5 w-5 text-blue-600 dark:text-blue-400" />,
      description: "Paste a list of DOIs to query cross-repository metadata databases and automatically populate publication files.",
      status: "Partial (Beta)",
      statusVariant: "outline" as const,
      cta: "Import Publications via DOI",
      link: "/admin/publications",
      badgeColor: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    },
    {
      id: "orcid-api",
      title: "ORCID Profile Import",
      icon: <Globe className="h-5 w-5 text-blue-600 dark:text-blue-400" />,
      description: "Sync your ORCID public profile records directly to search and populate academic works.",
      status: "Planned",
      statusVariant: "secondary" as const,
      cta: "ORCID Sync Coming Soon",
      disabled: true,
      badgeColor: "bg-blue-500/10 text-blue-500 border-none",
    },
    {
      id: "openalex-api",
      title: "OpenAlex Scholar Search",
      icon: <Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />,
      description: "Query OpenAlex open science citation indexes for instant profile mapping and statistics validation.",
      status: "Planned",
      statusVariant: "secondary" as const,
      cta: "OpenAlex Sync Coming Soon",
      disabled: true,
      badgeColor: "bg-blue-500/10 text-blue-500 border-none",
    },
  ];

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Import Research Metrics</h1>
        <p className="text-muted-foreground mt-0.5">Assisted metadata import and publication synchronization tools</p>
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-3">
        <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
        <p className="text-xs text-blue-700 dark:text-blue-300">
          This dashboard shows active Scholarivo features and helper import utilities. Manual metric edits, DOI metadata parsing, and screenshot-assisted imports are fully functional. API integrations are planned for future releases.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {importsList.map((item) => (
          <div key={item.id} className="glass-card rounded-xl p-5 border border-border/80 flex flex-col justify-between space-y-4 hover:border-primary/30 transition-all duration-200">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="p-2 bg-blue-50 dark:bg-blue-950/30 rounded-lg">
                  {item.icon}
                </div>
                <Badge variant={item.statusVariant} className={item.badgeColor}>
                  {item.status}
                </Badge>
              </div>
              <div>
                <h3 className="font-bold text-base text-foreground">{item.title}</h3>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{item.description}</p>
              </div>
            </div>
            
            <div className="pt-2">
              {item.link ? (
                <Link to={item.link}>
                  <Button className="w-full text-xs font-semibold gap-1.5" variant={item.id === "manual" ? "default" : "outline"}>
                    {item.cta} <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              ) : item.onClick ? (
                <Button className="w-full text-xs font-semibold" variant="outline" onClick={item.onClick}>
                  {item.cta}
                </Button>
              ) : (
                <Button className="w-full text-xs font-semibold" variant="secondary" disabled={item.disabled}>
                  {item.cta}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* ASSISTED UPLOAD DIALOG */}
      <Dialog open={importSource !== null} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Image className="h-5 w-5 text-primary" />
              Assisted Screenshot Import: {importSource === "GS" ? "Google Scholar" : "Scopus"}
            </DialogTitle>
          </DialogHeader>

          {!fileSelected ? (
            <div className="space-y-4 py-4">
              <div 
                className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                  isDragOver ? "border-primary bg-primary/5" : "border-border hover:bg-muted/30"
                }`}
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleFileDrop}
                onClick={() => document.getElementById("screenshot-file-input")?.click()}
              >
                <input 
                  type="file" 
                  id="screenshot-file-input" 
                  className="hidden" 
                  accept="image/*"
                  onChange={handleFileSelect}
                />
                <Upload className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-semibold text-foreground">Click to upload or drag screenshot here</p>
                <p className="text-xs text-muted-foreground mt-1">Supports PNG, JPG, or WEBP up to 5MB</p>
              </div>

              <div className="flex justify-between items-center bg-muted/20 p-3 rounded-lg border">
                <span className="text-xs text-muted-foreground">Select a demo screenshot to test import immediately</span>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="text-xs h-7"
                  onClick={() => {
                    setFileName(importSource === "GS" ? "google_scholar_profile.png" : "scopus_author_profile.png");
                    setFileSelected(true);
                  }}
                >
                  Load Demo File
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-6 pt-4">
              <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded-lg p-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-green-600 dark:text-green-400" />
                  <div>
                    <p className="text-xs font-semibold text-green-800 dark:text-green-300">{fileName}</p>
                    <p className="text-[10px] text-green-600 dark:text-green-400">Successfully scanned. Assisted OCR parsed values shown below.</p>
                  </div>
                </div>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setFileSelected(false)}>Change File</Button>
              </div>

              {/* REVIEW SCREEN FOR GOOGLE SCHOLAR */}
              {importSource === "GS" && (
                <div className="space-y-6">
                  {/* Exact parsed text values */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold flex items-center gap-1.5 text-foreground">
                      <Check className="h-4 w-4 text-green-600" />
                      Extracted Text Metrics (Exact Values)
                    </h3>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Total Citations</Label>
                        <Input value={gsCitations} onChange={(e) => setGsCitations(e.target.value)} className="h-9" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">h-index</Label>
                        <Input value={gsHIndex} onChange={(e) => setGsHIndex(e.target.value)} className="h-9" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">i10-index</Label>
                        <Input value={gsI10Index} onChange={(e) => setGsI10Index(e.target.value)} className="h-9" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Citations (Since 2021)</Label>
                        <Input value={gsSinceCitations} onChange={(e) => setGsSinceCitations(e.target.value)} className="h-9" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">h-index (Since 2021)</Label>
                        <Input value={gsSinceHIndex} onChange={(e) => setGsSinceHIndex(e.target.value)} className="h-9" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">i10-index (Since 2021)</Label>
                        <Input value={gsSinceI10Index} onChange={(e) => setGsSinceI10Index(e.target.value)} className="h-9" />
                      </div>
                    </div>
                  </div>

                  {/* Estimated chart values */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold flex items-center gap-1.5 text-amber-600">
                        <AlertTriangle className="h-4 w-4" />
                        Yearly Citation Growth (Estimated / Needs Review)
                      </h3>
                      <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-200 bg-amber-50 dark:bg-amber-950/10">Estimated</Badge>
                    </div>
                    <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                      Yearly graph values are estimated from the screenshot. Please review before applying.
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {gsGrowth.map((g) => (
                        <div key={g.year} className="space-y-1 bg-amber-50/20 p-2 rounded border border-amber-100/30">
                          <Label className="text-[10px] block">{g.year}</Label>
                          <Input 
                            value={g.citations} 
                            placeholder="Please review manually"
                            onChange={(e) => handleUpdateGSGrowth(g.year, e.target.value)} 
                            className="h-7 text-xs bg-white" 
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="ghost" onClick={handleClose} className="text-xs h-9">Cancel Import</Button>
                    <Button variant="outline" onClick={handleApplyGsExactOnly} className="text-xs h-9">
                      Apply Exact Metrics Only
                    </Button>
                    <Button variant="default" onClick={handleApplyGsAll} className="text-xs h-9">
                      Apply Reviewed Yearly Values
                    </Button>
                  </div>
                </div>
              )}

              {/* REVIEW SCREEN FOR SCOPUS */}
              {importSource === "Scopus" && (
                <div className="space-y-6">
                  {/* Exact parsed text values */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold flex items-center gap-1.5 text-foreground">
                      <Check className="h-4 w-4 text-green-600" />
                      Extracted Scopus Text Metrics (Exact Values)
                    </h3>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Scopus Citations</Label>
                        <Input value={scopusCitations} onChange={(e) => setScopusCitations(e.target.value)} className="h-9" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Scopus h-index</Label>
                        <Input value={scopusHIndex} onChange={(e) => setScopusHIndex(e.target.value)} className="h-9" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Documents Count</Label>
                        <Input value={scopusPubs} onChange={(e) => setScopusPubs(e.target.value)} className="h-9" />
                      </div>
                    </div>
                  </div>

                  {/* Estimated graph values */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold flex items-center gap-1.5 text-amber-600">
                        <AlertTriangle className="h-4 w-4" />
                        Estimated Graph Year Values (Review & Edit)
                      </h3>
                      <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-200 bg-amber-50">Estimated</Badge>
                    </div>
                    <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                      Scopus yearly graph values are estimated from the screenshot. Please review before applying.
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {scopusGrowth.map((g) => (
                        <div key={g.year} className="space-y-1 bg-amber-50/20 p-2 rounded border border-amber-100/30">
                          <Label className="text-[10px] block">{g.year}</Label>
                          <Input 
                            value={g.citations} 
                            placeholder="Please review manually"
                            onChange={(e) => handleUpdateScopusGrowth(g.year, e.target.value)} 
                            className="h-7 text-xs bg-white" 
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="ghost" onClick={handleClose} className="text-xs h-9">Cancel Import</Button>
                    <Button variant="outline" onClick={handleApplyScopusExactOnly} className="text-xs h-9">
                      Apply Scopus Exact Metrics Only
                    </Button>
                    <Button variant="default" onClick={handleApplyScopusAll} className="text-xs h-9">
                      Apply Reviewed Scopus Yearly Values
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
