import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Plus, Edit, Eye, Share2, Trash2, Save, TrendingUp, Sparkles, Lightbulb
} from "lucide-react";
import { ShareModal } from "@/components/ShareModal";
import { AIPlaceholderModal } from "@/components/AIPlaceholderModal";
import { useToast } from "@/hooks/use-toast";
import { useScholarData } from "@/context/ScholarDataContext";
import { cn } from "@/lib/utils";
import { useSearchParams } from "react-router-dom";

type Project = any;
type Innovation = any;

const STATUS_OPTS = ["Ongoing", "Completed", "On Hold", "Planned"];
const CATEGORY_OPTS = ["Research Grant", "Institutional Research", "Policy Research", "Educational Initiative", "Industry Collaboration"];
const STAGE_OPTS = ["Concept", "Prototype", "Beta", "Launched", "On Hold"];
const LAUNCH_OPTS = ["Planned", "In Development", "Beta Testing", "Launched", "Discontinued"];

function emptyProject(): Omit<Project, "id"> {
  return {
    title: "", category: "Research Grant", shortDescription: "", detailedDescription: "",
    status: "Ongoing", progress: 0, startDate: "", expectedEndDate: "", completedDate: null,
    tags: [], showOnHomepage: true, featured: false, displayOrder: 999,
  };
}

function emptyInnovation(): Omit<Innovation, "id"> {
  return {
    name: "", purpose: "", problemSolved: "", stage: "Concept", description: "",
    demoLink: "", launchStatus: "Planned", tags: [], showOnHomepage: true, displayOrder: 999
  };
}

