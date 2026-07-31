import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useScholarData } from "@/context/ScholarDataContext";
import { toast } from "sonner";
import { 
  FileText, 
  Printer, 
  Settings2, 
  Sparkles, 
  Layout, 
  Check, 
  ArrowRight,
  Eye,
  FileCode,
  Lock
} from "lucide-react";

interface CVSection {
  id: string;
  label: string;
}

const cvSections: CVSection[] = [
  { id: "profileSummary", label: "Profile Summary" },
  { id: "education", label: "Education" },
  { id: "experience", label: "Experience" },
  { id: "publications", label: "Publications" },
  { id: "projects", label: "Projects" },
  { id: "teaching", label: "Teaching" },
  { id: "awards", label: "Awards" },
  { id: "metrics", label: "Metrics" },
  { id: "contactLinks", label: "Contact Links" },
  { id: "researchAreas", label: "Research Areas" },
];

const purposeCards = [
  { id: "academic-job", label: "Academic Job Application", desc: "Tailored for university tenure-track or teaching roles." },
  { id: "collaboration", label: "Research Collaboration", desc: "Highlights shared research interests and metrics." },
  { id: "grant", label: "Grant Application", desc: "Focuses on publications, project history, and impact." },
  { id: "visiting", label: "Visiting Scholar Profile", desc: "Brief bio emphasizing international teaching & research." },
  { id: "speaker", label: "Conference Speaker Bio", desc: "Concise summary focusing on presentation history." },
  { id: "consulting", label: "Consulting Profile", desc: "Exposes industry application, advisory, and projects." },
  { id: "one-page", label: "One Page Academic Profile", desc: "High-density executive summary sheet." },
  { id: "two-page", label: "Two Page Academic CV", desc: "Standard dual-page template for general use." },
];

const templates = [
  { id: "classic", name: "Classic Academic", tags: ["Academic", "Clean", "Standard"], style: "serif", description: "Traditional serif font and margins suited for classic academic appointments." },
  { id: "modern", name: "Modern Researcher", tags: ["Modern", "Cyan Accent", "One Page"], style: "sans", description: "Clean sans-serif design with a prominent color accent line." },
  { id: "executive", name: "Executive Scholar", tags: ["Executive", "Navy", "Two Page"], style: "executive", description: "Professional navy borders and header bars for administrative roles." },
  { id: "minimal", name: "Minimal CV", tags: ["Minimal", "Compact"], style: "minimal", description: "Ultra clean, high-density print style designed for compact portfolios." },
  { id: "grant", name: "Grant Focused", tags: ["Research Focused", "Grant"], style: "grant", description: "Highlights research impact stats and publications in the first column." },
  { id: "teaching", name: "Teaching Portfolio", tags: ["Teaching", "Visual"], style: "teaching", description: "Designed to place courses, course levels, and supervisions in focus." },
  { id: "impact", name: "Research Impact CV", tags: ["Visual", "Research Focused"], style: "impact", description: "Emphasizes citation numbers, h-index, and documents count in a top grid." },
  { id: "visual", name: "Visual Academic Profile", tags: ["Visual", "One Page", "Modern"], style: "visual", description: "A stylish single-page grid card structure utilizing modern layout blocks." },
];