export function AdminProjects() {
  const { toast } = useToast();
  const { projects, setProjects, innovations, setInnovations } = useScholarData();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "innovations" ? "innovations" : "projects";

  // Project state
  const [editProj, setEditProj] = useState<Partial<Project> & { id?: number } | null>(null);
  const [isNewProj, setIsNewProj] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTarget, setAiTarget] = useState<Project | null>(null);

  // Innovation state
  const [editInno, setEditInno] = useState<Partial<Innovation> & { id?: number } | null>(null);
  const [isNewInno, setIsNewInno] = useState(false);
  const [innoTagInput, setInnoTagInput] = useState("");

  // Projects logic
  const openNewProj = () => {
    setIsNewProj(true);
    setEditProj({ id: Date.now(), ...emptyProject() });
  };

  const openEditProj = (proj: Project) => {
    setIsNewProj(false);
    setEditProj({ ...proj });
    setTagInput("");
  };

  const saveProj = () => {
    if (!editProj) return;
    if (isNewProj) {
      setProjects([...projects, editProj as Project]);
    } else {
      setProjects(projects.map((p) => (p.id === editProj.id ? (editProj as Project) : p)));
    }
    setEditProj(null);
    toast({ title: isNewProj ? "Project added" : "Project updated" });
  };

  const addTag = () => {
    if (!tagInput.trim() || !editProj) return;
    setEditProj({ ...editProj, tags: [...(editProj.tags || []), tagInput.trim()] });
    setTagInput("");
  };

  // Innovations logic
  const openNewInno = () => {
    setIsNewInno(true);
    setEditInno({ id: Date.now(), ...emptyInnovation() });
  };

  const openEditInno = (inno: Innovation) => {
    setIsNewInno(false);
    setEditInno({ ...inno });
    setInnoTagInput("");
  };

  const saveInno = () => {
    if (!editInno) return;
    if (isNewInno) {
      setInnovations([...innovations, editInno as Innovation]);
    } else {
      setInnovations(innovations.map((i) => (i.id === editInno.id ? (editInno as Innovation) : i)));
    }
    setEditInno(null);
    toast({ title: isNewInno ? "Innovation added" : "Innovation updated" });
  };

  const addInnoTag = () => {
    if (!innoTagInput.trim() || !editInno) return;
    setEditInno({ ...editInno, tags: [...(editInno.tags || []), innoTagInput.trim()] });
    setInnoTagInput("");
  };

  return (
    <div className="p-6 max-w-7xl space-y-8">
      <div className="flex flex-col justify-between gap-3 border-b pb-4 sm:flex-row sm:items-end"><div><h1 className="text-2xl font-bold">Projects & Innovations</h1><p className="mt-1 text-sm text-muted-foreground">Manage structured projects and innovation records in one workspace.</p></div><div className="flex gap-2"><Button variant={activeTab === "projects" ? "default" : "outline"} onClick={() => setSearchParams({ tab: "projects" })}>Projects</Button><Button variant={activeTab === "innovations" ? "default" : "outline"} onClick={() => setSearchParams({ tab: "innovations" })}>Innovations</Button></div></div>
      {/* SECTION 1: PROJECTS */}
      <div className={cn("space-y-6", activeTab !== "projects" && "hidden")}>
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">Projects</h1>
            <p className="text-muted-foreground mt-0.5">{projects.length} projects · {projects.filter((p) => p.status === "Ongoing").length} ongoing</p>
          </div>
          <Button onClick={openNewProj} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Project
          </Button>
        </div>

        <div className="space-y-3">
          {projects.map((proj) => (
            <div key={proj.id} className="glass-card rounded-xl p-5 space-y-3 border border-border/80">
              <div className="flex flex-wrap items-start gap-2">
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary" className="text-xs">{proj.category}</Badge>
                    <Badge
                      variant="outline"
                      className={cn("text-xs", proj.status === "Ongoing" ? "text-green-600 border-green-200 bg-green-50 dark:text-green-400 dark:border-green-800 dark:bg-green-950/20" : "text-gray-600 border-gray-200")}
                    >
                      {proj.status}
                    </Badge>
                    {proj.featured && <Badge className="text-xs bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/45 dark:text-amber-300 dark:border-amber-900/30">Featured</Badge>}
                  </div>
                  <h3 className="font-semibold text-sm">{proj.title}</h3>
                  <p className="text-xs text-muted-foreground">{proj.shortDescription}</p>
                </div>
                {proj.status === "Ongoing" && (
                  <div className="flex items-center gap-2 text-xs">
                    <div className="w-24 h-1.5 bg-muted rounded-full">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${proj.progress}%` }} />
                    </div>
                    <span className="text-muted-foreground">{proj.progress}%</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => openEditProj(proj)}>
                  <Edit className="h-3 w-3" /> Edit
                </Button>
                <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" asChild>
                  <a href="/projects" target="_blank"><Eye className="h-3 w-3" /> Preview</a>
                </Button>
                <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => openEditProj(proj)}>
                  <TrendingUp className="h-3 w-3" /> Progress
                </Button>
                <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => setShareOpen(true)}>
                  <Share2 className="h-3 w-3" /> Share
                </Button>
                <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-destructive hover:text-destructive"
                  onClick={() => { setProjects(projects.filter((p) => p.id !== proj.id)); toast({ title: "Project deleted", variant: "destructive" }); }}>
                  <Trash2 className="h-3 w-3" /> Delete
                </Button>
                <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => { setAiTarget(proj); setAiOpen(true); }}>
                  <Sparkles className="h-3 w-3 text-primary" /> Write Description
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Thin Divider separating sections */}
      <hr className="border-border dark:border-primary/10 my-6 hidden" />

      {/* SECTION 2: INNOVATIONS */}
      <div className={cn("space-y-6", activeTab !== "innovations" && "hidden")}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <Lightbulb className="h-5 w-5 text-primary shrink-0" />
            <div>
              <h2 className="text-2xl font-bold">Innovations</h2>
              <p className="text-muted-foreground mt-0.5">Manage your research tools and innovations</p>
            </div>
          </div>
          <Button onClick={openNewInno} className="gap-2" variant="outline">
            <Plus className="h-4 w-4" />
            Add Innovation
          </Button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {innovations.map((item) => (
            <div key={item.id} className="glass-card rounded-xl p-5 space-y-3 border border-border/80 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-sm">{item.name}</h3>
                    <p className="text-xs text-primary font-medium">{item.purpose}</p>
                  </div>
                  <Badge variant="secondary" className="text-[10px] shrink-0 bg-primary/10 text-primary border-none">{item.stage}</Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">{item.description}</p>
                <div className="flex flex-wrap gap-1">
                  {item.tags && item.tags.map((t: string) => <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>)}
                </div>
              </div>
              
              <div className="flex gap-2 pt-2 border-t border-border/40">
                <Button size="sm" variant="outline" className="gap-1 text-xs h-7" onClick={() => openEditInno(item)}>
                  <Edit className="h-3 w-3" /> Edit
                </Button>
                <Button size="sm" variant="ghost" className="gap-1 text-xs h-7 text-destructive" onClick={() => { setInnovations(innovations.filter((i) => i.id !== item.id)); toast({ title: "Deleted", variant: "destructive" }); }}>
                  <Trash2 className="h-3 w-3" /> Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* PROJECT DIALOG */}
      <Dialog open={!!editProj} onOpenChange={() => setEditProj(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isNewProj ? "Add Project" : "Edit Project"}</DialogTitle>
          </DialogHeader>
          {editProj && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Project Title *</Label>
                <Input value={editProj.title || ""} onChange={(e) => setEditProj({ ...editProj, title: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select value={editProj.category || ""} onValueChange={(v) => setEditProj({ ...editProj, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORY_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select value={editProj.status || ""} onValueChange={(v) => setEditProj({ ...editProj, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUS_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Progress: {editProj.progress || 0}%</Label>
                <Slider
                  value={[editProj.progress || 0]}
                  onValueChange={([v]) => setEditProj({ ...editProj, progress: v })}
                  max={100} step={5}
                />
              </div>
              <div className="space-y-2">
                <Label>Short Description</Label>
                <Textarea value={editProj.shortDescription || ""} onChange={(e) => setEditProj({ ...editProj, shortDescription: e.target.value })} rows={2} />
              </div>
              <div className="space-y-2">
                <Label>Detailed Description</Label>
                <Textarea value={editProj.detailedDescription || ""} onChange={(e) => setEditProj({ ...editProj, detailedDescription: e.target.value })} rows={4} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Start Date</Label>
                  <Input type="date" value={editProj.startDate || ""} onChange={(e) => setEditProj({ ...editProj, startDate: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Expected End Date</Label>
                  <Input type="date" value={editProj.expectedEndDate || ""} onChange={(e) => setEditProj({ ...editProj, expectedEndDate: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Tags</Label>
                <div className="flex flex-wrap gap-1 mb-2">
                  {(editProj.tags || []).map((tag: string) => (
                    <Badge key={tag} variant="secondary" className="gap-1 text-xs">
                      {tag}
                      <button onClick={() => setEditProj({ ...editProj, tags: (editProj.tags || []).filter((t: string) => t !== tag) })}>×</button>
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="Add tag..."
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} />
                  <Button variant="outline" size="sm" onClick={addTag}>Add</Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <Label className="text-sm">Show on Homepage</Label>
                  <Switch checked={editProj.showOnHomepage || false} onCheckedChange={(v) => setEditProj({ ...editProj, showOnHomepage: v })} />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <Label className="text-sm">Featured</Label>
                  <Switch checked={editProj.featured || false} onCheckedChange={(v) => setEditProj({ ...editProj, featured: v })} />
                </div>
              </div>
              <Button onClick={saveProj} className="w-full gap-2">
                <Save className="h-4 w-4" /> {isNewProj ? "Add Project" : "Save Changes"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* INNOVATION DIALOG */}
      <Dialog open={!!editInno} onOpenChange={() => setEditInno(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isNewInno ? "Add Innovation" : "Edit Innovation"}</DialogTitle>
          </DialogHeader>
          {editInno && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Innovation Name *</Label>
                <Input value={editInno.name || ""} onChange={(e) => setEditInno({ ...editInno, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Stage</Label>
                  <Select value={editInno.stage || ""} onValueChange={(v) => setEditInno({ ...editInno, stage: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{STAGE_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Launch Status</Label>
                  <Select value={editInno.launchStatus || ""} onValueChange={(v) => setEditInno({ ...editInno, launchStatus: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{LAUNCH_OPTS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Purpose</Label>
                <Input value={editInno.purpose || ""} onChange={(e) => setEditInno({ ...editInno, purpose: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Problem Solved</Label>
                <Textarea value={editInno.problemSolved || ""} onChange={(e) => setEditInno({ ...editInno, problemSolved: e.target.value })} rows={2} />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea value={editInno.description || ""} onChange={(e) => setEditInno({ ...editInno, description: e.target.value })} rows={4} />
              </div>
              <div className="space-y-2">
                <Label>Demo Link</Label>
                <Input value={editInno.demoLink || ""} onChange={(e) => setEditInno({ ...editInno, demoLink: e.target.value })} placeholder="https://..." />
              </div>
              <div className="space-y-2">
                <Label>Tags</Label>
                <div className="flex flex-wrap gap-1 mb-2">
                  {(editInno.tags || []).map((tag: string) => (
                    <Badge key={tag} variant="secondary" className="gap-1 text-xs">
                      {tag}
                      <button onClick={() => setEditInno({ ...editInno, tags: (editInno.tags || []).filter((t: string) => t !== tag) })}>×</button>
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input value={innoTagInput} onChange={(e) => setInnoTagInput(e.target.value)} placeholder="Add tag..."
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addInnoTag(); } }} />
                  <Button variant="outline" size="sm" onClick={addInnoTag}>Add</Button>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label className="text-sm">Show on Homepage</Label>
                <Switch checked={editInno.showOnHomepage || false} onCheckedChange={(v) => setEditInno({ ...editInno, showOnHomepage: v })} />
              </div>
              <Button onClick={saveInno} className="w-full gap-2">
                <Save className="h-4 w-4" /> {isNewInno ? "Add Innovation" : "Save Changes"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} title="Share Project" />
      <AIPlaceholderModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title="Write Project Description"
        inputLabel="Project"
        inputText={aiTarget ? `${aiTarget.title}\nCategory: ${aiTarget.category}\nStatus: ${aiTarget.status}\n\n${aiTarget.shortDescription}` : ""}
        presets={["Professional", "Concise", "Detailed", "Academic", "Engaging"]}
        infoMessage="AI integration will be connected in a future premium version."
      />
    </div>
  );
}