export function AdminDownloadStudio() {
  const { 
    scholarProfile, 
    researchMetrics, 
    publications, 
    projects, 
    teachingCourses, 
    experience, 
    awards,
    featureSettings,
    setFeatureSettings
  } = useScholarData();

  // General Settings
  const [selectedPurpose, setSelectedPurpose] = useState("academic-job");
  const [pageLimit, setPageLimit] = useState("Full CV");
  const [tone, setTone] = useState("Formal Academic");
  const [includedSections, setIncludedSections] = useState<string[]>(
    cvSections.map((s) => s.id)
  );

  // Template select
  const [selectedTemplate, setSelectedTemplate] = useState("classic");
  const [previewTemplate, setPreviewTemplate] = useState("classic");

  // CV Preview State
  const [isPreviewGenerated, setIsPreviewGenerated] = useState(false);

  // AI Generator state
  const [aiPurpose, setAiPurpose] = useState("");
  const [aiInstitution, setAiInstitution] = useState("");
  const [aiCountry, setAiCountry] = useState("");
  const [aiHighlight, setAiHighlight] = useState("");

  const handleToggleSection = (sectionId: string) => {
    if (includedSections.includes(sectionId)) {
      setIncludedSections(includedSections.filter((id) => id !== sectionId));
    } else {
      setIncludedSections([...includedSections, sectionId]);
    }
  };

  const handleGeneratePreview = () => {
    setPreviewTemplate(selectedTemplate);
    setIsPreviewGenerated(true);
    toast.success("Academic CV preview generated successfully!");
  };

  const handleDownloadDocxPlaceholder = () => {
    toast.info("DOCX export will be added in a future update.", {
      description: "Advanced format compilation requires Microsoft Word schema synchronization."
    });
  };

  const handleTriggerPrint = () => {
    window.print();
  };

  const handleGenerateAICV = (e: React.FormEvent) => {
    e.preventDefault();
    toast.warning("AI CV generator placeholder active.", {
      description: "AI CV generation will be enabled when an AI provider (e.g. OpenAI, Anthropic, Gemini API) is connected in Integrations."
    });
  };

  const handleEnableFeature = () => {
    setFeatureSettings({
      ...featureSettings,
      downloadStudio: true
    });
    toast.success("Download Studio enabled!");
  };

  // If Download Studio is OFF, show disabled state with Enable button
  if (!featureSettings?.downloadStudio) {
    return (
      <div className="p-6 max-w-4xl mx-auto py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-primary/10 mx-auto flex items-center justify-center">
          <FileText className="h-8 w-8 text-primary" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Download Studio</h1>
          <p className="text-muted-foreground max-w-md mx-auto">
            Create academic CVs, custom bio profiles, and scholar portfolios directly compiled from your live academic profile.
          </p>
        </div>
        <div className="bg-muted/30 border p-4 rounded-xl max-w-md mx-auto">
          <p className="text-xs text-muted-foreground">
            Download Studio is currently disabled.
          </p>
        </div>
        <Button onClick={handleEnableFeature} className="gap-1.5 font-semibold">
          Enable Download Studio
        </Button>
      </div>
    );
  }

  // Active CV style classes
  const getTemplateStyle = () => {
    if (previewTemplate === "classic") return "font-serif bg-white text-slate-900 border-t-8 border-slate-900";
    if (previewTemplate === "modern") return "font-sans bg-slate-50 text-slate-800 border-l-8 border-cyan-600";
    if (previewTemplate === "executive") return "font-sans bg-white text-slate-900 border-t-8 border-blue-900";
    if (previewTemplate === "minimal") return "font-sans text-xs bg-white text-slate-950 p-2 space-y-2";
    if (previewTemplate === "grant") return "font-sans bg-stone-50 text-slate-900 border-t-4 border-amber-600";
    return "font-sans bg-slate-50/50 text-slate-800";
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-8 w-full overflow-x-hidden">
      <div>
        <h1 className="text-2xl font-bold">Download Studio</h1>
        <p className="text-muted-foreground mt-0.5">
          Create academic CVs, profile documents, and scholar packs from your Scholarivo data.
        </p>
      </div>

      {/* 1. CV BUILDER SETTINGS */}
      <div className="glass-card rounded-xl p-6 border border-border/80 space-y-6">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Settings2 className="h-5 w-5 text-primary" />
          1. CV Compiler Settings
        </h2>

        {/* Purpose Cards */}
        <div className="space-y-2">
          <Label className="text-xs font-semibold">Compiler Target Purpose</Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {purposeCards.map((c) => (
              <div 
                key={c.id}
                onClick={() => setSelectedPurpose(c.id)}
                className={`border rounded-lg p-3 cursor-pointer transition-all hover:bg-muted/20 flex flex-col justify-between ${
                  selectedPurpose === c.id 
                    ? "border-primary bg-primary/5 shadow-sm" 
                    : "border-border bg-card"
                }`}
              >
                <div>
                  <span className="text-xs font-bold block">{c.label}</span>
                  <span className="text-[9px] text-muted-foreground leading-normal mt-1 block">{c.desc}</span>
                </div>
                {selectedPurpose === c.id && (
                  <div className="self-end mt-2">
                    <Badge className="bg-primary/20 text-primary border-none text-[8px] h-4">Selected</Badge>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Page Limit */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold">Page Limit</Label>
            <Select value={pageLimit} onValueChange={setPageLimit}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1 page">1 Page (Concise Executive Summary)</SelectItem>
                <SelectItem value="2 pages">2 Pages (Standard Academic Brief)</SelectItem>
                <SelectItem value="Full CV">Full CV (Complete Academic Portfolio)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Tone */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold">Document Tone Style</Label>
            <Select value={tone} onValueChange={setTone}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Formal Academic">Formal Academic (Traditional & Precise)</SelectItem>
                <SelectItem value="Modern Professional">Modern Professional (Clean & Direct)</SelectItem>
                <SelectItem value="Concise">Concise Bulleted (High Density)</SelectItem>
                <SelectItem value="Executive">Executive Summary (Metrics & Impact Focused)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Section Checkboxes */}
        <div className="space-y-3">
          <Label className="text-xs font-semibold">Include Profile Sections</Label>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 border rounded-lg p-4 bg-muted/10">
            {cvSections.map((sec) => (
              <div key={sec.id} className="flex items-center space-x-2">
                <Checkbox 
                  id={`sec-${sec.id}`} 
                  checked={includedSections.includes(sec.id)}
                  onCheckedChange={() => handleToggleSection(sec.id)}
                />
                <label 
                  htmlFor={`sec-${sec.id}`}
                  className="text-xs font-medium leading-none cursor-pointer text-foreground/90 select-none"
                >
                  {sec.label}
                </label>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. TEMPLATE GALLERY */}
      <div className="glass-card rounded-xl p-6 border border-border/80 space-y-6">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Layout className="h-5 w-5 text-primary" />
          2. Document Template Gallery
        </h2>
        
        <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          {templates.map((tpl) => (
            <div 
              key={tpl.id}
              className={`rounded-xl border p-4 bg-card transition-all flex flex-col justify-between space-y-3 hover:border-primary/40 w-full ${
                selectedTemplate === tpl.id ? "border-primary shadow-md" : "border-border"
              }`}
            >
              <div className="space-y-2 flex-1 flex flex-col">
                {/* CSS Mock Mini CV Preview Block */}
                <div 
                  className={`h-24 rounded border p-2 relative flex flex-col justify-between overflow-hidden shadow-inner bg-slate-50 dark:bg-slate-900 ${
                    tpl.id === "classic" ? "border-t-4 border-t-slate-800" : ""
                  } ${
                    tpl.id === "modern" ? "border-l-4 border-l-cyan-600" : ""
                  } ${
                    tpl.id === "executive" ? "border-t-4 border-t-blue-950" : ""
                  } ${
                    tpl.id === "grant" ? "border-t-4 border-t-amber-600" : ""
                  }`}
                >
                  <div className="flex gap-1.5 items-center">
                    <div className="w-4 h-4 rounded-full bg-primary/20 shrink-0" />
                    <div className="space-y-0.5 w-full">
                      <div className="h-1 bg-foreground/60 w-1/3 rounded-full" />
                      <div className="h-0.5 bg-muted-foreground/40 w-1/2 rounded-full" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-0.5 bg-muted-foreground/20 w-full rounded-full" />
                    <div className="h-0.5 bg-muted-foreground/20 w-3/4 rounded-full" />
                  </div>
                  <span className="text-[7px] text-muted-foreground absolute bottom-1 right-2">{tpl.id.toUpperCase()}</span>
                </div>

                <div className="mt-1">
                  <h3 className="font-bold text-xs text-foreground">{tpl.name}</h3>
                  <p className="text-[10px] text-muted-foreground leading-normal mt-1 min-h-[48px]">{tpl.description}</p>
                </div>

                <div className="flex flex-wrap gap-1 mt-auto pt-1">
                  {tpl.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="text-[8px] px-1 py-px border-muted">{tag}</Badge>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 w-full mt-auto pt-3 border-t border-border/40">
                <Button 
                  size="sm" 
                  variant="outline" 
                  className="flex-1 text-[10px] h-8 px-1"
                  onClick={() => {
                    setPreviewTemplate(tpl.id);
                    setIsPreviewGenerated(true);
                    toast.info(`Switched preview to ${tpl.name} template.`);
                  }}
                >
                  <Eye className="h-3 w-3 mr-1 shrink-0" /> Preview
                </Button>
                <Button 
                  size="sm" 
                  variant={selectedTemplate === tpl.id ? "default" : "outline"} 
                  className="flex-1 text-[10px] h-8 px-1"
                  onClick={() => {
                    setSelectedTemplate(tpl.id);
                    toast.success(`${tpl.name} selected as default template.`);
                  }}
                >
                  {selectedTemplate === tpl.id ? <Check className="h-3 w-3 mr-1 shrink-0" /> : "Select"}
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <Button onClick={handleGeneratePreview} className="gap-1.5 font-semibold">
            Generate Preview <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* 3. DOWNLOAD PREVIEW */}
      {isPreviewGenerated && (
        <div className="glass-card rounded-xl p-6 border border-border/80 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Document Export Preview</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Template: {templates.find(t=>t.id===previewTemplate)?.name || previewTemplate}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={handleDownloadDocxPlaceholder}>
                <FileCode className="h-3.5 w-3.5" /> Download DOCX (Coming Soon)
              </Button>
              <Button size="sm" className="gap-1 text-xs" onClick={handleTriggerPrint}>
                <Printer className="h-3.5 w-3.5" /> Print / Save PDF
              </Button>
            </div>
          </div>

          <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-950/50 rounded-lg p-3">
            <p className="text-xs text-blue-800 dark:text-blue-300">
              <strong>MVP Helper Note:</strong> Click <strong>Print / Save PDF</strong> and select <em>"Save as PDF"</em> in your browser print window to download. Advanced custom PDF rendering engines will be added in a future update.
            </p>
          </div>

          {/* Print helper style block */}
          <style dangerouslySetInnerHTML={{__html: `
            @media print {
              body * {
                visibility: hidden !important;
              }
              #cv-print-area, #cv-print-area * {
                visibility: visible !important;
              }
              #cv-print-area {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                height: auto !important;
                max-height: none !important;
                overflow: visible !important;
                padding: 15mm !important;
                margin: 0 !important;
                border: none !important;
                box-shadow: none !important;
                background: white !important;
              }
            }
          `}} />

          {/* Dynamic Printable Document Container */}
          <div className="flex justify-center w-full py-6 bg-slate-100 dark:bg-slate-950/20 rounded-xl border overflow-x-auto">
            <div 
              id="cv-print-area" 
              className={`border bg-white text-slate-900 shadow-md p-8 sm:p-12 w-full max-w-[800px] md:max-h-[750px] md:overflow-y-auto ${getTemplateStyle()}`}
            >
              <div className="space-y-6">
              {/* Header */}
              <div className="border-b pb-4 space-y-2">
                <h1 className="text-xl font-bold tracking-tight text-foreground">{scholarProfile.fullName || scholarProfile.name || "Scholar Profile"}</h1>
                <p className="text-xs font-semibold text-primary">{scholarProfile.designation} · {scholarProfile.affiliation}</p>
                <div className="text-[10px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                  <span>Country: {scholarProfile.country}</span>
                  {scholarProfile.email && <span>Email: {scholarProfile.email}</span>}
                  {scholarProfile.linkedin && <span>LinkedIn: {scholarProfile.linkedin}</span>}
                </div>
              </div>

              {/* Research Areas */}
              {includedSections.includes("researchAreas") && scholarProfile.researchAreas && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Research Focus Areas</h3>
                  <p className="text-[10px]">{scholarProfile.researchAreas.join(" · ")}</p>
                </div>
              )}

              {/* Bio Summary */}
              {includedSections.includes("profileSummary") && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Profile Summary</h3>
                  <p className="text-[10px] leading-relaxed text-muted-foreground">{scholarProfile.shortBio || scholarProfile.personalStatement || "No biography added yet."}</p>
                </div>
              )}

              {/* Metrics */}
              {includedSections.includes("metrics") && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Key Research Metrics</h3>
                  <div className="grid grid-cols-4 gap-2 text-center text-[10px] py-1 bg-muted/40 rounded">
                    <div>
                      <p className="font-bold text-foreground">{researchMetrics.totalPublications || 0}</p>
                      <p className="text-[8px] text-muted-foreground">Publications</p>
                    </div>
                    <div>
                      <p className="font-bold text-foreground">{researchMetrics.totalCitations || 0}</p>
                      <p className="text-[8px] text-muted-foreground">Citations (GS)</p>
                    </div>
                    <div>
                      <p className="font-bold text-foreground">{researchMetrics.hIndex || 0}</p>
                      <p className="text-[8px] text-muted-foreground">h-index (GS)</p>
                    </div>
                    <div>
                      <p className="font-bold text-foreground">{researchMetrics.scopusTotalCitations || 0}</p>
                      <p className="text-[8px] text-muted-foreground">Citations (Scopus)</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Publications */}
              {includedSections.includes("publications") && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Selected Publications</h3>
                  <div className="space-y-2">
                    {publications.length > 0 ? (
                      publications.map((pub: any) => (
                        <div key={pub.id} className="text-[9px] leading-normal">
                          <p className="font-semibold text-foreground">{pub.title} ({pub.year})</p>
                          <p className="text-muted-foreground text-[8px]">{pub.authors} · <em>{pub.journal || "Journal"}</em></p>
                        </div>
                      ))
                    ) : (
                      <p className="text-[9px] text-muted-foreground italic">No publications added yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Projects */}
              {includedSections.includes("projects") && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Research Projects</h3>
                  <div className="space-y-2">
                    {projects.length > 0 ? (
                      projects.map((proj: any) => (
                        <div key={proj.id} className="text-[9px] leading-normal">
                          <p className="font-semibold text-foreground">{proj.title} ({proj.period})</p>
                          <p className="text-muted-foreground text-[8px]">Role: {proj.role} · Funding: {proj.fundingBody} ({proj.fundingAmount})</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-[9px] text-muted-foreground italic">No projects added yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Experience */}
              {includedSections.includes("experience") && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Professional Appointments</h3>
                  <div className="space-y-2">
                    {experience.length > 0 ? (
                      experience.map((exp: any) => (
                        <div key={exp.id} className="text-[9px] leading-normal flex justify-between">
                          <div>
                            <p className="font-semibold text-foreground">{exp.role}</p>
                            <p className="text-muted-foreground text-[8px]">{exp.organization}</p>
                          </div>
                          <span className="text-[8px] text-muted-foreground font-medium shrink-0">{exp.duration}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-[9px] text-muted-foreground italic">No experience added yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Teaching */}
              {includedSections.includes("teaching") && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Teaching & Lecturing</h3>
                  <div className="space-y-2">
                    {teachingCourses.length > 0 ? (
                      teachingCourses.map((c: any) => (
                        <div key={c.id} className="text-[9px] leading-normal flex justify-between">
                          <div>
                            <p className="font-semibold text-foreground">{c.title} ({c.level})</p>
                            <p className="text-muted-foreground text-[8px]">{c.institution}</p>
                          </div>
                          <span className="text-[8px] text-muted-foreground font-medium shrink-0">{c.semester}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-[9px] text-muted-foreground italic">No teaching history added yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Awards */}
              {includedSections.includes("awards") && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b pb-0.5">Academic Honors & Awards</h3>
                  <div className="space-y-1.5">
                    {awards.length > 0 ? (
                      awards.map((aw: any) => (
                        <div key={aw.id} className="text-[9px] flex justify-between">
                          <span>{aw.title} - {aw.issuer}</span>
                          <span className="text-muted-foreground text-[8px]">{aw.year}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-[9px] text-muted-foreground italic">No awards added yet.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )}

      {/* 4. AI CV GENERATOR */}
      <div className="glass-card rounded-xl p-6 border border-border/80 space-y-6 relative overflow-hidden">
        {/* Coming Soon Watermark */}
        <div className="absolute top-3 right-3 flex items-center gap-1 bg-amber-500/10 text-amber-500 border border-amber-500/20 px-2 py-0.5 rounded-full text-[9px] font-semibold">
          <Lock className="h-3 w-3" /> AI Provider Required
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-bold flex items-center gap-2 text-foreground/80">
            <Sparkles className="h-5 w-5 text-amber-500" />
            AI CV Compiling Assistant
          </h2>
          <p className="text-xs text-muted-foreground max-w-xl">
            Auto-format and tailor your academic achievements to specific university job descriptions, grant calls, or consultancy positions.
          </p>
        </div>

        <form onSubmit={handleGenerateAICV} className="space-y-4 opacity-75">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-xs">Target Role / Purpose</Label>
              <Input 
                placeholder="e.g. Associate Professor in Quantitative Finance" 
                value={aiPurpose}
                onChange={(e) => setAiPurpose(e.target.value)}
                disabled
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Target Institution</Label>
              <Input 
                placeholder="e.g. National University of Singapore" 
                value={aiInstitution}
                onChange={(e) => setAiInstitution(e.target.value)}
                disabled
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Country</Label>
              <Input 
                placeholder="e.g. Singapore" 
                value={aiCountry}
                onChange={(e) => setAiCountry(e.target.value)}
                disabled
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Core Focus Points (e.g. specific publications or awards to highlight)</Label>
            <Input 
              placeholder="e.g. Highlight Q1 publications in sustainable finance and my $50K grant." 
              value={aiHighlight}
              onChange={(e) => setAiHighlight(e.target.value)}
              disabled
            />
          </div>

          <Button type="submit" className="gap-1.5 text-xs h-9 bg-slate-800 hover:bg-slate-700 text-white font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Generate AI CV
          </Button>
        </form>
      </div>
    </div>
  );
}
